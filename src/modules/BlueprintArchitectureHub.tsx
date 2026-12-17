import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  GitBranch,
  Layers,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  Target,
  Users,
  XCircle,
} from 'lucide-react';
import { authorizedFetch } from '../utils/apiClient';
import { ModuleLifecycleConsole } from '../platform/ModuleLifecycleConsole';
import {
  BLUEPRINT_32_MODULES,
  EffectiveEntitlementsSnapshot,
  MODULE_DOMAIN_META,
  MODULE_DOMAIN_ORDER,
  MODULE_MANIFEST_BY_ID,
  ModuleOwnershipBoundary,
  ModuleServiceId,
} from './moduleRegistry';
import {
  ApprovalGatePolicy,
  BLUEPRINT_MODULE_SPECS,
  DefinitionOfDonePillar,
  DeliveryStageSpec,
  EnterpriseKpiSpec,
  EnterpriseRoleSpec,
  ReferenceArchitectureLayer,
  SecurityPrivacyPillar,
} from './blueprintFeatureCatalog';

type DeliveryStageStatus = 'not_started' | 'in_progress' | 'completed';

interface LiveApprovalGate {
  id: string;
  moduleId: ModuleServiceId;
  gateType: string;
  title: string;
  detail: string;
  requestedBy: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerUid?: string;
}

interface CanonicalEventRow {
  id: string;
  correlationId: string;
  eventType: string;
  sourceModule: ModuleServiceId;
  targetModule: ModuleServiceId;
  summary: string;
  status: string;
  createdAt: string;
}

interface BlueprintArchitectureSummaryResponse {
  ok: boolean;
  tenantId: string;
  state: {
    dodCompleted: Record<string, boolean>;
    stageStatuses: Record<string, DeliveryStageStatus>;
    moduleFeatureAdoption: Record<string, Record<string, boolean>>;
    updatedAt: string;
  };
  architectureLayers: ReferenceArchitectureLayer[];
  securityPillars: SecurityPrivacyPillar[];
  roleModel: EnterpriseRoleSpec[];
  approvalPolicies: ApprovalGatePolicy[];
  deliveryStages: DeliveryStageSpec[];
  dodPillars: DefinitionOfDonePillar[];
  kpiCatalogue: EnterpriseKpiSpec[];
  ownershipBoundaries: ModuleOwnershipBoundary[];
  canonicalEvents: Array<{
    eventType: string;
    domain: string;
    sourceModule: ModuleServiceId;
    targetModule: ModuleServiceId;
    description: string;
  }>;
  liveApprovals: LiveApprovalGate[];
  recentEvents: CanonicalEventRow[];
  metrics: {
    totalModules: number;
    totalCoreFeatures: number;
    totalAdvancedFeatures: number;
    ownershipSplitCount: number;
    pendingApprovals: number;
    dodReadinessPct: number;
    completedDodCount: number;
    totalDodCount: number;
    completedStages: number;
    totalStages: number;
    deliveredEvents: number;
  };
}

export interface BlueprintArchitectureHubProps {
  effective: EffectiveEntitlementsSnapshot | null;
  onNavigateModule?: (moduleId: ModuleServiceId) => void;
}

interface ReadinessAuditResponse {
  ok: boolean;
  auditedAt: string;
  tenantId: string;
  summary: {
    totalModules: number;
    blueprintModules: number;
    addonModules: number;
    productionReadyModules: number;
    entitlementGatedModules: number;
    ownershipSplitsEnforced: number;
    crossModuleRoutesConfigured: number;
    crossModuleRoutesActive: number;
    registeredBusSubscribers: number;
    deliveredEvents: number;
    blocked403Events: number;
    deadLetterCount: number;
  };
  modules: Array<{
    id: ModuleServiceId;
    blueprintNumber: number | null;
    name: string;
    domain: string;
    isBlueprintCore: boolean;
    enabled: boolean;
    enabledSubmodules: number;
    totalSubmodules: number;
    persistedRecordCount: number;
    outboundRouteCount: number;
    inboundRouteCount: number;
    status: 'production_ready' | 'ready_empty' | 'entitlement_gated';
  }>;
  routes: Array<{
    boundaryId: string;
    pairLabel: string;
    sourceModule: ModuleServiceId;
    targetModule: ModuleServiceId;
    canonicalEventType: string;
    active: boolean;
    gateStatus: 'open' | 'blocked_403_entitlement';
  }>;
}

type HubSection =
  | 'inventory'
  | 'architecture'
  | 'microservices_registry'
  | 'approvals'
  | 'security_roles'
  | 'delivery_dod'
  | 'kpis_events'
  | 'readiness_audit';

const PANEL_CLS =
  'rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#0b204d]/75 backdrop-blur-md shadow-sm';

export const BlueprintArchitectureHub: React.FC<BlueprintArchitectureHubProps> = ({
  effective,
  onNavigateModule,
}) => {
  const [summary, setSummary] = useState<BlueprintArchitectureSummaryResponse | null>(null);
  const [readinessAudit, setReadinessAudit] = useState<ReadinessAuditResponse | null>(null);
  const [auditFilter, setAuditFilter] = useState<'all' | 'ready' | 'gated'>('all');
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<HubSection>('inventory');
  const [kpiDomainFilter, setKpiDomainFilter] = useState<string>('ALL');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const [resp, auditResp] = await Promise.all([
        authorizedFetch('/api/services/platform/blueprint-architecture'),
        authorizedFetch('/api/services/platform/readiness-audit'),
      ]);
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || `HTTP ${resp.status}`);
      }
      setSummary(data as BlueprintArchitectureSummaryResponse);
      if (auditResp.ok) {
        const auditData = await auditResp.json();
        setReadinessAudit(auditData as ReadinessAuditResponse);
      }
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Unable to load Blueprint Architecture summary.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, effective?.tenantId, effective?.enabledModuleCount]);

  const handleToggleDod = async (itemId: string, nextCompleted: boolean) => {
    try {
      const resp = await authorizedFetch('/api/services/platform/blueprint-architecture/dod', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, completed: nextCompleted }),
      });
      const data = await resp.json();
      if (resp.ok && data?.summary) {
        setSummary({ ok: true, ...data.summary });
      }
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Unable to update Definition of Done item.' });
    }
  };

  const handleStageChange = async (stageId: string, status: DeliveryStageStatus) => {
    try {
      const resp = await authorizedFetch('/api/services/platform/blueprint-architecture/delivery-stage', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stageId, status }),
      });
      const data = await resp.json();
      if (resp.ok && data?.summary) {
        setSummary({ ok: true, ...data.summary });
        setNotice({ tone: 'ok', text: `Delivery stage updated to ${status.replace(/_/g, ' ')}.` });
      }
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Unable to update delivery stage.' });
    }
  };

  const handleResolveApproval = async (gate: LiveApprovalGate, decision: 'approved' | 'rejected') => {
    try {
      const resp = await authorizedFetch(
        `/api/services/platform/approvals/${encodeURIComponent(gate.id)}/resolve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision,
            resolutionNote: `${decision === 'approved' ? 'Approved' : 'Rejected'} via Enterprise Blueprint Governance Console`,
          }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        setNotice({ tone: 'err', text: data?.error || `HTTP ${resp.status} resolving gate.` });
        return;
      }
      setNotice({ tone: 'ok', text: `Approval gate "${gate.title}" ${decision}.` });
      await loadSummary();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Failed to resolve approval gate.' });
    }
  };

  const handleDispatchCanonicalEvent = async (tpl: {
    eventType: string;
    sourceModule: ModuleServiceId;
    targetModule: ModuleServiceId;
    description: string;
  }) => {
    setNotice(null);
    try {
      const resp = await authorizedFetch('/api/services/platform/event-bus/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceModule: tpl.sourceModule,
          targetModule: tpl.targetModule,
          eventType: tpl.eventType,
          summary: `${tpl.eventType} dispatched via Section 8 Canonical Event Catalogue`,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setNotice({
          tone: 'warn',
          text: `HTTP ${resp.status} (${data?.code || 'BLOCKED'}): ${data?.error || 'Target module disabled.'}`,
        });
        await loadSummary();
        return;
      }
      setNotice({
        tone: 'ok',
        text: `Delivered ${tpl.eventType} (${data?.event?.correlationId || 'ok'}) -> ${MODULE_MANIFEST_BY_ID[tpl.targetModule]?.shortName}.`,
      });
      await loadSummary();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Event dispatch failed.' });
    }
  };

  const kpiDomains = useMemo(() => {
    const domains = new Set<string>();
    (summary?.kpiCatalogue || []).forEach((k) => domains.add(k.domain));
    return ['ALL', ...Array.from(domains)];
  }, [summary?.kpiCatalogue]);

  const filteredKpis = useMemo(() => {
    const all = summary?.kpiCatalogue || [];
    if (kpiDomainFilter === 'ALL') return all;
    return all.filter((k) => k.domain === kpiDomainFilter);
  }, [summary?.kpiCatalogue, kpiDomainFilter]);

  const blueprintDomains = MODULE_DOMAIN_ORDER.filter((d) => d !== 'specialized_addons');

  return (
    <div data-testid="blueprint-architecture-hub" className="space-y-4 text-slate-900 dark:text-sky-50">
      {/* Top Executive Header */}
      <div className={`${PANEL_CLS} p-5 space-y-3`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-3xl">
            <div className="sz-kicker">
              SECTION 1–8 · INTEGRATED BUSINESS PLATFORM BLUEPRINT
            </div>
            <h2 className="text-xl sm:text-2xl font-bold font-serif-luxury tracking-tight text-slate-950 dark:text-white">
              Enterprise Blueprint Architecture, Governance &amp; KPI Command Center
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-100/75">
              Single source of truth spanning 15 independent domain microservices, all 32 Blueprint modules + 7 add-ons (39/39 = 100% coverage), dedicated Landing Page, Ecommerce Storefront &amp; Booking engines, 12 ownership boundaries, and per-module deep customization.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="sz-btn-corenge inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Blueprint Telemetry
          </button>
        </div>

        {/* 5 Signature KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-2">
          <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/50 dark:bg-[#071636]/75">
            <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-sky-200/70">Blueprint Modules</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[#FF6B1A] dark:text-[#FF8542]">
              {summary?.metrics.totalModules ?? 32}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-sky-100/70">5 Functional Domains</div>
          </div>
          <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/50 dark:bg-[#071636]/75">
            <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-sky-200/70">Specified Features</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
              {(summary?.metrics.totalCoreFeatures ?? 0) + (summary?.metrics.totalAdvancedFeatures ?? 0)}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-sky-100/70">
              {summary?.metrics.totalCoreFeatures ?? 0} Core · {summary?.metrics.totalAdvancedFeatures ?? 0} Advanced
            </div>
          </div>
          <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/50 dark:bg-[#071636]/75">
            <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-sky-200/70">DoD Readiness</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-teal-600 dark:text-teal-300">
              {summary?.metrics.dodReadinessPct ?? 0}%
            </div>
            <div className="mt-1.5 sz-bar-track h-2">
              <div
                className="sz-bar-teal h-full"
                style={{ width: `${summary?.metrics.dodReadinessPct ?? 0}%` }}
              />
            </div>
          </div>
          <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/50 dark:bg-[#071636]/75">
            <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-sky-200/70">Delivery Sequence</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
              {summary?.metrics.completedStages ?? 0}/{summary?.metrics.totalStages ?? 6}
            </div>
            <div className="mt-1.5 sz-bar-track h-2">
              <div
                className="sz-bar-corenge h-full"
                style={{
                  width: `${Math.round(
                    ((summary?.metrics.completedStages ?? 0) / Math.max(1, summary?.metrics.totalStages ?? 6)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
          <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/50 dark:bg-[#071636]/75">
            <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-sky-200/70">Pending Gates</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[#FF6B1A] dark:text-[#FF8542]">
              {summary?.metrics.pendingApprovals ?? 0}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-sky-100/70">
              {summary?.metrics.ownershipSplitCount ?? 12} Ownership Splits Enforced
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            notice.tone === 'ok'
              ? 'border-teal-300/60 dark:border-teal-400/30 bg-teal-50/80 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
              : notice.tone === 'warn'
                ? 'border-amber-300/60 dark:border-amber-400/30 bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                : 'border-red-300/60 dark:border-red-400/30 bg-red-50/80 dark:bg-red-950/40 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'inventory', label: '32-Module Inventory & Splits', icon: Layers },
            { id: 'architecture', label: '5-Layer Reference Architecture', icon: GitBranch },
            { id: 'microservices_registry', label: '15 Microservices & Lifecycle', icon: Layers },
            { id: 'approvals', label: `Approval Gates (${summary?.metrics.pendingApprovals ?? 0})`, icon: ShieldCheck },
            { id: 'security_roles', label: '7-Role Model & Security', icon: Users },
            { id: 'delivery_dod', label: '6-Stage Delivery & 10-Pillar DoD', icon: CheckCircle2 },
            { id: 'kpis_events', label: 'KPI & Canonical Event Catalogue', icon: Target },
            {
              id: 'readiness_audit',
              label: `Live Readiness Audit (${readinessAudit?.summary.productionReadyModules ?? 0}/${readinessAudit?.summary.totalModules ?? 39})`,
              icon: Activity,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                active
                  ? 'sz-btn-corenge'
                  : 'border border-blue-200/70 dark:border-sky-300/20 bg-white/80 dark:bg-[#0b204d]/70 text-slate-700 dark:text-sky-100 hover:bg-blue-50 dark:hover:bg-[#12316f]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SECTION 1 & 7: 32-MODULE INVENTORY & 12 OWNERSHIP SPLITS */}
      {activeSection === 'inventory' && (
        <div className="space-y-4">
          {blueprintDomains.map((domainId) => {
            const domainMeta = MODULE_DOMAIN_META[domainId];
            const domainModules = BLUEPRINT_32_MODULES.filter((m) => m.category === domainId);
            return (
              <div key={domainId} className={`${PANEL_CLS} p-4 space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100/80 dark:border-sky-300/15 pb-2">
                  <div>
                    <div className="sz-kicker">{domainMeta.label}</div>
                    <p className="text-xs text-slate-600 dark:text-sky-100/70">{domainMeta.description}</p>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#FF6B1A] dark:text-[#FF8542]">
                    {domainModules.length} Modules
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {domainModules.map((mod) => {
                    const spec = BLUEPRINT_MODULE_SPECS[mod.id];
                    const modEnt = effective?.modules?.[mod.id];
                    const isEnabled = !effective || Boolean(modEnt?.effectiveEnabled);
                    return (
                      <div
                        key={mod.id}
                        className="p-3.5 rounded-xl border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 flex flex-col justify-between gap-2.5"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-[#FF6B1A] dark:text-[#FF8542]">
                              #{mod.blueprintNumber} · {mod.id}
                            </span>
                            <span
                              className={`text-[11px] font-semibold ${
                                isEnabled ? 'text-teal-600 dark:text-teal-300' : 'text-red-600 dark:text-red-400'
                              }`}
                            >
                              {isEnabled ? 'Entitled' : '403 Gated'}
                            </span>
                          </div>
                          <div className="font-semibold text-sm text-slate-950 dark:text-white">{mod.name}</div>
                          <p className="text-[11px] text-slate-600 dark:text-sky-100/75 line-clamp-2">
                            {spec?.functionalOutcome || mod.description}
                          </p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-blue-100/80 dark:border-sky-300/10 text-[11px]">
                          <span className="font-mono text-slate-500 dark:text-sky-200/70">
                            {spec ? `${spec.coreFeatures.length} Core · ${spec.advancedFeatures.length} Adv` : `${mod.submodules.length} Submodules`}
                          </span>
                          {onNavigateModule && isEnabled && (
                            <button
                              type="button"
                              onClick={() => onNavigateModule(mod.id)}
                              className="inline-flex items-center gap-1 font-semibold text-[#FF6B1A] dark:text-[#FF8542] hover:underline cursor-pointer"
                            >
                              Open Module
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Section 7 — 12 Enforced Ownership Splits */}
          <div className={`${PANEL_CLS} p-4 space-y-3`}>
            <div>
              <div className="sz-kicker">SECTION 7 · IMPORTANT MODULE OWNERSHIP DISTINCTIONS</div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                12 Enforced Single-Source-of-Truth Boundaries
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {(summary?.ownershipBoundaries || []).map((split) => (
                <div
                  key={split.id}
                  className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-950 dark:text-white">{split.pairLabel}</span>
                    <span className="font-mono text-[10px] text-teal-600 dark:text-teal-300">{split.handoffEvent}</span>
                  </div>
                  <div className="text-[11px] text-slate-700 dark:text-sky-100/80">
                    <strong>{MODULE_MANIFEST_BY_ID[split.leftModuleId]?.shortName}:</strong> {split.leftOwns}
                  </div>
                  <div className="text-[11px] text-slate-700 dark:text-sky-100/80">
                    <strong>{MODULE_MANIFEST_BY_ID[split.rightModuleId]?.shortName}:</strong> {split.rightOwns}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 8.2: 5-LAYER REFERENCE ARCHITECTURE */}
      {activeSection === 'architecture' && (
        <div className="space-y-3">
          {(summary?.architectureLayers || []).map((layer) => (
            <div key={layer.id} className={`${PANEL_CLS} p-4 space-y-2.5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-bold ${
                      layer.order % 2 === 1 ? 'sz-orb-corenge' : 'sz-orb-teal'
                    }`}
                  >
                    L{layer.order}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-950 dark:text-white">{layer.name}</h3>
                    <p className="text-xs text-slate-600 dark:text-sky-100/75">{layer.tagline}</p>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-[#FF6B1A] dark:text-[#FF8542]">
                  {layer.moduleIds.length} Services
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-slate-700 dark:text-sky-100/80">
                {layer.responsibilities.map((resp, idx) => (
                  <div
                    key={idx}
                    className="px-3 py-2 rounded-lg border border-blue-200/60 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75"
                  >
                    {resp}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {layer.moduleIds.map((mId) => {
                  const man = MODULE_MANIFEST_BY_ID[mId];
                  return (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => onNavigateModule?.(mId)}
                      className="px-2.5 py-1 rounded-md border border-blue-200/80 dark:border-sky-300/20 bg-white/80 dark:bg-[#0c2557]/80 text-[11px] font-mono text-slate-800 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                    >
                      #{man?.blueprintNumber} {man?.shortName || mId}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SECTION 8.6: CENTRALIZED APPROVAL GATES CONSOLE */}
      {activeSection === 'approvals' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className={`${PANEL_CLS} lg:col-span-7 divide-y divide-blue-100/80 dark:divide-sky-300/10`}>
            <div className="p-4">
              <div className="sz-kicker">LIVE MAKER-CHECKER QUEUE</div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                Cross-Module Approval Gates ({summary?.liveApprovals.length ?? 0})
              </h3>
            </div>
            {(summary?.liveApprovals || []).map((gate) => (
              <div key={gate.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-sky-200/70">
                    <span className="text-[#FF6B1A] dark:text-[#FF8542] font-bold">
                      {MODULE_MANIFEST_BY_ID[gate.moduleId]?.shortName || gate.moduleId}
                    </span>
                    <span>·</span>
                    <span>{gate.gateType.replace(/_/g, ' ')}</span>
                    <span>·</span>
                    <span className="capitalize font-semibold">{gate.status}</span>
                  </div>
                  <div className="font-semibold text-slate-950 dark:text-white">{gate.title}</div>
                  <div className="text-slate-600 dark:text-sky-100/75">{gate.detail}</div>
                </div>
                {gate.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleResolveApproval(gate, 'approved')}
                      className="sz-btn-corenge inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleResolveApproval(gate, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300/80 dark:border-red-500/40 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className={`${PANEL_CLS} lg:col-span-5 p-4 space-y-3`}>
            <div>
              <div className="sz-kicker">GOVERNED GATE POLICIES</div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                7 Mandatory Control Gates
              </h3>
            </div>
            <div className="space-y-2.5 text-xs">
              {(summary?.approvalPolicies || []).map((pol) => (
                <div
                  key={pol.id}
                  className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-1"
                >
                  <div className="font-semibold text-slate-950 dark:text-white">{pol.label}</div>
                  <div className="text-[11px] text-slate-600 dark:text-sky-100/75">{pol.triggerCondition}</div>
                  <div className="text-[11px] font-mono text-teal-600 dark:text-teal-300">
                    Required: {pol.requiredRoles.join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 8.4 & 8.5: 7-ROLE MODEL & SECURITY GOVERNANCE */}
      {activeSection === 'security_roles' && (
        <div className="space-y-4">
          <div className={`${PANEL_CLS} p-4 space-y-3`}>
            <div>
              <div className="sz-kicker">SECTION 8.5 · ENTERPRISE ROLE MODEL</div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                7 Scoped Human, Machine &amp; AI Agent Identities
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
              {(summary?.roleModel || []).map((role) => (
                <div
                  key={role.id}
                  className="p-3.5 rounded-xl border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-950 dark:text-white">{role.name}</span>
                    <span className="font-mono text-[10px] text-[#FF6B1A] dark:text-[#FF8542]">{role.scope}</span>
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-700 dark:text-sky-100/80 list-disc pl-4">
                    {role.permissions.map((perm, i) => (
                      <li key={i}>{perm}</li>
                    ))}
                  </ul>
                  <div className="pt-1.5 border-t border-blue-100/80 dark:border-sky-300/10 text-[11px] text-teal-700 dark:text-teal-300">
                    <strong>Approval Scope:</strong> {role.approvalAuthority.join('; ')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={`${PANEL_CLS} p-4 space-y-3`}>
            <div>
              <div className="sz-kicker">SECTION 8.4 · SECURITY &amp; PRIVACY GOVERNANCE</div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                7 Platform-Wide Security, Audit, Consent &amp; Retention Pillars
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {(summary?.securityPillars || []).map((pillar) => (
                <div
                  key={pillar.id}
                  className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-slate-950 dark:text-white">
                    <Lock className="w-3.5 h-3.5 text-[#FF6B1A] dark:text-[#FF8542]" />
                    <span>{pillar.name}</span>
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-600 dark:text-sky-100/75 list-disc pl-4">
                    {pillar.controls.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 8.7 & 8.8: 6-STAGE DELIVERY SEQUENCE & 10-PILLAR DOD */}
      {activeSection === 'delivery_dod' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${PANEL_CLS} p-4 space-y-3`}>
            <div>
              <div className="sz-kicker">SECTION 8.7 · 6-STAGE DELIVERY SEQUENCE</div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                Foundations Through Continuous Optimization (Persisted)
              </h3>
            </div>
            <div className="space-y-2.5 text-xs">
              {(summary?.deliveryStages || []).map((stage) => {
                const st = summary?.state.stageStatuses?.[stage.id] || 'not_started';
                return (
                  <div
                    key={stage.id}
                    className="p-3.5 rounded-xl border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-950 dark:text-white">{stage.name}</span>
                      <select
                        aria-label={`Status for ${stage.name}`}
                        value={st}
                        onChange={(e) => void handleStageChange(stage.id, e.target.value as DeliveryStageStatus)}
                        className="px-2 py-1 rounded-md border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#0b204d] text-[11px] font-mono"
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-sky-100/75">{stage.objective}</p>
                    <div className="text-[11px] text-teal-700 dark:text-teal-300">
                      <strong>Exit Criteria:</strong> {stage.exitCriteria}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className={`${PANEL_CLS} p-4 space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="sz-kicker">SECTION 8.8 · DEFINITION OF DONE</div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                  10-Pillar Production Readiness Checklist
                </h3>
              </div>
              <span className="font-mono text-sm font-bold text-teal-600 dark:text-teal-300">
                {summary?.metrics.completedDodCount ?? 0}/{summary?.metrics.totalDodCount ?? 20} ({summary?.metrics.dodReadinessPct ?? 0}%)
              </span>
            </div>
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1 text-xs">
              {(summary?.dodPillars || []).map((pillar) => (
                <div
                  key={pillar.id}
                  className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-2"
                >
                  <div className="font-bold text-[#FF6B1A] dark:text-[#FF8542]">{pillar.pillar}</div>
                  {pillar.items.map((item) => {
                    const checked = Boolean(summary?.state.dodCompleted?.[item.id]);
                    return (
                      <label key={item.id} className="flex items-start gap-2 cursor-pointer text-slate-700 dark:text-sky-100">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => void handleToggleDod(item.id, !checked)}
                          className="mt-0.5 accent-[#FF6B1A]"
                        />
                        <span className={checked ? 'line-through opacity-75' : ''}>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 8.3 & 8.9: ENTERPRISE KPI CATALOGUE & CANONICAL EVENT DISPATCHER */}
      {activeSection === 'kpis_events' && (
        <div className="space-y-4">
          <div className={`${PANEL_CLS} p-4 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="sz-kicker">SECTION 8.9 · CERTIFIED ENTERPRISE KPI CATALOGUE</div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                  Standardized Cross-Domain Metrics ({filteredKpis.length})
                </h3>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {kpiDomains.map((dom) => (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => setKpiDomainFilter(dom)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      kpiDomainFilter === dom
                        ? 'sz-btn-corenge'
                        : 'border border-blue-200/70 dark:border-sky-300/20 text-slate-600 dark:text-sky-100/75'
                    }`}
                  >
                    {dom}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
              {filteredKpis.map((kpi) => (
                <div
                  key={kpi.id}
                  className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-[#FF6B1A] dark:text-[#FF8542] font-bold">
                      {kpi.domain}
                    </span>
                    <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-300">
                      Target {kpi.target}
                    </span>
                  </div>
                  <div className="font-semibold text-slate-950 dark:text-white">{kpi.name}</div>
                  <div className="text-[11px] font-mono text-slate-600 dark:text-sky-100/70">{kpi.formula}</div>
                  <div className="pt-1 text-[11px] text-slate-500 dark:text-sky-200/70 flex items-center justify-between">
                    <span>Source: {MODULE_MANIFEST_BY_ID[kpi.sourceModule]?.shortName || kpi.sourceModule}</span>
                    {onNavigateModule && (
                      <button
                        type="button"
                        onClick={() => onNavigateModule(kpi.sourceModule)}
                        className="text-[#FF6B1A] dark:text-[#FF8542] font-semibold hover:underline cursor-pointer"
                      >
                        Inspect
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={`${PANEL_CLS} p-4 space-y-3`}>
            <div>
              <div className="sz-kicker">SECTION 8.3 · CANONICAL EVENT CATALOGUE</div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                Live Cross-Module Event Dispatcher ({summary?.canonicalEvents.length ?? 0} Canonical Contracts)
              </h3>
            </div>
            <div className="divide-y divide-blue-100/80 dark:divide-sky-300/10 text-xs">
              {(summary?.canonicalEvents || []).map((ev) => (
                <div key={ev.eventType} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 font-mono font-semibold text-slate-950 dark:text-white flex-wrap">
                      <Activity className="w-3.5 h-3.5 text-[#FF6B1A] dark:text-[#FF8542]" />
                      <span>{ev.eventType}</span>
                      <span className="text-[11px] text-teal-600 dark:text-teal-300">
                        ({MODULE_MANIFEST_BY_ID[ev.sourceModule]?.shortName} &rarr;{' '}
                        {MODULE_MANIFEST_BY_ID[ev.targetModule]?.shortName})
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-sky-100/75">{ev.description}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDispatchCanonicalEvent(ev)}
                    className="sz-btn-corenge inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    Dispatch
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* LIVE PRODUCTION READINESS & CROSS-MODULE HEALTH AUDIT */}
      {activeSection === 'readiness_audit' && (
        <div data-testid="live-readiness-audit" className="space-y-4">
          <div className={`${PANEL_CLS} p-4 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="sz-kicker">LIVE MULTI-INDUSTRY PRODUCTION READINESS AUDIT</div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                  39 Isolated Microservices &amp; {readinessAudit?.summary.crossModuleRoutesConfigured ?? 27} Cross-Module Event Bus Routes
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                {(['all', 'ready', 'gated'] as const).map((flt) => (
                  <button
                    key={flt}
                    type="button"
                    onClick={() => setAuditFilter(flt)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer ${
                      auditFilter === flt
                        ? 'sz-btn-corenge'
                        : 'border border-blue-200/70 dark:border-sky-300/20 text-slate-600 dark:text-sky-100/75'
                    }`}
                  >
                    {flt === 'all' ? 'All Services' : flt === 'ready' ? 'Active / Ready' : '403 Gated'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/50 dark:bg-[#071636]/75">
                <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-sky-200/70">Production Ready</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-teal-600 dark:text-teal-300">
                  {readinessAudit?.summary.productionReadyModules ?? 0}/{readinessAudit?.summary.totalModules ?? 39}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-sky-100/70">Persisted WAL Records Active</div>
              </div>
              <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/50 dark:bg-[#071636]/75">
                <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-sky-200/70">Cross-Module Routes</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-[#FF6B1A] dark:text-[#FF8542]">
                  {readinessAudit?.summary.crossModuleRoutesActive ?? 0}/{readinessAudit?.summary.crossModuleRoutesConfigured ?? 27}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-sky-100/70">Reactive Event Bridges Open</div>
              </div>
              <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/50 dark:bg-[#071636]/75">
                <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-sky-200/70">Bus Telemetry</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-slate-950 dark:text-white">
                  {readinessAudit?.summary.deliveredEvents ?? 0} delivered
                </div>
                <div className="text-[11px] text-slate-600 dark:text-sky-100/70">
                  {readinessAudit?.summary.blocked403Events ?? 0} 403-blocked · {readinessAudit?.summary.deadLetterCount ?? 0} DLQ
                </div>
              </div>
              <div className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/50 dark:bg-[#071636]/75">
                <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-sky-200/70">Active Subscribers</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-slate-950 dark:text-white">
                  {readinessAudit?.summary.registeredBusSubscribers ?? 0}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-sky-100/70">
                  {readinessAudit?.summary.entitlementGatedModules ?? 0} Services 403 Gated
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-blue-100 dark:border-sky-300/15 text-[11px] font-mono uppercase text-slate-500 dark:text-sky-200/70">
                    <th className="py-2 pr-3">Service</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Submodules</th>
                    <th className="py-2 pr-3">Persisted Records</th>
                    <th className="py-2 pr-3">Bus Routes (In / Out)</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-100/70 dark:divide-sky-300/10">
                  {(readinessAudit?.modules || [])
                    .filter((m) =>
                      auditFilter === 'all'
                        ? true
                        : auditFilter === 'ready'
                          ? m.enabled
                          : !m.enabled
                    )
                    .map((mod) => (
                      <tr key={mod.id} className="hover:bg-blue-50/40 dark:hover:bg-[#0d2458]/40">
                        <td className="py-2 pr-3">
                          <div className="font-semibold text-slate-950 dark:text-white">
                            {mod.blueprintNumber ? `#${mod.blueprintNumber} ` : 'Add-On · '}
                            {mod.name}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 dark:text-sky-200/65">
                            /api/services/{mod.id}
                          </div>
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              mod.status === 'production_ready'
                                ? 'text-teal-600 dark:text-teal-300'
                                : mod.status === 'ready_empty'
                                  ? 'text-blue-600 dark:text-sky-300'
                                  : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                mod.status === 'production_ready'
                                  ? 'bg-teal-500'
                                  : mod.status === 'ready_empty'
                                    ? 'bg-sky-500'
                                    : 'bg-red-500'
                              }`}
                            />
                            {mod.status === 'production_ready'
                              ? 'Production Ready'
                              : mod.status === 'ready_empty'
                                ? 'Ready (Idle)'
                                : '403 Entitlement Gated'}
                          </span>
                        </td>
                        <td className="py-2 pr-3 font-mono tabular-nums">
                          {mod.enabledSubmodules}/{mod.totalSubmodules}
                        </td>
                        <td className="py-2 pr-3 font-mono tabular-nums">
                          {mod.persistedRecordCount}
                        </td>
                        <td className="py-2 pr-3 font-mono tabular-nums">
                          {mod.inboundRouteCount} in · {mod.outboundRouteCount} out
                        </td>
                        <td className="py-2 text-right">
                          {onNavigateModule && mod.enabled ? (
                            <button
                              type="button"
                              onClick={() => onNavigateModule(mod.id)}
                              className="inline-flex items-center gap-1 font-semibold text-[#FF6B1A] dark:text-[#FF8542] hover:underline cursor-pointer"
                            >
                              Open
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          ) : (
                            <span className="font-mono text-[11px] text-slate-400">Locked</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className={`${PANEL_CLS} p-4 space-y-3`}>
            <div>
              <div className="sz-kicker">REACTIVE CROSS-MODULE EVENT MESH</div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                All {readinessAudit?.routes.length ?? 27} Cross-Module Integration Routes (Including GBP Review Handoffs)
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 text-xs">
              {(readinessAudit?.routes || []).map((route) => (
                <div
                  key={`${route.boundaryId}-${route.canonicalEventType}`}
                  className="p-3 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-950 dark:text-white">{route.pairLabel}</span>
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        route.active
                          ? 'text-teal-600 dark:text-teal-300'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {route.active ? 'OPEN' : '403 GATED'}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#FF6B1A] dark:text-[#FF8542]">
                    {route.canonicalEventType}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-sky-100/75">
                    {MODULE_MANIFEST_BY_ID[route.sourceModule]?.shortName || route.sourceModule} &rarr;{' '}
                    {MODULE_MANIFEST_BY_ID[route.targetModule]?.shortName || route.targetModule}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CENTRALIZED MODULE REGISTRY & LIFECYCLE CONTROL PLANE */}
      {activeSection === 'microservices_registry' && (
        <ModuleLifecycleConsole tenantId={effective?.tenantId} />
      )}
    </div>
  );
};
