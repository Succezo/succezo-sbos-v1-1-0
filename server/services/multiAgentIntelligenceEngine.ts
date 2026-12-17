import crypto from 'crypto';

// ============================================================================
// Multi-Agent Orchestration (#24) — Pure Intelligence Engine
// Covers 17 Core + 18 Advanced Agentic Orchestration Capabilities
// ============================================================================

export type AgentRoleArchetype = 'planner' | 'executor' | 'critic' | 'specialist';

export interface AgentDefinitionRecord {
  id: string;
  tenantId: string;
  kind: 'agent';
  name: string;
  role: AgentRoleArchetype;
  description: string;
  allowedTools: string[];
  contextBoundary: {
    allowedDomains: string[];
    maxContextTokens: number;
    isolateUntrustedInput: boolean;
  };
  sandboxPolicy: {
    networkAllowlist: string[];
    fileSystemMode: 'none' | 'read_only_workspace' | 'ephemeral_tmp';
    perRunSecretRefs: string[];
    outputFilterEnabled: boolean;
  };
  maxStepsPerRun: number;
  maxCostUsdPerRun: number;
  active: boolean;
  updatedAt: string;
}

export interface AgentToolDefinition {
  id: string;
  tenantId: string;
  kind: 'tool';
  name: string;
  description: string;
  inputSchema: Record<string, 'string' | 'number' | 'boolean' | 'object'>;
  outputSchema: Record<string, 'string' | 'number' | 'boolean' | 'object'>;
  scopedCredentialRef: string;
  requiresApproval: boolean;
  hasSideEffects: boolean;
  compensationAction?: string;
  allowedNetworkHost?: string;
  createdAt: string;
}

export interface WorkflowGraphNode {
  id: string;
  label: string;
  agentId: string;
  role: AgentRoleArchetype;
  toolName?: string;
  dependsOn: string[];
  requiresHumanApproval?: boolean;
  fallbackNodeId?: string;
}

export interface MultiAgentWorkflowRecord {
  id: string;
  tenantId: string;
  kind: 'workflow';
  name: string;
  pattern: 'planner_executor_critic' | 'delegated_dag';
  description: string;
  nodes: WorkflowGraphNode[];
  terminationConditions: {
    maxSteps: number;
    maxLoopsPerNode: number;
    maxCostUsd: number;
    stopOnCriticPass: boolean;
  };
  durableQueueEnabled: boolean;
  updatedAt: string;
}

export interface WorkflowArtifactRecord {
  id: string;
  version: number;
  name: string;
  producedByNodeId: string;
  producedByAgentId: string;
  provenanceHash: string;
  summary: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface WorkflowCheckpointRecord {
  stepIndex: number;
  nodeId: string;
  agentId: string;
  role: AgentRoleArchetype;
  status: 'completed' | 'awaiting_approval' | 'failed' | 'compensated' | 'fallback_used';
  toolUsed?: string;
  toolCorrectnessScore?: number;
  costUsd: number;
  outputPreview: string;
  executionMode?: 'live_gemini' | 'local_offline';
  timestamp: string;
}

export interface MultiAgentRunRecord {
  id: string;
  tenantId: string;
  kind: 'run';
  workflowId: string;
  workflowName: string;
  idempotencyKey?: string;
  goal: string;
  status: 'running' | 'paused' | 'awaiting_approval' | 'completed' | 'cancelled' | 'failed' | 'compensated';
  currentNodeId?: string;
  pendingApprovalGateId?: string;
  sharedState: Record<string, unknown>;
  checkpoints: WorkflowCheckpointRecord[];
  artifacts: WorkflowArtifactRecord[];
  totalSteps: number;
  totalCostUsd: number;
  budgetLimitUsd: number;
  goalCompletionPct: number;
  toolCorrectnessPct: number;
  loopCountDetected: number;
  humanOverrideCount: number;
  compensatedActions: string[];
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface AgentHumanApprovalGate {
  id: string;
  tenantId: string;
  kind: 'approval_gate';
  runId: string;
  workflowName: string;
  nodeId: string;
  agentId: string;
  proposedAction: string;
  toolName?: string;
  estimatedCostUsd: number;
  status: 'pending' | 'approved' | 'rejected' | 'overridden';
  reviewerUid?: string;
  overrideReason?: string;
  createdAt: string;
  resolvedAt?: string;
}

export function generateAgentId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function validateToolTypedPayload(
  payload: Record<string, unknown>,
  schema: Record<string, 'string' | 'number' | 'boolean' | 'object'>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const [key, expected] of Object.entries(schema)) {
    if (!(key in payload)) {
      errors.push(`Missing required tool parameter "${key}".`);
      continue;
    }
    const actual = payload[key];
    if (expected === 'object') {
      if (!actual || typeof actual !== 'object' || Array.isArray(actual)) {
        errors.push(`Tool parameter "${key}" must be an object.`);
      }
    } else if (typeof actual !== expected) {
      errors.push(`Tool parameter "${key}" must be ${expected}, received ${typeof actual}.`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function checkAgentSandboxAndPermission(params: {
  agent: AgentDefinitionRecord;
  tool?: AgentToolDefinition;
  requestedHost?: string;
  requestedFilePath?: string;
}): { allowed: boolean; code?: string; reason?: string } {
  if (params.tool && !params.agent.allowedTools.includes(params.tool.name)) {
    return {
      allowed: false,
      code: 'TOOL_PERMISSION_DENIED',
      reason: `Agent "${params.agent.name}" does not have permission to invoke tool "${params.tool.name}".`,
    };
  }
  const hostToCheck = params.requestedHost || params.tool?.allowedNetworkHost;
  if (hostToCheck) {
    const allowed = params.agent.sandboxPolicy.networkAllowlist.some(
      (entry) => entry === hostToCheck || (entry.startsWith('*.') && hostToCheck.endsWith(entry.slice(1)))
    );
    if (!allowed) {
      return {
        allowed: false,
        code: 'SANDBOX_NETWORK_BLOCKED',
        reason: `Network host "${hostToCheck}" is outside agent "${params.agent.name}" egress sandbox allowlist.`,
      };
    }
  }
  if (params.requestedFilePath && params.agent.sandboxPolicy.fileSystemMode === 'none') {
    return {
      allowed: false,
      code: 'SANDBOX_FILESYSTEM_BLOCKED',
      reason: `Filesystem access is prohibited for agent "${params.agent.name}".`,
    };
  }
  return { allowed: true };
}

export function detectWorkflowGraphCycles(nodes: WorkflowGraphNode[]): { hasCycle: boolean; cycleNode?: string } {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const dfs = (id: string): string | null => {
    if (visiting.has(id)) return id;
    if (visited.has(id)) return null;
    visiting.add(id);
    const node = byId.get(id);
    if (node) {
      for (const dep of node.dependsOn) {
        const cyc = dfs(dep);
        if (cyc) return cyc;
      }
    }
    visiting.delete(id);
    visited.add(id);
    return null;
  };

  for (const n of nodes) {
    const cyc = dfs(n.id);
    if (cyc) return { hasCycle: true, cycleNode: cyc };
  }
  return { hasCycle: false };
}

export function filterAgentOutputSecrets(text: string): string {
  return text
    .replace(/\b(AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{16,}|vault:\/\/[^\s]+)/g, '[FILTERED_SECRET]')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[FILTERED_PII]');
}

export function buildVersionedArtifact(params: {
  existingArtifacts: WorkflowArtifactRecord[];
  name: string;
  producedByNodeId: string;
  producedByAgentId: string;
  summary: string;
  payload: Record<string, unknown>;
}): WorkflowArtifactRecord {
  const prevSame = params.existingArtifacts.filter((a) => a.name === params.name);
  const version = prevSame.length + 1;
  const serialized = JSON.stringify({
    name: params.name,
    version,
    producedByNodeId: params.producedByNodeId,
    producedByAgentId: params.producedByAgentId,
    payload: params.payload,
  });
  const provenanceHash = `sha256:${crypto.createHash('sha256').update(serialized).digest('hex').slice(0, 24)}`;

  return {
    id: generateAgentId('maart'),
    version,
    name: params.name,
    producedByNodeId: params.producedByNodeId,
    producedByAgentId: params.producedByAgentId,
    provenanceHash,
    summary: filterAgentOutputSecrets(params.summary),
    payload: params.payload,
    createdAt: new Date().toISOString(),
  };
}
