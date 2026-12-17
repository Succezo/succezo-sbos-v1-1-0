import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Clock,
  Code2,
  FileText,
  FolderTree,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';

type CmsTabId = 'models_entries' | 'editorial' | 'taxonomy_i18n' | 'quality_apis';

interface CmsMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const CmsMicroserviceModule: React.FC<CmsMicroserviceModuleProps> = ({
  enabledSubmodules,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<CmsTabId>('models_entries');

  // Entry creation & block editor states
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newLocale, setNewLocale] = useState('en');
  const [newTypeKey, setNewTypeKey] = useState('article');
  const [newSummary, setNewSummary] = useState('');
  const [newBlockText, setNewBlockText] = useState('');
  const [selectedEntryId, setSelectedEntryId] = useState<string>('');

  // Content Type & Component creation
  const [newTypeName, setNewTypeName] = useState('');
  const [newCompName, setNewCompName] = useState('');
  const [newCompText, setNewCompText] = useState('');

  // Editorial scheduling & preview
  const [scheduleDate, setScheduleDate] = useState(() =>
    new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16)
  );
  const [lastPreviewUrl, setLastPreviewUrl] = useState<string | null>(null);

  // Taxonomy, Media, Search & Localization
  const [newTermName, setNewTermName] = useState('');
  const [newTermKind, setNewTermKind] = useState<'category' | 'tag'>('category');
  const [newMediaFile, setNewMediaFile] = useState('');
  const [newMediaUrl, setNewMediaUrl] = useState('/assets/editorial-banner.webp');
  const [newMediaAlt, setNewMediaAlt] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[] | null>(null);
  const [targetLocale, setTargetLocale] = useState('de');

  // Health, SEO Redirects, Headless Explorer
  const [redirFrom, setRedirFrom] = useState('');
  const [redirTo, setRedirTo] = useState('/help/getting-started');
  const [headlessSlug, setHeadlessSlug] = useState('/help/getting-started');
  const [headlessLocale, setHeadlessLocale] = useState('en');
  const [headlessSegment, setHeadlessSegment] = useState('enterprise_buyers');
  const [headlessStage, setHeadlessStage] = useState<'production' | 'staging' | 'preview'>('production');
  const [headlessResult, setHeadlessResult] = useState<any>(null);

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch('/api/services/cms/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load CMS overview.');
      setData(json);
      if (!selectedEntryId && json.entries?.length > 0) {
        setSelectedEntryId(json.entries[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to connect to CMS microservice.');
    } finally {
      setLoading(false);
    }
  }, [selectedEntryId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const handleCreateContentType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTypeName.trim()) return;
    const res = await authorizedFetch('/api/services/cms/entries/content-types', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newTypeName,
        description: `Custom structured schema for ${newTypeName}`,
        fields: [
          { key: 'title', label: 'Title', type: 'text', required: true },
          { key: 'body', label: 'Structured Body', type: 'richtext', required: true },
        ],
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Failed to create content type.');
    setNewTypeName('');
    notify(`Created content type "${json.contentType.name}".`);
    void loadOverview();
  };

  const handleCreateComponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompName.trim()) return;
    const res = await authorizedFetch('/api/services/cms/entries/components', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newCompName,
        category: 'Reusable',
        blocks: [{ id: 'cb-1', type: 'callout', text: newCompText || newCompName }],
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Failed to create reusable component.');
    setNewCompName('');
    setNewCompText('');
    notify(`Saved reusable component "${json.component.name}".`);
    void loadOverview();
  };

  const handleDeleteComponent = async (componentId: string) => {
    const res = await authorizedFetch(`/api/services/cms/entries/components/${componentId}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Dependency check prevented deletion.');
      return;
    }
    notify('Reusable component deleted cleanly (no active dependencies).');
    void loadOverview();
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await authorizedFetch('/api/services/cms/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTitle,
        slug: newSlug || undefined,
        locale: newLocale,
        contentTypeKey: newTypeKey,
        summary: newSummary,
        blocks: [
          { id: 'blk-h', type: 'heading', level: 2, text: newTitle },
          { id: 'blk-p', type: 'paragraph', text: newBlockText || newSummary || newTitle },
        ],
        seo: { title: newTitle, description: newSummary },
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to create content entry.');
    setNewTitle('');
    setNewSlug('');
    setNewSummary('');
    setNewBlockText('');
    setSelectedEntryId(json.entry.id);
    notify(`Created draft entry "${json.entry.title}" (${json.entry.locale}).`);
    void loadOverview();
  };

  const handleRestoreVersion = async (entryId: string, version: number) => {
    const res = await authorizedFetch(`/api/services/cms/entries/${entryId}/restore-version`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to restore version.');
    notify(`Restored entry from v${version} as v${json.entry.currentVersion}.`);
    void loadOverview();
  };

  const handleEditorialAction = async (entryId: string, action: string, scheduledPublishAt?: string) => {
    const res = await authorizedFetch(`/api/services/cms/editorial/${entryId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, scheduledPublishAt }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Editorial transition failed.');
    notify(`Entry transitioned via "${action}" -> ${json.entry.status} (${json.entry.stage}).`);
    void loadOverview();
  };

  const handleCreatePreviewToken = async (entryId: string) => {
    const res = await authorizedFetch(`/api/services/cms/editorial/${entryId}/preview-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: 'preview', ttlHours: 24 }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Preview token generation failed.');
    setLastPreviewUrl(json.previewUrl);
    notify('Generated signed 24-hour preview environment token.');
    void loadOverview();
  };

  const handleProcessScheduled = async () => {
    const res = await authorizedFetch('/api/services/cms/editorial/process-scheduled', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force: true }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to process scheduled queue.');
    notify(`Released ${json.releasedCount} scheduled content item(s) to production.`);
    void loadOverview();
  };

  const handleCreateTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTermName.trim()) return;
    const res = await authorizedFetch('/api/services/cms/taxonomy/terms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taxonomy: newTermKind, name: newTermName }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to add term.');
    setNewTermName('');
    notify(`Added ${newTermKind} "${json.term.name}".`);
    void loadOverview();
  };

  const handleCreateMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMediaFile.trim()) return;
    const res = await authorizedFetch('/api/services/cms/taxonomy/media', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: newMediaFile, url: newMediaUrl, altText: newMediaAlt }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Failed to save media asset.');
    setNewMediaFile('');
    setNewMediaAlt('');
    notify(`Registered media metadata for "${json.asset.filename}".`);
    void loadOverview();
  };

  const handleFixMediaAlt = async (mediaId: string) => {
    const res = await authorizedFetch(`/api/services/cms/taxonomy/media/${mediaId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ altText: 'Accessible product workflow diagram with role permissions' }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Failed to update alt text.');
    notify('Updated media alt-text and re-scored content health.');
    void loadOverview();
  };

  const handleLocalizeEntry = async (entryId: string) => {
    const res = await authorizedFetch(`/api/services/cms/taxonomy/localize/${entryId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetLocale }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Localization clone failed.');
    notify(`Created "${targetLocale.toUpperCase()}" localized draft "${json.entry.title}".`);
    void loadOverview();
  };

  const handleSearch = async () => {
    const res = await authorizedFetch(
      `/api/services/cms/taxonomy/search?q=${encodeURIComponent(searchQuery)}`
    );
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Search failed.');
    setSearchResults(json.results || []);
  };

  const handleReindex = async () => {
    const res = await authorizedFetch('/api/services/cms/taxonomy/search/reindex', { method: 'POST' });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Reindex failed.');
    notify(`Rebuilt full-text search index across ${json.indexedDocuments} entries.`);
  };

  const handleCreateRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redirFrom.trim() || !redirTo.trim()) return;
    const res = await authorizedFetch('/api/services/cms/health/redirects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromPath: redirFrom, toPath: redirTo, statusCode: 301 }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Failed to add redirect.');
    setRedirFrom('');
    notify(`Added 301 redirect ${json.redirect.fromPath} -> ${json.redirect.toPath}.`);
    void loadOverview();
  };

  const handlePurgeCache = async () => {
    const res = await authorizedFetch('/api/services/cms/health/cache-invalidate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ surrogateKeys: ['cms:all'], paths: ['/*'], reason: 'Editorial manual purge' }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Cache invalidation failed.');
    notify(`Cache invalidated (${json.invalidation.surrogateKeys.join(', ')}).`);
    void loadOverview();
  };

  const handleTestHeadlessApi = async () => {
    const qs = new URLSearchParams({
      slug: headlessSlug,
      locale: headlessLocale,
      stage: headlessStage,
    });
    if (headlessSegment) qs.set('segment', headlessSegment);
    const res = await authorizedFetch(`/api/services/cms/health/headless/content?${qs.toString()}`);
    const json = await res.json();
    setHeadlessResult(json);
  };

  if (loading && !data) {
    return (
      <div className="p-6 text-sm text-slate-600 dark:text-slate-300">
        Loading CMS Content Hub...
      </div>
    );
  }

  const entries: any[] = data?.entries || [];
  const selectedEntry = entries.find((e) => e.id === selectedEntryId) || entries[0];
  const analytics = data?.analytics;
  const health = data?.health;

  return (
    <div className="space-y-6">
      {/* Header & KPI Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            CMS Content Hub & Editorial Governance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Structured content models · Multi-stage editorial publishing · Localization · Health scanner · Composable Headless API
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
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

      {/* 6 KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Entries', value: analytics?.totalEntries ?? 0 },
          { label: 'Published Live', value: analytics?.publishedEntries ?? 0 },
          { label: 'In Review / Sched', value: (analytics?.inReviewEntries ?? 0) + (analytics?.scheduledEntries ?? 0) },
          { label: 'Health Score', value: `${health?.healthScore ?? 100}/100` },
          { label: 'Freshness (<90d)', value: `${analytics?.freshnessScorePercent ?? 100}%` },
          { label: 'Total Views', value: (analytics?.totalViews ?? 0).toLocaleString() },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Submodule Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'models_entries' as const, sub: 'cms.models_entries', label: 'Models, Entries & Versions', icon: FileText },
          { id: 'editorial' as const, sub: 'cms.editorial', label: 'Editorial, Staging & Preview', icon: Clock },
          { id: 'taxonomy_i18n' as const, sub: 'cms.taxonomy_i18n', label: 'Taxonomy, Nav, Media & i18n', icon: FolderTree },
          { id: 'quality_apis' as const, sub: 'cms.quality_apis', label: 'Health, SEO & Headless API', icon: Code2 },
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
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Models, Entries, Block Editor, Reusable Components & Version Restore */}
      {activeTab === 'models_entries' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-5">
            {/* Create Entry Form */}
            <form
              onSubmit={handleCreateEntry}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Create Structured Content Entry
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Entry headline"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  required
                />
                <input
                  value={newSlug}
                  onChange={(e) => setNewSlug(e.target.value)}
                  placeholder="/articles/custom-slug"
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                />
                <div className="flex gap-2">
                  <select
                    value={newTypeKey}
                    onChange={(e) => setNewTypeKey(e.target.value)}
                    className="flex-1 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {(data?.contentTypes || []).map((t: any) => (
                      <option key={t.id} value={t.key}>{t.name}</option>
                    ))}
                  </select>
                  <select
                    value={newLocale}
                    onChange={(e) => setNewLocale(e.target.value)}
                    className="w-20 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {(data?.supportedLocales || ['en', 'es', 'hi', 'de']).map((loc: string) => (
                      <option key={loc} value={loc}>{loc.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
              </div>
              <input
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                placeholder="Executive summary & meta description"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <textarea
                value={newBlockText}
                onChange={(e) => setNewBlockText(e.target.value)}
                rows={2}
                placeholder="Primary rich-text paragraph block content..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5" /> Save Draft Entry
              </button>
            </form>

            {/* Entries Table */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Content Repository ({entries.length})
                </span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {entries.map((entry) => (
                  <div
                    key={entry.id}
                    onClick={() => setSelectedEntryId(entry.id)}
                    className={`px-4 py-3 cursor-pointer transition-colors ${
                      selectedEntry?.id === entry.id
                        ? 'bg-slate-50 dark:bg-slate-800/60'
                        : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {entry.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                          {entry.slug} · {entry.locale.toUpperCase()} · {entry.contentTypeKey} · v{entry.currentVersion}
                        </div>
                      </div>
                      <div className="text-xs text-right shrink-0 text-slate-600 dark:text-slate-300">
                        <div className="font-medium capitalize">{entry.status.replace('_', ' ')}</div>
                        <div className="text-[11px] text-slate-400">{entry.stage}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Selected Entry Versions, Content Types & Reusable Components */}
          <div className="lg:col-span-5 space-y-5">
            {selectedEntry && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <History className="w-4 h-4" /> Version History ({selectedEntry.versions?.length || 0})
                  </div>
                  <span className="text-xs font-mono text-slate-500">Current v{selectedEntry.currentVersion}</span>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {(selectedEntry.versions || []).slice().reverse().map((v: any) => (
                    <div
                      key={v.version}
                      className="flex items-center justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0 text-xs"
                    >
                      <div>
                        <div className="font-medium text-slate-900 dark:text-white">
                          v{v.version} — {v.note || v.title}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {v.savedBy} · {new Date(v.savedAt).toLocaleDateString()}
                        </div>
                      </div>
                      {v.version !== selectedEntry.currentVersion && (
                        <button
                          type="button"
                          onClick={() => void handleRestoreVersion(selectedEntry.id, v.version)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" /> Restore
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Content Types */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Content Types ({data?.contentTypes?.length || 0})
              </div>
              <form onSubmit={handleCreateContentType} className="flex gap-2">
                <input
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  placeholder="New content type (e.g. Case Study)"
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0"
                >
                  Add Type
                </button>
              </form>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(data?.contentTypes || []).map((ct: any) => (
                  <div key={ct.id} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-medium text-slate-900 dark:text-white">{ct.name}</span>
                      <span className="text-slate-500 ml-2 font-mono">{ct.key} · {ct.fields?.length || 0} fields</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Reusable Components with Dependency Guard */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Layers className="w-4 h-4" /> Reusable Components (Dependency Protected)
              </div>
              <form onSubmit={handleCreateComponent} className="space-y-2">
                <input
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  placeholder="Component name"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <div className="flex gap-2">
                  <input
                    value={newCompText}
                    onChange={(e) => setNewCompText(e.target.value)}
                    placeholder="Shared block copy..."
                    className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    Save
                  </button>
                </div>
              </form>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(data?.components || []).map((comp: any) => (
                  <div key={comp.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">{comp.name}</div>
                      <div className="text-slate-500 font-mono">{comp.key} · {comp.category}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteComponent(comp.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Editorial Review, Approvals, Staged & Scheduled Publishing, Preview Tokens */}
      {activeTab === 'editorial' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="text-slate-600 dark:text-slate-300 font-medium">Schedule Timestamp:</label>
              <input
                type="datetime-local"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleProcessScheduled()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" /> Release Due Scheduled Entries
            </button>
          </div>

          {lastPreviewUrl && (
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-xs font-mono break-all text-slate-700 dark:text-slate-200">
              Signed Preview Endpoint: {lastPreviewUrl}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            {entries.map((entry) => (
              <div key={entry.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">{entry.title}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Status: <span className="font-medium text-slate-800 dark:text-slate-200">{entry.status}</span> · Stage: <span className="font-mono">{entry.stage}</span> · Author: {entry.author}
                    {entry.scheduledPublishAt ? ` · Scheduled: ${new Date(entry.scheduledPublishAt).toLocaleString()}` : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleEditorialAction(entry.id, 'submit_review')}
                    className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Submit Review
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEditorialAction(entry.id, 'approve')}
                    className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Approve (Staging)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEditorialAction(entry.id, 'schedule', new Date(scheduleDate).toISOString())}
                    className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Schedule
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEditorialAction(entry.id, 'promote_production')}
                    className="px-2.5 py-1.5 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium whitespace-nowrap shrink-0"
                  >
                    Publish Live
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreatePreviewToken(entry.id)}
                    className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    Preview Token
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEditorialAction(entry.id, 'archive')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-slate-500 hover:text-red-600 whitespace-nowrap shrink-0"
                  >
                    <Archive className="w-3 h-3" /> Archive
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Taxonomy, Navigation, Media Metadata, Localization & Search Indexing */}
      {activeTab === 'taxonomy_i18n' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Search Index & Live Search */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Search className="w-4 h-4" /> Full-Text Search Index
              </div>
              <button
                type="button"
                onClick={() => void handleReindex()}
                className="px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
              >
                Rebuild Index
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search across titles, slugs, tags, and blocks..."
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleSearch()}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0"
              >
                Search
              </button>
            </div>
            {searchResults && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {searchResults.length === 0 ? (
                  <div className="py-2 text-slate-500">No matching content entries.</div>
                ) : (
                  searchResults.map((r) => (
                    <div key={r.entry.id} className="py-2 flex items-center justify-between">
                      <span className="font-medium text-slate-900 dark:text-white">{r.entry.title}</span>
                      <span className="font-mono text-slate-500">score {r.score} · {r.entry.locale}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Localization Clone */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Globe className="w-4 h-4" /> Multilingual Localization Coverage
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Clone entry to locale:</span>
              <select
                value={targetLocale}
                onChange={(e) => setTargetLocale(e.target.value)}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {['es', 'hi', 'de', 'fr'].map((l) => (
                  <option key={l} value={l}>{l.toUpperCase()}</option>
                ))}
              </select>
              {selectedEntry && (
                <button
                  type="button"
                  onClick={() => void handleLocalizeEntry(selectedEntry.id)}
                  className="px-3 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium whitespace-nowrap shrink-0"
                >
                  Clone Selected
                </button>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2 text-xs">
              {(analytics?.localeCoverage || []).map((lc: any) => (
                <div key={lc.locale} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="font-mono font-semibold text-slate-900 dark:text-white">{lc.locale.toUpperCase()}</div>
                  <div className="text-slate-500 font-mono tabular-nums">{lc.publishedCount}/{lc.count} live</div>
                </div>
              ))}
            </div>
          </div>

          {/* Categories & Tags + Navigation Menus */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Categories, Tags & Navigation Menus
            </div>
            <form onSubmit={handleCreateTerm} className="flex gap-2">
              <select
                value={newTermKind}
                onChange={(e) => setNewTermKind(e.target.value as 'category' | 'tag')}
                className="px-2 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="category">Category</option>
                <option value="tag">Tag</option>
              </select>
              <input
                value={newTermName}
                onChange={(e) => setNewTermName(e.target.value)}
                placeholder="New taxonomy term"
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button type="submit" className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0">
                Add
              </button>
            </form>
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {(data?.taxonomy || []).map((t: any) => `${t.taxonomy === 'category' ? 'Cat' : 'Tag'}: ${t.name}`).join(' · ')}
            </div>
            <div className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1.5 text-xs">
              {(data?.menus || []).map((menu: any) => (
                <div key={menu.id} className="flex items-center justify-between">
                  <span className="font-medium text-slate-900 dark:text-white">{menu.name} ({menu.location})</span>
                  <span className="text-slate-500 font-mono">{menu.items?.length || 0} links</span>
                </div>
              ))}
            </div>
          </div>

          {/* Media Library Metadata */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4" /> Media Library Metadata
            </div>
            <form onSubmit={handleCreateMedia} className="grid grid-cols-3 gap-2">
              <input
                value={newMediaFile}
                onChange={(e) => setNewMediaFile(e.target.value)}
                placeholder="filename.webp"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                value={newMediaAlt}
                onChange={(e) => setNewMediaAlt(e.target.value)}
                placeholder="Accessible alt text"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button type="submit" className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0">
                Add Media
              </button>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(data?.media || []).map((m: any) => (
                <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">{m.filename}</div>
                    <div className="text-slate-500">
                      {m.width}×{m.height} · {m.sizeKb} KB · Alt: {m.altText || 'MISSING ALT TEXT'}
                    </div>
                  </div>
                  {!m.altText && (
                    <button
                      type="button"
                      onClick={() => void handleFixMediaAlt(m.id)}
                      className="px-2.5 py-1 rounded border border-amber-400 text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0"
                    >
                      Fix Alt Text
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Health Scanner (6 checks), SEO Redirects, Cache Invalidation, Approved Segments & Headless Delivery Explorer */}
      {activeTab === 'quality_apis' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 6-Check Content Health Scanner */}
          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" /> Content Governance Health Audit
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                Score {health?.healthScore ?? 100}/100 ({health?.summary?.totalIssues ?? 0} issues)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {[
                { label: 'Broken Links', count: health?.summary?.brokenLinkCount ?? 0 },
                { label: 'Missing Metadata', count: health?.summary?.missingMetadataCount ?? 0 },
                { label: 'Empty Alt-Text', count: health?.summary?.emptyAltTextCount ?? 0 },
                { label: 'Outdated (>90d)', count: health?.summary?.outdatedCount ?? 0 },
                { label: 'Duplicate Slugs', count: health?.summary?.duplicateSlugCount ?? 0 },
                { label: 'i18n Gaps', count: health?.summary?.localizationGapCount ?? 0 },
              ].map((item) => (
                <div key={item.label} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 dark:text-slate-400">{item.label}</div>
                  <div className={`text-base font-mono tabular-nums font-semibold mt-0.5 ${item.count > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {item.count}
                  </div>
                </div>
              ))}
            </div>
            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 max-h-44 overflow-y-auto">
              {(health?.brokenLinks || []).map((b: any, i: number) => (
                <div key={`bl-${i}`}>Broken link in {b.title}: {b.href} — {b.reason}</div>
              ))}
              {(health?.outdatedContent || []).map((o: any) => (
                <div key={`out-${o.entryId}`}>Outdated review alert: {o.title} ({o.daysSinceUpdate}d old)</div>
              ))}
              {(health?.emptyAltText || []).map((a: any, i: number) => (
                <div key={`alt-${i}`}>Accessibility alt-text missing: {a.detail}</div>
              ))}
            </div>

            {/* SEO Redirects & Cache Purge */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">SEO Redirects & Cache Invalidation</span>
                <button
                  type="button"
                  onClick={() => void handlePurgeCache()}
                  className="px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  Invalidate Cache
                </button>
              </div>
              <form onSubmit={handleCreateRedirect} className="flex gap-2">
                <input
                  value={redirFrom}
                  onChange={(e) => setRedirFrom(e.target.value)}
                  placeholder="/old-path"
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  value={redirTo}
                  onChange={(e) => setRedirTo(e.target.value)}
                  placeholder="/help/getting-started"
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <button type="submit" className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0">
                  Add 301
                </button>
              </form>
            </div>
          </div>

          {/* Headless Composable API Explorer & Approved-Segment Personalization */}
          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Composable Headless API & Approved Personalization
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <input
                value={headlessSlug}
                onChange={(e) => setHeadlessSlug(e.target.value)}
                className="col-span-2 px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <select
                value={headlessStage}
                onChange={(e) => setHeadlessStage(e.target.value as any)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="production">Production</option>
                <option value="staging">Staging</option>
                <option value="preview">Preview</option>
              </select>
              <select
                value={headlessSegment}
                onChange={(e) => setHeadlessSegment(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="">No Segment</option>
                {(data?.segments || []).map((s: any) => (
                  <option key={s.id} value={s.key}>{s.name}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => void handleTestHeadlessApi()}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0"
            >
              Execute Headless Delivery Query
            </button>
            {headlessResult && (
              <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-60">
                {JSON.stringify(
                  {
                    stage: headlessResult.stage,
                    cacheControl: headlessResult.cacheControl,
                    personalizationApplied: headlessResult.personalizationApplied,
                    personalizationNote: headlessResult.personalizationNote,
                    title: headlessResult.entry?.title,
                    resolvedBlockCount: headlessResult.resolvedBlocks?.length,
                  },
                  null,
                  2
                )}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
