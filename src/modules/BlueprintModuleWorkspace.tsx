import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Database,
  GitBranch,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { authorizedFetch } from '../utils/apiClient';
import {
  CrossModuleEventPacket,
  useCrossModuleEventStream,
} from '../utils/crossModuleEventStream';
import {
  EffectiveEntitlementsSnapshot,
  getEnabledSubmoduleIds,
  MODULE_DOMAIN_META,
  MODULE_MANIFEST_BY_ID,
  ModuleOwnershipBoundary,
  ModuleServiceId,
} from './moduleRegistry';
import { getBlueprintSpecForModule } from './blueprintFeatureCatalog';
import { BlueprintModuleWorkbenches } from './BlueprintModuleWorkbenches';
import { ModuleCustomizationPanel } from '../platform/ModuleCustomizationPanel';
import type { BlueprintModuleCustomizationDto } from '../platform/experienceClients';

export interface CanonicalEventTemplate {
  eventType: string;
  domain: string;
  sourceModule: ModuleServiceId;
  targetModule: ModuleServiceId;
  description: string;
}

export interface BlueprintModuleRecordDto {
  id: string;
  tenantId: string;
  moduleId: ModuleServiceId;
  submoduleId: string;
  code: string;
  title: string;
  subtitle?: string;
  status: string;
  priority?: 'low' | 'medium' | 'high' | 'critical';
  owner?: string;
  amount?: number;
  currency?: string;
  metrics?: Record<string, string | number | boolean>;
  customFields?: Record<string, string | number | boolean>;
  tags?: string[];
  linkedEventId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CanonicalEventDto {
  id: string;
  tenantId: string;
  correlationId: string;
  eventType: string;
  sourceModule: ModuleServiceId;
  targetModule: ModuleServiceId;
  summary: string;
  payload: Record<string, unknown>;
  status: 'delivered' | 'blocked_target_disabled' | 'queued';
  actorUid: string;
  createdAt: string;
}

export interface ModuleApprovalGateDto {
  id: string;
  tenantId: string;
  moduleId: ModuleServiceId;
  recordId?: string;
  gateType: string;
  title: string;
  detail: string;
  requestedBy: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerUid?: string;
  resolutionNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

interface WorkspaceSnapshotResponse {
  ok: boolean;
  moduleId: ModuleServiceId;
  tenantId: string;
  enabledSubmodules: string[];
  records: BlueprintModuleRecordDto[];
  events: CanonicalEventDto[];
  approvals: ModuleApprovalGateDto[];
  ownershipBoundaries: ModuleOwnershipBoundary[];
  outboundEventTemplates: CanonicalEventTemplate[];
  customization?: BlueprintModuleCustomizationDto;
  kpis: {
    totalRecords: number;
    activeRecords: number;
    pendingApprovals: number;
    criticalItems: number;
    totalInrValue: number;
  };
}

export interface BlueprintModuleWorkspaceProps {
  moduleId: ModuleServiceId;
  effective: EffectiveEntitlementsSnapshot | null;
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

const STATUS_SEQUENCE: Record<string, string> = {
  draft: 'active',
  queued: 'preparing',
  preparing: 'ready',
  ready: 'served',
  served: 'completed',
  pending: 'in_progress',
  pending_approval: 'approved',
  open: 'in_progress',
  in_progress: 'completed',
  active: 'completed',
  allocated: 'fulfilled',
  handoff_received: 'in_progress',
  alert: 'acknowledged',
  acknowledged: 'resolved',
  escalated: 'resolved',
  scheduled: 'active',
  approved: 'completed',
};

function formatCurrency(amount?: number, currency?: string): string {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '—';
  if (!currency || currency === 'INR') {
    return `₹${amount.toLocaleString('en-IN')}`;
  }
  if (currency === '%') return `${amount}%`;
  return `${amount.toLocaleString('en-IN')} ${currency}`;
}

function getStatusVisual(status: string): { dot: string; text: string; label: string } {
  const s = (status || '').toLowerCase();
  if (['completed', 'approved', 'delivered', 'fulfilled', 'served', 'resolved', 'published', 'active', 'verified', 'healthy'].includes(s)) {
    return {
      dot: 'bg-emerald-600 dark:bg-emerald-400',
      text: 'text-emerald-700 dark:text-emerald-400',
      label: status.replace(/_/g, ' '),
    };
  }
  if (['pending_approval', 'pending', 'preparing', 'queued', 'in_progress', 'allocated', 'handoff_received', 'scheduled', 'ready', 'acknowledged'].includes(s)) {
    return {
      dot: 'bg-amber-600 dark:bg-amber-400',
      text: 'text-amber-700 dark:text-amber-400',
      label: status.replace(/_/g, ' '),
    };
  }
  if (['rejected', 'blocked_target_disabled', 'alert', 'escalated', 'critical', 'quarantined', 'failed'].includes(s)) {
    return {
      dot: 'bg-red-600 dark:bg-red-400',
      text: 'text-red-700 dark:text-red-400',
      label: status.replace(/_/g, ' '),
    };
  }
  return {
    dot: 'bg-neutral-500 dark:bg-neutral-400',
    text: 'text-neutral-700 dark:text-neutral-300',
    label: status.replace(/_/g, ' ') || 'draft',
  };
}

export const BlueprintModuleWorkspace: React.FC<BlueprintModuleWorkspaceProps> = ({
  moduleId,
  effective,
  onNavigateModule,
}) => {
  const manifest = MODULE_MANIFEST_BY_ID[moduleId];
  const domainMeta = MODULE_DOMAIN_META[manifest.category];
  const enabledSubmodules = useMemo(
    () => getEnabledSubmoduleIds(moduleId, effective),
    [moduleId, effective]
  );
  const visibleSubmodules = useMemo(
    () => manifest.submodules.filter((sub) => enabledSubmodules.includes(sub.id)),
    [manifest.submodules, enabledSubmodules]
  );

  const [snapshot, setSnapshot] = useState<WorkspaceSnapshotResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  const [selectedSubmodule, setSelectedSubmodule] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [activeView, setActiveView] = useState<'records' | 'features' | 'approvals' | 'handoffs' | 'customize'>('records');
  const [featureSearch, setFeatureSearch] = useState<string>('');
  const [featureMap, setFeatureMap] = useState<Record<string, boolean>>({});
  const moduleSpec = useMemo(() => getBlueprintSpecForModule(moduleId), [moduleId]);

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [formTitle, setFormTitle] = useState<string>('');
  const [formSubtitle, setFormSubtitle] = useState<string>('');
  const [formSubmoduleId, setFormSubmoduleId] = useState<string>(
    visibleSubmodules[0]?.id || manifest.submodules[0]?.id || ''
  );
  const [formStatus, setFormStatus] = useState<string>('active');
  const [formPriority, setFormPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [formOwner, setFormOwner] = useState<string>('');
  const [formAmount, setFormAmount] = useState<string>('');
  const [formCustomFields, setFormCustomFields] = useState<Record<string, string | number | boolean>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);

  const moduleCustomization = snapshot?.customization;
  const effectiveDisplayName = moduleCustomization?.displayNameOverride || manifest.name;
  const effectiveDescription = moduleCustomization?.descriptionOverride || manifest.description;
  const singularLabel = moduleCustomization?.recordSingularLabel || 'Record';
  const pluralLabel = moduleCustomization?.recordPluralLabel || 'Records';
  const defaultCurrency = moduleCustomization?.defaultCurrency || 'INR';
  const customStatuses = moduleCustomization?.workflowStatuses || [];
  const customFieldSchema = moduleCustomization?.customFields || [];
  const tableRowPadding =
    moduleCustomization?.viewPreferences?.tableDensity === 'compact' ? 'py-1.5 px-2.5' : 'py-2.5 px-3';

  useEffect(() => {
    setSelectedSubmodule('all');
    setSearchQuery('');
    setFeatureSearch('');
    setStatusFilter('all');
    setActiveView('records');
    setShowCreateForm(false);
    setNotice(null);
    setFormSubmoduleId(visibleSubmodules[0]?.id || manifest.submodules[0]?.id || '');
  }, [moduleId, visibleSubmodules, manifest.submodules]);

  useEffect(() => {
    let cancelled = false;
    const loadFeatureFlags = async () => {
      try {
        const resp = await authorizedFetch('/api/services/platform/blueprint-architecture');
        if (!resp.ok) return;
        const data = await resp.json();
        const modMap = data?.state?.moduleFeatureAdoption?.[moduleId];
        if (!cancelled && modMap && typeof modMap === 'object') {
          setFeatureMap(modMap as Record<string, boolean>);
        } else if (!cancelled) {
          setFeatureMap({});
        }
      } catch {
        // Non-blocking feature map hydration
      }
    };
    void loadFeatureFlags();
    return () => {
      cancelled = true;
    };
  }, [moduleId, effective?.tenantId]);

  const handleToggleFeatureState = async (featureKey: string, currentEnabled: boolean) => {
    const nextEnabled = !currentEnabled;
    setFeatureMap((prev) => ({ ...prev, [featureKey]: nextEnabled }));
    try {
      await authorizedFetch('/api/services/platform/blueprint-architecture/module-feature', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId, featureKey, enabled: nextEnabled }),
      });
    } catch {
      // Keep optimistic toggle; next load reconciles
    }
  };

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await authorizedFetch(`${manifest.serviceBasePath}/workspace`);
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || `HTTP ${resp.status} loading ${manifest.shortName}`);
      }
      setSnapshot(data as WorkspaceSnapshotResponse);
    } catch (err: any) {
      setError(err?.message || 'Unable to load modular workspace.');
    } finally {
      setLoading(false);
    }
  }, [manifest.serviceBasePath, manifest.shortName]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace, effective?.clientId, effective?.enabledModuleCount]);

  const handleReactiveBusPacket = useCallback(
    (packet: CrossModuleEventPacket) => {
      if (
        packet.kind === 'sync:materialized' ||
        packet.kind === 'sync:updated' ||
        packet.kind === 'event:replayed'
      ) {
        if (packet.event.targetModule === moduleId) {
          const srcName =
            MODULE_MANIFEST_BY_ID[packet.event.sourceModule]?.shortName ||
            packet.event.sourceModule;
          setNotice({
            tone: 'ok',
            text: `Live sync (${packet.syncAction || 'synced'}) from ${srcName}: ${packet.event.eventType} (${packet.event.correlationId}).`,
          });
          void loadWorkspace();
        }
      }
    },
    [moduleId, loadWorkspace]
  );

  const { connectionState: busStreamState } = useCrossModuleEventStream({
    tenantId: effective?.tenantId,
    moduleId,
    enabled: Boolean(moduleId),
    onEvent: handleReactiveBusPacket,
  });

  const handleCreateRecord = async (e?: React.FormEvent, overrides?: Partial<{
    title: string;
    subtitle: string;
    submoduleId: string;
    status: string;
    priority: 'low' | 'medium' | 'high' | 'critical';
    owner: string;
    amount: number;
    environment: string;
  }>) => {
    if (e) e.preventDefault();
    const title = (overrides?.title ?? formTitle).trim();
    if (!title) {
      setNotice({ tone: 'err', text: 'Record title is required.' });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      const parsedAmount =
        overrides?.amount !== undefined
          ? overrides.amount
          : formAmount.trim() !== '' && !Number.isNaN(Number(formAmount))
            ? Number(formAmount)
            : undefined;
      const resp = await authorizedFetch(`${manifest.serviceBasePath}/records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          subtitle: (overrides?.subtitle ?? formSubtitle).trim() || undefined,
          submoduleId: overrides?.submoduleId || formSubmoduleId || visibleSubmodules[0]?.id,
          status: overrides?.status || formStatus,
          priority: overrides?.priority || formPriority,
          owner: (overrides?.owner ?? formOwner).trim() || undefined,
          amount: parsedAmount,
          currency: parsedAmount !== undefined ? defaultCurrency : undefined,
          customFields: Object.keys(formCustomFields).length > 0 ? formCustomFields : undefined,
          environment: overrides?.environment,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setNotice({
          tone: 'err',
          text: `HTTP ${resp.status} (${data?.code || 'BLOCKED'}): ${data?.error || 'Request rejected.'}`,
        });
        return;
      }
      setFormTitle('');
      setFormSubtitle('');
      setFormOwner('');
      setFormAmount('');
      setFormCustomFields({});
      setShowCreateForm(false);
      const syncedTargets = Array.isArray(data?.reactiveSync)
        ? data.reactiveSync.filter((s: any) => s.ok)
        : [];
      const syncSuffix =
        syncedTargets.length > 0
          ? ` Synced to ${syncedTargets
              .map(
                (s: any) =>
                  `${MODULE_MANIFEST_BY_ID[s.targetModule as ModuleServiceId]?.shortName || s.targetModule} (${s.eventType})`
              )
              .join(', ')}.`
          : '';
      setNotice({
        tone: 'ok',
        text: data?.approvalGate
          ? `Created ${data.record?.code} and opened maker-checker approval gate.${syncSuffix}`
          : `Created ${data.record?.code || 'record'} in ${manifest.shortName}.${syncSuffix}`,
      });
      await loadWorkspace();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Failed to create record.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvanceStatus = async (record: BlueprintModuleRecordDto) => {
    const nextStatus = STATUS_SEQUENCE[record.status] || 'completed';
    setNotice(null);
    try {
      const resp = await authorizedFetch(
        `${manifest.serviceBasePath}/records/${encodeURIComponent(record.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        setNotice({ tone: 'err', text: data?.error || `HTTP ${resp.status} updating status.` });
        return;
      }
      const syncedTargets = Array.isArray(data?.reactiveSync)
        ? data.reactiveSync.filter((s: any) => s.ok)
        : [];
      const blockedTargets = Array.isArray(data?.reactiveSync)
        ? data.reactiveSync.filter((s: any) => !s.ok)
        : [];
      const syncSuffix =
        syncedTargets.length > 0
          ? ` · Auto-synced via Event Bus to ${syncedTargets
              .map(
                (s: any) =>
                  `${MODULE_MANIFEST_BY_ID[s.targetModule as ModuleServiceId]?.shortName || s.targetModule} (${s.syncAction || 'synced'})`
              )
              .join(', ')}.`
          : blockedTargets.length > 0
            ? ` · Event Bus blocked (HTTP ${blockedTargets[0].httpStatus} ${blockedTargets[0].code}).`
            : '';
      setNotice({
        tone: blockedTargets.length > 0 && syncedTargets.length === 0 ? 'warn' : 'ok',
        text: `${record.code} transitioned to ${nextStatus.replace(/_/g, ' ')}${syncSuffix}`,
      });
      await loadWorkspace();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Status update failed.' });
    }
  };

  const handleDeleteRecord = async (record: BlueprintModuleRecordDto) => {
    setNotice(null);
    try {
      const resp = await authorizedFetch(
        `${manifest.serviceBasePath}/records/${encodeURIComponent(record.id)}`,
        { method: 'DELETE' }
      );
      const data = await resp.json();
      if (!resp.ok) {
        setNotice({
          tone: 'err',
          text: `HTTP ${resp.status} (${data?.code || 'BLOCKED'}): ${data?.error || 'Delete rejected.'}`,
        });
        return;
      }
      setNotice({ tone: 'ok', text: `Deleted ${record.code}.` });
      await loadWorkspace();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Delete failed.' });
    }
  };

  const handleResolveApproval = async (
    gate: ModuleApprovalGateDto,
    decision: 'approved' | 'rejected'
  ) => {
    setNotice(null);
    try {
      const resp = await authorizedFetch(
        `/api/services/platform/approvals/${encodeURIComponent(gate.id)}/resolve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision,
            resolutionNote: `${decision === 'approved' ? 'Approved' : 'Rejected'} via ${manifest.shortName} governance gate`,
          }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        setNotice({ tone: 'err', text: data?.error || `HTTP ${resp.status} resolving gate.` });
        return;
      }
      setNotice({
        tone: 'ok',
        text: `Approval gate "${gate.title}" marked ${decision}.`,
      });
      await loadWorkspace();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Failed to resolve approval gate.' });
    }
  };

  const handleTriggerHandoff = async (template: CanonicalEventTemplate, customSummary?: string) => {
    setNotice(null);
    const targetManifest = MODULE_MANIFEST_BY_ID[template.targetModule];
    try {
      const resp = await authorizedFetch(`${manifest.serviceBasePath}/handoff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetModule: template.targetModule,
          eventType: template.eventType,
          summary:
            customSummary ||
            `${template.eventType} -> ${targetManifest?.shortName || template.targetModule}`,
          payload: {
            sourceBlueprint: manifest.blueprintNumber || 'addon',
            triggeredAt: new Date().toISOString(),
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setNotice({
          tone: 'warn',
          text: `HTTP ${resp.status} (${data?.code || 'TARGET_DISABLED'}): ${data?.error || 'Target module is disabled for this tenant.'}`,
        });
        await loadWorkspace();
        return;
      }
      setNotice({
        tone: 'ok',
        text: `HTTP 201 Delivered ${template.eventType} (${data?.event?.correlationId}) to ${targetManifest?.shortName || template.targetModule}.`,
      });
      await loadWorkspace();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Handoff dispatch failed.' });
    }
  };

  const filteredRecords = useMemo(() => {
    const rows = snapshot?.records || [];
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (enabledSubmodules.length > 0 && !enabledSubmodules.includes(r.submoduleId)) {
        return false;
      }
      if (selectedSubmodule !== 'all' && r.submoduleId !== selectedSubmodule) {
        return false;
      }
      if (statusFilter !== 'all' && r.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        (r.subtitle || '').toLowerCase().includes(q) ||
        (r.owner || '').toLowerCase().includes(q)
      );
    });
  }, [snapshot?.records, enabledSubmodules, selectedSubmodule, statusFilter, searchQuery]);

  const distinctStatuses = useMemo(() => {
    const set = new Set<string>();
    (snapshot?.records || []).forEach((r) => set.add(r.status));
    return Array.from(set);
  }, [snapshot?.records]);

  const pendingApprovals = useMemo(
    () => (snapshot?.approvals || []).filter((g) => g.status === 'pending'),
    [snapshot?.approvals]
  );

  return (
    <div
      data-testid={`blueprint-workspace-${moduleId}`}
      className="space-y-4 text-slate-900 dark:text-sky-50"
    >
      {/* Header & Section 7 Ownership Boundary Strip */}
      <div className="p-4 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md shadow-sm space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500 dark:text-sky-200/75">
              <span className="font-mono font-semibold text-[#FF6B1A] dark:text-[#FF8542]">
                {manifest.blueprintNumber ? `Blueprint #${manifest.blueprintNumber}` : 'Specialized Add-On'}
              </span>
              <span aria-hidden="true">/</span>
              <span>{domainMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{manifest.serviceBasePath}</span>
              <span aria-hidden="true">·</span>
              <span
                data-testid="workspace-event-bus-status"
                className="inline-flex items-center gap-1.5 font-mono"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    busStreamState === 'connected'
                      ? 'bg-teal-500 dark:bg-teal-400'
                      : 'bg-amber-500'
                  }`}
                />
                {busStreamState === 'connected' ? 'Event Bus Synced' : 'Event Bus Connecting'}
              </span>
            </div>
            <h2 className="text-lg font-bold font-serif-luxury tracking-tight text-slate-950 dark:text-white">
              {effectiveDisplayName}
            </h2>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 max-w-3xl">
              {effectiveDescription}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('customize')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/80 dark:bg-[#071636]/80 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF6B1A]" />
              Customize
            </button>
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/80 dark:bg-[#071636]/80 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="sz-btn-corenge inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showCreateForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showCreateForm ? 'Close Form' : `New ${singularLabel}`}
            </button>
          </div>
        </div>

        {/* Section 7 Ownership Contract */}
        <div className="pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">
              Strict Ownership:{' '}
            </span>
            <span className="text-neutral-600 dark:text-neutral-400">
              {manifest.ownsResponsibility}
            </span>
          </div>
          <div>
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">
              Delegates Outbound:{' '}
            </span>
            <span className="text-neutral-600 dark:text-neutral-400">
              {manifest.delegatesTo}
            </span>
          </div>
        </div>

        {snapshot && snapshot.ownershipBoundaries.length > 0 && (
          <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800/80 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
            <span className="inline-flex items-center gap-1 font-medium text-neutral-700 dark:text-neutral-300">
              <GitBranch className="w-3 h-3" />
              Enforced Section 7 Splits:
            </span>
            {snapshot.ownershipBoundaries.map((b) => {
              const peerId = b.leftModuleId === moduleId ? b.rightModuleId : b.leftModuleId;
              const peerManifest = MODULE_MANIFEST_BY_ID[peerId];
              return (
                <span key={b.id} className="inline-flex items-center gap-1.5">
                  <span className="text-neutral-700 dark:text-neutral-300">{b.pairLabel}</span>
                  {onNavigateModule && peerManifest && (
                    <button
                      type="button"
                      onClick={() => onNavigateModule(peerId)}
                      className="text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      Open {peerManifest.shortName}
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Production Hard-Block Safeguard Banner for Seed & Sample Data Engine */}
      {moduleId === 'seed-data' && (
        <div
          role="note"
          className="px-3.5 py-2.5 rounded-lg border border-amber-300/80 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong className="font-semibold">Production Hard-Block (PRODUCTION_HARD_BLOCK):</strong>{' '}
            Sample data seeding, destructive resets, and fixture deletions are strictly blocked in production environments (HTTP 403).
          </span>
        </div>
      )}

      {/* Live Notice Banner */}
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
          <span className="flex items-center gap-2">
            {notice.tone === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-current opacity-70 hover:opacity-100 shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Compact 4-KPI Strip */}
      {moduleCustomization?.viewPreferences?.showKpiStrip !== false && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md shadow-sm">
          <div className="text-[11px] font-medium text-slate-500 dark:text-sky-200/75">
            Total {pluralLabel}
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-950 dark:text-white">
            {snapshot?.kpis.totalRecords ?? 0}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-sky-200/70 tabular-nums">
            {snapshot?.kpis.activeRecords ?? 0} active · {visibleSubmodules.length}/{manifest.submodules.length} submodules
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md shadow-sm">
          <div className="text-[11px] font-medium text-slate-500 dark:text-sky-200/75">
            Maker-Checker Gates
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-[#FF6B1A] dark:text-[#FF8542]">
            {pendingApprovals.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-sky-200/70 tabular-nums">
            {(snapshot?.approvals.length ?? 0) - pendingApprovals.length} resolved · dual-control audited
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md shadow-sm">
          <div className="text-[11px] font-medium text-slate-500 dark:text-sky-200/75">
            Critical / Escalated
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-950 dark:text-white">
            {snapshot?.kpis.criticalItems ?? 0}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-sky-200/70">
            SLA {moduleCustomization?.governance?.slaTargetHours ?? 24}h target
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md shadow-sm">
          <div className="text-[11px] font-medium text-slate-500 dark:text-sky-200/75">
            Tracked Value / Events
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums text-teal-600 dark:text-teal-300">
            {snapshot && snapshot.kpis.totalInrValue > 0
              ? formatCurrency(snapshot.kpis.totalInrValue, defaultCurrency)
              : `${snapshot?.events.length ?? 0} events`}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-sky-200/70 tabular-nums">
            {snapshot?.outboundEventTemplates.length ?? 0} governed outbound handoffs
          </div>
        </div>
      </div>
      )}

      {/* Tailored Domain-Specific Operational Workbench for ALL Blueprint Modules */}
      {moduleCustomization?.viewPreferences?.showWorkbench !== false && (
      <BlueprintModuleWorkbenches
        moduleId={moduleId}
        submitting={submitting}
        outboundEventTemplates={snapshot?.outboundEventTemplates || []}
        onCreateRecord={(payload) => handleCreateRecord(undefined, payload)}
        onTriggerHandoff={(tpl, customSummary) => handleTriggerHandoff(tpl, customSummary)}
        onNavigateModule={onNavigateModule}
      />
      )}

      {/* Create Record Form Drawer */}
      {showCreateForm && (
        <form
          onSubmit={(e) => void handleCreateRecord(e)}
          className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-700 dark:text-neutral-300">
              Create {manifest.shortName} Record
            </h3>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Persisted to multi-tenant WAL store
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 md:col-span-2">
              <span className="text-neutral-600 dark:text-neutral-400">Title *</span>
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={`New ${manifest.shortName} item...`}
                className="w-full px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
              />
            </label>
            <label className="space-y-1">
              <span className="text-neutral-600 dark:text-neutral-400">Submodule</span>
              <select
                value={formSubmoduleId}
                onChange={(e) => setFormSubmoduleId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
              >
                {visibleSubmodules.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-neutral-600 dark:text-neutral-400">Details / Subtitle</span>
              <input
                type="text"
                value={formSubtitle}
                onChange={(e) => setFormSubtitle(e.target.value)}
                placeholder="Context, SLA, or reference..."
                className="w-full px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
              />
            </label>
            <label className="space-y-1">
              <span className="text-neutral-600 dark:text-neutral-400">Initial Status</span>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
              >
                {customStatuses.length > 0 ? (
                  customStatuses.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                    <option value="pending_approval">Pending Approval (Opens Gate)</option>
                    <option value="queued">Queued</option>
                    <option value="in_progress">In Progress</option>
                  </>
                )}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-neutral-600 dark:text-neutral-400">Priority</span>
                <select
                  value={formPriority}
                  onChange={(e) => setFormPriority(e.target.value as any)}
                  className="w-full px-2 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-neutral-600 dark:text-neutral-400">Amount ({defaultCurrency})</span>
                <input
                  type="number"
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 tabular-nums"
                />
              </label>
            </div>
            {/* Dynamic Tenant-Customized Fields */}
            {customFieldSchema.map((fld) => (
              <label key={fld.key} className="space-y-1">
                <span className="text-neutral-600 dark:text-neutral-400">
                  {fld.label} {fld.required ? '*' : ''}
                </span>
                {fld.type === 'select' && fld.options?.length ? (
                  <select
                    required={fld.required}
                    value={String(formCustomFields[fld.key] ?? '')}
                    onChange={(e) =>
                      setFormCustomFields((prev) => ({ ...prev, [fld.key]: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
                  >
                    <option value="">Select...</option>
                    {fld.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : fld.type === 'boolean' ? (
                  <div className="flex items-center gap-2 pt-1.5">
                    <input
                      type="checkbox"
                      checked={Boolean(formCustomFields[fld.key])}
                      onChange={(e) =>
                        setFormCustomFields((prev) => ({ ...prev, [fld.key]: e.target.checked }))
                      }
                      className="accent-[#FF6B1A]"
                    />
                    <span className="text-neutral-600 dark:text-neutral-300">Enabled</span>
                  </div>
                ) : (
                  <input
                    type={fld.type === 'number' || fld.type === 'currency' ? 'number' : fld.type === 'date' ? 'date' : 'text'}
                    required={fld.required}
                    value={String(formCustomFields[fld.key] ?? '')}
                    onChange={(e) =>
                      setFormCustomFields((prev) => ({
                        ...prev,
                        [fld.key]:
                          fld.type === 'number' || fld.type === 'currency'
                            ? Number(e.target.value)
                            : e.target.value,
                      }))
                    }
                    placeholder={fld.placeholder || fld.label}
                    className="w-full px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
                  />
                )}
              </label>
            ))}
          </div>
          <div className="flex items-center justify-between pt-1">
            <input
              type="text"
              value={formOwner}
              onChange={(e) => setFormOwner(e.target.value)}
              placeholder="Assignee / Owner (optional)"
              className="w-64 max-w-full px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-300 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="sz-btn-corenge px-4 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save Record'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Workspace Section Switcher + Submodule Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200/70 dark:border-sky-300/15 pb-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveView('records')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeView === 'records'
                ? 'sz-btn-corenge'
                : 'text-slate-600 dark:text-sky-100/75 hover:bg-blue-50 dark:hover:bg-[#10295d]'
            }`}
          >
            Records ({filteredRecords.length})
          </button>
          {moduleSpec && (
            <button
              type="button"
              onClick={() => setActiveView('features')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                activeView === 'features'
                  ? 'sz-btn-corenge'
                  : 'text-slate-600 dark:text-sky-100/75 hover:bg-blue-50 dark:hover:bg-[#10295d]'
              }`}
            >
              Core &amp; Advanced Features ({moduleSpec.coreFeatures.length + moduleSpec.advancedFeatures.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveView('approvals')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeView === 'approvals'
                ? 'sz-btn-corenge'
                : 'text-slate-600 dark:text-sky-100/75 hover:bg-blue-50 dark:hover:bg-[#10295d]'
            }`}
          >
            Approval Gates ({pendingApprovals.length} pending)
          </button>
          <button
            type="button"
            onClick={() => setActiveView('handoffs')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeView === 'handoffs'
                ? 'sz-btn-corenge'
                : 'text-slate-600 dark:text-sky-100/75 hover:bg-blue-50 dark:hover:bg-[#10295d]'
            }`}
          >
            Cross-Module Handoffs ({snapshot?.events.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('customize')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeView === 'customize'
                ? 'sz-btn-corenge'
                : 'text-slate-600 dark:text-sky-100/75 hover:bg-blue-50 dark:hover:bg-[#10295d]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Customize Module ({customFieldSchema.length})
          </button>
        </div>

        {activeView === 'records' && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter records..."
                className="pl-8 pr-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs w-44"
              />
            </div>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
            >
              <option value="all">All Statuses</option>
              {distinctStatuses.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Submodule Filter Bar */}
      {activeView === 'records' && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedSubmodule('all')}
            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap shrink-0 ${
              selectedSubmodule === 'all'
                ? 'border-neutral-900 dark:border-white text-neutral-900 dark:text-white bg-neutral-100 dark:bg-neutral-900'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            All Enabled Submodules ({visibleSubmodules.length})
          </button>
          {visibleSubmodules.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSelectedSubmodule(sub.id)}
              className={`px-2.5 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap shrink-0 ${
                selectedSubmodule === sub.id
                  ? 'border-neutral-900 dark:border-white text-neutral-900 dark:text-white bg-neutral-100 dark:bg-neutral-900'
                  : 'border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {sub.label}
            </button>
          ))}
        </div>
      )}

      {/* Main Content Area */}
      {error ? (
        <div className="p-6 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-neutral-950 text-center space-y-2">
          <Lock className="w-5 h-5 mx-auto text-red-600 dark:text-red-400" />
          <div className="text-sm font-semibold text-neutral-900 dark:text-white">
            Service Request Blocked
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">{error}</p>
        </div>
      ) : loading && !snapshot ? (
        <div className="p-8 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-center text-xs text-neutral-500 dark:text-neutral-400">
          Loading {manifest.name} service workspace...
        </div>
      ) : activeView === 'records' ? (
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
          {filteredRecords.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Database className="w-5 h-5 mx-auto text-neutral-400" />
              <div className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                No matching records in {manifest.shortName}
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Adjust submodule/search filters or create a new persisted record.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    <th className="py-2.5 px-3">Code & Record</th>
                    <th className="py-2.5 px-3">Submodule</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Owner / Priority</th>
                    <th className="py-2.5 px-3 text-right">Value</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                  {filteredRecords.map((rec) => {
                    const subLabel =
                      manifest.submodules.find((s) => s.id === rec.submoduleId)?.label ||
                      rec.submoduleId;
                    const st = getStatusVisual(rec.status);
                    const nextStatus = STATUS_SEQUENCE[rec.status];
                    return (
                      <tr
                        key={rec.id}
                        className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40 transition-colors"
                      >
                        <td className={`${tableRowPadding} align-top`}>
                          <div className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                            {rec.code}
                          </div>
                          <div className="font-medium text-neutral-900 dark:text-white">
                            {rec.title}
                          </div>
                          {rec.subtitle && (
                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                              {rec.subtitle}
                            </div>
                          )}
                          {rec.customFields && Object.keys(rec.customFields).length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-mono text-teal-700 dark:text-teal-300">
                              {Object.entries(rec.customFields).map(([k, v]) => (
                                <span key={k}>
                                  {k.replace(/_/g, ' ')}: {String(v)}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-top text-neutral-600 dark:text-neutral-400">
                          {subLabel}
                        </td>
                        <td className="py-2.5 px-3 align-top whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 font-medium capitalize ${st.text}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                            {st.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 align-top text-neutral-600 dark:text-neutral-400">
                          <div>{rec.owner || 'Unassigned'}</div>
                          <div className="text-[11px] capitalize text-neutral-500">
                            {rec.priority || 'medium'} priority
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top text-right font-mono tabular-nums text-neutral-800 dark:text-neutral-200 whitespace-nowrap">
                          {formatCurrency(rec.amount, rec.currency)}
                        </td>
                        <td className="py-2.5 px-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {nextStatus && (
                              <button
                                type="button"
                                onClick={() => void handleAdvanceStatus(rec)}
                                className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
                              >
                                Mark {nextStatus.replace(/_/g, ' ')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteRecord(rec)}
                              aria-label={`Delete ${rec.code}`}
                              className="p-1 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-900"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : activeView === 'features' && moduleSpec ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#0b204d]/80 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 max-w-3xl">
              <div className="sz-kicker">
                Blueprint #{moduleSpec.blueprintNumber} · Functional Outcome
              </div>
              <p className="text-sm font-semibold text-slate-950 dark:text-white">
                {moduleSpec.functionalOutcome}
              </p>
              <p className="text-xs text-slate-600 dark:text-sky-100/75">
                {moduleSpec.businessPurpose}
              </p>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={featureSearch}
                onChange={(e) => setFeatureSearch(e.target.value)}
                placeholder="Search features..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs w-52"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Core Features Column */}
            <div className="rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#0b204d]/75 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#FF6B1A] dark:text-[#FF8542]">
                  Core Features ({moduleSpec.coreFeatures.length})
                </h3>
                <span className="text-[11px] font-mono text-slate-500 dark:text-sky-200/70">
                  Tenant Active Toggle
                </span>
              </div>
              <div className="divide-y divide-blue-100/80 dark:divide-sky-300/10 max-h-[460px] overflow-y-auto pr-1">
                {moduleSpec.coreFeatures
                  .map((feat, idx) => ({ feat, idx }))
                  .filter(({ feat }) =>
                    !featureSearch.trim() ||
                    feat.toLowerCase().includes(featureSearch.trim().toLowerCase())
                  )
                  .map(({ feat, idx }) => {
                    const key = `core:${idx}`;
                    const enabled = featureMap[key] !== false;
                    const [namePart, descPart] = feat.split(' – ');
                    return (
                      <label
                        key={key}
                        className="py-2.5 flex items-start gap-2.5 text-xs cursor-pointer hover:bg-blue-50/40 dark:hover:bg-sky-400/5 px-1.5 rounded"
                      >
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => void handleToggleFeatureState(key, enabled)}
                          className="mt-0.5 accent-[#FF6B1A]"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            <span className="font-mono text-[#FF6B1A] dark:text-[#FF8542] mr-1.5">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            {namePart}
                          </div>
                          {descPart && (
                            <div className="text-[11px] text-slate-600 dark:text-sky-100/70 mt-0.5">
                              {descPart}
                            </div>
                          )}
                        </div>
                      </label>
                    );
                  })}
              </div>
            </div>

            {/* Advanced Features Column */}
            <div className="rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#0b204d]/75 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-300">
                  Advanced Capabilities ({moduleSpec.advancedFeatures.length})
                </h3>
                <span className="text-[11px] font-mono text-slate-500 dark:text-sky-200/70">
                  Enterprise Guardrails
                </span>
              </div>
              <div className="divide-y divide-blue-100/80 dark:divide-sky-300/10 max-h-[460px] overflow-y-auto pr-1">
                {moduleSpec.advancedFeatures
                  .map((feat, idx) => ({ feat, idx }))
                  .filter(({ feat }) =>
                    !featureSearch.trim() ||
                    feat.toLowerCase().includes(featureSearch.trim().toLowerCase())
                  )
                  .map(({ feat, idx }) => {
                    const key = `adv:${idx}`;
                    const enabled = featureMap[key] !== false;
                    return (
                      <label
                        key={key}
                        className="py-2.5 flex items-start gap-2.5 text-xs cursor-pointer hover:bg-blue-50/40 dark:hover:bg-sky-400/5 px-1.5 rounded"
                      >
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => void handleToggleFeatureState(key, enabled)}
                          className="mt-0.5 accent-teal-500"
                        />
                        <span className="text-slate-800 dark:text-sky-50 font-medium leading-relaxed">
                          {feat}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      ) : activeView === 'approvals' ? (
        <div className="rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#0b204d]/75 divide-y divide-blue-100/80 dark:divide-sky-300/10">
          {!snapshot?.approvals.length ? (
            <div className="p-8 text-center space-y-1.5">
              <ShieldCheck className="w-5 h-5 mx-auto text-emerald-600 dark:text-emerald-400" />
              <div className="text-sm font-medium">No maker-checker approval gates queued</div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Create a record with status &ldquo;Pending Approval&rdquo; to exercise dual-control review.
              </p>
            </div>
          ) : (
            snapshot.approvals.map((gate) => {
              const st = getStatusVisual(gate.status);
              return (
                <div
                  key={gate.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] text-neutral-500">
                        {gate.gateType.replace(/_/g, ' ')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`inline-flex items-center gap-1.5 font-medium capitalize ${st.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                    </div>
                    <div className="font-semibold text-neutral-900 dark:text-white">
                      {gate.title}
                    </div>
                    <div className="text-neutral-600 dark:text-neutral-400">{gate.detail}</div>
                    <div className="text-[11px] text-neutral-500">
                      Requested by {gate.requestedBy}
                      {gate.reviewerUid ? ` · Reviewed by ${gate.reviewerUid}` : ''}
                    </div>
                  </div>
                  {gate.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleResolveApproval(gate, 'approved')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveApproval(gate, 'rejected')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap shrink-0"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : activeView === 'customize' ? (
        <ModuleCustomizationPanel
          moduleId={moduleId}
          initialCustomization={moduleCustomization}
          onSaved={() => {
            setNotice({
              tone: 'ok',
              text: `Customization updated for ${manifest.shortName}.`,
            });
            void loadWorkspace();
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Outbound Handoff Triggers */}
          <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-4 space-y-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-700 dark:text-neutral-300">
                Governed Outbound Event Handoffs
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Cross-module handoffs verify target module entitlement and block with HTTP 403 if the target service is disabled for this client.
              </p>
            </div>
            {!snapshot?.outboundEventTemplates.length ? (
              <div className="py-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                This module acts primarily as a target service or terminal store.
              </div>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {snapshot.outboundEventTemplates.map((tpl) => {
                  const targetManifest = MODULE_MANIFEST_BY_ID[tpl.targetModule];
                  const targetEnabled =
                    !effective ||
                    Boolean(effective.modules?.[tpl.targetModule]?.effectiveEnabled);
                  return (
                    <div
                      key={tpl.eventType}
                      className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-mono font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                          <span>{tpl.eventType}</span>
                          <ArrowRight className="w-3 h-3 text-neutral-400" />
                          <span>{targetManifest?.shortName || tpl.targetModule}</span>
                        </div>
                        <div className="text-neutral-500 dark:text-neutral-400">
                          {tpl.description}
                        </div>
                        <div className="text-[11px] text-neutral-500">
                          Target posture:{' '}
                          <span
                            className={
                              targetEnabled
                                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                : 'text-red-600 dark:text-red-400 font-medium'
                            }
                          >
                            {targetEnabled ? 'Enabled (HTTP 201)' : 'Disabled (Enforces HTTP 403)'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleTriggerHandoff(tpl)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-xs font-medium hover:bg-neutral-50 dark:hover:bg-neutral-900 whitespace-nowrap shrink-0"
                      >
                        <Send className="w-3 h-3" />
                        Dispatch Event
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Persisted Event Stream */}
          <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-4 space-y-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-700 dark:text-neutral-300">
                Canonical Event Stream
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Immutable correlation-ID log of cross-module handoffs involving {manifest.shortName}.
              </p>
            </div>
            {!snapshot?.events.length ? (
              <div className="py-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                <Layers className="w-4 h-4 mx-auto mb-1 text-neutral-400" />
                No cross-module events recorded yet. Dispatch a handoff to verify live routing.
              </div>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-80 overflow-y-auto">
                {snapshot.events.map((ev) => {
                  const st = getStatusVisual(ev.status);
                  return (
                    <div key={ev.id} className="py-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-neutral-800 dark:text-neutral-200">
                          {ev.eventType}
                        </span>
                        <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium capitalize ${st.text}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                          {st.label}
                        </span>
                      </div>
                      <div className="text-neutral-600 dark:text-neutral-400">{ev.summary}</div>
                      <div className="text-[11px] font-mono text-neutral-500 tabular-nums">
                        {ev.correlationId} · {ev.sourceModule} {'->'} {ev.targetModule}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
