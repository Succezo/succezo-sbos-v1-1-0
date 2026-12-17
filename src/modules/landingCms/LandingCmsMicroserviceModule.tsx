import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  FlaskConical,
  Globe,
  LayoutTemplate,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Tablet,
  Zap,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';
import { FunnelAnalyticsDashboard } from '../../components/FunnelAnalyticsDashboard';

type LandingTabId = 'builder' | 'forms_utm' | 'experiments' | 'funnel_analytics' | 'seo_perf';

const FUNNEL_STAGE_COLORS = ['#0f172a', '#1e40af', '#0284c7', '#0d9488', '#16a34a'];

interface LandingCmsMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const LandingCmsMicroserviceModule: React.FC<LandingCmsMicroserviceModuleProps> = ({
  tenantId,
  enabledSubmodules,
  onNavigateModule,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<LandingTabId>('builder');

  // Builder & Responsive Preview state
  const [selectedPageId, setSelectedPageId] = useState('');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [newPageTitle, setNewPageTitle] = useState('');
  const [newPageSlug, setNewPageSlug] = useState('');
  const [newPageCampaign, setNewPageCampaign] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  // Forms, Progressive Profiling & UTM Submission tester
  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadUtmSource, setLeadUtmSource] = useState('linkedin');
  const [leadUtmCampaign, setLeadUtmCampaign] = useState('q4_enterprise_launch');
  const [leadConsent, setLeadConsent] = useState(true);
  const [progressiveEmail, setProgressiveEmail] = useState('meera.kapoor@northstar-ops.com');
  const [progressiveResult, setProgressiveResult] = useState<any>(null);
  const [validationErrors, setValidationErrors] = useState<any[]>([]);

  // Experiments
  const [newExpName, setNewExpName] = useState('');
  const [newExpType, setNewExpType] = useState<'ab_test' | 'multivariate'>('ab_test');

  // SEO & Perf Audit
  const [seoAudit, setSeoAudit] = useState<any>(null);

  // Funnel Analytics state
  const [funnelPageFilter, setFunnelPageFilter] = useState<string>('all');
  const [funnelData, setFunnelData] = useState<any>(null);

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch('/api/services/landing-cms/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Landing-CMS.');
      setData(json);
      if (!selectedPageId && json.pages?.length > 0) {
        setSelectedPageId(json.pages[0].id);
      }
      if (!selectedTemplateId && json.templates?.length > 0) {
        setSelectedTemplateId(json.templates[0].id);
      }
      if (json.funnelAnalytics && funnelPageFilter === 'all') {
        setFunnelData(json.funnelAnalytics);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Landing-CMS microservice.');
    } finally {
      setLoading(false);
    }
  }, [selectedPageId, selectedTemplateId, funnelPageFilter]);

  const loadFunnelForPage = useCallback(async (pageId: string) => {
    setFunnelPageFilter(pageId);
    try {
      const qs = pageId && pageId !== 'all' ? `?pageId=${encodeURIComponent(pageId)}` : '';
      const res = await authorizedFetch(`/api/services/landing-cms/analytics/funnel${qs}`);
      const json = await res.json();
      if (res.ok && json.funnel) {
        setFunnelData(json.funnel);
      }
    } catch {
      // keep existing funnel state
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const pages: any[] = data?.pages || [];
  const selectedPage = pages.find((p) => p.id === selectedPageId) || pages[0];
  const primaryForm = data?.forms?.[0];

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPageTitle.trim()) return;
    const res = await authorizedFetch('/api/services/landing-cms/pages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newPageTitle,
        slug: newPageSlug || undefined,
        campaignTag: newPageCampaign || undefined,
        templateId: selectedTemplateId || undefined,
        formId: primaryForm?.id,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to create landing page.');
    setNewPageTitle('');
    setNewPageSlug('');
    setNewPageCampaign('');
    setSelectedPageId(json.page.id);
    notify(`Created campaign landing page "${json.page.title}" at ${json.page.slug}.`);
    void loadOverview();
  };

  const handlePageTransition = async (pageId: string, action: string) => {
    const res = await authorizedFetch(`/api/services/landing-cms/pages/${pageId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Approval transition failed.');
    notify(`Landing page status updated to "${json.page.status}".`);
    void loadOverview();
  };

  const handleRestoreSnapshot = async (pageId: string, version: number) => {
    const res = await authorizedFetch(`/api/services/landing-cms/pages/${pageId}/restore-snapshot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to restore snapshot.');
    notify(`Restored landing page snapshot v${version} as v${json.page.currentVersion}.`);
    void loadOverview();
  };

  const handleSubmitTestLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!primaryForm) return;
    setValidationErrors([]);
    const res = await authorizedFetch(`/api/services/landing-cms/forms/${primaryForm.id}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pageId: selectedPage?.id,
        fields: { fullName: leadName, email: leadEmail },
        consentGranted: leadConsent,
        elapsedMs: 3500,
        utm: { source: leadUtmSource, medium: 'campaign', campaign: leadUtmCampaign },
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      if (Array.isArray(json.validationErrors)) setValidationErrors(json.validationErrors);
      setError(json.error || 'Lead submission rejected.');
      return;
    }
    setLeadName('');
    setLeadEmail('');
    notify(
      json.duplicateDetected
        ? `Duplicate lead handled (${json.duplicateAction}) and synced with CRM.`
        : `Lead captured & routed to CRM (${json.submission.handoffStatus}).`
    );
    void loadOverview();
  };

  const handleCheckProgressive = async () => {
    if (!primaryForm) return;
    const res = await authorizedFetch(
      `/api/services/landing-cms/forms/${primaryForm.id}/progressive-fields?email=${encodeURIComponent(progressiveEmail)}`
    );
    const json = await res.json();
    if (res.ok) setProgressiveResult(json);
  };

  const handleRetrySubmission = async (subId: string) => {
    const res = await authorizedFetch(`/api/services/landing-cms/forms/submissions/${subId}/retry`, {
      method: 'POST',
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Retry failed.');
    notify(`Retried CRM handoff -> ${json.submission.handoffStatus} (attempt #${json.submission.handoffAttempts}).`);
    void loadOverview();
  };

  const handleCreateExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExpName.trim() || !selectedPage) return;
    const res = await authorizedFetch('/api/services/landing-cms/experiments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newExpName,
        pageId: selectedPage.id,
        experimentType: newExpType,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to launch experiment.');
    setNewExpName('');
    notify(`Launched ${newExpType} experiment "${json.experiment.name}".`);
    void loadOverview();
  };

  const handleRecordExpSample = async (expId: string, variantId: string, conversions: number) => {
    const res = await authorizedFetch(`/api/services/landing-cms/experiments/${expId}/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variantId, impressions: 100, conversions }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to record experiment telemetry.');
    notify(json.evaluation?.summary || 'Recorded experiment telemetry.');
    void loadOverview();
  };

  const handleRunSeoAudit = async (pageId: string) => {
    const res = await authorizedFetch(`/api/services/landing-cms/seo/${pageId}/audit`);
    const json = await res.json();
    if (res.ok) setSeoAudit(json.report);
  };

  const handleOptimizeMedia = async (pageId: string) => {
    const res = await authorizedFetch(`/api/services/landing-cms/seo/${pageId}/optimize-media`, {
      method: 'POST',
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Optimization failed.');
    setSeoAudit(json.report);
    notify(`Converted images to WebP, enabled lazy loading, and raised performance score to ${json.report.score}/100.`);
    void loadOverview();
  };

  const handlePurgeCdn = async (pageId: string) => {
    const res = await authorizedFetch(`/api/services/landing-cms/seo/${pageId}/cdn-purge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ edgeCacheTtlSec: 300 }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'CDN purge failed.');
    notify(`Edge CDN cache purged for ${json.page.slug}.`);
    void loadOverview();
  };

  if (loading && !data) {
    return <div className="p-6 text-sm text-slate-600 dark:text-slate-300">Loading Landing-CMS Builder...</div>;
  }

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Landing-CMS Campaign Builder & Conversion Lab
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Campaign pages · Responsive preview · Progressive lead forms & UTM attribution · Multivariate experiments · CDN & SEO perf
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Landing Pages', value: summary?.totalPages ?? 0 },
          { label: 'Campaign Visits', value: (summary?.totalVisits ?? 0).toLocaleString() },
          { label: 'Conversions', value: summary?.totalConversions ?? 0 },
          { label: 'Conversion Rate', value: `${summary?.conversionRatePercent ?? 0}%` },
          { label: 'Active Tests', value: summary?.activeExperiments ?? 0 },
          { label: 'Pending Retries', value: summary?.pendingRetries ?? 0 },
        ].map((kpi) => (
          <div key={kpi.label} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Submodule Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'builder' as const, sub: 'landing.builder', label: 'Pages, Templates & Preview', icon: LayoutTemplate },
          { id: 'forms_utm' as const, sub: 'landing.forms_utm', label: 'Lead Forms, UTM & Retries', icon: ShieldCheck },
          { id: 'experiments' as const, sub: 'landing.experiments', label: 'A/B & Multivariate Tests', icon: FlaskConical },
          { id: 'funnel_analytics' as const, sub: 'landing.forms_utm', label: 'Funnel Analytics', icon: BarChart3 },
          { id: 'seo_perf' as const, sub: 'landing.seo_perf', label: 'SEO/Social, Media & CDN', icon: Zap },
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

      {/* TAB 1: Builder, Templates, Responsive Preview, Snapshots & Approvals */}
      {activeTab === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleCreatePage}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Create Campaign Landing Page
              </div>
              <input
                value={newPageTitle}
                onChange={(e) => setNewPageTitle(e.target.value)}
                placeholder="Campaign page title"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newPageSlug}
                  onChange={(e) => setNewPageSlug(e.target.value)}
                  placeholder="/lp/spring-launch"
                  className="px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  value={newPageCampaign}
                  onChange={(e) => setNewPageCampaign(e.target.value)}
                  placeholder="Campaign tag"
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {(data?.templates || []).map((t: any) => (
                  <option key={t.id} value={t.id}>Template: {t.name}</option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Instantiate Page
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
              {pages.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedPageId(p.id)}
                  className={`p-3.5 cursor-pointer ${
                    selectedPage?.id === p.id ? 'bg-slate-50 dark:bg-slate-800/60' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-medium text-slate-900 dark:text-white">{p.title}</div>
                    <span className="text-xs font-mono text-slate-500 capitalize">{p.status}</span>
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    {p.slug} · tag:{p.campaignTag} · v{p.currentVersion}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2 text-[11px]">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); void handlePageTransition(p.id, 'submit_review'); }}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      Review
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); void handlePageTransition(p.id, 'approve'); }}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); void handlePageTransition(p.id, 'publish'); }}
                      className="px-2 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                    >
                      Publish
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Responsive Preview Canvas & Version Snapshots */}
          <div className="lg:col-span-7 space-y-4">
            {selectedPage && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Responsive Preview — {selectedPage.slug}
                  </div>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                    {[
                      { id: 'desktop' as const, icon: Monitor, label: '1440px' },
                      { id: 'tablet' as const, icon: Tablet, label: '768px' },
                      { id: 'mobile' as const, icon: Smartphone, label: '390px' },
                    ].map((vp) => {
                      const Icon = vp.icon;
                      return (
                        <button
                          key={vp.id}
                          type="button"
                          onClick={() => setViewport(vp.id)}
                          className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded ${
                            viewport === vp.id
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-500'
                          }`}
                        >
                          <Icon className="w-3 h-3" /> {vp.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-center bg-slate-50 dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div
                    className={`w-full transition-all border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-3 ${
                      viewport === 'mobile' ? 'max-w-[340px]' : viewport === 'tablet' ? 'max-w-[540px]' : 'max-w-full'
                    }`}
                  >
                    {(selectedPage.blocks || []).map((b: any) => (
                      <div key={b.id} className="p-3 rounded-lg border border-slate-100 dark:border-slate-800">
                        <div className="text-[11px] font-mono text-slate-400">{b.type}</div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                          {b.headline || b.reusableBlockId || 'Embedded Lead Form'}
                        </div>
                        {b.subheadline && (
                          <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">{b.subheadline}</div>
                        )}
                      </div>
                    ))}
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                      Thank-You Experience: <span className="font-medium text-slate-800 dark:text-slate-200">{selectedPage.thankYouPage?.headline}</span>
                    </div>
                  </div>
                </div>

                {/* Version Snapshots */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                    Version Snapshots ({selectedPage.versions?.length || 0})
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {(selectedPage.versions || []).slice().reverse().map((v: any) => (
                      <div key={v.version} className="flex items-center justify-between py-1">
                        <span className="text-slate-700 dark:text-slate-300">
                          v{v.version} · {v.note || v.title} · {v.savedBy}
                        </span>
                        {v.version !== selectedPage.currentVersion && (
                          <button
                            type="button"
                            onClick={() => void handleRestoreSnapshot(selectedPage.id, v.version)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700"
                          >
                            <RotateCcw className="w-3 h-3" /> Restore
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Forms, Consent, Progressive Profiling, UTM Attribution & Retry Queue */}
      {activeTab === 'forms_utm' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleSubmitTestLead}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Lead Form Simulator (Consent · Anti-Bot · UTM · CRM Handoff)
              </div>
              <input
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                placeholder="Full Name"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                value={leadEmail}
                onChange={(e) => setLeadEmail(e.target.value)}
                placeholder="Work Email"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={leadUtmSource}
                  onChange={(e) => setLeadUtmSource(e.target.value)}
                  placeholder="utm_source"
                  className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  value={leadUtmCampaign}
                  onChange={(e) => setLeadUtmCampaign(e.target.value)}
                  placeholder="utm_campaign"
                  className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={leadConsent}
                  onChange={(e) => setLeadConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>{primaryForm?.consentConfig?.label || 'Explicit marketing consent'}</span>
              </label>
              {validationErrors.length > 0 && (
                <div className="p-2.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 space-y-1">
                  {validationErrors.map((ve) => (
                    <div key={ve.fieldId} id={ve.ariaDescribedBy}>
                      [{ve.code}] {ve.message}
                    </div>
                  ))}
                </div>
              )}
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
              >
                Submit & Dispatch to CRM
              </button>
            </form>

            {/* Progressive Profiling Lookup */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Progressive Profiling Step Resolver
              </div>
              <div className="flex gap-2">
                <input
                  value={progressiveEmail}
                  onChange={(e) => setProgressiveEmail(e.target.value)}
                  placeholder="Known visitor email"
                  className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => void handleCheckProgressive()}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 whitespace-nowrap shrink-0"
                >
                  Resolve Next Fields
                </button>
              </div>
              {progressiveResult && (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Known visitor: <span className="font-mono">{String(progressiveResult.knownVisitor)}</span> · Step {progressiveResult.currentStep} · Next fields:{' '}
                  {(progressiveResult.fieldsToDisplay || []).map((f: any) => f.label).join(', ')}
                </div>
              )}
            </div>
          </div>

          {/* Submissions Ledger & Retry Recovery */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
              Captured Leads, UTM Attribution & CRM Handoff Retries ({data?.submissions?.length || 0})
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {(data?.submissions || []).map((sub: any) => (
                <div key={sub.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">
                      {sub.fullName} · <span className="font-mono text-slate-500">{sub.email}</span>
                    </div>
                    <div className="text-slate-500 mt-0.5 font-mono">
                      utm_source={sub.utm?.source || 'direct'} · utm_campaign={sub.utm?.campaign || 'none'} · attempts={sub.handoffAttempts}
                      {sub.duplicateDetected ? ` · duplicate:${sub.duplicateAction}` : ''}
                    </div>
                    {sub.lastHandoffError && (
                      <div className="text-amber-600 dark:text-amber-400 mt-0.5">{sub.lastHandoffError}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-700 dark:text-slate-200">{sub.handoffStatus}</span>
                    {sub.handoffStatus === 'failed_retry_pending' && (
                      <button
                        type="button"
                        onClick={() => void handleRetrySubmission(sub.id)}
                        className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium whitespace-nowrap shrink-0"
                      >
                        Retry Handoff
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: A/B & Multivariate Experiments */}
      {activeTab === 'experiments' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateExperiment}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center gap-2.5"
          >
            <input
              value={newExpName}
              onChange={(e) => setNewExpName(e.target.value)}
              placeholder="New experiment name (e.g. Pricing CTA Split)"
              className="flex-1 min-w-[220px] px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <select
              value={newExpType}
              onChange={(e) => setNewExpType(e.target.value as any)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="ab_test">A/B Test</option>
              <option value="multivariate">Multivariate</option>
            </select>
            <button type="submit" className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0">
              Launch Experiment
            </button>
          </form>

          {(data?.experiments || []).map((exp: any) => (
            <div key={exp.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{exp.name}</div>
                  <div className="text-xs text-slate-500">
                    {exp.experimentType} · status: {exp.status} · stopping rule: {exp.stoppingRules?.minSampleSizePerVariant} samples/variant @ {exp.stoppingRules?.confidenceThresholdPercent}% confidence
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                {exp.evaluation?.summary}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(exp.evaluation?.variants || []).map((v: any, idx: number) => (
                  <div key={v.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">{v.name}</span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {v.conversionRatePercent}% CR
                      </span>
                    </div>
                    <div className="text-slate-500 font-mono tabular-nums">
                      {v.conversions}/{v.impressions} conv · lift {v.liftVsControlPercent > 0 ? '+' : ''}{v.liftVsControlPercent}% · conf {v.confidencePercent}%
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRecordExpSample(exp.id, v.id, idx === 0 ? 6 : 12)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      Simulate +100 Visits
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: Recharts Funnel Analytics Dashboard (Visits -> Engaged -> CTA -> Lead Submissions -> CRM Delivered) */}
      {activeTab === 'funnel_analytics' && (() => {
        const activeFunnel = funnelData || data?.funnelAnalytics;
        const stages: any[] = activeFunnel?.stages || [];
        const utmSources: any[] = activeFunnel?.byUtmSource || [];
        const dailyTrend: any[] = activeFunnel?.dailyTrend || [];
        const byPage: any[] = activeFunnel?.byPage || [];

        return (
          <div className="space-y-5">
            {/* Filter Bar + Headline Conversion KPIs */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  Visit-to-CRM Lead Conversion Funnel — {activeFunnel?.pageTitle || 'All Campaign Pages'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  End-to-end progression from landing page visits to verified CRM lead handoff
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Filter funnel by campaign landing page"
                  value={funnelPageFilter}
                  onChange={(e) => void loadFunnelForPage(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="all">All Campaign Pages ({pages.length})</option>
                  {pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.slug})
                    </option>
                  ))}
                </select>
                <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 border-l border-slate-200 dark:border-slate-800 pl-3">
                  Visit → CRM: <strong>{activeFunnel?.overallVisitToCrmRatePercent ?? 0}%</strong> · CRM Delivery: <strong>{activeFunnel?.formToCrmDeliveryRatePercent ?? 0}%</strong>
                </div>
              </div>
            </div>

            {/* Primary Recharts Funnel Visualization + Stage-by-Stage Table */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Conversion Funnel Progression
                  </div>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {stages.length} stages tracked
                  </span>
                </div>
                <div className="h-[290px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stages}
                      layout="vertical"
                      margin={{ top: 8, right: 28, left: 16, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={145}
                        tick={{ fontSize: 11, fill: '#475569' }}
                      />
                      <Tooltip
                        formatter={(value: any, _name: any, item: any) => [
                          `${Number(value).toLocaleString()} (${item?.payload?.conversionFromTopPercent ?? 0}% of visits)`,
                          'Count',
                        ]}
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={28}>
                        {stages.map((entry: any, idx: number) => (
                          <Cell
                            key={entry.stageKey}
                            fill={FUNNEL_STAGE_COLORS[idx % FUNNEL_STAGE_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Stage-to-Stage Conversion & Drop-Off Ledger */}
              <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
                  Stage Conversion & Drop-Off Breakdown
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium">Stage</th>
                        <th className="text-right px-3 py-2 font-medium">Volume</th>
                        <th className="text-right px-3 py-2 font-medium">Step %</th>
                        <th className="text-right px-3 py-2 font-medium">Drop-off</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {stages.map((st: any) => (
                        <tr key={st.stageKey}>
                          <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">
                            {st.label}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {Number(st.count).toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {st.conversionFromPreviousPercent}%
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500">
                            {st.dropOffCount > 0 ? `-${st.dropOffCount.toLocaleString()} (${st.dropOffPercent}%)` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Secondary Recharts Grid: 7-Day Visits-to-CRM Trend & UTM Source Attribution */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  7-Day Visits vs. CRM Lead Submissions & Conversion Rate
                </div>
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={dailyTrend} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis yAxisId="right" orientation="right" unit="%" tick={{ fontSize: 11, fill: '#0d9488' }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Area
                        yAxisId="left"
                        type="monotone"
                        dataKey="visits"
                        name="Page Visits"
                        fill="#dbeafe"
                        stroke="#2563eb"
                        strokeWidth={2}
                      />
                      <Bar
                        yAxisId="left"
                        dataKey="crmDelivered"
                        name="CRM Delivered"
                        fill="#16a34a"
                        barSize={18}
                        radius={[4, 4, 0, 0]}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="conversionRatePercent"
                        name="Visit → CRM %"
                        stroke="#0d9488"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  CRM Lead Attribution by UTM Source
                </div>
                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={utmSources} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="source" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="submissions" name="Form Leads" fill="#0284c7" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="crmDelivered" name="CRM Delivered" fill="#16a34a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Per-Page Funnel Comparison Table */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
                Campaign Page Funnel Performance ({byPage.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="text-left px-4 py-2 font-medium">Campaign Page</th>
                      <th className="text-right px-4 py-2 font-medium">Visits</th>
                      <th className="text-right px-4 py-2 font-medium">CTA Clicks</th>
                      <th className="text-right px-4 py-2 font-medium">Form Leads</th>
                      <th className="text-right px-4 py-2 font-medium">CRM Delivered</th>
                      <th className="text-right px-4 py-2 font-medium">Visit → CRM %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {byPage.map((row: any) => (
                      <tr key={row.pageId}>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-slate-900 dark:text-white">{row.title}</div>
                          <div className="text-[11px] font-mono text-slate-500">{row.slug}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{Number(row.visits).toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{Number(row.ctaClicks).toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{Number(row.submissions).toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{Number(row.crmDelivered).toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">{row.visitToCrmRatePercent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Live CRM-Synced Funnel Chart (Simulated Visits -> CRM Lead Submissions) */}
            <FunnelAnalyticsDashboard
              tenantId={tenantId}
              title="Live CRM Lead Funnel (Simulated Visits to CRM Service Leads)"
              subtitle="Directly queries the CRM service lead registry and visualizes visit-to-lead and qualification drop-off as a Recharts FunnelChart."
              onNavigateToLeads={onNavigateModule ? () => onNavigateModule('crm') : undefined}
            />
          </div>
        );
      })()}

      {/* TAB 5: SEO/Social Preview, Broken-Link Scanner, Image Optimization & CDN */}
      {activeTab === 'seo_perf' && selectedPage && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* SERP & Social Preview */}
          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Globe className="w-4 h-4" /> Search Engine & OpenGraph Social Preview
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1">
              <div className="text-[11px] font-mono text-slate-500">https://workspace.example{selectedPage.slug}</div>
              <div className="text-sm font-medium text-blue-700 dark:text-blue-400">{selectedPage.seo?.metaTitle}</div>
              <div className="text-xs text-slate-600 dark:text-slate-400">{selectedPage.seo?.metaDescription}</div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="text-[11px] font-mono text-slate-400">OpenGraph / Twitter Card ({selectedPage.seo?.twitterCard})</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">{selectedPage.seo?.ogTitle}</div>
              <div className="text-xs text-slate-600 dark:text-slate-300">{selectedPage.seo?.ogDescription}</div>
            </div>
          </div>

          {/* Performance Audit, Image Optimization & CDN Cache */}
          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Activity className="w-4 h-4" /> Media Optimization, Link Scan & Edge CDN
              </div>
              <div className="flex gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => void handleRunSeoAudit(selectedPage.id)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                >
                  Run Audit
                </button>
                <button
                  type="button"
                  onClick={() => void handleOptimizeMedia(selectedPage.id)}
                  className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                >
                  Auto-Optimize WebP & Lazy
                </button>
                <button
                  type="button"
                  onClick={() => void handlePurgeCdn(selectedPage.id)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                >
                  Purge CDN
                </button>
              </div>
            </div>
            <div className="text-xs font-mono text-slate-500">
              Edge TTL: {selectedPage.cdnConfig?.edgeCacheTtlSec}s · SWR: {selectedPage.cdnConfig?.staleWhileRevalidateSec}s · Status: {selectedPage.cdnConfig?.cacheStatus}
            </div>
            {seoAudit && (
              <div className="space-y-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="font-mono font-semibold text-slate-900 dark:text-white">
                  Performance & SEO Score: {seoAudit.score}/100 · Broken Links: {seoAudit.brokenLinks.length} · Image Issues: {seoAudit.imageIssues.length}
                </div>
                {seoAudit.imageIssues.map((img: any, idx: number) => (
                  <div key={idx} className="text-amber-700 dark:text-amber-300">
                    [{img.blockId}] {img.issue} — {img.recommendation}
                  </div>
                ))}
                {seoAudit.seoChecks.map((sc: any, idx: number) => (
                  <div key={idx} className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{sc.check}</span>
                    <span className="font-mono">{sc.passed ? 'PASS' : 'NEEDS FIX'} ({sc.detail})</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
