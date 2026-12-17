import React, { useMemo, useState } from 'react';
import {
  Search,
  CheckCircle2,
  ArrowUpRight,
  Layers,
  Eye,
} from 'lucide-react';
import {
  INDUSTRY_CLUSTER_LABELS,
  INDUSTRY_PACKS,
  IndustryClusterId,
  IndustryPackDefinition,
  IndustryPackId,
  VERTICAL_CATALOG_LIST,
} from '../../data/industryPacks';
import { TenantBusinessProfile } from '../../types';
import { resolveIndustryBrandingPreset } from '../../utils/industryBrandingPresets';
import type { BusinessOsTabId } from '../BusinessOsWorkspace';

interface IndustryVerticalsHubModuleProps {
  tenantProfile: TenantBusinessProfile;
  onSaveTenantProfile: (updated: TenantBusinessProfile) => Promise<void> | void;
  onNavigateTab: (tab: BusinessOsTabId) => void;
  onPreviewIndustryLanding: (packId: IndustryPackId) => void;
  accentColor?: string;
}

export const IndustryVerticalsHubModule: React.FC<IndustryVerticalsHubModuleProps> = ({
  tenantProfile,
  onSaveTenantProfile,
  onNavigateTab,
  onPreviewIndustryLanding,
  accentColor = '#d97706',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCluster, setActiveCluster] = useState<IndustryClusterId | 'all'>('all');
  const [activatingId, setActivatingId] = useState<IndustryPackId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activePackId = tenantProfile.industryPack || 'solo_consultant';
  const activePack = INDUSTRY_PACKS[activePackId] || INDUSTRY_PACKS.solo_consultant;

  const filteredPacks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return VERTICAL_CATALOG_LIST.filter((pack) => {
      const matchesCluster = activeCluster === 'all' || pack.cluster === activeCluster;
      if (!matchesCluster) return false;
      if (!q) return true;
      return (
        pack.name.toLowerCase().includes(q) ||
        pack.audience.toLowerCase().includes(q) ||
        pack.description.toLowerCase().includes(q) ||
        pack.domainFeatures.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [activeCluster, searchQuery]);

  const handleActivatePack = async (pack: IndustryPackDefinition, openWorkspace = true) => {
    setActivatingId(pack.id);
    try {
      await onSaveTenantProfile({
        ...tenantProfile,
        industryPack: pack.id,
        industry: pack.name,
        operatingMode: pack.defaultOperatingMode,
        updatedAt: new Date().toISOString(),
      });
      setNotice(`Activated "${pack.name}" · Recommended tabs & tax profile updated.`);
      if (openWorkspace) {
        onNavigateTab(pack.primaryVerticalTab);
      }
    } finally {
      setActivatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Active Industry Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
            Industry Verticals &amp; Domain Workflow Catalog
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            {VERTICAL_CATALOG_LIST.length} complete Indian &amp; global industry configurations with domain modules, tax defaults, and live landing page presets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onPreviewIndustryLanding(activePack.id)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Landing Page</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab(activePack.primaryVerticalTab)}
            style={{ backgroundColor: accentColor }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-neutral-950 text-xs font-semibold hover:brightness-105 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Open {activePack.sampleLabelPrefix} Console</span>
          </button>
        </div>
      </div>

      {/* Active Pack Banner */}
      <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 font-mono">
            <span>Active Workspace Pack</span>
            <span aria-hidden="true">·</span>
            <span>{activePack.defaultOperatingMode === 'team' ? 'Team Mode' : 'Solo Mode'}</span>
            <span aria-hidden="true">·</span>
            <span>{activePack.defaultTaxCategory}</span>
          </div>
          <div className="text-sm font-bold text-neutral-950 dark:text-neutral-100">
            {activePack.name}
          </div>
          <div className="text-xs text-neutral-600 dark:text-neutral-400">
            {activePack.domainFeatures.join(' · ')}
          </div>
        </div>
        <div className="text-xs font-mono text-neutral-600 dark:text-neutral-400 tabular-nums">
          Landing Hero CTA: <span className="font-semibold text-neutral-950 dark:text-white">{activePack.landingPreset.primaryCtaText}</span>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-mono underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Cluster Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setActiveCluster('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeCluster === 'all'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            All ({VERTICAL_CATALOG_LIST.length})
          </button>
          {(Object.keys(INDUSTRY_CLUSTER_LABELS) as IndustryClusterId[]).map((cid) => (
            <button
              key={cid}
              type="button"
              onClick={() => setActiveCluster(cid)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeCluster === cid
                  ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              {INDUSTRY_CLUSTER_LABELS[cid]}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter industry, feature (e.g. Dairy, HUID)..."
            className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Industry Grid */}
      {filteredPacks.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 space-y-2">
          <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
            No industry profiles match "{searchQuery}".
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setActiveCluster('all');
            }}
            className="px-3 py-1.5 rounded-md bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs font-mono cursor-pointer"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredPacks.map((pack) => {
            const isActive = pack.id === activePackId;
            const packPreset = resolveIndustryBrandingPreset(pack.id);
            const PackIcon = packPreset.icon;
            return (
              <div
                key={pack.id}
                className={`p-5 rounded-xl border flex flex-col justify-between gap-4 transition-colors ${
                  isActive
                    ? `${packPreset.borderAccentClass} ${packPreset.surfaceTintClass}`
                    : 'bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: packPreset.primaryAccentHex }}
                      >
                        <PackIcon className="w-3.5 h-3.5" />
                      </span>
                      <span className="truncate">{pack.sampleLabelPrefix} · {INDUSTRY_CLUSTER_LABELS[pack.cluster]}</span>
                    </span>
                    {isActive && (
                      <span className={`font-semibold shrink-0 ${packPreset.accentTextClass}`}>Active</span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 leading-snug">
                    {pack.name}
                  </h3>

                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {pack.description}
                  </p>

                  <div className="pt-1 text-[11px] font-mono text-neutral-700 dark:text-neutral-300">
                    {pack.domainFeatures.join(' · ')}
                  </div>
                </div>

                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onPreviewIndustryLanding(pack.id)}
                    className="px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Landing Preview
                  </button>

                  <button
                    type="button"
                    disabled={activatingId === pack.id}
                    onClick={() => void handleActivatePack(pack, true)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-md bg-neutral-900 dark:bg-neutral-100 hover:bg-neutral-800 dark:hover:bg-white text-white dark:text-neutral-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{activatingId === pack.id ? 'Activating...' : isActive ? 'Open Console' : 'Activate & Open'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
