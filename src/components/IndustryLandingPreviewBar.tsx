import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  INDUSTRY_CLUSTER_LABELS,
  INDUSTRY_PACKS,
  IndustryClusterId,
  IndustryPackDefinition,
  IndustryPackId,
  VERTICAL_CATALOG_LIST,
} from '../data/industryPacks';
import { getContrastingTextColor } from '../utils/brandingTheme';

interface IndustryLandingPreviewBarProps {
  previewPackId: IndustryPackId | null;
  onSelectPreviewPack: (packId: IndustryPackId | null) => void;
  onLaunchIndustryModule: (pack: IndustryPackDefinition) => void;
  accentColor: string;
}

const FEATURED_LANDING_IDS: IndustryPackId[] = [
  'fmcg_distribution',
  'pharma_medical',
  'healthcare_clinic',
  'restaurant_cloud_kitchen',
  'hotel_hospitality',
  'dairy_cooperative',
  'farming_agrotech',
  'automobile_garage',
  'electronics_serial',
  'gym_fitness',
  'department_store',
  'fashion_apparel',
  'kids_maternity',
  'traders_mandi',
  'b2b_enterprise',
  'b2c_d2c_brand',
  'education_institution',
  'logistics_fleet',
  'jewellery_bullion',
  'construction_realestate',
];

export const IndustryLandingPreviewBar: React.FC<IndustryLandingPreviewBarProps> = ({
  previewPackId,
  onSelectPreviewPack,
  onLaunchIndustryModule,
  accentColor,
}) => {
  const [selectedCluster, setSelectedCluster] = useState<IndustryClusterId | 'featured' | 'all'>('featured');
  const [showAllDirectory, setShowAllDirectory] = useState(false);
  const [query, setQuery] = useState('');

  const activePack = previewPackId ? INDUSTRY_PACKS[previewPackId] : null;
  const ctaTextColor = getContrastingTextColor(accentColor);

  const visiblePacks = useMemo(() => {
    const q = query.trim().toLowerCase();
    let pool: IndustryPackDefinition[];
    if (q) {
      pool = VERTICAL_CATALOG_LIST.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.audience.toLowerCase().includes(q) ||
          p.domainFeatures.some((f) => f.toLowerCase().includes(q))
      );
    } else if (showAllDirectory || selectedCluster === 'all') {
      pool = VERTICAL_CATALOG_LIST;
    } else if (selectedCluster === 'featured') {
      pool = FEATURED_LANDING_IDS.map((id) => INDUSTRY_PACKS[id]).filter(Boolean);
    } else {
      pool = VERTICAL_CATALOG_LIST.filter((p) => p.cluster === selectedCluster);
    }
    return pool;
  }, [selectedCluster, showAllDirectory, query]);

  return (
    <section
      aria-label="Live Industry Landing Preview Switcher"
      className="sz-preview-strip w-full border-b border-blue-200/70 dark:border-sky-300/15 bg-transparent backdrop-blur-md transition-colors"
    >
      <div className="max-w-7xl mx-auto px-6 py-4 space-y-3">
        {/* Top Control Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase sz-kicker">
              <Building2 className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
              Live Sector Landing Preview
            </span>
            <span className="text-slate-400 dark:text-sky-300/40" aria-hidden="true">
              |
            </span>
            <span className="text-xs font-medium text-slate-900 dark:text-sky-100 truncate">
              {activePack ? (
                <>
                  Previewing <span className="font-semibold">{activePack.name}</span>
                  <span className="text-slate-500 dark:text-sky-200/70 font-mono text-[11px] ml-2">
                    ({activePack.domainFeatures.slice(0, 3).join(' · ')})
                  </span>
                </>
              ) : (
                'Select any Indian or global sector to adapt the Hero, KPIs, and Capability Grid live'
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 dark:text-sky-200/60 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 35 sectors..."
                aria-label="Search industry landing presets"
                className="pl-8 pr-3 py-1.5 w-44 rounded-lg border border-blue-200 dark:border-sky-300/25 bg-white/85 dark:bg-[#08193b]/80 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-sky-200/50 focus:outline-none focus:border-orange-500"
              />
            </div>

            {activePack && (
              <>
                <button
                  type="button"
                  onClick={() => onLaunchIndustryModule(activePack)}
                  style={{ backgroundColor: accentColor, color: ctaTextColor }}
                  className="ds-btn ds-btn-primary sz-btn-corenge flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Open {activePack.name.split('&')[0].trim()} OS</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectPreviewPack(null)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-mono text-neutral-700 dark:text-neutral-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  <span>Default</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowAllDirectory((prev) => !prev)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-mono text-neutral-700 dark:text-neutral-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{showAllDirectory ? 'Compact' : `All ${VERTICAL_CATALOG_LIST.length}`}</span>
              {showAllDirectory ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Cluster Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSelectedCluster('featured');
              setShowAllDirectory(false);
            }}
            className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
              selectedCluster === 'featured' && !showAllDirectory
                ? 'sz-btn-corenge font-bold'
                : 'bg-white/80 dark:bg-[#0c224d]/75 text-slate-700 dark:text-sky-100/85 border-blue-200 dark:border-sky-300/20 hover:border-blue-400 dark:hover:border-sky-300/45'
            }`}
          >
            Key Sectors (20)
          </button>
          {(Object.keys(INDUSTRY_CLUSTER_LABELS) as IndustryClusterId[]).map((cid) => (
            <button
              key={cid}
              type="button"
              onClick={() => {
                setSelectedCluster(cid);
                setShowAllDirectory(false);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                selectedCluster === cid && !showAllDirectory
                  ? 'sz-btn-corenge font-bold'
                  : 'bg-white/80 dark:bg-[#0c224d]/75 text-slate-700 dark:text-sky-100/85 border-blue-200 dark:border-sky-300/20 hover:border-blue-400 dark:hover:border-sky-300/45'
              }`}
            >
              {INDUSTRY_CLUSTER_LABELS[cid]}
            </button>
          ))}
        </div>

        {/* Interactive Sector Selector Strip / Grid */}
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {visiblePacks.map((pack) => {
            const isSelected = previewPackId === pack.id;
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => onSelectPreviewPack(isSelected ? null : pack.id)}
                style={
                  isSelected
                    ? {
                        backgroundColor: accentColor,
                        color: ctaTextColor,
                        borderColor: accentColor,
                      }
                    : undefined
                }
                className={`px-2.5 py-1 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  isSelected
                    ? 'sz-btn-corenge font-bold'
                    : 'bg-white/75 dark:bg-[#0a1d44]/75 text-slate-800 dark:text-sky-100 border-blue-200/80 dark:border-sky-300/20 hover:border-blue-400 dark:hover:border-sky-300/45'
                }`}
              >
                {pack.name}
              </button>
            );
          })}
          {visiblePacks.length === 0 && (
            <span className="text-xs font-mono text-neutral-500 py-1">
              No sector matched &ldquo;{query}&rdquo;. Clear search to view all {VERTICAL_CATALOG_LIST.length} industries.
            </span>
          )}
        </div>
      </div>
    </section>
  );
};
