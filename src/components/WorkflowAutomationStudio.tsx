import React, { useEffect, useState } from 'react';
import {
  Play,
  Plus,
  RefreshCw,
  Trash2,
  CheckCircle2,
  XCircle,
  FlaskConical,
  RotateCcw,
  GitBranch,
  PauseCircle,
  Power,
} from 'lucide-react';
import { getAuthHeaders } from '../utils/apiClient';
import { loadUgcSnapshot, saveUgcSnapshot } from '../utils/offlineUgcDb';

type TriggerType =
  | 'invoice_overdue'
  | 'stock_low'
  | 'lead_created'
  | 'ticket_sla_risk'
  | 'task_done'
  | 'manual'
  | 'custom_event';

type ConditionOp = 'equals' | 'not_equals' | 'gt' | 'gte' | 'lt' | 'contains' | 'exists';
type ActionType = 'create_task' | 'create_ticket' | 'enqueue_outbox' | 'append_timeline';

interface WorkflowActionStep {
  id: string;
  type: ActionType;
  label: string;
  config: Record<string, unknown>;
}

interface WorkflowRule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  triggerType: TriggerType;
  conditionField: string;
  conditionOperator: ConditionOp;
  conditionValue: string;
  actions: WorkflowActionStep[];
  runCount: number;
  lastRunAt?: string;
}

interface WorkflowRunRecord {
  id: string;
  workflowId: string;
  workflowName: string;
  triggerType: string;
  dryRun: boolean;
  matched: boolean;
  status: string;
  conditionReason: string;
  triggerPayload: Record<string, unknown>;
  stepLogs: Array<{
    stepId: string;
    actionType: string;
    label: string;
    status: string;
    createdRecordId?: string;
    detail: string;
  }>;
  replayedFromRunId?: string | null;
  executedBy: string;
  executedAt: string;
}

interface WorkflowAutomationStudioProps {
  tenantId: string;
}

const DEFAULT_TEST_PAYLOADS: Record<TriggerType, Record<string, unknown>> = {
  stock_low: { sku: 'SKU-CORE-001', title: 'Primary Service Kit', stockRemaining: 1 },
  invoice_overdue: { invoiceNumber: 'INV-2026-1042', clientName: 'Kaveri Advisory', balanceDueINR: 48500 },
  lead_created: { clientName: 'Deccan Networks', estimatedValueINR: 185000, source: 'Website' },
  ticket_sla_risk: { ticketNumber: 'TICK-4091', customerName: 'Rohan Mehta', customerEmail: 'rohan@deccan.in' },
  task_done: { taskId: 'task-101', title: 'Monthly GST Filing', projectName: 'Compliance' },
  manual: { note: 'Manual operational trigger test' },
  custom_event: { eventName: 'custom.signal', value: 100 },
};

export const WorkflowAutomationStudio: React.FC<WorkflowAutomationStudioProps> = ({ tenantId }) => {
  const [rules, setRules] = useState<WorkflowRule[]>([]);
  const [runs, setRuns] = useState<WorkflowRunRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'rules' | 'runs'>('rules');
  const [selectedRuleId, setSelectedRuleId] = useState<string>('');
  const [payloadDraft, setPayloadDraft] = useState<string>(JSON.stringify(DEFAULT_TEST_PAYLOADS.stock_low, null, 2));
  const [loading, setLoading] = useState<boolean>(true);
  const [running, setRunning] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);

  // Create form state
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTrigger, setNewTrigger] = useState<TriggerType>('stock_low');
  const [newField, setNewField] = useState('stockRemaining');
  const [newOp, setNewOp] = useState<ConditionOp>('lt');
  const [newValue, setNewValue] = useState('3');
  const [newActionType, setNewActionType] = useState<ActionType>('create_task');
  const [newActionTitle, setNewActionTitle] = useState('Follow-up: {{sku}} / {{clientName}}');

  const fetchAll = async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const [wfRes, runsRes] = await Promise.all([
        fetch('/api/workflows', { headers }),
        fetch('/api/workflows/runs', { headers }),
      ]);
      if (wfRes.ok) {
        const wfJson = await wfRes.json();
        const list: WorkflowRule[] = Array.isArray(wfJson.workflows) ? wfJson.workflows : [];
        setRules(list);
        await saveUgcSnapshot(tenantId, 'workflow_rules', list);
        if (list.length > 0 && !selectedRuleId) {
          setSelectedRuleId(list[0].id);
          setPayloadDraft(JSON.stringify(DEFAULT_TEST_PAYLOADS[list[0].triggerType] || {}, null, 2));
        }
      }
      if (runsRes.ok) {
        const rJson = await runsRes.json();
        const runList: WorkflowRunRecord[] = Array.isArray(rJson.runs) ? rJson.runs : [];
        setRuns(runList);
        await saveUgcSnapshot(tenantId, 'workflow_runs', runList);
      }
    } catch {
      const cachedRules = await loadUgcSnapshot<WorkflowRule[]>(tenantId, 'workflow_rules');
      const cachedRuns = await loadUgcSnapshot<WorkflowRunRecord[]>(tenantId, 'workflow_runs');
      if (cachedRules?.data) setRules(cachedRules.data);
      if (cachedRuns?.data) setRuns(cachedRuns.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, [tenantId]);

  const selectedRule = rules.find((r) => r.id === selectedRuleId) || rules[0] || null;

  const handleSelectRule = (rule: WorkflowRule) => {
    setSelectedRuleId(rule.id);
    setPayloadDraft(JSON.stringify(DEFAULT_TEST_PAYLOADS[rule.triggerType] || {}, null, 2));
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/workflows', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: newName.trim(),
          description: newDesc.trim() || 'Custom tenant automation rule',
          triggerType: newTrigger,
          conditionField: newField.trim(),
          conditionOperator: newOp,
          conditionValue: newValue.trim(),
          enabled: true,
          actions: [
            {
              id: `step-${Date.now()}`,
              type: newActionType,
              label: `Auto ${newActionType.replace('_', ' ')}`,
              config: {
                title: newActionTitle,
                subject: newActionTitle,
                detail: newActionTitle,
                message: newActionTitle,
              },
            },
          ],
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Unable to save workflow rule.');
      setRules((prev) => {
        const next = [json.workflow, ...prev];
        void saveUgcSnapshot(tenantId, 'workflow_rules', next);
        return next;
      });
      setSelectedRuleId(json.workflow.id);
      setShowCreateForm(false);
      setNewName('');
      setNewDesc('');
      setStatusMessage({ type: 'ok', text: `Workflow "${json.workflow.name}" created.` });
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: err?.message || 'Create failed.' });
    }
  };

  const handleToggleRule = async (rule: WorkflowRule) => {
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch(`/api/workflows/${rule.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ enabled: !rule.enabled }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Toggle failed.');
      setRules((prev) => {
        const next = prev.map((r) => (r.id === rule.id ? json.workflow : r));
        void saveUgcSnapshot(tenantId, 'workflow_rules', next);
        return next;
      });
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: err?.message || 'Unable to update rule.' });
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch(`/api/workflows/${ruleId}`, { method: 'DELETE', headers });
      if (!resp.ok) throw new Error('Delete failed.');
      setRules((prev) => {
        const next = prev.filter((r) => r.id !== ruleId);
        void saveUgcSnapshot(tenantId, 'workflow_rules', next);
        return next;
      });
      if (selectedRuleId === ruleId) setSelectedRuleId('');
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: err?.message || 'Delete failed.' });
    }
  };

  const handleExecuteRule = async (ruleId: string, dryRun: boolean, replayRunId?: string) => {
    let parsedPayload: Record<string, unknown> = {};
    if (!replayRunId) {
      try {
        parsedPayload = JSON.parse(payloadDraft || '{}');
      } catch {
        setStatusMessage({ type: 'err', text: 'Trigger payload must be valid JSON.' });
        return;
      }
    }
    setRunning(true);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch(`/api/workflows/${ruleId}/execute`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          dryRun,
          triggerPayload: parsedPayload,
          replayRunId,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Workflow execution failed.');
      const runRec: WorkflowRunRecord = json.run;
      setRuns((prev) => {
        const next = [runRec, ...prev];
        void saveUgcSnapshot(tenantId, 'workflow_runs', next);
        return next;
      });
      if (!dryRun) {
        await fetchAll();
      }
      setStatusMessage({
        type: runRec.matched ? 'ok' : 'err',
        text: `${dryRun ? 'Dry Run' : 'Execution'} (${runRec.status}): ${runRec.conditionReason}`,
      });
    } catch (err: any) {
      setStatusMessage({ type: 'err', text: err?.message || 'Execution error.' });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <span>Workflow Automation Engine</span>
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Trigger-condition rules that create tasks, open SLA tickets, enqueue outbox events, and record timeline audits.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('rules')}
              className={`px-3 py-1.5 whitespace-nowrap shrink-0 transition ${
                activeTab === 'rules'
                  ? 'bg-neutral-950 dark:bg-amber-500 text-white dark:text-neutral-950'
                  : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              Rules ({rules.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('runs')}
              className={`px-3 py-1.5 whitespace-nowrap shrink-0 transition ${
                activeTab === 'runs'
                  ? 'bg-neutral-950 dark:bg-amber-500 text-white dark:text-neutral-950'
                  : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              Execution History ({runs.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Rule</span>
          </button>
          <button
            type="button"
            onClick={() => void fetchAll()}
            className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
            title="Refresh workflows"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs ${
            statusMessage.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {statusMessage.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
            {statusMessage.text}
          </span>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-[11px] underline shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* Create Rule Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateRule}
          className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 space-y-3"
        >
          <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">Create Workflow Automation Rule</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-neutral-600 dark:text-neutral-400 mb-1 font-medium">Rule Name</label>
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Escalate High-Value Lead"
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
              />
            </div>
            <div>
              <label className="block text-neutral-600 dark:text-neutral-400 mb-1 font-medium">Trigger Event</label>
              <select
                value={newTrigger}
                onChange={(e) => setNewTrigger(e.target.value as TriggerType)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
              >
                <option value="stock_low">Low Stock Threshold</option>
                <option value="invoice_overdue">Overdue Invoice</option>
                <option value="lead_created">New Lead Created</option>
                <option value="ticket_sla_risk">Ticket SLA Risk</option>
                <option value="task_done">Task Completed</option>
                <option value="manual">Manual On-Demand</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-neutral-600 dark:text-neutral-400 mb-1 font-medium">Description</label>
              <input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Describe what happens when this rule fires"
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-neutral-600 dark:text-neutral-400 mb-1 font-medium">Condition Field</label>
              <input
                value={newField}
                onChange={(e) => setNewField(e.target.value)}
                placeholder="e.g. stockRemaining or balanceDueINR"
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-neutral-600 dark:text-neutral-400 mb-1 font-medium">Operator</label>
              <select
                value={newOp}
                onChange={(e) => setNewOp(e.target.value as ConditionOp)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
              >
                <option value="lt">Less than (&lt;)</option>
                <option value="gt">Greater than (&gt;)</option>
                <option value="gte">Greater or equal (&gt;=)</option>
                <option value="equals">Equals (==)</option>
                <option value="not_equals">Not equals (!=)</option>
                <option value="contains">Contains</option>
                <option value="exists">Exists (Non-empty)</option>
              </select>
            </div>
            <div>
              <label className="block text-neutral-600 dark:text-neutral-400 mb-1 font-medium">Expected Value</label>
              <input
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="e.g. 3 or 50000"
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-neutral-600 dark:text-neutral-400 mb-1 font-medium">Primary Action</label>
              <select
                value={newActionType}
                onChange={(e) => setNewActionType(e.target.value as ActionType)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
              >
                <option value="create_task">Create Project Task</option>
                <option value="create_ticket">Open Support Ticket</option>
                <option value="enqueue_outbox">Enqueue Outbox Webhook Event</option>
                <option value="append_timeline">Append Workspace Timeline Entry</option>
              </select>
            </div>
            <div>
              <label className="block text-neutral-600 dark:text-neutral-400 mb-1 font-medium">Action Template (supports &#123;&#123;field&#125;&#125;)</label>
              <input
                value={newActionTitle}
                onChange={(e) => setNewActionTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-neutral-950 dark:bg-amber-500 text-white dark:text-neutral-950 text-xs font-semibold"
            >
              Save Workflow Rule
            </button>
          </div>
        </form>
      )}

      {activeTab === 'rules' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Rules List */}
          <div className="lg:col-span-7 space-y-3">
            {rules.map((rule) => {
              const isSelected = selectedRule?.id === rule.id;
              return (
                <div
                  key={rule.id}
                  onClick={() => handleSelectRule(rule)}
                  className={`cursor-pointer p-4 rounded-xl border transition ${
                    isSelected
                      ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20'
                      : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-neutral-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">{rule.name}</h3>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                            rule.enabled
                              ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                              : 'border-neutral-300 dark:border-neutral-700 text-neutral-500'
                          }`}
                        >
                          {rule.enabled ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">{rule.description}</p>
                      <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                        <span>Trigger: {rule.triggerType}</span>
                        <span>
                          If {rule.conditionField || 'always'} {rule.conditionOperator} {rule.conditionValue}
                        </span>
                        <span className="tabular-nums">Runs: {rule.runCount || 0}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => void handleToggleRule(rule)}
                        title={rule.enabled ? 'Pause rule' : 'Activate rule'}
                        className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        {rule.enabled ? <PauseCircle className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteRule(rule.id)}
                        title="Delete rule"
                        className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Dry-Run & Execution Runner */}
          <div className="lg:col-span-5">
            {selectedRule ? (
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-4">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Rule Runner & Dry-Run Sandbox
                  </div>
                  <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 mt-1">{selectedRule.name}</h4>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Trigger Event Payload (JSON)
                  </label>
                  <textarea
                    rows={7}
                    value={payloadDraft}
                    onChange={(e) => setPayloadDraft(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs font-mono text-neutral-950 dark:text-neutral-100"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
                    Configured Steps ({selectedRule.actions?.length || 0})
                  </div>
                  {(selectedRule.actions || []).map((st, idx) => (
                    <div
                      key={st.id}
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-between"
                    >
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {idx + 1}. {st.label}
                      </span>
                      <span className="text-[10px] font-mono text-neutral-500">{st.type}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => void handleExecuteRule(selectedRule.id, true)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-amber-600" />
                    <span>Dry Run Test</span>
                  </button>
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => void handleExecuteRule(selectedRule.id, false)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-neutral-950 dark:bg-amber-500 text-white dark:text-neutral-950 text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Execute Live</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 text-center text-xs text-neutral-500">
                Select or create a workflow rule to inspect and run tests.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {runs.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 text-center text-xs text-neutral-500">
              No workflow runs recorded yet. Run a Dry Run or Live Execution on any rule to see step traces here.
            </div>
          ) : (
            runs.map((run) => (
              <div
                key={run.id}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-neutral-950 dark:text-neutral-100">{run.workflowName}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300">
                        {run.dryRun ? 'DRY RUN' : 'LIVE'} · {run.status}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">{run.conditionReason}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                      {new Date(run.executedAt).toLocaleString('en-IN')}
                    </span>
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => void handleExecuteRule(run.workflowId, false, run.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Replay</span>
                    </button>
                  </div>
                </div>
                {Array.isArray(run.stepLogs) && run.stepLogs.length > 0 && (
                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-1">
                    {run.stepLogs.map((s) => (
                      <div key={s.stepId} className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                        [{s.status}] {s.detail}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
