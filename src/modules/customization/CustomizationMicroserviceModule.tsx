import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  Download,
  Flag,
  GitCompare,
  Palette,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Upload,
  Webhook,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';

type CustomTabId = 'branding_theme' | 'fields_rules' | 'flags_rollout' | 'diff_rollback';

interface CustomizationMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const CustomizationMicroserviceModule: React.FC<CustomizationMicroserviceModuleProps> = ({
  enabledSubmodules,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<CustomTabId>('branding_theme');

  // Branding, Theme, Localization & Terminology form state
  const [brandName, setBrandName] = useState('');
  const [primaryHex, setPrimaryHex] = useState('#2563EB');
  const [secondaryHex, setSecondaryHex] = useState('#0D9488');
  const [accentHex, setAccentHex] = useState('#F97316');
  const [language, setLanguage] = useState('en-US');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [currency, setCurrency] = useState('INR');
  const [termCustomer, setTermCustomer] = useState('Client Account');
  const [termDeal, setTermDeal] = useState('Opportunity');

  // Custom Field & Sandboxed Rule Dry-Run
  const [cfEntity, setCfEntity] = useState('opportunity');
  const [cfKey, setCfKey] = useState('');
  const [cfLabel, setCfLabel] = useState('');
  const [cfType, setCfType] = useState('text');
  const [cfRequired, setCfRequired] = useState(false);
  const [dryRunDiscount, setDryRunDiscount] = useState('25');
  const [dryRunResult, setDryRunResult] = useState<any>(null);

  // Extension Point creation
  const [extName, setExtName] = useState('');
  const [extUrl, setExtUrl] = useState('https://hooks.partner.example/events');
  const [extEvent, setExtEvent] = useState('sales.opportunity.won');

  // Feature Flag creation & evaluation
  const [flagKey, setFlagKey] = useState('');
  const [flagName, setFlagName] = useState('');
  const [flagRollout, setFlagRollout] = useState(50);
  const [flagCohort, setFlagCohort] = useState('enterprise_early_access');
  const [evalSubject, setEvalSubject] = useState('user-42');
  const [flagEvalResult, setFlagEvalResult] = useState<any>(null);

  // Diff & Import/Export
  const [diffResult, setDiffResult] = useState<any>(null);
  const [importJson, setImportJson] = useState('');

  // Layout Studio & Migration Plan state
  const [oppFormSections, setOppFormSections] = useState('Core Details, Qualification & MEDDIC, Commercial Terms');
  const [oppTableCols, setOppTableCols] = useState('title, stage, amount, owner, closeDate');
  const [navOrderText, setNavOrderText] = useState('overview, crm, sales, ecommerce, bookings, cms, landing_cms, customization, surveys');
  const [dashRefreshSec, setDashRefreshSec] = useState(60);
  const [targetSchemaVer, setTargetSchemaVer] = useState('2.3.0');

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch('/api/services/customization/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Customization studio.');
      setData(json);
      const cfg = json.config;
      if (cfg) {
        setBrandName(cfg.branding?.brandName || '');
        setPrimaryHex(cfg.theme?.primaryHex || '#2563EB');
        setSecondaryHex(cfg.theme?.secondaryHex || '#0D9488');
        setAccentHex(cfg.theme?.accentHex || '#F97316');
        setLanguage(cfg.localization?.language || 'en-US');
        setTimezone(cfg.localization?.timezone || 'Asia/Kolkata');
        setCurrency(cfg.localization?.currency || 'INR');
        setTermCustomer(cfg.terminology?.customer || 'Client Account');
        setTermDeal(cfg.terminology?.deal || 'Opportunity');
        if (cfg.layouts?.formSections?.opportunity) {
          setOppFormSections(cfg.layouts.formSections.opportunity.join(', '));
        }
        if (cfg.layouts?.tableColumns?.opportunities) {
          setOppTableCols(cfg.layouts.tableColumns.opportunities.join(', '));
        }
        if (cfg.layouts?.navigationOrder) {
          setNavOrderText(cfg.layouts.navigationOrder.join(', '));
        }
        if (cfg.layouts?.dashboardRefreshSec) {
          setDashRefreshSec(Number(cfg.layouts.dashboardRefreshSec));
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Customization microservice.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authorizedFetch('/api/services/customization/branding', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branding: { brandName },
        theme: { primaryHex, secondaryHex, accentHex },
        localization: { language, timezone, currency },
        terminology: { customer: termCustomer, deal: termDeal },
        changeLabel: 'Updated branding, theme tokens & terminology',
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Schema validation failed.');
    notify(`Saved configuration v${json.config.configVersion} (schema validated).`);
    void loadOverview();
  };

  const handleSaveLayouts = async () => {
    const parseList = (raw: string) =>
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    const res = await authorizedFetch('/api/services/customization/layouts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        formSections: { opportunity: parseList(oppFormSections) },
        tableColumns: { opportunities: parseList(oppTableCols) },
        navigationOrder: parseList(navOrderText),
        dashboardRefreshSec: Number(dashRefreshSec) || 60,
        changeLabel: 'Updated Form, Table & Navigation Layout Studio',
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Layout update failed.');
    notify(`Saved Layout Studio as v${json.config.configVersion}.`);
    void loadOverview();
  };

  const handleGenerateMigrationPlan = async () => {
    const res = await authorizedFetch('/api/services/customization/versions/migration-plans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toSchemaVersion: targetSchemaVer }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to create migration plan.');
    notify(`Generated reversible migration plan -> schema ${json.plan.toSchemaVersion}.`);
    void loadOverview();
  };

  const handleApplyMigrationPlan = async (planId: string) => {
    const res = await authorizedFetch(`/api/services/customization/versions/migration-plans/${planId}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to apply migration plan.');
    notify(`Applied migration -> schema v${json.config.schemaVersion} (config v${json.config.configVersion}).`);
    void loadOverview();
  };

  const handleAddCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfKey.trim() || !cfLabel.trim()) return;
    const res = await authorizedFetch('/api/services/customization/fields', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entity: cfEntity,
        key: cfKey,
        label: cfLabel,
        type: cfType,
        required: cfRequired,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Custom field schema error.');
    setCfKey('');
    setCfLabel('');
    notify(`Added metadata field ${json.field.entity}.${json.field.key}.`);
    void loadOverview();
  };

  const handleDryRunRules = async () => {
    const res = await authorizedFetch('/api/services/customization/fields/rules/dry-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entity: 'opportunity',
        payload: {
          approval_tier: 'Director',
          requested_discount_pct: Number(dryRunDiscount),
          cfo_justification: '',
        },
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Dry run failed.');
    setDryRunResult(json.result);
  };

  const handleAddExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extName.trim()) return;
    const res = await authorizedFetch('/api/services/customization/fields/extensions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: extName,
        type: 'webhook',
        triggerEvent: extEvent,
        endpointUrl: extUrl,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Webhook extension rejected.');
    setExtName('');
    notify(`Registered approved webhook extension "${json.extension.name}".`);
    void loadOverview();
  };

  const handleSaveFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flagKey.trim()) return;
    const res = await authorizedFetch('/api/services/customization/flags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: flagKey,
        name: flagName || flagKey,
        rolloutPercent: flagRollout,
        targetCohorts: flagCohort ? [flagCohort] : [],
        enabled: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Failed to save feature flag.');
    setFlagKey('');
    setFlagName('');
    notify(`Saved feature flag "${json.flag.key}" at ${json.flag.rolloutPercent}% staged rollout.`);
    void loadOverview();
  };

  const handleToggleKillSwitch = async (key: string, currentActive: boolean) => {
    const res = await authorizedFetch(`/api/services/customization/flags/${key}/kill-switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        active: !currentActive,
        reason: !currentActive ? 'Operator engaged emergency kill switch' : 'Cleared after verification',
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Kill switch toggle failed.');
    notify(`Kill switch ${json.flag.killSwitchActive ? 'ENGAGED' : 'CLEARED'} for "${key}".`);
    void loadOverview();
  };

  const handleEvaluateFlag = async (key: string) => {
    const res = await authorizedFetch(`/api/services/customization/flags/${key}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subjectKey: evalSubject, cohorts: [flagCohort] }),
    });
    const json = await res.json();
    if (res.ok) setFlagEvalResult(json);
  };

  const handlePreviewDiff = async (version: number) => {
    const res = await authorizedFetch('/api/services/customization/versions/diff-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ compareVersion: version }),
    });
    const json = await res.json();
    if (res.ok) setDiffResult(json);
  };

  const handleRollback = async (version: number) => {
    const res = await authorizedFetch('/api/services/customization/versions/rollback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Rollback failed.');
    notify(`Rolled back tenant configuration to v${version} (now v${json.config.configVersion}).`);
    void loadOverview();
  };

  const handleExportConfig = async () => {
    const res = await authorizedFetch('/api/services/customization/versions/export');
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Export failed.');
    setImportJson(JSON.stringify(json.bundle, null, 2));
    notify(`Exported validated config v${json.configVersion} into editor below.`);
  };

  const handleImportConfig = async () => {
    if (!importJson.trim()) return;
    try {
      const parsed = JSON.parse(importJson);
      const res = await authorizedFetch('/api/services/customization/versions/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bundle: parsed, label: 'Imported JSON configuration bundle' }),
      });
      const json = await res.json();
      if (!res.ok) return setError(json.error || 'Import schema validation failed.');
      notify(`Imported config bundle as v${json.config.configVersion} (${json.diffCount} changes).`);
      void loadOverview();
    } catch {
      setError('Invalid JSON syntax in import bundle.');
    }
  };

  if (loading && !data) {
    return <div className="p-6 text-sm text-slate-600 dark:text-slate-300">Loading Customization Engine...</div>;
  }

  const cfg = data?.config;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Tenant Customization, Sandboxed Rules & Feature Governance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Branding & tokens · Metadata custom fields & dry-run rules · Staged rollout & kill switches · Diff, drift & rollback
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline ml-3">Dismiss</button>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Config Version', value: `v${cfg?.configVersion ?? 1}` },
          { label: 'Custom Fields', value: cfg?.customFields?.length ?? 0 },
          { label: 'Sandboxed Rules', value: cfg?.rules?.length ?? 0 },
          { label: 'Feature Flags', value: cfg?.featureFlags?.length ?? 0 },
          { label: 'Config Drift', value: `${data?.drift?.driftCount ?? 0} keys` },
          { label: 'Upgrade Check', value: data?.upgradeCheck?.status ?? 'compatible' },
        ].map((kpi) => (
          <div key={kpi.label} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1 capitalize">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Submodule Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'branding_theme' as const, sub: 'custom.branding_theme', label: 'Branding, Theme & Layouts', icon: Palette },
          { id: 'fields_rules' as const, sub: 'custom.fields_rules', label: 'Fields, Sandboxed Rules & Extensions', icon: Sliders },
          { id: 'flags_rollout' as const, sub: 'custom.flags_rollout', label: 'Flags, Cohorts & Kill Switches', icon: Flag },
          { id: 'diff_rollback' as const, sub: 'custom.diff_rollback', label: 'Diff, Rollback, Drift & Audit', icon: GitCompare },
        ].map((tab) => {
          const Icon = tab.icon;
          const enabled = isSubEnabled(tab.sub);
          return (
            <button
              key={tab.id}
              type="button"
              disabled={!enabled}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              } ${!enabled ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Branding, Theme, Localization, Terminology & Layouts */}
      {activeTab === 'branding_theme' && (
        <form
          onSubmit={handleSaveBranding}
          className="grid grid-cols-1 lg:grid-cols-2 gap-5"
        >
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Tenant Branding & Color Tokens
            </div>
            <div className="space-y-2 text-xs">
              <label className="block text-slate-500">Brand Display Name</label>
              <input
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div>
                  <label className="block text-slate-500 mb-1">Primary Hex</label>
                  <input value={primaryHex} onChange={(e) => setPrimaryHex(e.target.value)} className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Secondary Hex</label>
                  <input value={secondaryHex} onChange={(e) => setSecondaryHex(e.target.value)} className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Accent Hex</label>
                  <input value={accentHex} onChange={(e) => setAccentHex(e.target.value)} className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div>
                  <label className="block text-slate-500 mb-1">Language</label>
                  <input value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Timezone</label>
                  <input value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Currency</label>
                  <input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Domain Terminology & Layout Preferences
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Customer Label</label>
                <input value={termCustomer} onChange={(e) => setTermCustomer(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Deal Label</label>
                <input value={termDeal} onChange={(e) => setTermDeal(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
              </div>
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                Form, Table & Navigation Layout Studio
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Opportunity Form Sections (comma-separated)</label>
                <input value={oppFormSections} onChange={(e) => setOppFormSections(e.target.value)} className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Opportunities Table Columns</label>
                <input value={oppTableCols} onChange={(e) => setOppTableCols(e.target.value)} className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-slate-500 mb-1">Navigation Order</label>
                  <input value={navOrderText} onChange={(e) => setNavOrderText(e.target.value)} className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Refresh (sec)</label>
                  <input type="number" min={10} max={3600} value={dashRefreshSec} onChange={(e) => setDashRefreshSec(Number(e.target.value))} className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
              >
                Validate & Commit Branding
              </button>
              <button
                type="button"
                onClick={() => void handleSaveLayouts()}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              >
                Save Layout Studio
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: Metadata Custom Fields, Sandboxed Rules Dry-Run & Extension Points */}
      {activeTab === 'fields_rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            <form onSubmit={handleAddCustomField} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Add Metadata Custom Field ({cfg?.customFields?.length || 0})
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select value={cfEntity} onChange={(e) => setCfEntity(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white">
                  <option value="opportunity">opportunity</option>
                  <option value="customer">customer</option>
                  <option value="booking">booking</option>
                </select>
                <select value={cfType} onChange={(e) => setCfType(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white">
                  <option value="text">text</option>
                  <option value="number">number</option>
                  <option value="select">select</option>
                  <option value="date">date</option>
                  <option value="boolean">boolean</option>
                </select>
                <input value={cfKey} onChange={(e) => setCfKey(e.target.value)} placeholder="field_key (snake_case)" className="px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                <input value={cfLabel} onChange={(e) => setCfLabel(e.target.value)} placeholder="Display label" className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
              </div>
              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <input type="checkbox" checked={cfRequired} onChange={(e) => setCfRequired(e.target.checked)} /> Required field
                </label>
                <button type="submit" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium">
                  <Plus className="w-3.5 h-3.5" /> Add Field
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs pt-2">
                {(cfg?.customFields || []).map((f: any) => (
                  <div key={f.id} className="py-1.5 flex justify-between">
                    <span className="font-medium text-slate-900 dark:text-white">{f.entity}.{f.key} ({f.label})</span>
                    <span className="font-mono text-slate-500">{f.type}{f.required ? ' · req' : ''}</span>
                  </div>
                ))}
              </div>
            </form>

            {/* Extension Points */}
            <form onSubmit={handleAddExtension} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Webhook className="w-4 h-4" /> Approved Extension Points ({cfg?.extensionPoints?.length || 0})
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <input value={extName} onChange={(e) => setExtName(e.target.value)} placeholder="Webhook name" className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                <input value={extEvent} onChange={(e) => setExtEvent(e.target.value)} placeholder="Trigger event" className="px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
              </div>
              <div className="flex gap-2">
                <input value={extUrl} onChange={(e) => setExtUrl(e.target.value)} placeholder="https://hooks.partner.example/v1" className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                <button type="submit" className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0">
                  Register
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(cfg?.extensionPoints || []).map((ext: any) => (
                  <div key={ext.id} className="py-1.5">
                    <div className="font-medium text-slate-900 dark:text-white">{ext.name} · {ext.type}</div>
                    <div className="text-slate-500 font-mono">{ext.triggerEvent} {ext.endpointUrl ? `-> ${ext.endpointUrl}` : ''}</div>
                  </div>
                ))}
              </div>
            </form>
          </div>

          {/* Sandboxed Rule Dry-Run Engine */}
          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Play className="w-4 h-4" /> Constrained Sandboxed Rules Dry-Run Console
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Limits: max {cfg?.executionLimits?.maxRulesPerEval} rules · max {cfg?.executionLimits?.maxConditionsPerRule} conditions · {cfg?.executionLimits?.maxExecutionMs}ms budget
            </div>
            <div className="flex items-center gap-2 text-xs">
              <label className="text-slate-600 dark:text-slate-300">Test Opportunity Discount (%):</label>
              <input
                type="number"
                value={dryRunDiscount}
                onChange={(e) => setDryRunDiscount(e.target.value)}
                className="w-24 px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleDryRunRules()}
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium whitespace-nowrap shrink-0"
              >
                Run Sandboxed Dry-Run
              </button>
            </div>
            {dryRunResult && (
              <div className="space-y-2.5 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="font-mono text-slate-700 dark:text-slate-200">
                  Executed in {dryRunResult.executionMs}ms · Blocked Save: {String(dryRunResult.blockedSave)} · Required Fields: {dryRunResult.requiredFields.join(', ')}
                </div>
                {dryRunResult.validationErrors.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 space-y-1">
                    {dryRunResult.validationErrors.map((e: any, i: number) => (
                      <div key={i}>{e.field}: {e.message}</div>
                    ))}
                  </div>
                )}
                <div className="space-y-1.5">
                  {dryRunResult.ruleTraces.map((rt: any) => (
                    <div key={rt.ruleId} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {rt.ruleName} — {rt.triggered ? 'TRIGGERED' : 'SKIPPED'}
                      </div>
                      <div className="text-slate-500 mt-0.5">{rt.outcome}</div>
                      {rt.conditionTraces.map((ct: any, idx: number) => (
                        <div key={idx} className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {ct.explanation}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Feature Flags, Staged Rollout, Cohorts, Kill Switches & Tenant Entitlements */}
      {activeTab === 'flags_rollout' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <form onSubmit={handleSaveFlag} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Create or Update Feature Flag & Staged Rollout
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <input value={flagKey} onChange={(e) => setFlagKey(e.target.value)} placeholder="flag_key" className="px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                <input value={flagName} onChange={(e) => setFlagName(e.target.value)} placeholder="Flag Name" className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                <input type="number" min={0} max={100} value={flagRollout} onChange={(e) => setFlagRollout(Number(e.target.value))} className="px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                <select value={flagCohort} onChange={(e) => setFlagCohort(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white">
                  {(cfg?.cohorts || []).map((c: any) => (
                    <option key={c.key} value={c.key}>{c.name}</option>
                  ))}
                </select>
              </div>
              <button type="submit" className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900">
                Save Feature Flag
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
              {(cfg?.featureFlags || []).map((f: any) => (
                <div key={f.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {f.name} · <span className="font-mono text-slate-500">{f.key}</span>
                    </div>
                    <div className="text-slate-500 mt-0.5 font-mono">
                      Rollout: {f.rolloutPercent}% · Cohorts: {(f.targetCohorts || []).join(', ') || 'none'} · Kill Switch: {f.killSwitchActive ? 'ENGAGED' : 'OFF'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleEvaluateFlag(f.key)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                    >
                      Evaluate
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleKillSwitch(f.key, f.killSwitchActive)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-medium ${
                        f.killSwitchActive
                          ? 'bg-emerald-700 text-white'
                          : 'bg-red-600 text-white'
                      }`}
                    >
                      <AlertOctagon className="w-3 h-3" /> {f.killSwitchActive ? 'Clear Kill Switch' : 'Kill Switch'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Flag Evaluation Context
              </div>
              <input
                value={evalSubject}
                onChange={(e) => setEvalSubject(e.target.value)}
                placeholder="Subject / User ID"
                className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              {flagEvalResult && (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono">
                  {flagEvalResult.flagKey} -&gt; {flagEvalResult.evaluation?.enabled ? 'ENABLED' : 'DISABLED'} (bucket {flagEvalResult.evaluation?.bucketPercent}%) — {flagEvalResult.evaluation?.reason}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> Effective Tenant Entitlements
              </div>
              <div className="text-slate-600 dark:text-slate-300 font-mono">
                Agency: {data?.entitlements?.agencyName} · Enabled Modules: {data?.entitlements?.enabledModuleCount}/{data?.entitlements?.totalModuleCount} · Per-Module Overrides: {data?.perModuleCustomizationCount}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Versioning, Diff & Preview, Rollback, Drift, Migration Plans, Import/Export & Audit */}
      {activeTab === 'diff_rollback' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Configuration Versions, Diff & Safe Rollback ({data?.versions?.length || 0})
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-56 overflow-y-auto">
                {(data?.versions || []).map((v: any) => (
                  <div key={v.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">v{v.version} — {v.label}</div>
                      <div className="text-slate-500">{v.savedBy} · schema {v.schemaVersion}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => void handlePreviewDiff(v.version)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">
                        Diff
                      </button>
                      {v.version !== cfg?.configVersion && (
                        <button type="button" onClick={() => void handleRollback(v.version)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900">
                          <RotateCcw className="w-3 h-3" /> Rollback
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {diffResult && (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-1 max-h-36 overflow-y-auto">
                  <div>Diff v{diffResult.fromVersion} -&gt; v{diffResult.toVersion} ({diffResult.diffCount} changes)</div>
                  {(diffResult.diffs || []).map((d: any, i: number) => (
                    <div key={i}>[{d.changeType}] {d.path}: {JSON.stringify(d.before)} -&gt; {JSON.stringify(d.after)}</div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Upgrade Compatibility ({data?.upgradeCheck?.targetPlatformVersion}) & Drift Detection
              </div>
              <div className="font-mono text-slate-600 dark:text-slate-300">
                Status: {data?.upgradeCheck?.status} · Drifted Keys vs Baseline: {data?.drift?.driftCount ?? 0}
              </div>
              {(data?.upgradeCheck?.checks || []).map((c: any, idx: number) => (
                <div key={idx} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <span>{c.area}</span>
                  <span className="font-mono uppercase">{c.status}</span>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Configuration Migration Plans ({data?.migrationPlans?.length || 0})
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    value={targetSchemaVer}
                    onChange={(e) => setTargetSchemaVer(e.target.value)}
                    className="w-20 px-2 py-1 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleGenerateMigrationPlan()}
                    className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                  >
                    Generate Plan
                  </button>
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.migrationPlans || []).map((p: any) => (
                  <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-slate-900 dark:text-white">
                        v{p.fromSchemaVersion} → v{p.toSchemaVersion} ({p.steps?.length || 0} reversible steps)
                      </div>
                      <div className="text-slate-500 uppercase font-mono text-[11px]">{p.status}</div>
                    </div>
                    {p.status !== 'applied' && (
                      <button
                        type="button"
                        onClick={() => void handleApplyMigrationPlan(p.id)}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium"
                      >
                        Apply Migration
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Import/Export & Change Audit Log */}
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Schema-Validated Import / Export
                </span>
                <div className="flex gap-1.5 text-xs">
                  <button type="button" onClick={() => void handleExportConfig()} className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">
                    <Download className="w-3 h-3" /> Export JSON
                  </button>
                  <button type="button" onClick={() => void handleImportConfig()} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900">
                    <Upload className="w-3 h-3" /> Import JSON
                  </button>
                </div>
              </div>
              <textarea
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                rows={5}
                placeholder='Click "Export JSON" to inspect or paste a configuration bundle to import...'
                className="w-full px-2.5 py-1.5 text-[11px] font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Immutable Configuration Change Audit ({data?.auditLogs?.length || 0})
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-48 overflow-y-auto">
                {(data?.auditLogs || []).map((a: any) => (
                  <div key={a.id} className="py-1.5">
                    <div className="font-medium text-slate-900 dark:text-white">{a.action} — {a.summary}</div>
                    <div className="text-slate-500 font-mono">{a.actor} · {new Date(a.timestamp).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
