import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { authorizedFetch } from '../utils/apiClient';
import {
  EventBusLiveMetrics,
  useCrossModuleEventStream,
} from '../utils/crossModuleEventStream';
import {
  broadcastModuleEntitlementsUpdated,
  bulkToggleAgencyDomainRequest,
  bulkToggleClientDomainRequest,
  fetchSuperAdminGovernance,
  GovernanceAgencyNode,
} from '../utils/moduleEntitlementsClient';
import {
  BLUEPRINT_32_MODULES,
  MODULE_DOMAIN_META,
  MODULE_DOMAIN_ORDER,
  ModuleDomainCategory,
  ModuleServiceId,
  ModuleToggleState,
  SparseModuleOverride,
} from '../modules/moduleRegistry';

export interface GovernanceMatrixProps {
  accentColor?: string;
  onGovernanceUpdated?: () => void;
}

interface GateProbeResult {
  tenantId: string;
  clientName: string;
  moduleId: ModuleServiceId;
  httpStatus: number;
  code: string;
  detail: string;
  timestamp: string;
}

interface BusProbeResult {
  tenantId: string;
  routeLabel: string;
  httpStatus: number;
  statusText: string;
  correlationId?: string;
}

const BLUEPRINT_DOMAINS: ModuleDomainCategory[] = MODULE_DOMAIN_ORDER.filter(
  (d) => d !== 'specialized_addons'
);

const QUICK_EVENT_BUS_PROBES: Array<{
  label: string;
  sourceModule: ModuleServiceId;
  targetModule: ModuleServiceId;
  eventType: string;
  summary: string;
}> = [
  {
    label: 'Sales -> Accounting',
    sourceModule: 'sales',
    targetModule: 'accounting',
    eventType: 'sales.deal.won',
    summary: 'Closed-Won Deal Handoff to Accounting AR Subledger',
  },
  {
    label: 'CRM -> Sales',
    sourceModule: 'crm',
    targetModule: 'sales',
    eventType: 'crm.lead.qualified',
    summary: 'Qualified Account Escalated to Sales Pipeline',
  },
  {
    label: 'Commerce <-> Ecommerce',
    sourceModule: 'ecommerce',
    targetModule: 'commerce',
    eventType: 'ecommerce.checkout.submitted',
    summary: 'Storefront Checkout Synchronized to Commerce Orders',
  },
  {
    label: 'Dine -> Food-Restaurant',
    sourceModule: 'dine',
    targetModule: 'food-restaurant',
    eventType: 'dine.order.submitted',
    summary: 'Table QR Order Dispatched to Kitchen KDS',
  },
  {
    label: 'Booking -> Hospitality',
    sourceModule: 'booking',
    targetModule: 'hospitality',
    eventType: 'booking.slot.confirmed',
    summary: 'Confirmed Reservation Synced to Hospitality Folio',
  },
  {
    label: 'Accounting -> Finance',
    sourceModule: 'accounting',
    targetModule: 'finance',
    eventType: 'accounting.period.closed',
    summary: 'Closed GL Period Actuals Published to Finance FP&A',
  },
  {
    label: 'Inventory -> Commerce',
    sourceModule: 'inventory',
    targetModule: 'commerce',
    eventType: 'inventory.stock.reserved',
    summary: 'Warehouse Stock Reservation Synced to Commerce Cart',
  },
  {
    label: 'Notifications -> Communication-Hub',
    sourceModule: 'notifications',
    targetModule: 'communication-hub',
    eventType: 'notifications.reply.received',
    summary: 'Inbound Customer Reply Routed to Omnichannel Inbox',
  },
  {
    label: 'CMS -> Landing-CMS',
    sourceModule: 'cms',
    targetModule: 'landing-cms',
    eventType: 'cms.content.published',
    summary: 'Published Content Entry Synced to Campaign Landing Page',
  },
  {
    label: 'AI-Service -> Multi-Agent',
    sourceModule: 'ai-service',
    targetModule: 'multi-agent',
    eventType: 'ai.plan.generated',
    summary: 'Model Plan Dispatched to Governed Agent Runtime',
  },
  {
    label: 'Database -> Storage',
    sourceModule: 'database',
    targetModule: 'storage',
    eventType: 'database.snapshot.exported',
    summary: 'Verified Snapshot Archived to Object Storage Vault',
  },
  {
    label: 'Reviews -> GBP',
    sourceModule: 'reviews',
    targetModule: 'gbp',
    eventType: 'reviews.reply.approved',
    summary: 'Approved Public Review Reply Published to GBP',
  },
  {
    label: 'Analytics -> Domain Modules',
    sourceModule: 'analytics',
    targetModule: 'projects',
    eventType: 'analytics.kpi.anomaly_detected',
    summary: 'KPI Anomaly Escalated to Projects Remediation Task',
  },
];

type MatrixColumn =
  | {
      kind: 'agency';
      key: string;
      agency: GovernanceAgencyNode;
      label: string;
      subLabel: string;
      tenantIdForProbe: string;
    }
  | {
      kind: 'client';
      key: string;
      agency: GovernanceAgencyNode;
      client: GovernanceAgencyNode['clients'][number];
      label: string;
      subLabel: string;
      tenantIdForProbe: string;
    };

/**
 * SuperAdmin GovernanceMatrix:
 * Visualizes the live toggle state of all 32 canonical Blueprint modules across
 * every Agency ceiling and nested Client workspace in a single cross-tenant matrix,
 * with direct cell toggles, per-domain bulk toggles, and live HTTP 403 access-gate
 * + cross-module event bus verification.
 */
export const GovernanceMatrix: React.FC<GovernanceMatrixProps> = ({
  accentColor = '#F97316',
  onGovernanceUpdated,
}) => {
  const [agencies, setAgencies] = useState<GovernanceAgencyNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [mutatingKey, setMutatingKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<'all' | ModuleDomainCategory>('all');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err' | 'warn'; text: string } | null>(null);
  const [gateProbe, setGateProbe] = useState<GateProbeResult | null>(null);
  const [busProbe, setBusProbe] = useState<BusProbeResult | null>(null);
  const [selectedProbeTenant, setSelectedProbeTenant] = useState<string>('');
  const [selectedBusRouteIdx, setSelectedBusRouteIdx] = useState<number>(0);
  const [busMetrics, setBusMetrics] = useState<EventBusLiveMetrics | null>(null);
  const [replayingEventId, setReplayingEventId] = useState<string | null>(null);
  const [showEventMonitor, setShowEventMonitor] = useState<boolean>(false);

  const loadBusMetrics = useCallback(async (tenantId: string) => {
    if (!tenantId) return;
    try {
      const resp = await authorizedFetch('/api/services/platform/event-bus/metrics', {
        headers: { 'X-Tenant-ID': tenantId },
      });
      if (!resp.ok) return;
      const data = await resp.json();
      if (data?.metrics) {
        setBusMetrics(data.metrics as EventBusLiveMetrics);
      }
    } catch {
      // ignore transient metrics fetch errors
    }
  }, []);

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSuperAdminGovernance();
      const loadedAgencies = data.agencies || [];
      setAgencies(loadedAgencies);
      if (!selectedProbeTenant) {
        const firstClient = loadedAgencies.flatMap((a) => a.clients)[0];
        if (firstClient) {
          setSelectedProbeTenant(firstClient.tenantId);
        }
      }
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Unable to load governance matrix.' });
    } finally {
      setLoading(false);
    }
  }, [selectedProbeTenant]);

  useEffect(() => {
    void loadMatrix();
  }, [loadMatrix]);

  useEffect(() => {
    if (selectedProbeTenant) {
      void loadBusMetrics(selectedProbeTenant);
    }
  }, [selectedProbeTenant, loadBusMetrics]);

  const { connectionState: busStreamState, livePackets } = useCrossModuleEventStream({
    tenantId: selectedProbeTenant || undefined,
    enabled: Boolean(selectedProbeTenant),
    onInitMetrics: (m) => setBusMetrics(m),
    onEvent: () => {
      if (selectedProbeTenant) {
        void loadBusMetrics(selectedProbeTenant);
      }
    },
  });

  const columns: MatrixColumn[] = useMemo(() => {
    const cols: MatrixColumn[] = [];
    for (const agency of agencies) {
      cols.push({
        kind: 'agency',
        key: `agency:${agency.id}`,
        agency,
        label: agency.name,
        subLabel: 'Agency Ceiling',
        tenantIdForProbe: agency.clients[0]?.tenantId || 'default-workspace',
      });
      for (const client of agency.clients) {
        cols.push({
          kind: 'client',
          key: `client:${client.id}`,
          agency,
          client,
          label: client.name,
          subLabel: client.tenantId,
          tenantIdForProbe: client.tenantId,
        });
      }
    }
    return cols;
  }, [agencies]);

  const allClients = useMemo(
    () => agencies.flatMap((a) => a.clients.map((c) => ({ ...c, agencyName: a.name }))),
    [agencies]
  );

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return BLUEPRINT_32_MODULES.filter((mod) => {
      if (domainFilter !== 'all' && mod.category !== domainFilter) return false;
      if (!q) return true;
      return (
        mod.name.toLowerCase().includes(q) ||
        mod.shortName.toLowerCase().includes(q) ||
        mod.id.toLowerCase().includes(q) ||
        (mod.blueprintNumber || '').includes(q)
      );
    });
  }, [searchQuery, domainFilter]);

  const summaryStats = useMemo(() => {
    let totalEnabledCells = 0;
    let totalCeilingBlocked = 0;
    let totalClientDisabled = 0;
    const totalClientCells = allClients.length * BLUEPRINT_32_MODULES.length;

    for (const client of allClients) {
      for (const mod of BLUEPRINT_32_MODULES) {
        const state = client.effective.modules[mod.id];
        if (!state || !state.agencyAllowed) {
          totalCeilingBlocked += 1;
        } else if (!state.effectiveEnabled) {
          totalClientDisabled += 1;
        } else {
          totalEnabledCells += 1;
        }
      }
    }

    return {
      totalBlueprintModules: BLUEPRINT_32_MODULES.length,
      agencyCount: agencies.length,
      clientCount: allClients.length,
      totalEnabledCells,
      totalCeilingBlocked,
      totalClientDisabled,
      totalClientCells,
    };
  }, [agencies.length, allClients]);

  const handleToggleAgencyCell = async (
    agency: GovernanceAgencyNode,
    moduleId: ModuleServiceId
  ) => {
    const cellKey = `agency:${agency.id}:${moduleId}`;
    setMutatingKey(cellKey);
    setNotice(null);
    try {
      const nextModules = JSON.parse(
        JSON.stringify(agency.policy.modules)
      ) as Record<ModuleServiceId, ModuleToggleState>;
      const manifest = BLUEPRINT_32_MODULES.find((m) => m.id === moduleId)!;
      const nextEnabled = !Boolean(nextModules[moduleId]?.enabled);
      const nextSubs: Record<string, boolean> = {};
      for (const sub of manifest.submodules) {
        nextSubs[sub.id] = nextEnabled;
      }
      nextModules[moduleId] = { enabled: nextEnabled, submodules: nextSubs };

      const resp = await authorizedFetch(
        `/api/platform/modules/agencies/${encodeURIComponent(agency.id)}/policy`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modules: nextModules }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Failed to toggle agency ceiling.');
      setAgencies(data.governance?.agencies || []);
      broadcastModuleEntitlementsUpdated();
      onGovernanceUpdated?.();
      setNotice({
        tone: 'ok',
        text: `${nextEnabled ? 'Enabled' : 'Disabled (403 Ceiling Lock)'} #${manifest.blueprintNumber} ${manifest.shortName} for agency "${agency.name}". Other agencies untouched.`,
      });
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Unable to update agency ceiling.' });
    } finally {
      setMutatingKey(null);
    }
  };

  const handleToggleClientCell = async (
    agency: GovernanceAgencyNode,
    client: GovernanceAgencyNode['clients'][number],
    moduleId: ModuleServiceId
  ) => {
    const agencyAllowed = Boolean(agency.policy.modules[moduleId]?.enabled);
    if (!agencyAllowed) {
      setNotice({
        tone: 'warn',
        text: `Blocked by Agency Ceiling: enable ${moduleId} on "${agency.name}" before enabling it for "${client.name}".`,
      });
      return;
    }

    const cellKey = `client:${client.id}:${moduleId}`;
    setMutatingKey(cellKey);
    setNotice(null);
    try {
      const nextOverrides = JSON.parse(
        JSON.stringify(client.override?.modules || {})
      ) as Partial<Record<ModuleServiceId, SparseModuleOverride>>;
      const currentlyEnabled = Boolean(client.effective.modules[moduleId]?.effectiveEnabled);
      const nextEnabled = !currentlyEnabled;
      if (nextEnabled) {
        delete nextOverrides[moduleId];
      } else {
        nextOverrides[moduleId] = { enabled: false };
      }

      const resp = await authorizedFetch(
        `/api/platform/modules/clients/${encodeURIComponent(client.id)}/overrides`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modules: nextOverrides }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Failed to update client override.');
      setAgencies(data.governance?.agencies || []);
      broadcastModuleEntitlementsUpdated();
      onGovernanceUpdated?.();
      const manifest = BLUEPRINT_32_MODULES.find((m) => m.id === moduleId);
      setNotice({
        tone: 'ok',
        text: `${nextEnabled ? 'Enabled' : 'Disabled (HTTP 403 Gate Active)'} #${manifest?.blueprintNumber} ${manifest?.shortName || moduleId} for "${client.name}". Sibling clients unaffected.`,
      });
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Unable to update client override.' });
    } finally {
      setMutatingKey(null);
    }
  };

  const handleBulkDomainToggle = async (
    col: MatrixColumn,
    domain: ModuleDomainCategory,
    enabled: boolean
  ) => {
    const key = `bulk:${col.key}:${domain}`;
    setMutatingKey(key);
    setNotice(null);
    try {
      if (col.kind === 'agency') {
        await bulkToggleAgencyDomainRequest(col.agency.id, domain, enabled);
      } else {
        await bulkToggleClientDomainRequest(col.client.id, domain, enabled);
      }
      await loadMatrix();
      onGovernanceUpdated?.();
      setNotice({
        tone: 'ok',
        text: `${enabled ? 'Enabled' : 'Disabled'} ${MODULE_DOMAIN_META[domain].shortLabel} for "${col.label}".`,
      });
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Domain bulk toggle failed.' });
    } finally {
      setMutatingKey(null);
    }
  };

  const handleProbe403Gate = async (
    tenantId: string,
    clientName: string,
    moduleId: ModuleServiceId,
    subPath: string = 'status'
  ) => {
    setGateProbe(null);
    try {
      const resp = await authorizedFetch(`/api/services/${moduleId}/${subPath}`, {
        headers: { 'X-Tenant-ID': tenantId },
      });
      const body = await resp.json().catch(() => ({}));
      setGateProbe({
        tenantId,
        clientName,
        moduleId,
        httpStatus: resp.status,
        code: body?.code || (resp.status === 200 ? 'ENTITLED' : 'MODULE_DISABLED'),
        detail:
          resp.status === 200
            ? subPath === 'overview'
              ? `CRM Isolated API Allowed · ${body.kpis?.totalAccounts ?? 0} accounts / ${body.kpis?.activeLeads ?? 0} leads`
              : `Access Allowed · ${body.enabledSubmoduleCount ?? 0}/${body.totalSubmoduleCount ?? 0} submodules active`
            : body?.error || 'Blocked by 403 modular access gate',
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err: any) {
      setGateProbe({
        tenantId,
        clientName,
        moduleId,
        httpStatus: 0,
        code: 'NETWORK_ERROR',
        detail: err?.message || 'Probe failed',
        timestamp: new Date().toLocaleTimeString(),
      });
    }
  };

  const handleProbeEventBus = async () => {
    const route = QUICK_EVENT_BUS_PROBES[selectedBusRouteIdx] || QUICK_EVENT_BUS_PROBES[0];
    const targetTenant = selectedProbeTenant || allClients[0]?.tenantId || 'default-workspace';
    setBusProbe(null);
    try {
      const resp = await authorizedFetch('/api/services/platform/event-bus/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': targetTenant,
        },
        body: JSON.stringify({
          sourceModule: route.sourceModule,
          targetModule: route.targetModule,
          eventType: route.eventType,
          summary: route.summary,
          payload: { amount: 45000, currency: 'INR', origin: 'GovernanceMatrix' },
        }),
      });
      const body = await resp.json().catch(() => ({}));
      setBusProbe({
        tenantId: targetTenant,
        routeLabel: route.label,
        httpStatus: resp.status,
        statusText:
          resp.status === 201 || resp.status === 200
            ? `Delivered via CrossModuleEventBus (${body?.deliveries?.length ?? 1} subscriber${body?.syncAction ? ` · sync:${body.syncAction}` : ''})`
            : `${body?.code || 'HTTP_403_BLOCKED'} — ${body?.error || 'Blocked by 403 access gate'}`,
        correlationId: body?.event?.correlationId,
      });
      void loadBusMetrics(targetTenant);
    } catch (err: any) {
      setBusProbe({
        tenantId: targetTenant,
        routeLabel: route.label,
        httpStatus: 0,
        statusText: err?.message || 'Event bus probe failed',
      });
    }
  };

  const handleReplayDeadLetter = async (eventId: string) => {
    const targetTenant = selectedProbeTenant || allClients[0]?.tenantId || 'default-workspace';
    setReplayingEventId(eventId);
    setNotice(null);
    try {
      const resp = await authorizedFetch(
        `/api/services/platform/event-bus/replay/${encodeURIComponent(eventId)}`,
        {
          method: 'POST',
          headers: { 'X-Tenant-ID': targetTenant },
        }
      );
      const body = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setNotice({
          tone: 'warn',
          text: `Replay blocked (HTTP ${resp.status} ${body?.code || 'ERROR'}): ${body?.error || 'Unable to replay event.'}`,
        });
      } else {
        setNotice({
          tone: 'ok',
          text: `Replayed ${body?.event?.eventType} (${body?.event?.correlationId}) cleanly across split boundary.`,
        });
      }
      await loadBusMetrics(targetTenant);
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Replay request failed.' });
    } finally {
      setReplayingEventId(null);
    }
  };

  return (
    <div
      data-testid="governance-matrix-32"
      className="space-y-4 text-neutral-900 dark:text-neutral-100"
    >
      {/* Matrix Header & Live KPI Bar */}
      <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-base font-semibold tracking-tight text-neutral-900 dark:text-white">
              32-Module Cross-Tenant Governance Matrix
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Visualizes all 32 blueprint modules across {summaryStats.agencyCount} agencies and{' '}
              {summaryStats.clientCount} client workspaces. Disabled cells enforce HTTP 403 across
              REST endpoints and the Cross-Module Event Bus.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadMatrix()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Matrix
          </button>
        </div>

        {/* Inline Unboxed Metrics Summary */}
        <div className="pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
          <span className="font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
            <strong>{summaryStats.totalBlueprintModules}</strong> Blueprint Modules
          </span>
          <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            <strong>{summaryStats.totalEnabledCells}</strong>/{summaryStats.totalClientCells} Client
            Seats Active
          </span>
          <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
            <strong>{summaryStats.totalClientDisabled}</strong> Client 403 Overrides
          </span>
          <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-red-700 dark:text-red-400">
            <strong>{summaryStats.totalCeilingBlocked}</strong> Agency Ceiling 403 Locks
          </span>
        </div>
      </div>

      {/* Status Notice */}
      {notice && (
        <div
          role="status"
          className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
            notice.tone === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
              : notice.tone === 'warn'
                ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                : 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Dedicated CRM Microservice (#02) Per-Client Isolation Toggle Bar */}
      {agencies.length > 0 && (
        <div
          data-testid="governance-matrix-crm-client-controls"
          className="p-3.5 rounded-lg border border-neutral-200 dark:border-sky-300/20 bg-white dark:bg-neutral-950 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-neutral-950 dark:text-white">
                CRM Microservice (#02) — Per-Client Isolation Toggles
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Enable or disable CRM per client workspace without affecting Sales (#03) or
                Marketing (#18/#20). Disabled clients automatically receive HTTP 403 on{' '}
                <span className="font-mono">/api/services/crm/*</span> and{' '}
                <span className="font-mono">/api/crm/*</span>.
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {agencies.flatMap((agency) =>
              agency.clients.map((client) => {
                const crmState = client.effective.modules['crm'];
                const salesOn = Boolean(client.effective.modules['sales']?.effectiveEnabled);
                const mktOn = Boolean(
                  client.effective.modules['communication-hub']?.effectiveEnabled ||
                    client.effective.modules['landing-cms']?.effectiveEnabled
                );
                const agencyAllowsCrm = Boolean(crmState?.agencyAllowed);
                const crmEnabled = Boolean(crmState?.effectiveEnabled);
                const cellKey = `client:${client.id}:crm`;

                return (
                  <div
                    key={`crm-quick-${client.id}`}
                    className="p-2.5 rounded-lg border border-neutral-200 dark:border-sky-300/15 bg-neutral-50/60 dark:bg-slate-900/40 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-neutral-900 dark:text-white truncate">
                        {client.name}
                      </div>
                      <div className="text-[10px] font-mono text-neutral-500 truncate">
                        {agency.name} · Sales:{salesOn ? 'On' : '403'} · Mkt:{mktOn ? 'On' : '403'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={mutatingKey === cellKey}
                        data-testid={`governance-crm-client-toggle-${client.id}`}
                        onClick={() => void handleToggleClientCell(agency, client, 'crm')}
                        className={`px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap transition-colors ${
                          !agencyAllowsCrm
                            ? 'border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 text-neutral-500 cursor-not-allowed'
                            : crmEnabled
                              ? 'border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 cursor-pointer'
                              : 'border-red-300 dark:border-red-800/70 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300 cursor-pointer'
                        }`}
                      >
                        {!agencyAllowsCrm
                          ? 'Ceiling 403'
                          : crmEnabled
                            ? 'CRM On'
                            : 'CRM Off (403)'}
                      </button>
                      <button
                        type="button"
                        data-testid={`governance-crm-client-probe-${client.id}`}
                        onClick={() =>
                          void handleProbe403Gate(client.tenantId, client.name, 'crm', 'overview')
                        }
                        title={`Probe GET /api/services/crm/overview for ${client.name}`}
                        className="px-2 py-1 rounded border border-neutral-200 dark:border-sky-300/20 text-[10px] font-mono text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white whitespace-nowrap cursor-pointer"
                      >
                        Test {crmEnabled ? '200' : '403'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Live 403 Access-Gate & Event Bus Verification Strip */}
      <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5 whitespace-nowrap">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Live 403 Event Bus Gate Test:
          </span>
          <select
            aria-label="Select tenant workspace for event bus gate test"
            value={selectedProbeTenant}
            onChange={(e) => setSelectedProbeTenant(e.target.value)}
            className="px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs"
          >
            {allClients.map((c) => (
              <option key={c.id} value={c.tenantId}>
                {c.name} ({c.agencyName})
              </option>
            ))}
          </select>
          <select
            aria-label="Select split ownership event handoff"
            value={selectedBusRouteIdx}
            onChange={(e) => setSelectedBusRouteIdx(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-mono"
          >
            {QUICK_EVENT_BUS_PROBES.map((p, idx) => (
              <option key={p.eventType} value={idx}>
                {p.label} ({p.eventType})
              </option>
            ))}
          </select>
          <button
            type="button"
            data-testid="governance-matrix-bus-probe-btn"
            onClick={() => void handleProbeEventBus()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            style={{ backgroundColor: accentColor }}
          >
            <Send className="w-3 h-3" />
            Dispatch Handoff
          </button>
          <button
            type="button"
            data-testid="governance-matrix-event-monitor-toggle"
            onClick={() => setShowEventMonitor((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                busStreamState === 'connected'
                  ? 'bg-emerald-600 dark:bg-emerald-400'
                  : 'bg-amber-500'
              }`}
            />
            {showEventMonitor ? 'Hide Sync Stream' : 'Reactive Sync Stream'}
            {busMetrics ? (
              <span className="font-mono tabular-nums text-neutral-500">
                ({busMetrics.deliveredCount}/{busMetrics.deadLetterCount} DLQ)
              </span>
            ) : null}
          </button>
        </div>

        {/* Search & Domain Filter */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter 32 modules..."
              className="pl-8 pr-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs w-44"
            />
          </div>
          <select
            aria-label="Filter by blueprint domain"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value as 'all' | ModuleDomainCategory)}
            className="px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs"
          >
            <option value="all">All 5 Blueprint Domains (32)</option>
            {BLUEPRINT_DOMAINS.map((dom) => (
              <option key={dom} value={dom}>
                {MODULE_DOMAIN_META[dom].shortLabel}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Live Probe Output Banners */}
      {(gateProbe || busProbe) && (
        <div className="space-y-2">
          {gateProbe && (
            <div
              data-testid="governance-matrix-403-probe-result"
              className={`px-3.5 py-2 rounded-lg border text-xs font-mono flex items-center justify-between gap-2 ${
                gateProbe.httpStatus === 200
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300'
              }`}
            >
              <span className="flex items-center gap-2">
                {gateProbe.httpStatus === 200 ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  GET /api/services/{gateProbe.moduleId}/status [X-Tenant-ID: {gateProbe.tenantId}]
                  {' -> '}HTTP {gateProbe.httpStatus} {gateProbe.code} · {gateProbe.detail}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setGateProbe(null)}
                className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {busProbe && (
            <div
              data-testid="governance-matrix-bus-probe-result"
              className={`px-3.5 py-2 rounded-lg border text-xs font-mono flex items-center justify-between gap-2 ${
                busProbe.httpStatus === 201 || busProbe.httpStatus === 200
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300'
              }`}
            >
              <span>
                EVENT BUS [{busProbe.routeLabel}] ({busProbe.tenantId}) {'->'} HTTP{' '}
                {busProbe.httpStatus} · {busProbe.statusText}
                {busProbe.correlationId ? ` · ${busProbe.correlationId}` : ''}
              </span>
              <button
                type="button"
                onClick={() => setBusProbe(null)}
                className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Reactive Event Bus & Data Synchronization Monitor */}
      {showEventMonitor && (
        <div
          data-testid="governance-matrix-event-monitor"
          className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-neutral-100 dark:border-neutral-800/80 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-neutral-900 dark:text-white">
                Reactive Cross-Module Event Bus
              </span>
              <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                {busMetrics?.ownershipBoundariesCount ?? 12} Split Boundaries ·{' '}
                {busMetrics?.configuredSplitRoutes ?? 13} Routes
              </span>
              <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {busMetrics?.deliveredCount ?? 0} Delivered
              </span>
              <span className="font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
                {busMetrics?.syncedRecordsCreated ?? 0} Synced / {busMetrics?.syncedRecordsUpdated ?? 0}{' '}
                Reconciled
              </span>
              <span className="font-mono tabular-nums text-red-700 dark:text-red-400">
                {busMetrics?.blocked403Count ?? 0} Blocked 403 · {busMetrics?.deadLetterCount ?? 0} DLQ
              </span>
            </div>
            <span className="font-mono text-[11px] text-neutral-500">
              SSE: {busStreamState} · Seq #{busMetrics?.streamSequence ?? 0}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
            {/* Live Stream Packets */}
            <div className="space-y-1.5">
              <div className="font-medium text-neutral-700 dark:text-neutral-300">
                Live Reactive Stream ({livePackets.length} session packets)
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/80 border border-neutral-200 dark:border-neutral-800 rounded-md">
                {livePackets.length === 0 && (busMetrics?.recentEvents || []).length === 0 ? (
                  <div className="p-3 text-neutral-500">
                    Dispatch a handoff or transition a record to observe real-time event delivery.
                  </div>
                ) : livePackets.length > 0 ? (
                  livePackets.slice(0, 10).map((pkt) => (
                    <div
                      key={`${pkt.sequence}-${pkt.event.id}`}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] text-neutral-900 dark:text-neutral-100 truncate">
                          {pkt.kind} · {pkt.event.sourceModule} &rarr; {pkt.event.targetModule} (
                          {pkt.event.eventType})
                        </div>
                        <div className="text-[11px] text-neutral-500 truncate">
                          {pkt.event.summary}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-neutral-500 shrink-0 tabular-nums">
                        {pkt.event.correlationId}
                      </span>
                    </div>
                  ))
                ) : (
                  (busMetrics?.recentEvents || []).slice(0, 8).map((ev) => (
                    <div
                      key={ev.id}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] text-neutral-900 dark:text-neutral-100 truncate">
                          {ev.sourceModule} &rarr; {ev.targetModule} · {ev.eventType}
                        </div>
                        <div className="text-[11px] text-neutral-500 truncate">{ev.summary}</div>
                      </div>
                      <span
                        className={`font-mono text-[10px] shrink-0 ${
                          ev.status === 'delivered'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {ev.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Dead-Letter & Blocked Events Queue with Replay */}
            <div className="space-y-1.5">
              <div className="font-medium text-neutral-700 dark:text-neutral-300">
                Dead-Letter & 403-Blocked Replay Queue ({busMetrics?.deadLetters?.length ?? 0})
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/80 border border-neutral-200 dark:border-neutral-800 rounded-md">
                {!busMetrics?.deadLetters || busMetrics.deadLetters.length === 0 ? (
                  <div className="p-3 text-neutral-500">
                    No blocked or dead-lettered events pending replay for this tenant.
                  </div>
                ) : (
                  busMetrics.deadLetters.map((dl) => (
                    <div
                      key={dl.id}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] text-neutral-900 dark:text-neutral-100 truncate">
                          {dl.sourceModule} &rarr; {dl.targetModule} · {dl.eventType}
                        </div>
                        <div className="text-[11px] text-neutral-500 truncate">
                          {dl.summary} · {dl.status}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={replayingEventId === dl.id}
                        onClick={() => void handleReplayDeadLetter(dl.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {replayingEventId === dl.id ? 'Replaying...' : 'Replay'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cross-Tenant 32-Module Matrix Table */}
      <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
        <div className="overflow-x-auto max-h-[620px]">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-20 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
              <tr>
                <th className="sticky left-0 z-30 bg-neutral-50 dark:bg-neutral-900 py-2.5 px-3.5 min-w-[240px] border-r border-neutral-200 dark:border-neutral-800 font-semibold text-neutral-800 dark:text-neutral-200">
                  Blueprint Module (#01–#32)
                </th>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`py-2.5 px-3 min-w-[138px] border-r border-neutral-200/70 dark:border-neutral-800/70 align-top ${
                      col.kind === 'agency'
                        ? 'bg-neutral-100/80 dark:bg-neutral-900'
                        : 'bg-neutral-50/60 dark:bg-neutral-950'
                    }`}
                  >
                    <div className="font-semibold text-neutral-900 dark:text-white truncate max-w-[140px]">
                      {col.label}
                    </div>
                    <div className="text-[10px] font-mono text-neutral-500 truncate max-w-[140px] mt-0.5">
                      {col.kind === 'agency' ? 'AGENCY CEILING' : col.subLabel}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {BLUEPRINT_DOMAINS.map((domainKey) => {
                const domainModules = filteredModules.filter((m) => m.category === domainKey);
                if (domainModules.length === 0) return null;
                const domainMeta = MODULE_DOMAIN_META[domainKey];

                return (
                  <React.Fragment key={domainKey}>
                    {/* Domain Section Row with Inline Per-Column Bulk Enable/Disable */}
                    <tr className="bg-neutral-100/70 dark:bg-neutral-900/80">
                      <td className="sticky left-0 z-10 bg-neutral-100/95 dark:bg-neutral-900 py-2 px-3.5 border-r border-neutral-200 dark:border-neutral-800 font-semibold text-[11px] text-neutral-800 dark:text-neutral-200">
                        {domainMeta.label}{' '}
                        <span className="font-mono font-normal text-neutral-500">
                          ({domainModules.length})
                        </span>
                      </td>
                      {columns.map((col) => {
                        const bulkKey = `bulk:${col.key}:${domainKey}`;
                        return (
                          <td
                            key={`${domainKey}:${col.key}`}
                            className="py-1.5 px-2.5 border-r border-neutral-200/70 dark:border-neutral-800/70"
                          >
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={mutatingKey === bulkKey}
                                onClick={() => void handleBulkDomainToggle(col, domainKey, true)}
                                className="px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-neutral-950 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 whitespace-nowrap cursor-pointer"
                              >
                                All On
                              </button>
                              <button
                                type="button"
                                disabled={mutatingKey === bulkKey}
                                onClick={() => void handleBulkDomainToggle(col, domainKey, false)}
                                className="px-1.5 py-0.5 rounded border border-red-200 dark:border-red-900/60 bg-white dark:bg-neutral-950 text-[10px] font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap cursor-pointer"
                              >
                                All Off
                              </button>
                            </div>
                          </td>
                        );
                      })}
                    </tr>

                    {/* Individual Blueprint Module Rows */}
                    {domainModules.map((mod) => (
                      <tr
                        key={mod.id}
                        data-testid={`matrix-row-${mod.id}`}
                        className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/35"
                      >
                        <td className="sticky left-0 z-10 bg-white dark:bg-neutral-950 py-2 px-3.5 border-r border-neutral-200 dark:border-neutral-800">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] text-neutral-500 tabular-nums shrink-0">
                              #{mod.blueprintNumber}
                            </span>
                            <span className="font-medium text-neutral-900 dark:text-white truncate">
                              {mod.shortName}
                            </span>
                          </div>
                          <div className="font-mono text-[10px] text-neutral-500 truncate mt-0.5">
                            {mod.serviceBasePath}
                          </div>
                        </td>

                        {columns.map((col) => {
                          if (col.kind === 'agency') {
                            const modState = col.agency.policy.modules[mod.id];
                            const isEnabled = Boolean(modState?.enabled);
                            const cellKey = `agency:${col.agency.id}:${mod.id}`;
                            const isMutating = mutatingKey === cellKey;
                            return (
                              <td
                                key={cellKey}
                                className="py-2 px-2.5 border-r border-neutral-200/70 dark:border-neutral-800/70 bg-neutral-50/40 dark:bg-neutral-900/20"
                              >
                                <button
                                  type="button"
                                  disabled={isMutating}
                                  data-testid={`matrix-cell-agency-${col.agency.id}-${mod.id}`}
                                  onClick={() => void handleToggleAgencyCell(col.agency, mod.id)}
                                  className={`w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                                    isEnabled
                                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400'
                                      : 'border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 text-red-700 dark:text-red-400'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-1">
                                    {isEnabled ? (
                                      <Check className="w-3 h-3 shrink-0" />
                                    ) : (
                                      <Lock className="w-3 h-3 shrink-0" />
                                    )}
                                    {isEnabled ? 'Allowed' : '403 Lock'}
                                  </span>
                                </button>
                              </td>
                            );
                          }

                          const effMod = col.client.effective.modules[mod.id];
                          const agencyAllowed = Boolean(effMod?.agencyAllowed);
                          const effectiveEnabled = Boolean(effMod?.effectiveEnabled);
                          const cellKey = `client:${col.client.id}:${mod.id}`;
                          const isMutating = mutatingKey === cellKey;

                          return (
                            <td
                              key={cellKey}
                              className="py-2 px-2.5 border-r border-neutral-200/70 dark:border-neutral-800/70"
                            >
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isMutating}
                                  data-testid={`matrix-cell-client-${col.client.id}-${mod.id}`}
                                  onClick={() =>
                                    void handleToggleClientCell(col.agency, col.client, mod.id)
                                  }
                                  title={
                                    !agencyAllowed
                                      ? `Locked off by ${col.agency.name} agency ceiling`
                                      : effectiveEnabled
                                        ? `Click to disable ${mod.shortName} (enforces 403) for ${col.client.name}`
                                        : `Click to re-enable ${mod.shortName} for ${col.client.name}`
                                  }
                                  className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap transition-colors ${
                                    !agencyAllowed
                                      ? 'border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 text-neutral-500 cursor-not-allowed'
                                      : effectiveEnabled
                                        ? 'border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-neutral-950 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 cursor-pointer'
                                        : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300 hover:bg-amber-100/60 cursor-pointer'
                                  }`}
                                >
                                  {!agencyAllowed ? (
                                    <>
                                      <Lock className="w-3 h-3 shrink-0" />
                                      Ceiling 403
                                    </>
                                  ) : effectiveEnabled ? (
                                    <>
                                      <Check className="w-3 h-3 shrink-0" />
                                      On
                                    </>
                                  ) : (
                                    <>
                                      <ShieldAlert className="w-3 h-3 shrink-0" />
                                      Off (403)
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleProbe403Gate(
                                      col.client.tenantId,
                                      col.client.name,
                                      mod.id
                                    )
                                  }
                                  title={`Live HTTP 200/403 probe for ${col.client.name} -> ${mod.serviceBasePath}/status`}
                                  className="px-1.5 py-1 rounded border border-neutral-200 dark:border-neutral-800 text-[10px] font-mono text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer shrink-0"
                                >
                                  {effectiveEnabled ? '200' : '403'}
                                </button>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
