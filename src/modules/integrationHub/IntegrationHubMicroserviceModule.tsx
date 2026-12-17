import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Webhook,
  Wrench,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';

type IntegrationTabId = 'connectors' | 'webhooks' | 'flows' | 'dlq_jobs';

interface IntegrationHubMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const IntegrationHubMicroserviceModule: React.FC<IntegrationHubMicroserviceModuleProps> = ({
  enabledSubmodules,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<IntegrationTabId>('connectors');

  // New Connector state
  const [connName, setConnName] = useState('');
  const [connAdapter, setConnAdapter] = useState<'rest' | 'graphql' | 'file' | 'queue'>('rest');
  const [connUrl, setConnUrl] = useState('https://api.partner-crm.example.org/v2');
  const [connAllowlist, setConnAllowlist] = useState('api.partner-crm.example.org');
  const [connVaultRef, setConnVaultRef] = useState('vault://prod/partner/oauth_token_v1');

  // Webhook test state
  const [whName, setWhName] = useState('');
  const [whEventType, setWhEventType] = useState('order.settled');
  const [whTestResult, setWhTestResult] = useState<any>(null);

  // Flow dry-run / contract test state
  const [dryRunResult, setDryRunResult] = useState<any>(null);
  const [samplePayloadJson, setSamplePayloadJson] = useState(
    JSON.stringify({ amount_cents: 12900, currency: 'usd', customer_email: 'buyer@acme.example', status: 'paid' }, null, 2)
  );

  // Backfill state
  const [backfillConnectorId, setBackfillConnectorId] = useState('');
  const [backfillRange, setBackfillRange] = useState('2026-08-01..2026-09-01');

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
      const res = await authorizedFetch('/api/services/integration-hub/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Integration-Hub overview.');
      setData(json);
      if (!backfillConnectorId && json.connectors?.[0]?.id) {
        setBackfillConnectorId(json.connectors[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Integration-Hub microservice.');
    } finally {
      setLoading(false);
    }
  }, [backfillConnectorId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleCreateConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connName.trim()) return;
    setError(null);
    const res = await authorizedFetch('/api/services/integration-hub/connectors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: connName.trim(),
        adapterKind: connAdapter,
        baseUrl: connUrl.trim(),
        egressAllowlist: connAllowlist
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        credentialVaultRef: connVaultRef.trim(),
        leastPrivilegeScopes: ['records:read', 'events:sync'],
        sandboxed: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(`${json.code || 'ERROR'}: ${json.error || 'Connector registration failed.'}`);
      return;
    }
    setConnName('');
    notify(`Registered connector "${json.connector.name}" (${json.connector.adapterKind.toUpperCase()}).`);
    void loadOverview();
  };

  const handleSyncConnector = async (connectorId: string, simulateFailure = false) => {
    setError(null);
    const res = await authorizedFetch(`/api/services/integration-hub/connectors/${connectorId}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pages: 3, simulateFailure }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Sync failed.');
      void loadOverview();
      return;
    }
    notify(`Synced connector (${json.job?.recordsProcessed ?? 0} records, circuit ${json.connector?.circuitBreaker?.state}).`);
    void loadOverview();
  };

  const handleCircuitAction = async (connectorId: string, action: 'trip' | 'reset') => {
    setError(null);
    const res = await authorizedFetch(`/api/services/integration-hub/connectors/${connectorId}/circuit-breaker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Circuit breaker update failed.');
    notify(`Circuit breaker ${action === 'trip' ? 'tripped OPEN' : 'reset CLOSED'}.`);
    void loadOverview();
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whName.trim()) return;
    setError(null);
    const res = await authorizedFetch('/api/services/integration-hub/webhooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: whName.trim(),
        eventType: whEventType.trim(),
        secretVaultRef: `vault://prod/webhooks/${whName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Webhook creation failed.');
    setWhName('');
    notify(`Created signed webhook endpoint "${json.webhook.name}".`);
    void loadOverview();
  };

  const handleTestSignedWebhook = async (webhookId: string) => {
    setError(null);
    const samplePayload = {
      eventId: `evt-${Date.now()}`,
      orderId: 'ORD-9041',
      amount: 420.5,
      customerEmail: 'finance@client.example',
      apiKey: 'sk-live-secret-992100441122',
    };
    const signRes = await authorizedFetch(`/api/services/integration-hub/webhooks/${webhookId}/sign-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload: samplePayload }),
    });
    const signJson = await signRes.json();
    if (!signRes.ok) return setError(signJson.error || 'Unable to sign test payload.');

    const recvRes = await authorizedFetch(`/api/services/integration-hub/webhooks/${webhookId}/receive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        payload: samplePayload,
        timestampSec: signJson.timestampSec,
        signature: signJson.signature,
        idempotencyKey: `wh-idem-${Date.now()}`,
      }),
    });
    const recvJson = await recvRes.json();
    setWhTestResult({ status: recvRes.status, ...recvJson });
    if (recvRes.ok) {
      notify('Verified HMAC-SHA256 signature, replay window & payload redaction.');
      void loadOverview();
    } else {
      setError(recvJson.error || 'Webhook delivery rejected.');
    }
  };

  const handleDryRunFlow = async (flowId: string) => {
    setError(null);
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(samplePayloadJson);
    } catch {
      return setError('Sample payload must be valid JSON.');
    }
    const res = await authorizedFetch(`/api/services/integration-hub/flows/${flowId}/dry-run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ samplePayload: parsed }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Dry-run failed.');
    setDryRunResult(json);
    notify(`Flow dry-run completed (${json.drift?.hasDrift ? 'schema drift flagged' : 'contract passed'}).`);
  };

  const handlePromoteFlow = async (flowId: string, targetStage: string, approved = false) => {
    setError(null);
    const res = await authorizedFetch(`/api/services/integration-hub/flows/${flowId}/promote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetStage, approved, note: 'Operator staged deployment action' }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Promotion failed.');
    notify(`Flow promoted to ${json.flow.stage} (v${json.flow.version}).`);
    void loadOverview();
  };

  const handleRollbackFlow = async (flowId: string, version: number) => {
    setError(null);
    const res = await authorizedFetch(`/api/services/integration-hub/flows/${flowId}/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Rollback failed.');
    notify(`Rolled back flow to snapshot v${version}.`);
    void loadOverview();
  };

  const handleStartBackfill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backfillConnectorId) return;
    setError(null);
    const [fromDate, toDate] = backfillRange.split('..').map((s) => s.trim());
    const res = await authorizedFetch('/api/services/integration-hub/dlq/backfills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        connectorId: backfillConnectorId,
        fromDate: fromDate || '2026-08-01',
        toDate: toDate || '2026-09-01',
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Backfill failed.');
    notify(`Backfill completed (${json.backfill?.recordsSynced ?? 0} historical records synced).`);
    void loadOverview();
  };

  const handleReplayDlq = async (dlqId: string) => {
    setError(null);
    const res = await authorizedFetch(`/api/services/integration-hub/dlq/${dlqId}/replay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repairedPayload: { repairedByOperator: true, verifiedAt: new Date().toISOString() } }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'DLQ replay failed.');
    notify(`Repaired & replayed DLQ entry (dedup key ${json.entry?.idempotencyKey || dlqId}).`);
    void loadOverview();
  };

  if (loading && !data) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Loading Integration-Hub runtime...
      </div>
    );
  }

  const s = data?.summary || {};
  const tabs: Array<{ id: IntegrationTabId; label: string; subId: string }> = [
    { id: 'connectors', label: 'Connectors & Vault', subId: 'integrations.connectors' },
    { id: 'webhooks', label: 'Webhooks & HMAC Security', subId: 'integrations.webhooks' },
    { id: 'flows', label: 'Visual Flow Studio & Drift', subId: 'integrations.flows' },
    { id: 'dlq_jobs', label: 'Jobs, Backfills & DLQ Repair', subId: 'integrations.dlq_workspace' },
  ];

  return (
    <div className="space-y-5">
      {/* Header & KPI Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
            Integration-Hub & Connectivity Operations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            REST, GraphQL, File & Queue adapters with vault credentials, egress allowlists, HMAC webhooks, visual flows, circuit breakers & DLQ repair.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Active Connectors</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.activeConnectors ?? 0}/{s.totalConnectors ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Quota used: <span className="font-mono tabular-nums">{s.quotaUtilizationPercent ?? 0}%</span>
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Signed Webhooks</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.activeWebhooks ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">HMAC-SHA256 + replay guard</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Production Flows</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.productionFlows ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Pending prod approvals: <span className="font-mono tabular-nums">{s.pendingProdApprovals ?? 0}</span>
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">DLQ Pending Repair</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.pendingDlqCount ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Open circuit breakers: <span className="font-mono tabular-nums">{s.openCircuitBreakers ?? 0}</span>
          </div>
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

      {/* TAB 1: Connectors, Vault References, Egress Allowlists, Circuit Breakers & Reconciliation */}
      {activeTab === 'connectors' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5">
            <form
              onSubmit={handleCreateConnector}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Register Sandboxed Connector
              </div>
              <input
                value={connName}
                onChange={(e) => setConnName(e.target.value)}
                placeholder="Connector display name (e.g. HubSpot CRM Sync)"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={connAdapter}
                  onChange={(e) => setConnAdapter(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="rest">REST API Adapter</option>
                  <option value="graphql">GraphQL Adapter</option>
                  <option value="file">File Import/Export Adapter</option>
                  <option value="queue">Message Queue Adapter</option>
                </select>
                <input
                  value={connAllowlist}
                  onChange={(e) => setConnAllowlist(e.target.value)}
                  placeholder="Egress allowlist host"
                  className="px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <input
                value={connUrl}
                onChange={(e) => setConnUrl(e.target.value)}
                placeholder="HTTPS endpoint URL"
                className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="space-y-1">
                <label className="text-slate-500 flex items-center gap-1">
                  <KeyRound className="w-3 h-3" /> Secrets Vault Reference (vault:// only)
                </label>
                <input
                  value={connVaultRef}
                  onChange={(e) => setConnVaultRef(e.target.value)}
                  className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
              >
                Register Connector
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {(data?.connectors || []).map((c: any) => (
              <div
                key={c.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {c.name}{' '}
                      <span className="font-mono text-[11px] uppercase text-slate-500">
                        [{c.adapterKind}]
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                      {c.baseUrl} · {c.credentialVaultRef}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleSyncConnector(c.id, false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Play className="w-3 h-3" /> Sync & Reconcile
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCircuitAction(c.id, c.circuitBreaker?.state === 'open' ? 'reset' : 'trip')
                      }
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {c.circuitBreaker?.state === 'open' ? 'Reset Circuit' : 'Trip Circuit'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                  <div>Circuit: {c.circuitBreaker?.state?.toUpperCase()}</div>
                  <div>
                    Quota: {c.quotaMonthlyUsed?.toLocaleString()}/{c.quotaMonthlyLimit?.toLocaleString()}
                  </div>
                  <div>Rate: {c.rateLimitPerMin}/min ({c.paginationStrategy})</div>
                  <div>
                    Reconcile: {c.reconciliationStatus?.status} ({c.reconciliationStatus?.localRecordCount}/
                    {c.reconciliationStatus?.providerRecordCount})
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Webhooks, HMAC Signatures, Replay Protection & Payload Redaction */}
      {activeTab === 'webhooks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleCreateWebhook}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Webhook className="w-4 h-4" /> Register Signed Webhook Endpoint
              </div>
              <input
                value={whName}
                onChange={(e) => setWhName(e.target.value)}
                placeholder="Webhook name (e.g. Stripe Invoice Paid)"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                value={whEventType}
                onChange={(e) => setWhEventType(e.target.value)}
                placeholder="Canonical event type"
                className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
              >
                Create Webhook Endpoint
              </button>
            </form>

            {whTestResult && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" /> Last Signed Webhook Verification (HTTP {whTestResult.status})
                </div>
                <pre className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-x-auto font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  {JSON.stringify(whTestResult, null, 2)}
                </pre>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-3">
            {(data?.webhooks || []).map((w: any) => (
              <div
                key={w.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{w.name}</div>
                  <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                    Event: {w.eventType} · Replay window: {w.replayWindowSeconds}s · Vault: {w.secretVaultRef}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    Redaction fields: {(w.redactFields || []).join(', ') || 'apiKey, token, email'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleTestSignedWebhook(w.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Sign & Deliver Test
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Visual Flow Studio, Typed Field Mapping, Schema Drift, Staged Deployment & Rollback */}
      {activeTab === 'flows' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            {(data?.flows || []).map((f: any) => (
              <div
                key={f.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5" /> {f.name} (v{f.version})
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                      Stage: <strong className="uppercase text-slate-800 dark:text-slate-200">{f.stage}</strong> · Mappings: {f.mappings?.length || 0} · Conditional Routes: {f.routes?.length || 0}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDryRunFlow(f.id)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                    >
                      Dry-Run & Contract Test
                    </button>
                    {f.stage === 'draft' && (
                      <button
                        type="button"
                        onClick={() => void handlePromoteFlow(f.id, 'staging')}
                        className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 cursor-pointer"
                      >
                        Promote → Staging
                      </button>
                    )}
                    {f.stage === 'staging' && (
                      <button
                        type="button"
                        onClick={() => void handlePromoteFlow(f.id, 'pending_prod_approval')}
                        className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 cursor-pointer"
                      >
                        Request Prod Approval
                      </button>
                    )}
                    {f.stage === 'pending_prod_approval' && (
                      <button
                        type="button"
                        onClick={() => void handlePromoteFlow(f.id, 'production', true)}
                        className="px-2.5 py-1 rounded bg-emerald-700 text-white cursor-pointer"
                      >
                        Approve & Activate Prod
                      </button>
                    )}
                    {f.version > 1 && (
                      <button
                        type="button"
                        onClick={() => void handleRollbackFlow(f.id, 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Rollback v1
                      </button>
                    )}
                  </div>
                </div>

                {/* Visual Flow Pipeline Steps */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold text-[11px] text-slate-700 dark:text-slate-200">1. Source & Schema</div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">{f.sourceConnectorId}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold text-[11px] text-slate-700 dark:text-slate-200">2. Typed Mapping</div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                      {(f.mappings || []).slice(0, 2).map((m: any) => `${m.sourceField}→${m.targetField}`).join(', ')}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold text-[11px] text-slate-700 dark:text-slate-200">3. Conditional Route</div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">{f.targetModule}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Dry-Run & Schema Drift Test Payload
              </div>
              <textarea
                value={samplePayloadJson}
                onChange={(e) => setSamplePayloadJson(e.target.value)}
                rows={6}
                className="w-full px-2.5 py-1.5 font-mono text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              {dryRunResult && (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] space-y-1">
                  <div>Contract Passed: {String(dryRunResult.contractPassed)} · Drift: {String(dryRunResult.drift?.hasDrift)}</div>
                  <div>Matched Routes: {(dryRunResult.matchedRoutes || []).join(', ') || 'default'}</div>
                  <pre className="overflow-x-auto text-slate-600 dark:text-slate-300">
                    {JSON.stringify(dryRunResult.transformedPayload, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Job History, Historical Backfills & DLQ Operator Repair */}
      {activeTab === 'dlq_jobs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Wrench className="w-4 h-4" /> Dead-Letter Queue & Deduplicated Replay ({data?.dlqEntries?.length || 0})
              </div>
              {(data?.dlqEntries || []).length === 0 ? (
                <div className="text-slate-500">No failed jobs in dead-letter queue.</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(data?.dlqEntries || []).map((d: any) => (
                    <div key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {d.errorCode} — {d.errorMessage}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          Status: {d.status} · Attempts: {d.attempts} · Next backoff: {d.nextRetryBackoffMs}ms
                        </div>
                      </div>
                      {d.status === 'pending_repair' && (
                        <button
                          type="button"
                          onClick={() => void handleReplayDlq(d.id)}
                          className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
                        >
                          Repair & Replay
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={handleStartBackfill}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Launch Historical Backfill Synchronization
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={backfillConnectorId}
                  onChange={(e) => setBackfillConnectorId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {(data?.connectors || []).map((c: any) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <input
                  value={backfillRange}
                  onChange={(e) => setBackfillRange(e.target.value)}
                  className="px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
              >
                Run Historical Backfill
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs">
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4" /> Execution & Sync Job History ({data?.jobs?.length || 0})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
              {(data?.jobs || []).map((j: any) => (
                <div key={j.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">
                      {j.jobType} · {j.connectorId}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      Status: {j.status} · Records: {j.recordsProcessed} · Pages: {j.pagesFetched} · {j.durationMs}ms
                    </div>
                  </div>
                  <span className="font-mono text-[11px] uppercase text-slate-600 dark:text-slate-300">
                    {j.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
