import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { authorizedFetch, getActiveTenantId } from '../utils/apiClient';
import {
  broadcastModuleEntitlementsUpdated,
  bulkToggleAgencyDomainRequest,
  bulkToggleClientDomainRequest,
  fetchSuperAdminGovernance,
  GovernanceAgencyNode,
  switchActiveClientWorkspace,
} from '../utils/moduleEntitlementsClient';
import {
  BLUEPRINT_32_MODULES,
  MODULE_BUNDLE_PRESETS,
  MODULE_CATEGORY_LABELS,
  MODULE_DOMAIN_META,
  MODULE_DOMAIN_ORDER,
  MODULE_SERVICE_CATALOG,
  ModuleDomainCategory,
  ModuleServiceId,
  ModuleToggleState,
  SparseModuleOverride,
  SPECIALIZED_ADDON_MODULES,
} from '../modules/moduleRegistry';
import { GovernanceMatrix } from './GovernanceMatrix';

interface SuperAdminModuleControlMatrixProps {
  accentColor?: string;
  onClientWorkspaceSwitched?: (tenantId: string, clientName: string) => void;
  compactHeader?: boolean;
}

type ScopeSelection =
  | { kind: 'agency'; agencyId: string }
  | { kind: 'client'; agencyId: string; clientId: string };

interface RouteProbeResult {
  moduleId: ModuleServiceId;
  status: number;
  code?: string;
  detail: string;
}

export const SuperAdminModuleControlMatrix: React.FC<SuperAdminModuleControlMatrixProps> = ({
  accentColor = '#d97706',
  onClientWorkspaceSwitched,
  compactHeader = false,
}) => {
  const [agencies, setAgencies] = useState<GovernanceAgencyNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [scope, setScope] = useState<ScopeSelection>({ kind: 'agency', agencyId: 'agency-apex' });
  const [viewMode, setViewMode] = useState<'controls' | 'matrix'>('matrix');
  const [expandedAgencies, setExpandedAgencies] = useState<Record<string, boolean>>({
    'agency-apex': true,
    'agency-meridian': true,
  });
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({
    commerce: true,
    pos: true,
    inventory: true,
  });
  const [expandedDomains, setExpandedDomains] = useState<Record<string, boolean>>({
    commercial_cx: true,
    enterprise_ops: true,
    content_growth: true,
    platform_data: true,
    industry_solutions: true,
    specialized_addons: true,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ModuleDomainCategory>('all');
  const [activeWorkspaceTenant, setActiveWorkspaceTenant] = useState<string>(() =>
    getActiveTenantId()
  );

  // Draft state for Agency Ceiling OR Client Sparse Overrides
  const [agencyDraft, setAgencyDraft] = useState<Record<ModuleServiceId, ModuleToggleState> | null>(
    null
  );
  const [clientDraft, setClientDraft] = useState<
    Partial<Record<ModuleServiceId, SparseModuleOverride>>
  >({});
  const [isDirty, setIsDirty] = useState(false);

  // Inline creation forms
  const [showNewAgencyForm, setShowNewAgencyForm] = useState(false);
  const [newAgencyName, setNewAgencyName] = useState('');
  const [newAgencyTier, setNewAgencyTier] = useState<'starter' | 'growth' | 'enterprise'>('growth');

  const [showNewClientForAgency, setShowNewClientForAgency] = useState<string | null>(null);
  const [newClientName, setNewClientName] = useState('');
  const [newClientIndustry, setNewClientIndustry] = useState('retail_supermarket');

  // Live API 200/403 route probe feedback
  const [routeProbe, setRouteProbe] = useState<RouteProbeResult | null>(null);

  const loadGovernance = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSuperAdminGovernance();
      setAgencies(data.agencies || []);
      setExpandedAgencies((prev) => {
        const next = { ...prev };
        for (const ag of data.agencies || []) {
          if (next[ag.id] === undefined) next[ag.id] = true;
        }
        return next;
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load module governance matrix.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGovernance();
  }, [loadGovernance]);

  const selectedAgency = useMemo(
    () => agencies.find((a) => a.id === scope.agencyId) || agencies[0] || null,
    [agencies, scope.agencyId]
  );

  const selectedClient = useMemo(() => {
    if (scope.kind !== 'client' || !selectedAgency) return null;
    return selectedAgency.clients.find((c) => c.id === scope.clientId) || null;
  }, [scope, selectedAgency]);

  // Synchronize draft when switching scope or refreshing server snapshot
  useEffect(() => {
    setIsDirty(false);
    setRouteProbe(null);
    if (scope.kind === 'agency' && selectedAgency) {
      setAgencyDraft(JSON.parse(JSON.stringify(selectedAgency.policy.modules)));
      setClientDraft({});
    } else if (scope.kind === 'client' && selectedClient) {
      setAgencyDraft(null);
      setClientDraft(JSON.parse(JSON.stringify(selectedClient.override?.modules || {})));
    }
  }, [scope, selectedAgency, selectedClient]);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MODULE_SERVICE_CATALOG.filter((mod) => {
      if (categoryFilter !== 'all' && mod.category !== categoryFilter) return false;
      if (!q) return true;
      if (
        mod.name.toLowerCase().includes(q) ||
        mod.description.toLowerCase().includes(q) ||
        mod.id.toLowerCase().includes(q)
      ) {
        return true;
      }
      return mod.submodules.some(
        (sub) =>
          sub.label.toLowerCase().includes(q) ||
          sub.description.toLowerCase().includes(q) ||
          sub.id.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, categoryFilter]);

  const toggleAgencyModule = (moduleId: ModuleServiceId) => {
    if (!agencyDraft) return;
    const current = agencyDraft[moduleId];
    const nextEnabled = !current.enabled;
    const nextSubs: Record<string, boolean> = {};
    for (const sub of MODULE_SERVICE_CATALOG.find((m) => m.id === moduleId)?.submodules || []) {
      nextSubs[sub.id] = nextEnabled;
    }
    setAgencyDraft({
      ...agencyDraft,
      [moduleId]: { enabled: nextEnabled, submodules: nextSubs },
    });
    setIsDirty(true);
  };

  const toggleAgencySubmodule = (moduleId: ModuleServiceId, submoduleId: string) => {
    if (!agencyDraft) return;
    const current = agencyDraft[moduleId];
    const nextSubVal = !current.submodules[submoduleId];
    const nextSubs = { ...current.submodules, [submoduleId]: nextSubVal };
    const anySubEnabled = Object.values(nextSubs).some(Boolean);
    setAgencyDraft({
      ...agencyDraft,
      [moduleId]: {
        enabled: nextSubVal ? true : anySubEnabled,
        submodules: nextSubs,
      },
    });
    setIsDirty(true);
  };

  const toggleClientModule = (moduleId: ModuleServiceId) => {
    if (!selectedAgency) return;
    const agencyAllowed = Boolean(selectedAgency.policy.modules[moduleId]?.enabled);
    if (!agencyAllowed) return; // Enforces Agency Ceiling

    const currentOverride = clientDraft[moduleId];
    const currentEffective =
      typeof currentOverride?.enabled === 'boolean' ? currentOverride.enabled : true;
    const nextVal = !currentEffective;

    const nextDraft = { ...clientDraft };
    if (nextVal === true && !currentOverride?.submodules) {
      delete nextDraft[moduleId];
    } else {
      nextDraft[moduleId] = {
        ...(currentOverride || {}),
        enabled: nextVal,
      };
    }
    setClientDraft(nextDraft);
    setIsDirty(true);
  };

  const toggleClientSubmodule = (moduleId: ModuleServiceId, submoduleId: string) => {
    if (!selectedAgency) return;
    const agencyMod = selectedAgency.policy.modules[moduleId];
    const agencySubAllowed = Boolean(agencyMod?.enabled && agencyMod?.submodules?.[submoduleId]);
    if (!agencySubAllowed) return; // Enforces Agency Ceiling

    const currentOverride = clientDraft[moduleId] || {};
    const currentSubVal =
      typeof currentOverride.submodules?.[submoduleId] === 'boolean'
        ? currentOverride.submodules[submoduleId]
        : true;
    const nextSubVal = !currentSubVal;

    const nextSubs = {
      ...(currentOverride.submodules || {}),
      [submoduleId]: nextSubVal,
    };

    setClientDraft({
      ...clientDraft,
      [moduleId]: {
        ...currentOverride,
        enabled: nextSubVal ? true : currentOverride.enabled,
        submodules: nextSubs,
      },
    });
    setIsDirty(true);
  };

  const handleSave = async () => {
    if (!selectedAgency) return;
    setSaving(true);
    setNotice(null);
    try {
      if (scope.kind === 'agency' && agencyDraft) {
        const resp = await authorizedFetch(
          `/api/platform/modules/agencies/${encodeURIComponent(selectedAgency.id)}/policy`,
          {
            method: 'PUT',
            body: JSON.stringify({ modules: agencyDraft }),
          }
        );
        const data = await resp.json();
        if (!resp.ok) throw new Error(data?.error || 'Failed to save agency module policy.');
        setAgencies(data.governance?.agencies || []);
        setIsDirty(false);
        setNotice({
          type: 'ok',
          text: `Saved Agency ceiling for "${selectedAgency.name}" (v${data.policy?.version}). Affects ${selectedAgency.clients.length} client workspace(s) under this agency only.`,
        });
        broadcastModuleEntitlementsUpdated();
      } else if (scope.kind === 'client' && selectedClient) {
        const resp = await authorizedFetch(
          `/api/platform/modules/clients/${encodeURIComponent(selectedClient.id)}/overrides`,
          {
            method: 'PUT',
            body: JSON.stringify({ modules: clientDraft }),
          }
        );
        const data = await resp.json();
        if (!resp.ok) throw new Error(data?.error || 'Failed to save client overrides.');
        setAgencies(data.governance?.agencies || []);
        setIsDirty(false);
        setNotice({
          type: 'ok',
          text: `Saved isolated overrides for "${selectedClient.name}" (${data.effective?.enabledModuleCount}/${data.effective?.totalModuleCount} modules active). Sibling clients and other agencies untouched.`,
        });
        broadcastModuleEntitlementsUpdated();
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleApplyPreset = async (presetId: string) => {
    if (!selectedAgency || scope.kind !== 'agency') return;
    setSaving(true);
    setNotice(null);
    try {
      const resp = await authorizedFetch(
        `/api/platform/modules/agencies/${encodeURIComponent(selectedAgency.id)}/preset`,
        {
          method: 'POST',
          body: JSON.stringify({ presetId }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Failed to apply bundle preset.');
      setAgencies(data.governance?.agencies || []);
      setIsDirty(false);
      setNotice({
        type: 'ok',
        text: `Applied bundle preset to "${selectedAgency.name}".`,
      });
      broadcastModuleEntitlementsUpdated();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Preset update failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetClientOverrides = async () => {
    if (!selectedClient) return;
    setSaving(true);
    setNotice(null);
    try {
      const resp = await authorizedFetch(
        `/api/platform/modules/clients/${encodeURIComponent(selectedClient.id)}/overrides`,
        { method: 'DELETE' }
      );
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Failed to reset client overrides.');
      setAgencies(data.governance?.agencies || []);
      setClientDraft({});
      setIsDirty(false);
      setNotice({
        type: 'ok',
        text: `Reset "${selectedClient.name}" to inherit all active modules from "${selectedAgency?.name}".`,
      });
      broadcastModuleEntitlementsUpdated();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Reset failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleBulkToggleDomain = async (domain: ModuleDomainCategory, enabled: boolean) => {
    if (!selectedAgency) return;
    setSaving(true);
    setNotice(null);
    const domainMeta = MODULE_DOMAIN_META[domain];
    try {
      if (scope.kind === 'agency') {
        const res = await bulkToggleAgencyDomainRequest(selectedAgency.id, domain, enabled);
        await loadGovernance();
        setIsDirty(false);
        setNotice({
          type: 'ok',
          text: `${enabled ? 'Enabled' : 'Disabled'} all ${res.affectedModules.length} modules in "${domainMeta.label}" for agency "${selectedAgency.name}". Other agencies untouched.`,
        });
      } else if (scope.kind === 'client' && selectedClient) {
        const res = await bulkToggleClientDomainRequest(selectedClient.id, domain, enabled);
        await loadGovernance();
        setIsDirty(false);
        setNotice({
          type: 'ok',
          text: `${enabled ? 'Enabled' : 'Disabled'} ${res.affectedModules.length} modules in "${domainMeta.label}" for client "${selectedClient.name}" (respecting agency ceiling). Sibling clients untouched.`,
        });
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Domain bulk toggle failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgencyName.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const resp = await authorizedFetch('/api/platform/modules/agencies', {
        method: 'POST',
        body: JSON.stringify({ name: newAgencyName.trim(), planTier: newAgencyTier }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Unable to create agency.');
      setNewAgencyName('');
      setShowNewAgencyForm(false);
      await loadGovernance();
      setScope({ kind: 'agency', agencyId: data.agency.id });
      setNotice({ type: 'ok', text: `Created agency "${data.agency.name}".` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Agency creation failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showNewClientForAgency || !newClientName.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const resp = await authorizedFetch('/api/platform/modules/clients', {
        method: 'POST',
        body: JSON.stringify({
          agencyId: showNewClientForAgency,
          name: newClientName.trim(),
          industryPackId: newClientIndustry,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Unable to create client.');
      const targetAgencyId = showNewClientForAgency;
      setNewClientName('');
      setShowNewClientForAgency(null);
      await loadGovernance();
      setScope({ kind: 'client', agencyId: targetAgencyId, clientId: data.client.id });
      setNotice({ type: 'ok', text: `Created isolated client workspace "${data.client.name}".` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Client creation failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleProbeServiceRoute = async (moduleId: ModuleServiceId) => {
    const targetTenantId =
      scope.kind === 'client' && selectedClient
        ? selectedClient.tenantId
        : selectedAgency?.clients[0]?.tenantId || activeWorkspaceTenant;

    try {
      const resp = await authorizedFetch(`/api/services/${moduleId}/status`, {
        headers: { 'X-Tenant-ID': targetTenantId },
      });
      const body = await resp.json().catch(() => ({}));
      setRouteProbe({
        moduleId,
        status: resp.status,
        code: body?.code,
        detail:
          resp.status === 200
            ? `HTTP 200 Allowed for ${targetTenantId} (${(body.enabledSubmodules || []).length} submodules active)`
            : `HTTP ${resp.status} ${body?.code || 'FORBIDDEN'} — ${body?.error || 'Module blocked by entitlement guard'}`,
      });
    } catch (err: any) {
      setRouteProbe({
        moduleId,
        status: 0,
        detail: err?.message || 'Route probe failed.',
      });
    }
  };

  const handleActivateClientContext = (tenantId: string, clientName: string) => {
    switchActiveClientWorkspace(tenantId);
    setActiveWorkspaceTenant(tenantId);
    onClientWorkspaceSwitched?.(tenantId, clientName);
    setNotice({
      type: 'ok',
      text: `Active workspace context switched to "${clientName}" (${tenantId}). Workspace sidebar and API routes now reflect its isolated module entitlements.`,
    });
  };

  return (
    <div
      data-testid="superadmin-module-control-matrix"
      className="space-y-4 text-neutral-900 dark:text-neutral-100"
    >
      {/* Top Bar */}
      {!compactHeader && (
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-neutral-900 dark:text-white">
              Modular Services Governance Matrix
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              Agency Ceiling with Per-Client Overrides · {BLUEPRINT_32_MODULES.length} Blueprint Modules + {SPECIALIZED_ADDON_MODULES.length} Add-Ons ({MODULE_SERVICE_CATALOG.length} Standalone Services) · UI + HTTP 403 Enforcement
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <div className="inline-flex items-center p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900">
              <button
                type="button"
                data-testid="superadmin-view-governance-matrix"
                onClick={() => setViewMode('matrix')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'matrix'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                32-Module Matrix
              </button>
              <button
                type="button"
                data-testid="superadmin-view-submodule-controls"
                onClick={() => setViewMode('controls')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'controls'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                Submodule Controls
              </button>
            </div>
            <button
              type="button"
              onClick={() => void loadGovernance()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowNewAgencyForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" />
              New Agency
            </button>
          </div>
        </div>
      )}

      {/* Status Notice */}
      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs ${
            notice.type === 'ok'
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900/60 text-red-900 dark:text-red-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline New Agency Form */}
      {showNewAgencyForm && (
        <form
          onSubmit={handleCreateAgency}
          className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              Agency Name
            </label>
            <input
              type="text"
              value={newAgencyName}
              onChange={(e) => setNewAgencyName(e.target.value)}
              placeholder="e.g., Horizon Retail Partners"
              required
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
            />
          </div>
          <div className="w-40">
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
              Plan Tier
            </label>
            <select
              value={newAgencyTier}
              onChange={(e) =>
                setNewAgencyTier(e.target.value as 'starter' | 'growth' | 'enterprise')
              }
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
            >
              <option value="starter">Starter</option>
              <option value="growth">Growth</option>
              <option value="enterprise">Enterprise</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-medium rounded-lg text-white whitespace-nowrap shrink-0 cursor-pointer"
            style={{ backgroundColor: accentColor }}
          >
            Create Agency
          </button>
          <button
            type="button"
            onClick={() => setShowNewAgencyForm(false)}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Primary View: 32-Module Cross-Tenant GovernanceMatrix OR Detailed Submodule Controls */}
      {viewMode === 'matrix' ? (
        <GovernanceMatrix
          accentColor={accentColor}
          onGovernanceUpdated={() => void loadGovernance()}
        />
      ) : (
        <div className="flex flex-col lg:flex-row gap-4 items-start">
        {/* Left Scope Rail */}
        <aside
          aria-label="Agencies and Clients"
          className="w-full lg:w-[272px] shrink-0 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden"
        >
          <div className="px-3.5 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-neutral-500" />
              Agencies & Clients
            </span>
            <span className="text-[11px] font-mono tabular-nums text-neutral-500">
              {agencies.length} agencies
            </span>
          </div>

          <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-[620px] overflow-y-auto">
            {loading && agencies.length === 0 ? (
              <div className="p-4 space-y-2">
                <div className="h-8 rounded bg-neutral-100 dark:bg-neutral-900 animate-pulse" />
                <div className="h-8 rounded bg-neutral-100 dark:bg-neutral-900 animate-pulse" />
              </div>
            ) : (
              agencies.map((agency) => {
                const isAgencySelected =
                  scope.kind === 'agency' && scope.agencyId === agency.id;
                const isExpanded = expandedAgencies[agency.id] ?? true;

                return (
                  <div key={agency.id} className="bg-white dark:bg-neutral-950">
                    {/* Agency Row */}
                    <div
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                        isAgencySelected
                          ? 'bg-neutral-100 dark:bg-neutral-900'
                          : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedAgencies((prev) => ({
                            ...prev,
                            [agency.id]: !isExpanded,
                          }))
                        }
                        className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                        aria-label={`Toggle ${agency.name} clients`}
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setScope({ kind: 'agency', agencyId: agency.id })}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                        data-testid={`scope-agency-${agency.id}`}
                      >
                        <div className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                          {agency.name}
                        </div>
                        <div className="text-[11px] text-neutral-500 flex items-center gap-1.5 mt-0.5">
                          <span className="capitalize">{agency.planTier}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {agency.enabledModuleCount}/{agency.totalModuleCount} ceiling
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setShowNewClientForAgency(
                            showNewClientForAgency === agency.id ? null : agency.id
                          )
                        }
                        title={`Add client under ${agency.name}`}
                        className="p-1.5 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Inline Add Client Form */}
                    {showNewClientForAgency === agency.id && (
                      <form
                        onSubmit={handleCreateClient}
                        className="px-3 py-2.5 bg-neutral-50 dark:bg-neutral-900/80 border-t border-neutral-200 dark:border-neutral-800 space-y-2"
                      >
                        <input
                          type="text"
                          value={newClientName}
                          onChange={(e) => setNewClientName(e.target.value)}
                          placeholder="New client business name"
                          required
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
                        />
                        <select
                          value={newClientIndustry}
                          onChange={(e) => setNewClientIndustry(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
                        >
                          <option value="retail_supermarket">Retail & Supermarket</option>
                          <option value="digital_agency">Digital Agency</option>
                          <option value="solo_consultant">Consulting & Services</option>
                          <option value="manufacturing_erp">Manufacturing</option>
                          <option value="clinic_hospital">Clinic & Pharma</option>
                        </select>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="submit"
                            disabled={saving}
                            className="flex-1 py-1.5 text-xs font-medium rounded text-white cursor-pointer"
                            style={{ backgroundColor: accentColor }}
                          >
                            Add Client
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowNewClientForAgency(null)}
                            className="px-2.5 py-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Nested Clients */}
                    {isExpanded && (
                      <div className="bg-neutral-50/50 dark:bg-neutral-950/60 border-t border-neutral-100 dark:border-neutral-900">
                        {agency.clients.length === 0 ? (
                          <div className="px-7 py-2.5 text-[11px] text-neutral-500">
                            No clients yet. Click + to add one.
                          </div>
                        ) : (
                          agency.clients.map((client) => {
                            const isClientSelected =
                              scope.kind === 'client' && scope.clientId === client.id;
                            const isCurrentActiveWorkspace =
                              activeWorkspaceTenant === client.tenantId;
                            const overrideCount = Object.keys(client.override?.modules || {}).length;

                            return (
                              <div
                                key={client.id}
                                className={`pl-7 pr-3 py-2 border-t border-neutral-100 dark:border-neutral-900 flex items-center justify-between gap-2 transition-colors ${
                                  isClientSelected
                                    ? 'bg-amber-50/70 dark:bg-amber-950/25'
                                    : 'hover:bg-neutral-100/70 dark:hover:bg-neutral-900/50'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setScope({
                                      kind: 'client',
                                      agencyId: agency.id,
                                      clientId: client.id,
                                    })
                                  }
                                  className="flex-1 text-left min-w-0 cursor-pointer"
                                  data-testid={`scope-client-${client.id}`}
                                >
                                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                                    {client.name}
                                  </div>
                                  <div className="text-[11px] text-neutral-500 flex items-center gap-1.5 mt-0.5">
                                    <span className="font-mono tabular-nums">
                                      {client.effective.enabledModuleCount}/
                                      {client.effective.totalModuleCount} on
                                    </span>
                                    {overrideCount > 0 && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="text-amber-700 dark:text-amber-400">
                                          {overrideCount} override{overrideCount > 1 ? 's' : ''}
                                        </span>
                                      </>
                                    )}
                                    {isCurrentActiveWorkspace && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                          Live
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Entitlement Matrix */}
        <section className="flex-1 min-w-0 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
          {/* Contextual Breadcrumb & Primary Actions */}
          <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 bg-neutral-50/70 dark:bg-neutral-900/40">
            <div className="min-w-0">
              <div className="text-xs text-neutral-500 flex items-center gap-1.5 flex-wrap">
                <span>SuperAdmin</span>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-neutral-800 dark:text-neutral-200">
                  {selectedAgency?.name || 'Agency'}
                </span>
                {scope.kind === 'client' && selectedClient && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span className="font-semibold text-neutral-950 dark:text-white">
                      {selectedClient.name}
                    </span>
                  </>
                )}
              </div>
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                {scope.kind === 'agency'
                  ? 'Editing Agency Ceiling — modules disabled here are locked off for all clients under this agency.'
                  : `Editing Per-Client Overrides (${selectedClient?.tenantId}) — changes apply strictly to this client without affecting siblings.`}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {scope.kind === 'client' && selectedClient && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      handleActivateClientContext(selectedClient.tenantId, selectedClient.name)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0 cursor-pointer"
                    data-testid="switch-workspace-client-btn"
                  >
                    <Users className="w-3.5 h-3.5" />
                    {activeWorkspaceTenant === selectedClient.tenantId
                      ? 'Active in Workspace'
                      : 'Switch Workspace to Client'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResetClientOverrides()}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Overrides
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!isDirty || saving}
                data-testid="save-module-entitlements-btn"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg text-white disabled:opacity-45 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: accentColor }}
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : isDirty ? 'Save Entitlements' : 'Saved'}
              </button>
            </div>
          </div>

          {/* Bundle Presets (Agency Ceiling Mode) */}
          {scope.kind === 'agency' && selectedAgency && (
            <div className="px-4 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center gap-2 bg-white dark:bg-neutral-950">
              <span className="text-[11px] font-medium text-neutral-500 mr-1">
                Quick Ceiling Presets:
              </span>
              {MODULE_BUNDLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={saving}
                  onClick={() => void handleApplyPreset(preset.id)}
                  title={preset.description}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="px-4 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter modules or submodules..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto p-0.5 bg-neutral-100 dark:bg-neutral-900 rounded-lg">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                All ({MODULE_SERVICE_CATALOG.length})
              </button>
              {(Object.keys(MODULE_CATEGORY_LABELS) as ModuleDomainCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {MODULE_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          {/* Live Route Probe Banner */}
          {routeProbe && (
            <div
              data-testid="module-route-probe-result"
              className={`px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2 text-xs font-mono ${
                routeProbe.status === 200
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300'
              }`}
            >
              <span>
                GET /api/services/{routeProbe.moduleId}/status → {routeProbe.detail}
              </span>
              <button
                type="button"
                onClick={() => setRouteProbe(null)}
                className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="Close probe result"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Module Rows Grouped by 5 Blueprint Domains + Specialized Add-Ons */}
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-[600px] overflow-y-auto">
            {MODULE_DOMAIN_ORDER.map((domainKey) => {
              const domainModules = filteredModules.filter((m) => m.category === domainKey);
              if (domainModules.length === 0) return null;
              const domainMeta = MODULE_DOMAIN_META[domainKey];
              const isDomainExpanded = expandedDomains[domainKey] ?? true;

              const domainEnabledCount = domainModules.filter((manifest) => {
                if (scope.kind === 'agency' && agencyDraft) {
                  return Boolean(agencyDraft[manifest.id]?.enabled);
                }
                if (scope.kind === 'client' && selectedAgency) {
                  const agencyAllowed = Boolean(selectedAgency.policy.modules[manifest.id]?.enabled);
                  const overrideEntry = clientDraft[manifest.id];
                  const clientAllowed =
                    typeof overrideEntry?.enabled === 'boolean' ? overrideEntry.enabled : true;
                  return agencyAllowed && clientAllowed;
                }
                return true;
              }).length;

              return (
                <div key={domainKey} data-testid={`domain-group-${domainKey}`}>
                  {/* Domain Group Header with Per-Domain Bulk Enable / Disable */}
                  <div className="px-4 py-2.5 bg-neutral-50 dark:bg-neutral-900/70 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200/80 dark:border-neutral-800">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDomains((prev) => ({
                          ...prev,
                          [domainKey]: !isDomainExpanded,
                        }))
                      }
                      className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
                    >
                      {isDomainExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                        {domainMeta.label}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-neutral-500 shrink-0">
                        {domainEnabledCount}/{domainModules.length} active
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={saving}
                        data-testid={`domain-enable-all-${domainKey}`}
                        onClick={() => void handleBulkToggleDomain(domainKey, true)}
                        className="px-2 py-1 text-[11px] font-medium rounded border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-neutral-950 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Enable All
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        data-testid={`domain-disable-all-${domainKey}`}
                        onClick={() => void handleBulkToggleDomain(domainKey, false)}
                        className="px-2 py-1 text-[11px] font-medium rounded border border-red-200 dark:border-red-900/60 bg-white dark:bg-neutral-950 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Disable All
                      </button>
                    </div>
                  </div>

                  {isDomainExpanded && (
                    <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {domainModules.map((manifest) => {
                        const isExpanded = expandedModules[manifest.id] ?? false;

                        // Resolve current display state depending on Agency vs Client mode
                        let isEnabled = true;
                        let isBlockedByCeiling = false;
                        let isClientOverride = false;
                        let activeSubCount = 0;

                        if (scope.kind === 'agency' && agencyDraft) {
                          const modState = agencyDraft[manifest.id];
                          isEnabled = Boolean(modState?.enabled);
                          activeSubCount = manifest.submodules.filter(
                            (s) => isEnabled && Boolean(modState?.submodules?.[s.id])
                          ).length;
                        } else if (scope.kind === 'client' && selectedAgency) {
                          const agencyMod = selectedAgency.policy.modules[manifest.id];
                          const agencyAllowed = Boolean(agencyMod?.enabled);
                          isBlockedByCeiling = !agencyAllowed;
                          const overrideEntry = clientDraft[manifest.id];
                          const hasExplicitModOverride = typeof overrideEntry?.enabled === 'boolean';
                          const clientModAllowed = hasExplicitModOverride
                            ? Boolean(overrideEntry?.enabled)
                            : true;
                          isEnabled = agencyAllowed && clientModAllowed;
                          isClientOverride =
                            agencyAllowed &&
                            (hasExplicitModOverride ||
                              Boolean(
                                overrideEntry?.submodules &&
                                  Object.keys(overrideEntry.submodules).length > 0
                              ));
                          activeSubCount = manifest.submodules.filter((sub) => {
                            const agSub = Boolean(agencyMod?.enabled && agencyMod?.submodules?.[sub.id]);
                            const clSub =
                              typeof overrideEntry?.submodules?.[sub.id] === 'boolean'
                                ? Boolean(overrideEntry.submodules[sub.id])
                                : true;
                            return isEnabled && agSub && clSub;
                          }).length;
                          if (activeSubCount === 0) {
                            isEnabled = false;
                          }
                        }

                        const statusText = isBlockedByCeiling
                          ? 'Blocked by Agency Ceiling'
                          : !isEnabled
                            ? isClientOverride
                              ? 'Disabled (Client Override)'
                              : 'Disabled'
                            : activeSubCount < manifest.submodules.length
                              ? `Partial (${activeSubCount}/${manifest.submodules.length})`
                              : isClientOverride
                                ? 'Enabled (Customized)'
                                : 'Enabled';

                        const statusColorClass = isBlockedByCeiling || !isEnabled
                          ? 'text-red-700 dark:text-red-400'
                          : activeSubCount < manifest.submodules.length || isClientOverride
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400';

                        return (
                          <div key={manifest.id} data-testid={`module-row-${manifest.id}`}>
                            <div className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-neutral-50/80 dark:hover:bg-neutral-900/40 transition-colors">
                              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedModules((prev) => ({
                                      ...prev,
                                      [manifest.id]: !isExpanded,
                                    }))
                                  }
                                  className="mt-0.5 p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                                  aria-label={`Expand ${manifest.name} submodules`}
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-4 h-4" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4" />
                                  )}
                                </button>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                                      {manifest.blueprintNumber ? `#${manifest.blueprintNumber}` : 'ADD-ON'}
                                    </span>
                                    <span className="text-sm font-semibold text-neutral-900 dark:text-white">
                                      {manifest.name}
                                    </span>
                                    <span className="text-[11px] font-mono text-neutral-500">
                                      {manifest.serviceBasePath}
                                    </span>
                                  </div>
                                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                                    {manifest.ownsResponsibility}
                                  </p>
                                  <div className="flex items-center gap-2 text-[11px] mt-1 flex-wrap">
                                    <span className={`font-medium ${statusColorClass}`}>
                                      {isBlockedByCeiling && (
                                        <Lock className="w-3 h-3 inline mr-1 -mt-0.5" />
                                      )}
                                      {statusText}
                                    </span>
                                    <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="font-mono tabular-nums text-neutral-500">
                                      {activeSubCount}/{manifest.submodules.length} submodules
                                    </span>
                                    <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
                                      ·
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => void handleProbeServiceRoute(manifest.id)}
                                      className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white underline underline-offset-2 cursor-pointer"
                                    >
                                      Test API Route
                                    </button>
                                  </div>
                                </div>
                              </div>

                    {/* Accessible Module Switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isEnabled}
                      aria-label={`Toggle ${manifest.name}`}
                      disabled={isBlockedByCeiling}
                      data-testid={`toggle-module-${manifest.id}`}
                      onClick={() =>
                        scope.kind === 'agency'
                          ? toggleAgencyModule(manifest.id)
                          : toggleClientModule(manifest.id)
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                        isBlockedByCeiling
                          ? 'opacity-40 cursor-not-allowed bg-neutral-200 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700'
                          : isEnabled
                            ? 'bg-emerald-600 border-emerald-600 cursor-pointer'
                            : 'bg-neutral-200 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 cursor-pointer'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          isEnabled ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Expanded Submodules (2-5 per modular service) */}
                  {isExpanded && (
                    <div className="bg-neutral-50/70 dark:bg-neutral-900/35 border-t border-neutral-100 dark:border-neutral-900 divide-y divide-neutral-100 dark:divide-neutral-900">
                      {manifest.submodules.map((sub) => {
                        let subEnabled = false;
                        let subLockedByCeiling = false;

                        if (scope.kind === 'agency' && agencyDraft) {
                          const modState = agencyDraft[manifest.id];
                          subEnabled = Boolean(modState?.enabled && modState?.submodules?.[sub.id]);
                        } else if (scope.kind === 'client' && selectedAgency) {
                          const agencyMod = selectedAgency.policy.modules[manifest.id];
                          const agencySubAllowed = Boolean(
                            agencyMod?.enabled && agencyMod?.submodules?.[sub.id]
                          );
                          subLockedByCeiling = !agencySubAllowed;
                          const overrideEntry = clientDraft[manifest.id];
                          const clientModAllowed =
                            typeof overrideEntry?.enabled === 'boolean'
                              ? overrideEntry.enabled
                              : true;
                          const clientSubAllowed =
                            typeof overrideEntry?.submodules?.[sub.id] === 'boolean'
                              ? overrideEntry.submodules[sub.id]
                              : true;
                          subEnabled = agencySubAllowed && clientModAllowed && clientSubAllowed;
                        }

                        return (
                          <div
                            key={sub.id}
                            className="pl-11 pr-4 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                                  {sub.label}
                                </span>
                                <span className="text-[11px] font-mono text-neutral-500">
                                  {sub.id}
                                </span>
                                {subLockedByCeiling && (
                                  <span className="text-[11px] text-red-700 dark:text-red-400">
                                    · Locked by agency ceiling
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                                {sub.description}
                              </p>
                            </div>

                            <button
                              type="button"
                              role="switch"
                              aria-checked={subEnabled}
                              aria-label={`Toggle ${sub.label}`}
                              disabled={subLockedByCeiling}
                              data-testid={`toggle-submodule-${sub.id}`}
                              onClick={() =>
                                scope.kind === 'agency'
                                  ? toggleAgencySubmodule(manifest.id, sub.id)
                                  : toggleClientSubmodule(manifest.id, sub.id)
                              }
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                                subLockedByCeiling
                                  ? 'opacity-40 cursor-not-allowed bg-neutral-200 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700'
                                  : subEnabled
                                    ? 'bg-emerald-600 border-emerald-600 cursor-pointer'
                                    : 'bg-neutral-200 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 cursor-pointer'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                  subEnabled ? 'translate-x-4' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredModules.length === 0 && (
              <div className="px-6 py-10 text-center text-xs text-neutral-500">
                No modular services match "{searchQuery}". Clear your search filter to see all{' '}
                {MODULE_SERVICE_CATALOG.length} services.
              </div>
            )}
          </div>

          {/* Footer Isolation Note */}
          <div className="px-4 py-2.5 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              System-required modules (Business Setup & Platform Governance) remain always accessible to prevent admin lockout.
            </span>
            <span className="font-mono tabular-nums flex items-center gap-1">
              <Server className="w-3 h-3" />
              Active tenant: {activeWorkspaceTenant}
            </span>
          </div>
        </section>
      </div>
      )}
    </div>
  );
};
