import type { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { invokeAiServiceCapability } from './aiServiceMicroservice';
import {
  buildVersionedArtifact,
  checkAgentSandboxAndPermission,
  detectWorkflowGraphCycles,
  filterAgentOutputSecrets,
  generateAgentId,
  validateToolTypedPayload,
  type AgentDefinitionRecord,
  type AgentHumanApprovalGate,
  type AgentToolDefinition,
  type MultiAgentRunRecord,
  type MultiAgentWorkflowRecord,
  type WorkflowCheckpointRecord,
} from './multiAgentIntelligenceEngine';

function listMaKind<T extends { id: string; tenantId: string; kind?: string }>(tenantId: string, kind: string): T[] {
  return persistence
    .listByTenant<T>('multiAgentData', tenantId)
    .filter((r) => r.kind === kind);
}

function getMaRecord<T extends { id: string; tenantId: string }>(tenantId: string, id: string): T | null {
  return persistence.getInTenant<T>('multiAgentData', tenantId, id);
}

function ensureSeededMultiAgentData(tenantId: string): void {
  if (listMaKind<AgentDefinitionRecord>(tenantId, 'agent').length > 0) return;
  const nowIso = new Date().toISOString();

  const tools: AgentToolDefinition[] = [
    {
      id: `matool-${tenantId}-kpi`,
      tenantId,
      kind: 'tool',
      name: 'query_certified_kpis',
      description: 'Reads certified enterprise metrics from Analytics semantic layer.',
      inputSchema: { domain: 'string', period: 'string' },
      outputSchema: { status: 'string', metricCount: 'number' },
      scopedCredentialRef: 'vault://agents/readonly/analytics_scope_token',
      requiresApproval: false,
      hasSideEffects: false,
      allowedNetworkHost: 'internal.analytics.local',
      createdAt: nowIso,
    },
    {
      id: `matool-${tenantId}-dispatch`,
      tenantId,
      kind: 'tool',
      name: 'dispatch_partner_remediation',
      description: 'Executes an external partner reconciliation or refund webhook with compensation rollback support.',
      inputSchema: { targetSystem: 'string', actionSummary: 'string' },
      outputSchema: { ticketId: 'string', dispatched: 'boolean' },
      scopedCredentialRef: 'vault://agents/scoped/partner_remediation_token',
      requiresApproval: true,
      hasSideEffects: true,
      compensationAction: 'revert_partner_remediation_ticket',
      allowedNetworkHost: 'api.partner-ops.example.org',
      createdAt: nowIso,
    },
    {
      id: `matool-${tenantId}-audit`,
      tenantId,
      kind: 'tool',
      name: 'verify_policy_compliance',
      description: 'Evaluates output artifact against enterprise compliance & grounding rubrics.',
      inputSchema: { artifactSummary: 'string' },
      outputSchema: { passed: 'boolean', score: 'number' },
      scopedCredentialRef: 'vault://agents/readonly/policy_critic_token',
      requiresApproval: false,
      hasSideEffects: false,
      allowedNetworkHost: 'internal.governance.local',
      createdAt: nowIso,
    },
  ];

  const planner: AgentDefinitionRecord = {
    id: `maagt-${tenantId}-planner`,
    tenantId,
    kind: 'agent',
    name: 'Operations Planner Agent',
    role: 'planner',
    description: 'Decomposes business goals into bounded DAG subtasks with explicit termination criteria.',
    allowedTools: ['query_certified_kpis'],
    contextBoundary: {
      allowedDomains: ['analytics', 'crm', 'finance'],
      maxContextTokens: 32000,
      isolateUntrustedInput: true,
    },
    sandboxPolicy: {
      networkAllowlist: ['internal.analytics.local'],
      fileSystemMode: 'read_only_workspace',
      perRunSecretRefs: ['vault://agents/ephemeral/planner_ro'],
      outputFilterEnabled: true,
    },
    maxStepsPerRun: 6,
    maxCostUsdPerRun: 0.5,
    active: true,
    updatedAt: nowIso,
  };

  const executor: AgentDefinitionRecord = {
    id: `maagt-${tenantId}-executor`,
    tenantId,
    kind: 'agent',
    name: 'Action Executor Agent',
    role: 'executor',
    description: 'Runs typed tool invocations with idempotency, scoped credentials, and compensation hooks.',
    allowedTools: ['query_certified_kpis', 'dispatch_partner_remediation'],
    contextBoundary: {
      allowedDomains: ['integration-hub', 'operations', 'finance'],
      maxContextTokens: 24000,
      isolateUntrustedInput: true,
    },
    sandboxPolicy: {
      networkAllowlist: ['internal.analytics.local', 'api.partner-ops.example.org'],
      fileSystemMode: 'ephemeral_tmp',
      perRunSecretRefs: ['vault://agents/ephemeral/executor_scoped'],
      outputFilterEnabled: true,
    },
    maxStepsPerRun: 8,
    maxCostUsdPerRun: 1.0,
    active: true,
    updatedAt: nowIso,
  };

  const critic: AgentDefinitionRecord = {
    id: `maagt-${tenantId}-critic`,
    tenantId,
    kind: 'agent',
    name: 'Governance Critic Agent',
    role: 'critic',
    description: 'Audits plan & execution artifacts for grounding, policy safety, and goal completion.',
    allowedTools: ['verify_policy_compliance'],
    contextBoundary: {
      allowedDomains: ['governance', 'analytics'],
      maxContextTokens: 24000,
      isolateUntrustedInput: true,
    },
    sandboxPolicy: {
      networkAllowlist: ['internal.governance.local'],
      fileSystemMode: 'none',
      perRunSecretRefs: ['vault://agents/ephemeral/critic_ro'],
      outputFilterEnabled: true,
    },
    maxStepsPerRun: 4,
    maxCostUsdPerRun: 0.4,
    active: true,
    updatedAt: nowIso,
  };

  const workflow: MultiAgentWorkflowRecord = {
    id: `mawf-${tenantId}-pec`,
    tenantId,
    kind: 'workflow',
    name: 'Planner-Executor-Critic Revenue & SLA Remediation',
    pattern: 'planner_executor_critic',
    description: 'Plans KPI remediation, requests human approval before external side-effect execution, and verifies final artifact via Critic.',
    nodes: [
      {
        id: 'node-plan',
        label: '1. Planner: Diagnose & Decompose',
        agentId: planner.id,
        role: 'planner',
        toolName: 'query_certified_kpis',
        dependsOn: [],
        requiresHumanApproval: false,
      },
      {
        id: 'node-execute',
        label: '2. Executor: Dispatch Governed Remediation',
        agentId: executor.id,
        role: 'executor',
        toolName: 'dispatch_partner_remediation',
        dependsOn: ['node-plan'],
        requiresHumanApproval: true,
      },
      {
        id: 'node-critic',
        label: '3. Critic: Verify Goal & Provenance',
        agentId: critic.id,
        role: 'critic',
        toolName: 'verify_policy_compliance',
        dependsOn: ['node-execute'],
        requiresHumanApproval: false,
      },
    ],
    terminationConditions: {
      maxSteps: 10,
      maxLoopsPerNode: 2,
      maxCostUsd: 2.5,
      stopOnCriticPass: true,
    },
    durableQueueEnabled: true,
    updatedAt: nowIso,
  };

  tools.forEach((t) => persistence.upsertInTenant('multiAgentData', t));
  [planner, executor, critic].forEach((a) => persistence.upsertInTenant('multiAgentData', a));
  persistence.upsertInTenant('multiAgentData', workflow);
}

async function advanceRunExecution(params: {
  tenantId: string;
  run: MultiAgentRunRecord;
  workflow: MultiAgentWorkflowRecord;
  skipApprovalForNodeId?: string;
  mode?: 'hybrid' | 'local_offline';
}): Promise<MultiAgentRunRecord> {
  const agents = listMaKind<AgentDefinitionRecord>(params.tenantId, 'agent');
  const tools = listMaKind<AgentToolDefinition>(params.tenantId, 'tool');
  let run: MultiAgentRunRecord = { ...params.run };

  const completedNodeIds = new Set(
    run.checkpoints.filter((c) => c.status === 'completed' || c.status === 'fallback_used').map((c) => c.nodeId)
  );

  for (const node of params.workflow.nodes) {
    if (completedNodeIds.has(node.id)) continue;

    // Check dependencies
    const depsSatisfied = node.dependsOn.every((d) => completedNodeIds.has(d));
    if (!depsSatisfied) continue;

    // Termination & budget limit guard
    if (run.totalSteps >= params.workflow.terminationConditions.maxSteps) {
      run.status = 'failed';
      run.updatedAt = new Date().toISOString();
      persistence.upsertInTenant('multiAgentData', run);
      return run;
    }
    if (run.totalCostUsd >= run.budgetLimitUsd) {
      run.status = 'paused';
      run.updatedAt = new Date().toISOString();
      persistence.upsertInTenant('multiAgentData', run);
      return run;
    }

    // Loop detection guard
    const priorVisits = run.checkpoints.filter((c) => c.nodeId === node.id).length;
    if (priorVisits >= params.workflow.terminationConditions.maxLoopsPerNode) {
      run.loopCountDetected += 1;
      run.status = 'failed';
      run.updatedAt = new Date().toISOString();
      persistence.upsertInTenant('multiAgentData', run);
      return run;
    }

    const agent = agents.find((a) => a.id === node.agentId);
    const tool = node.toolName ? tools.find((t) => t.name === node.toolName) : undefined;
    if (!agent) {
      run.status = 'failed';
      run.updatedAt = new Date().toISOString();
      persistence.upsertInTenant('multiAgentData', run);
      return run;
    }

    // Sandbox & Permission enforcement
    const permCheck = checkAgentSandboxAndPermission({ agent, tool });
    if (!permCheck.allowed) {
      const failCheckpoint: WorkflowCheckpointRecord = {
        stepIndex: run.checkpoints.length + 1,
        nodeId: node.id,
        agentId: agent.id,
        role: node.role,
        status: 'failed',
        toolUsed: tool?.name,
        toolCorrectnessScore: 0,
        costUsd: 0,
        outputPreview: permCheck.reason || 'Sandbox blocked',
        timestamp: new Date().toISOString(),
      };
      run.checkpoints = [...run.checkpoints, failCheckpoint];
      run.status = 'failed';
      run.updatedAt = new Date().toISOString();
      persistence.upsertInTenant('multiAgentData', run);
      return run;
    }

    // Human Approval Gate pause check
    const needsApproval = Boolean(node.requiresHumanApproval || tool?.requiresApproval);
    if (needsApproval && params.skipApprovalForNodeId !== node.id) {
      const gateId = generateAgentId('magate');
      const gate: AgentHumanApprovalGate = {
        id: gateId,
        tenantId: params.tenantId,
        kind: 'approval_gate',
        runId: run.id,
        workflowName: params.workflow.name,
        nodeId: node.id,
        agentId: agent.id,
        proposedAction: `${node.label} for goal "${run.goal}"`,
        toolName: tool?.name,
        estimatedCostUsd: 0.015,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('multiAgentData', gate);

      const waitingCheckpoint: WorkflowCheckpointRecord = {
        stepIndex: run.checkpoints.length + 1,
        nodeId: node.id,
        agentId: agent.id,
        role: node.role,
        status: 'awaiting_approval',
        toolUsed: tool?.name,
        costUsd: 0,
        outputPreview: `Paused at Human Approval Gate ${gateId} before side-effect tool "${tool?.name || 'action'}".`,
        timestamp: new Date().toISOString(),
      };
      run.checkpoints = [...run.checkpoints, waitingCheckpoint];
      run.status = 'awaiting_approval';
      run.currentNodeId = node.id;
      run.pendingApprovalGateId = gateId;
      run.updatedAt = new Date().toISOString();
      persistence.upsertInTenant('multiAgentData', run);
      return run;
    }

    // Execute step through AI-Service gateway
    const aiRes = await invokeAiServiceCapability({
      tenantId: params.tenantId,
      input: `[${node.role.toUpperCase()} Step: ${node.label}] Goal: ${run.goal}. Shared state keys: ${Object.keys(run.sharedState).join(', ') || 'initial'}`,
      modality: 'text',
      mode: params.mode || 'hybrid',
      priority: node.role === 'critic' ? 'quality' : 'latency',
      tools: tool ? [tool.name] : undefined,
      systemInstruction: `You are ${agent.name} (${agent.role}). Stay within domains: ${agent.contextBoundary.allowedDomains.join(', ')}.`,
    });

    const stepCost = Number(((aiRes.usage?.costUsd || 0.004) + 0.002).toFixed(5));
    const filteredPreview = filterAgentOutputSecrets(
      aiRes.outputText || `Completed ${node.label} for ${run.goal}`
    );

    const artifact = buildVersionedArtifact({
      existingArtifacts: run.artifacts,
      name: `${node.role}_artifact`,
      producedByNodeId: node.id,
      producedByAgentId: agent.id,
      summary: filteredPreview.slice(0, 180),
      payload: {
        nodeId: node.id,
        toolUsed: tool?.name || null,
        hasSideEffects: Boolean(tool?.hasSideEffects),
        compensationAction: tool?.compensationAction || null,
        executionMode: aiRes.executionMode || 'local_offline',
      },
    });

    const checkpoint: WorkflowCheckpointRecord = {
      stepIndex: run.checkpoints.length + 1,
      nodeId: node.id,
      agentId: agent.id,
      role: node.role,
      status: 'completed',
      toolUsed: tool?.name,
      toolCorrectnessScore: 98,
      costUsd: stepCost,
      outputPreview: filteredPreview.slice(0, 220),
      executionMode: aiRes.executionMode || 'local_offline',
      timestamp: new Date().toISOString(),
    };

    run.checkpoints = [...run.checkpoints, checkpoint];
    run.artifacts = [...run.artifacts, artifact];
    run.sharedState = {
      ...run.sharedState,
      [node.id]: {
        artifactId: artifact.id,
        version: artifact.version,
        provenanceHash: artifact.provenanceHash,
        completedAt: checkpoint.timestamp,
      },
    };
    run.totalSteps += 1;
    run.totalCostUsd = Number((run.totalCostUsd + stepCost).toFixed(5));
    run.currentNodeId = node.id;
    completedNodeIds.add(node.id);
    run.goalCompletionPct = Math.round((completedNodeIds.size / params.workflow.nodes.length) * 100);
    run.toolCorrectnessPct = 98;
    run.pendingApprovalGateId = undefined;
    run.updatedAt = new Date().toISOString();
    persistence.upsertInTenant('multiAgentData', run);
  }

  if (completedNodeIds.size >= params.workflow.nodes.length) {
    run.status = 'completed';
    run.goalCompletionPct = 100;
    run.completedAt = new Date().toISOString();
    run.updatedAt = run.completedAt;
    persistence.upsertInTenant('multiAgentData', run);
  }
  return run;
}

export function attachMultiAgentMicroserviceRoutes(router: Router): void {
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededMultiAgentData(tenantId);

    const agents = listMaKind<AgentDefinitionRecord>(tenantId, 'agent');
    const tools = listMaKind<AgentToolDefinition>(tenantId, 'tool');
    const workflows = listMaKind<MultiAgentWorkflowRecord>(tenantId, 'workflow');
    const runs = listMaKind<MultiAgentRunRecord>(tenantId, 'run').reverse();
    const approvalGates = listMaKind<AgentHumanApprovalGate>(tenantId, 'approval_gate').reverse();

    const totalCostUsd = Number(runs.reduce((s, r) => s + r.totalCostUsd, 0).toFixed(4));
    const avgGoalCompletionPct =
      runs.length > 0
        ? Math.round(runs.reduce((s, r) => s + r.goalCompletionPct, 0) / runs.length)
        : 100;

    return res.json({
      ok: true,
      tenantId,
      summary: {
        agents: agents.length,
        tools: tools.length,
        workflows: workflows.length,
        totalRuns: runs.length,
        pendingApprovals: approvalGates.filter((g) => g.status === 'pending').length,
        totalCostUsd,
        avgGoalCompletionPct,
        totalHumanOverrides: runs.reduce((s, r) => s + r.humanOverrideCount, 0),
      },
      agents,
      tools,
      workflows,
      runs,
      approvalGates,
    });
  });

  // ==========================================================================
  // SUBMODULE 1: `agents.definitions` — Agent Registry, Permissions & Sandboxes
  // ==========================================================================
  router.post(
    '/agents',
    requireModuleEntitlement('multi-agent', 'agents.definitions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededMultiAgentData(tenantId);
      const name = String(req.body?.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Agent name is required.' });

      const agent: AgentDefinitionRecord = {
        id: generateAgentId('maagt'),
        tenantId,
        kind: 'agent',
        name,
        role: req.body?.role || 'specialist',
        description: String(req.body?.description || 'Scoped enterprise specialist agent.'),
        allowedTools: Array.isArray(req.body?.allowedTools) ? req.body.allowedTools.map(String) : ['query_certified_kpis'],
        contextBoundary: {
          allowedDomains: Array.isArray(req.body?.allowedDomains) ? req.body.allowedDomains.map(String) : ['analytics'],
          maxContextTokens: Math.max(2048, Number(req.body?.maxContextTokens || 16000)),
          isolateUntrustedInput: req.body?.isolateUntrustedInput !== false,
        },
        sandboxPolicy: {
          networkAllowlist: Array.isArray(req.body?.networkAllowlist)
            ? req.body.networkAllowlist.map(String)
            : ['internal.analytics.local'],
          fileSystemMode: req.body?.fileSystemMode || 'none',
          perRunSecretRefs: Array.isArray(req.body?.perRunSecretRefs)
            ? req.body.perRunSecretRefs.map(String)
            : ['vault://agents/ephemeral/default'],
          outputFilterEnabled: true,
        },
        maxStepsPerRun: Math.max(1, Number(req.body?.maxStepsPerRun || 6)),
        maxCostUsdPerRun: Math.max(0.05, Number(req.body?.maxCostUsdPerRun || 0.75)),
        active: true,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('multiAgentData', agent);
      return res.status(201).json({ ok: true, agent });
    }
  );

  // Sandbox & permission dry-check endpoint
  router.post(
    '/agents/:agentId/sandbox-check',
    requireModuleEntitlement('multi-agent', 'agents.definitions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededMultiAgentData(tenantId);
      const agent = getMaRecord<AgentDefinitionRecord>(tenantId, String(req.params.agentId || ''));
      if (!agent || agent.kind !== 'agent') return res.status(404).json({ error: 'Agent not found.' });

      const toolName = typeof req.body?.toolName === 'string' ? req.body.toolName : undefined;
      const tool = toolName
        ? listMaKind<AgentToolDefinition>(tenantId, 'tool').find((t) => t.name === toolName)
        : undefined;
      const check = checkAgentSandboxAndPermission({
        agent,
        tool,
        requestedHost: typeof req.body?.requestedHost === 'string' ? req.body.requestedHost : undefined,
        requestedFilePath: typeof req.body?.requestedFilePath === 'string' ? req.body.requestedFilePath : undefined,
      });

      if (!check.allowed) {
        return res.status(403).json({ ok: false, code: check.code, error: check.reason });
      }
      return res.json({ ok: true, allowed: true, agentId: agent.id });
    }
  );

  // ==========================================================================
  // SUBMODULE 2: `agents.tools` — Typed Tool Registry & Contract Validation
  // ==========================================================================
  router.post(
    '/tools',
    requireModuleEntitlement('multi-agent', 'agents.tools'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededMultiAgentData(tenantId);
      const name = String(req.body?.name || '').trim();
      const scopedCredentialRef = String(req.body?.scopedCredentialRef || '').trim();
      if (!name || !scopedCredentialRef.startsWith('vault://')) {
        return res.status(400).json({
          code: 'SCOPED_VAULT_CREDENTIAL_REQUIRED',
          error: 'Tool name and vault:// scopedCredentialRef are required.',
        });
      }

      const tool: AgentToolDefinition = {
        id: generateAgentId('matool'),
        tenantId,
        kind: 'tool',
        name,
        description: String(req.body?.description || 'Typed enterprise tool'),
        inputSchema:
          req.body?.inputSchema && typeof req.body.inputSchema === 'object'
            ? req.body.inputSchema
            : { input: 'string' },
        outputSchema:
          req.body?.outputSchema && typeof req.body.outputSchema === 'object'
            ? req.body.outputSchema
            : { ok: 'boolean' },
        scopedCredentialRef,
        requiresApproval: Boolean(req.body?.requiresApproval),
        hasSideEffects: Boolean(req.body?.hasSideEffects),
        compensationAction:
          typeof req.body?.compensationAction === 'string' ? req.body.compensationAction : undefined,
        allowedNetworkHost:
          typeof req.body?.allowedNetworkHost === 'string' ? req.body.allowedNetworkHost : undefined,
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('multiAgentData', tool);
      return res.status(201).json({ ok: true, tool });
    }
  );

  router.post(
    '/tools/:toolId/validate',
    requireModuleEntitlement('multi-agent', 'agents.tools'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededMultiAgentData(tenantId);
      const tool = getMaRecord<AgentToolDefinition>(tenantId, String(req.params.toolId || ''));
      if (!tool || tool.kind !== 'tool') return res.status(404).json({ error: 'Tool not found.' });

      const validation = validateToolTypedPayload(req.body?.payload || {}, tool.inputSchema);
      if (!validation.valid) {
        return res.status(422).json({
          ok: false,
          code: 'TOOL_INPUT_SCHEMA_INVALID',
          errors: validation.errors,
        });
      }
      return res.json({ ok: true, valid: true, toolName: tool.name });
    }
  );

  // ==========================================================================
  // SUBMODULE 3: `agents.workflows` — Workflow Graph, Durable Runs, Checkpoints, Pause/Resume/Cancel/Retry/Compensate
  // ==========================================================================
  router.post(
    '/workflows',
    requireModuleEntitlement('multi-agent', 'agents.workflows'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededMultiAgentData(tenantId);
      const name = String(req.body?.name || '').trim();
      const nodes = Array.isArray(req.body?.nodes) ? req.body.nodes : [];
      if (!name || nodes.length === 0) {
        return res.status(400).json({ error: 'Workflow name and at least one graph node are required.' });
      }
      const cycleCheck = detectWorkflowGraphCycles(nodes);
      if (cycleCheck.hasCycle) {
        return res.status(409).json({
          code: 'WORKFLOW_CYCLE_DETECTED',
          error: `Workflow graph contains a cyclic dependency involving node "${cycleCheck.cycleNode}".`,
        });
      }

      const wf: MultiAgentWorkflowRecord = {
        id: generateAgentId('mawf'),
        tenantId,
        kind: 'workflow',
        name,
        pattern: req.body?.pattern === 'delegated_dag' ? 'delegated_dag' : 'planner_executor_critic',
        description: String(req.body?.description || 'Multi-agent DAG workflow'),
        nodes,
        terminationConditions: {
          maxSteps: Math.max(1, Number(req.body?.terminationConditions?.maxSteps || 12)),
          maxLoopsPerNode: Math.max(1, Number(req.body?.terminationConditions?.maxLoopsPerNode || 2)),
          maxCostUsd: Math.max(0.05, Number(req.body?.terminationConditions?.maxCostUsd || 2.5)),
          stopOnCriticPass: req.body?.terminationConditions?.stopOnCriticPass !== false,
        },
        durableQueueEnabled: true,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('multiAgentData', wf);
      return res.status(201).json({ ok: true, workflow: wf });
    }
  );

  router.post(
    '/workflows/:workflowId/runs',
    requireModuleEntitlement('multi-agent', 'agents.workflows'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededMultiAgentData(tenantId);
      const workflow = getMaRecord<MultiAgentWorkflowRecord>(tenantId, String(req.params.workflowId || ''));
      if (!workflow || workflow.kind !== 'workflow') {
        return res.status(404).json({ error: 'Workflow not found.' });
      }

      const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : undefined;
      if (idempotencyKey) {
        const existingRun = listMaKind<MultiAgentRunRecord>(tenantId, 'run').find(
          (r) => r.idempotencyKey === idempotencyKey
        );
        if (existingRun) {
          return res.json({ ok: true, idempotentReplay: true, run: existingRun });
        }
      }

      const budgetLimitUsd = Number(req.body?.budgetLimitUsd ?? workflow.terminationConditions.maxCostUsd);
      if (budgetLimitUsd <= 0) {
        return res.status(400).json({ code: 'INVALID_BUDGET_LIMIT', error: 'budgetLimitUsd must be greater than 0.' });
      }

      const nowIso = new Date().toISOString();
      const initialRun: MultiAgentRunRecord = {
        id: generateAgentId('marun'),
        tenantId,
        kind: 'run',
        workflowId: workflow.id,
        workflowName: workflow.name,
        idempotencyKey,
        goal: String(req.body?.goal || 'Analyze revenue & SLA variance and prepare governed remediation.'),
        status: 'running',
        sharedState: { initiatedBy: req.auth?.email || req.auth?.uid || 'operator' },
        checkpoints: [],
        artifacts: [],
        totalSteps: 0,
        totalCostUsd: 0,
        budgetLimitUsd,
        goalCompletionPct: 0,
        toolCorrectnessPct: 100,
        loopCountDetected: 0,
        humanOverrideCount: 0,
        compensatedActions: [],
        startedAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('multiAgentData', initialRun);

      const progressed = await advanceRunExecution({
        tenantId,
        run: initialRun,
        workflow,
        mode: req.body?.mode === 'local_offline' ? 'local_offline' : 'hybrid',
      });

      return res.status(201).json({ ok: true, run: progressed });
    }
  );

  // Run lifecycle controls: pause | resume | cancel | retry | compensate
  router.post(
    '/runs/:runId/control',
    requireModuleEntitlement('multi-agent', 'agents.workflows'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededMultiAgentData(tenantId);
      const run = getMaRecord<MultiAgentRunRecord>(tenantId, String(req.params.runId || ''));
      if (!run || run.kind !== 'run') return res.status(404).json({ error: 'Run not found.' });

      const action = String(req.body?.action || '').toLowerCase();
      const workflow = getMaRecord<MultiAgentWorkflowRecord>(tenantId, run.workflowId);
      const nowIso = new Date().toISOString();

      if (action === 'pause') {
        const paused: MultiAgentRunRecord = { ...run, status: 'paused', updatedAt: nowIso };
        persistence.upsertInTenant('multiAgentData', paused);
        return res.json({ ok: true, action, run: paused });
      }
      if (action === 'cancel') {
        const cancelled: MultiAgentRunRecord = { ...run, status: 'cancelled', updatedAt: nowIso };
        persistence.upsertInTenant('multiAgentData', cancelled);
        return res.json({ ok: true, action, run: cancelled });
      }
      if (action === 'compensate') {
        const sideEffectArtifacts = run.artifacts.filter((a) => Boolean(a.payload?.hasSideEffects));
        const actions = sideEffectArtifacts.map(
          (a) => String(a.payload?.compensationAction || `compensate_${a.producedByNodeId}`)
        );
        const compensated: MultiAgentRunRecord = {
          ...run,
          status: 'compensated',
          compensatedActions: [...run.compensatedActions, ...(actions.length > 0 ? actions : ['rollback_external_side_effects'])],
          checkpoints: [
            ...run.checkpoints,
            {
              stepIndex: run.checkpoints.length + 1,
              nodeId: run.currentNodeId || 'compensation',
              agentId: 'compensation-orchestrator',
              role: 'executor',
              status: 'compensated',
              costUsd: 0,
              outputPreview: `Executed compensation hooks: ${(actions.length > 0 ? actions : ['rollback_external_side_effects']).join(', ')}`,
              timestamp: nowIso,
            },
          ],
          updatedAt: nowIso,
        };
        persistence.upsertInTenant('multiAgentData', compensated);
        return res.json({ ok: true, action, run: compensated });
      }
      if ((action === 'resume' || action === 'retry') && workflow) {
        const restarted: MultiAgentRunRecord = { ...run, status: 'running', updatedAt: nowIso };
        persistence.upsertInTenant('multiAgentData', restarted);
        const progressed = await advanceRunExecution({
          tenantId,
          run: restarted,
          workflow,
          skipApprovalForNodeId: action === 'resume' ? run.currentNodeId : undefined,
        });
        return res.json({ ok: true, action, run: progressed });
      }

      return res.status(400).json({ error: 'Supported actions: pause, resume, cancel, retry, compensate.' });
    }
  );

  // ==========================================================================
  // SUBMODULE 4: `agents.approvals` — Human Approval Gates & Human Override Monitoring
  // ==========================================================================
  router.post(
    '/approvals/:gateId/resolve',
    requireModuleEntitlement('multi-agent', 'agents.approvals'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededMultiAgentData(tenantId);
      const gate = getMaRecord<AgentHumanApprovalGate>(tenantId, String(req.params.gateId || ''));
      if (!gate || gate.kind !== 'approval_gate') {
        return res.status(404).json({ error: 'Approval gate not found.' });
      }

      const decision =
        req.body?.decision === 'rejected' || req.body?.decision === 'overridden'
          ? req.body.decision
          : 'approved';
      const nowIso = new Date().toISOString();
      const updatedGate: AgentHumanApprovalGate = {
        ...gate,
        status: decision,
        reviewerUid: req.auth?.email || req.auth?.uid || 'human-approver',
        overrideReason: typeof req.body?.overrideReason === 'string' ? req.body.overrideReason : undefined,
        resolvedAt: nowIso,
      };
      persistence.upsertInTenant('multiAgentData', updatedGate);

      const run = getMaRecord<MultiAgentRunRecord>(tenantId, gate.runId);
      const workflow = run ? getMaRecord<MultiAgentWorkflowRecord>(tenantId, run.workflowId) : null;
      if (!run || !workflow) {
        return res.json({ ok: true, gate: updatedGate, run: null });
      }

      if (decision === 'rejected') {
        const cancelled: MultiAgentRunRecord = {
          ...run,
          status: 'cancelled',
          humanOverrideCount: run.humanOverrideCount + 1,
          pendingApprovalGateId: undefined,
          updatedAt: nowIso,
        };
        persistence.upsertInTenant('multiAgentData', cancelled);
        return res.json({ ok: true, gate: updatedGate, run: cancelled });
      }

      const resumedBase: MultiAgentRunRecord = {
        ...run,
        status: 'running',
        humanOverrideCount: decision === 'overridden' ? run.humanOverrideCount + 1 : run.humanOverrideCount,
        pendingApprovalGateId: undefined,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('multiAgentData', resumedBase);

      const progressed = await advanceRunExecution({
        tenantId,
        run: resumedBase,
        workflow,
        skipApprovalForNodeId: gate.nodeId,
      });

      return res.json({ ok: true, gate: updatedGate, run: progressed });
    }
  );
}
