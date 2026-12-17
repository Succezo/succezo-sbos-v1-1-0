import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  GitMerge,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  Wrench,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';

type AgentTabId = 'definitions' | 'workflows' | 'tools_artifacts' | 'approvals';

interface MultiAgentMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const MultiAgentMicroserviceModule: React.FC<MultiAgentMicroserviceModuleProps> = ({
  enabledSubmodules,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AgentTabId>('workflows');

  // New Agent form
  const [agentName, setAgentName] = useState('');
  const [agentRole, setAgentRole] = useState<'planner' | 'executor' | 'critic' | 'specialist'>('specialist');
  const [agentAllowlist, setAgentAllowlist] = useState('internal.analytics.local');

  // Workflow Run launcher
  const [runGoal, setRunGoal] = useState(
    'Investigate Q3 MRR variance, dispatch governed partner remediation, and verify compliance artifact.'
  );
  const [runBudget, setRunBudget] = useState(1.5);
  const [launching, setLaunching] = useState(false);

  // New Typed Tool form
  const [toolName, setToolName] = useState('');
  const [toolVaultRef, setToolVaultRef] = useState('vault://agents/scoped/crm_updater_token');
  const [toolRequiresApproval, setToolRequiresApproval] = useState(true);

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch('/api/services/multi-agent/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Multi-Agent overview.');
      setData(json);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Multi-Agent microservice.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentName.trim()) return;
    setError(null);
    const res = await authorizedFetch('/api/services/multi-agent/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: agentName.trim(),
        role: agentRole,
        networkAllowlist: agentAllowlist.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Agent creation failed.');
    setAgentName('');
    notify(`Created sandboxed ${json.agent.role} agent "${json.agent.name}".`);
    void loadOverview();
  };

  const handleLaunchRun = async (workflowId: string) => {
    setError(null);
    setLaunching(true);
    try {
      const res = await authorizedFetch(`/api/services/multi-agent/workflows/${workflowId}/runs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: runGoal,
          budgetLimitUsd: Number(runBudget) || 1.5,
          idempotencyKey: `ma-run-${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) return setError(json.error || 'Run launch failed.');
      notify(`Workflow run ${json.run.status.toUpperCase()} (${json.run.checkpoints.length} checkpoints, ${json.run.artifacts.length} versioned artifacts).`);
      void loadOverview();
    } finally {
      setLaunching(false);
    }
  };

  const handleRunControl = async (runId: string, action: 'pause' | 'resume' | 'cancel' | 'retry' | 'compensate') => {
    setError(null);
    const res = await authorizedFetch(`/api/services/multi-agent/runs/${runId}/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || `Action ${action} failed.`);
    notify(`Run ${action.toUpperCase()} applied -> status: ${json.run.status}.`);
    void loadOverview();
  };

  const handleResolveApproval = async (gateId: string, decision: 'approved' | 'rejected' | 'overridden') => {
    setError(null);
    const res = await authorizedFetch(`/api/services/multi-agent/approvals/${gateId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        overrideReason: decision === 'overridden' ? 'Operator override with compensating audit control' : undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Approval resolution failed.');
    notify(`Approval gate ${decision.toUpperCase()} -> run status: ${json.run?.status || 'updated'}.`);
    void loadOverview();
  };

  const handleCreateTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toolName.trim()) return;
    setError(null);
    const res = await authorizedFetch('/api/services/multi-agent/tools', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: toolName.trim(),
        scopedCredentialRef: toolVaultRef.trim(),
        requiresApproval: toolRequiresApproval,
        hasSideEffects: toolRequiresApproval,
        compensationAction: toolRequiresApproval ? `rollback_${toolName.trim()}` : undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Tool registration failed.');
    setToolName('');
    notify(`Registered typed tool "${json.tool.name}" with scoped vault credential.`);
    void loadOverview();
  };

  if (loading && !data) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Loading Multi-Agent Orchestration runtime...
      </div>
    );
  }

  const s = data?.summary || {};
  const tabs: Array<{ id: AgentTabId; label: string; subId: string }> = [
    { id: 'workflows', label: 'Planner-Executor-Critic Runs', subId: 'agents.workflows' },
    { id: 'definitions', label: 'Agents, Permissions & Sandboxes', subId: 'agents.definitions' },
    { id: 'tools_artifacts', label: 'Typed Tools & Versioned Artifacts', subId: 'agents.tools' },
    { id: 'approvals', label: 'Human Approval Gates & Overrides', subId: 'agents.approvals' },
  ];

  const allArtifacts = (data?.runs || []).flatMap((r: any) =>
    (r.artifacts || []).map((a: any) => ({ ...a, runId: r.id, workflowName: r.workflowName }))
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
            Multi-Agent Orchestration, Tool Sandboxes & Human Approvals
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Planner-Executor-Critic DAG workflows with durable checkpoints, scoped vault credentials, compensation hooks, loop detection, versioned artifacts & human override tracking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* KPI Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Registered Agents</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.agents ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{s.tools ?? 0} typed tools · {s.workflows ?? 0} workflows</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Pending Human Gates</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.pendingApprovals ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Human overrides logged: {s.totalHumanOverrides ?? 0}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Avg Goal Completion</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.avgGoalCompletionPct ?? 100}%
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Total runs: {s.totalRuns ?? 0}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Cumulative Run Spend</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            ${Number(s.totalCostUsd ?? 0).toFixed(4)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Per-run budget caps enforced</div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}

      {/* Submodule Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 pb-2">
        {tabs.map((tab) => {
          const disabled = !isSubEnabled(tab.subId);
          return (
            <button
              key={tab.id}
              type="button"
              disabled={disabled}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Planner-Executor-Critic Workflows & Durable Run Controls */}
      {activeTab === 'workflows' && (
        <div className="space-y-4">
          {(data?.workflows || []).map((wf: any) => (
            <div
              key={wf.id}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <GitMerge className="w-4 h-4" /> {wf.name}
                  </div>
                  <div className="text-slate-500 mt-0.5">{wf.description}</div>
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  Max steps: {wf.terminationConditions?.maxSteps} · Max loops: {wf.terminationConditions?.maxLoopsPerNode} · Cap: ${wf.terminationConditions?.maxCostUsd}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(wf.nodes || []).map((n: any) => (
                  <div key={n.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold text-slate-900 dark:text-white">{n.label}</div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                      Role: {n.role} · Tool: {n.toolName || 'none'}
                    </div>
                    {n.requiresHumanApproval && (
                      <div className="font-mono text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        Requires Human Approval Gate
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  value={runGoal}
                  onChange={(e) => setRunGoal(e.target.value)}
                  className="flex-1 min-w-[240px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  step={0.25}
                  min={0.1}
                  value={runBudget}
                  onChange={(e) => setRunBudget(Number(e.target.value))}
                  className="w-24 px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  title="Budget limit USD"
                />
                <button
                  type="button"
                  disabled={launching}
                  onClick={() => void handleLaunchRun(wf.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" /> {launching ? 'Running...' : 'Launch Durable Run'}
                </button>
              </div>
            </div>
          ))}

          {/* Run History & Checkpoint Controls */}
          <div className="space-y-3">
            {(data?.runs || []).map((run: any) => (
              <div
                key={run.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {run.goal}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      Run {run.id} · Status: <strong className="uppercase">{run.status}</strong> · Goal: {run.goalCompletionPct}% · Cost: ${run.totalCostUsd}/{run.budgetLimitUsd}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {run.status === 'running' && (
                      <button type="button" onClick={() => void handleRunControl(run.id, 'pause')} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
                        <Pause className="w-3 h-3" /> Pause
                      </button>
                    )}
                    {(run.status === 'paused' || run.status === 'awaiting_approval') && (
                      <button type="button" onClick={() => void handleRunControl(run.id, 'resume')} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 cursor-pointer">
                        <Play className="w-3 h-3" /> Resume
                      </button>
                    )}
                    <button type="button" onClick={() => void handleRunControl(run.id, 'retry')} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
                      <RotateCcw className="w-3 h-3" /> Retry
                    </button>
                    <button type="button" onClick={() => void handleRunControl(run.id, 'compensate')} className="px-2 py-1 rounded border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 cursor-pointer">
                      Compensate Side Effects
                    </button>
                    <button type="button" onClick={() => void handleRunControl(run.id, 'cancel')} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 cursor-pointer">
                      <Square className="w-3 h-3" /> Cancel
                    </button>
                  </div>
                </div>

                {/* Checkpoints timeline */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-1">
                  {(run.checkpoints || []).map((cp: any, idx: number) => (
                    <div key={idx} className="py-1.5 flex flex-wrap justify-between gap-2 font-mono text-[11px]">
                      <span className="text-slate-800 dark:text-slate-200">
                        #{cp.stepIndex} [{cp.role}] {cp.nodeId} ({cp.status}) — {cp.outputPreview}
                      </span>
                      <span className="text-slate-500">${cp.costUsd}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Agent Definitions, Permissions & Sandbox Policies */}
      {activeTab === 'definitions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateAgent}
            className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
          >
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Register Sandboxed Agent
            </div>
            <input
              value={agentName}
              onChange={(e) => setAgentName(e.target.value)}
              placeholder="Agent name (e.g. Compliance Reviewer Agent)"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <select
              value={agentRole}
              onChange={(e) => setAgentRole(e.target.value as any)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="planner">Planner</option>
              <option value="executor">Executor</option>
              <option value="critic">Critic</option>
              <option value="specialist">Specialist</option>
            </select>
            <input
              value={agentAllowlist}
              onChange={(e) => setAgentAllowlist(e.target.value)}
              placeholder="Network sandbox allowlist hosts"
              className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
            >
              Create Agent
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {(data?.agents || []).map((a: any) => (
              <div key={a.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Bot className="w-4 h-4" /> {a.name}
                  </span>
                  <span className="font-mono uppercase text-[11px] text-slate-500">{a.role} · cap ${a.maxCostUsdPerRun}</span>
                </div>
                <div className="text-slate-600 dark:text-slate-300">{a.description}</div>
                <div className="font-mono text-[11px] text-slate-500">
                  Tools: {(a.allowedTools || []).join(', ')} · FS: {a.sandboxPolicy?.fileSystemMode} · Egress: {(a.sandboxPolicy?.networkAllowlist || []).join(', ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Typed Tools & Versioned Artifact Handoffs */}
      {activeTab === 'tools_artifacts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleCreateTool}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Wrench className="w-4 h-4" /> Register Typed Tool with Scoped Credential
              </div>
              <input
                value={toolName}
                onChange={(e) => setToolName(e.target.value)}
                placeholder="tool_name (snake_case)"
                className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                value={toolVaultRef}
                onChange={(e) => setToolVaultRef(e.target.value)}
                placeholder="vault://agents/scoped/..."
                className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={toolRequiresApproval} onChange={(e) => setToolRequiresApproval(e.target.checked)} />
                <span>Side-effect tool (requires Human Approval & Compensation Hook)</span>
              </label>
              <div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
                >
                  Register Tool
                </button>
              </div>
            </form>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Typed Tool Registry ({data?.tools?.length || 0})
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.tools || []).map((t: any) => (
                  <div key={t.id} className="py-2">
                    <div className="font-mono font-semibold text-slate-900 dark:text-white">{t.name}</div>
                    <div className="text-slate-500">{t.description}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      Cred: {t.scopedCredentialRef} · Approval: {String(t.requiresApproval)} · Compensation: {t.compensationAction || 'n/a'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Versioned Artifact Handoffs & Provenance ({allArtifacts.length})
            </div>
            {allArtifacts.length === 0 ? (
              <div className="text-slate-500">Launch a Planner-Executor-Critic run to generate versioned provenance-hashed artifacts.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                {allArtifacts.map((art: any) => (
                  <div key={art.id} className="py-2 space-y-0.5">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {art.name} v{art.version} · <span className="font-mono text-[11px] text-slate-500">{art.provenanceHash}</span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">{art.summary}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Human Approval Gates & Override Monitoring */}
      {activeTab === 'approvals' && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
          <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" /> Human-in-the-Loop Approval Gates & Overrides ({data?.approvalGates?.length || 0})
          </div>
          {(data?.approvalGates || []).length === 0 ? (
            <div className="text-slate-500">
              No approval gates triggered yet. Launch a workflow run that invokes a side-effect tool to exercise human-in-the-loop pause & approval.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(data?.approvalGates || []).map((g: any) => (
                <div key={g.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{g.proposedAction}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      Gate {g.id} · Tool: {g.toolName || 'action'} · Status: <strong className="uppercase">{g.status}</strong>
                      {g.reviewerUid ? ` · Reviewer: ${g.reviewerUid}` : ''}
                    </div>
                  </div>
                  {g.status === 'pending' && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleResolveApproval(g.id, 'approved')}
                        className="px-3 py-1 rounded bg-emerald-700 text-white font-medium cursor-pointer"
                      >
                        Approve & Resume
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveApproval(g.id, 'overridden')}
                        className="px-3 py-1 rounded border border-amber-400 text-amber-800 dark:text-amber-300 font-medium cursor-pointer"
                      >
                        Human Override
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveApproval(g.id, 'rejected')}
                        className="px-3 py-1 rounded border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 font-medium cursor-pointer"
                      >
                        Reject & Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
