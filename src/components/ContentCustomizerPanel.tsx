import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Layers,
  Award,
  CreditCard,
  MessageSquareQuote,
  Mail,
  Image as ImageIcon,
  HardDrive,
  RefreshCw,
  Copy,
  Check,
  Sparkles,
  Columns2,
} from 'lucide-react';
import {
  CapabilityItem,
  CaseStudyItem,
  ConvertedMediaAsset,
  DynamicUiElementsState,
  PricingTierItem,
  SiteTemplateConfig,
  TestimonialItem,
} from '../types';
import { SmartImageUploader } from './SmartImageUploader';
import { FormatComparisonPanel } from './FormatComparisonPanel';
import { deleteMediaAsset, listMediaAssets } from '../utils/offlineUgcDb';
import { formatByteSize, ImagePurpose } from '../utils/imageConverter';
import { DEFAULT_IMAGE_COMPRESSION_SETTINGS } from '../data/defaultDynamicUi';

interface ContentCustomizerPanelProps {
  config: SiteTemplateConfig;
  onUpdateConfig: (updated: SiteTemplateConfig) => void;
  dynamicUiState?: DynamicUiElementsState;
  onUpdateDynamicUiState?: (updated: DynamicUiElementsState) => void;
  tenantId?: string;
  mediaAssets?: ConvertedMediaAsset[];
  onMediaAssetsChange?: (assets: ConvertedMediaAsset[]) => void;
}

type ContentSubSection =
  | 'capabilities'
  | 'case_studies'
  | 'pricing'
  | 'testimonials'
  | 'contact'
  | 'media_vault';

export const ContentCustomizerPanel: React.FC<ContentCustomizerPanelProps> = ({
  config,
  onUpdateConfig,
  dynamicUiState,
  onUpdateDynamicUiState,
  tenantId = 'global',
  mediaAssets: propMediaAssets,
  onMediaAssetsChange,
}) => {
  const [subTab, setSubTab] = useState<ContentSubSection>('capabilities');
  const [localMediaAssets, setLocalMediaAssets] = useState<ConvertedMediaAsset[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [libraryUploadPurpose, setLibraryUploadPurpose] = useState<ImagePurpose>('library');
  const [copiedAssetId, setCopiedAssetId] = useState<string | null>(null);
  const [showFormatCompare, setShowFormatCompare] = useState(false);
  const [selectedCompareAssetId, setSelectedCompareAssetId] = useState<string | null>(null);
  // Transient in-session raw File map for FormatComparisonPanel ONLY (never persisted to IndexedDB/localStorage)
  const ephemeralRawFilesRef = useRef<Record<string, File>>({});

  const mediaAssets = propMediaAssets ?? localMediaAssets;

  const updateGlobalCompressionQuality = (quality: number) => {
    if (!dynamicUiState || !onUpdateDynamicUiState) return;
    onUpdateDynamicUiState({
      ...dynamicUiState,
      imageCompression: {
        ...(dynamicUiState.imageCompression ?? DEFAULT_IMAGE_COMPRESSION_SETTINGS),
        quality,
      },
    });
  };

  useEffect(() => {
    return () => {
      ephemeralRawFilesRef.current = {};
    };
  }, []);

  const refreshMediaVault = async () => {
    setLoadingMedia(true);
    try {
      const items = await listMediaAssets(tenantId);
      setLocalMediaAssets(items);
      if (onMediaAssetsChange) onMediaAssetsChange(items);
    } finally {
      setLoadingMedia(false);
    }
  };

  useEffect(() => {
    if (subTab === 'media_vault') {
      refreshMediaVault();
    }
  }, [subTab, tenantId]);

  const moveItem = <T,>(arr: T[], idx: number, dir: -1 | 1): T[] => {
    const next = [...arr];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return next;
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    return next;
  };

  const totalSavedBytes = mediaAssets.reduce(
    (sum, a) => sum + Math.max(0, (a.originalBytes || 0) - (a.convertedBytes || 0)),
    0
  );

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 mb-1">
          Full Page Content & Media CMS
        </h3>
        <p className="text-xs text-neutral-600 dark:text-neutral-400">
          Edit every section copy block, card item, pricing tier, testimonial, and auto-optimized WebP/AVIF media asset in real time.
        </p>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg">
        {[
          { id: 'capabilities', label: `Capabilities (${config.capabilities.length})`, icon: Layers },
          { id: 'case_studies', label: `Case Studies (${config.caseStudies.length})`, icon: Award },
          { id: 'pricing', label: `Pricing (${config.pricingTiers.length})`, icon: CreditCard },
          { id: 'testimonials', label: `Reviews (${config.testimonials.length})`, icon: MessageSquareQuote },
          { id: 'contact', label: 'Contact Copy', icon: Mail },
          { id: 'media_vault', label: 'Converted Media', icon: ImageIcon },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as ContentSubSection)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                  : 'text-neutral-700 dark:text-neutral-400 hover:bg-white dark:hover:bg-neutral-800/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. CAPABILITIES BENTO EDITOR */}
      {subTab === 'capabilities' && (
        <div className="space-y-4">
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Section Headline
              </label>
              <input
                type="text"
                value={config.capabilitiesTitle}
                onChange={(e) => onUpdateConfig({ ...config, capabilitiesTitle: e.target.value })}
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-neutral-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Section Subtitle
              </label>
              <textarea
                rows={2}
                value={config.capabilitiesSubtitle}
                onChange={(e) => onUpdateConfig({ ...config, capabilitiesSubtitle: e.target.value })}
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-neutral-100 resize-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              Capability Cards
            </span>
            <button
              type="button"
              onClick={() => {
                const nextNum = String(config.capabilities.length + 1).padStart(2, '0');
                const newItem: CapabilityItem = {
                  id: `cap-${Date.now()}`,
                  number: nextNum,
                  title: 'New Operational Capability',
                  description: 'Describe the core workflow or system guarantee delivered by this module.',
                  outcome: '100% Audit Traceability',
                  span: 'single',
                  badgeCategory: 'Core Engine',
                };
                onUpdateConfig({ ...config, capabilities: [...config.capabilities, newItem] });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold bg-neutral-900 dark:bg-neutral-800 text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Capability</span>
            </button>
          </div>

          <div className="space-y-3">
            {config.capabilities.map((cap, idx) => (
              <div
                key={cap.id}
                className="p-3.5 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-neutral-500 uppercase">
                    Card #{idx + 1} · {cap.id}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        onUpdateConfig({
                          ...config,
                          capabilities: moveItem(config.capabilities, idx, -1),
                        })
                      }
                      className="p-1 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === config.capabilities.length - 1}
                      onClick={() =>
                        onUpdateConfig({
                          ...config,
                          capabilities: moveItem(config.capabilities, idx, 1),
                        })
                      }
                      className="p-1 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateConfig({
                          ...config,
                          capabilities: config.capabilities.filter((c) => c.id !== cap.id),
                        })
                      }
                      className="p-1 rounded text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={cap.number}
                    onChange={(e) => {
                      const next = config.capabilities.map((c) =>
                        c.id === cap.id ? { ...c, number: e.target.value } : c
                      );
                      onUpdateConfig({ ...config, capabilities: next });
                    }}
                    placeholder="01"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={cap.badgeCategory}
                    onChange={(e) => {
                      const next = config.capabilities.map((c) =>
                        c.id === cap.id ? { ...c, badgeCategory: e.target.value } : c
                      );
                      onUpdateConfig({ ...config, capabilities: next });
                    }}
                    placeholder="Category Badge"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                  />
                  <select
                    value={cap.span}
                    onChange={(e) => {
                      const next = config.capabilities.map((c) =>
                        c.id === cap.id ? { ...c, span: e.target.value as 'single' | 'double' } : c
                      );
                      onUpdateConfig({ ...config, capabilities: next });
                    }}
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                  >
                    <option value="single">Single Column</option>
                    <option value="double">Wide Double</option>
                  </select>
                </div>

                <input
                  type="text"
                  value={cap.title}
                  onChange={(e) => {
                    const next = config.capabilities.map((c) =>
                      c.id === cap.id ? { ...c, title: e.target.value } : c
                    );
                    onUpdateConfig({ ...config, capabilities: next });
                  }}
                  placeholder="Capability Title"
                  className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-semibold"
                />

                <textarea
                  rows={2}
                  value={cap.description}
                  onChange={(e) => {
                    const next = config.capabilities.map((c) =>
                      c.id === cap.id ? { ...c, description: e.target.value } : c
                    );
                    onUpdateConfig({ ...config, capabilities: next });
                  }}
                  placeholder="Capability Description"
                  className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs resize-none"
                />

                <input
                  type="text"
                  value={cap.outcome}
                  onChange={(e) => {
                    const next = config.capabilities.map((c) =>
                      c.id === cap.id ? { ...c, outcome: e.target.value } : c
                    );
                    onUpdateConfig({ ...config, capabilities: next });
                  }}
                  placeholder="Outcome KPI / Guarantee"
                  className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. CASE STUDIES EDITOR */}
      {subTab === 'case_studies' && (
        <div className="space-y-4">
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Case Studies Title
              </label>
              <input
                type="text"
                value={config.caseStudiesTitle}
                onChange={(e) => onUpdateConfig({ ...config, caseStudiesTitle: e.target.value })}
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Case Studies Subtitle
              </label>
              <textarea
                rows={2}
                value={config.caseStudiesSubtitle}
                onChange={(e) => onUpdateConfig({ ...config, caseStudiesSubtitle: e.target.value })}
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs resize-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              Verified Case Studies
            </span>
            <button
              type="button"
              onClick={() => {
                const newItem: CaseStudyItem = {
                  id: `cs-${Date.now()}`,
                  client: 'New Enterprise Client',
                  projectTitle: 'Unified Ledger & Omnichannel Rollout',
                  year: '2026',
                  metric: '4.2x',
                  metricLabel: 'Close Velocity',
                  summary: 'Eliminated spreadsheet reconciliation across distributed finance and inventory teams.',
                  deliverable: 'Multi-Tenant Ledger + GST Pack',
                };
                onUpdateConfig({ ...config, caseStudies: [...config.caseStudies, newItem] });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold bg-neutral-900 dark:bg-neutral-800 text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Case Study</span>
            </button>
          </div>

          <div className="space-y-3">
            {config.caseStudies.map((cs) => (
              <div
                key={cs.id}
                className="p-3.5 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono text-neutral-500">{cs.client}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfig({
                        ...config,
                        caseStudies: config.caseStudies.filter((item) => item.id !== cs.id),
                      })
                    }
                    className="p-1 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={cs.client}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        caseStudies: config.caseStudies.map((i) =>
                          i.id === cs.id ? { ...i, client: e.target.value } : i
                        ),
                      })
                    }
                    placeholder="Client Name"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={cs.year}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        caseStudies: config.caseStudies.map((i) =>
                          i.id === cs.id ? { ...i, year: e.target.value } : i
                        ),
                      })
                    }
                    placeholder="Year"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                  />
                </div>

                <input
                  type="text"
                  value={cs.projectTitle}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      caseStudies: config.caseStudies.map((i) =>
                        i.id === cs.id ? { ...i, projectTitle: e.target.value } : i
                      ),
                    })
                  }
                  placeholder="Project Title"
                  className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                />

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={cs.metric}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        caseStudies: config.caseStudies.map((i) =>
                          i.id === cs.id ? { ...i, metric: e.target.value } : i
                        ),
                      })
                    }
                    placeholder="Impact Metric (e.g. 99.98%)"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={cs.metricLabel}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        caseStudies: config.caseStudies.map((i) =>
                          i.id === cs.id ? { ...i, metricLabel: e.target.value } : i
                        ),
                      })
                    }
                    placeholder="Metric Label"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                  />
                </div>

                <textarea
                  rows={2}
                  value={cs.summary}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      caseStudies: config.caseStudies.map((i) =>
                        i.id === cs.id ? { ...i, summary: e.target.value } : i
                      ),
                    })
                  }
                  placeholder="Executive Summary"
                  className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs resize-none"
                />

                <input
                  type="text"
                  value={cs.deliverable}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      caseStudies: config.caseStudies.map((i) =>
                        i.id === cs.id ? { ...i, deliverable: e.target.value } : i
                      ),
                    })
                  }
                  placeholder="Primary Deliverable"
                  className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. PRICING TIERS EDITOR */}
      {subTab === 'pricing' && (
        <div className="space-y-4">
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Pricing Section Title
              </label>
              <input
                type="text"
                value={config.pricingTitle}
                onChange={(e) => onUpdateConfig({ ...config, pricingTitle: e.target.value })}
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Pricing Section Subtitle
              </label>
              <textarea
                rows={2}
                value={config.pricingSubtitle}
                onChange={(e) => onUpdateConfig({ ...config, pricingSubtitle: e.target.value })}
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs resize-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              Pricing & Mandate Tiers
            </span>
            <button
              type="button"
              onClick={() => {
                const newTier: PricingTierItem = {
                  id: `tier-${Date.now()}`,
                  name: 'Custom Growth Plan',
                  tagline: 'Tailored deployment & SLA',
                  price: 'Rs. 45,000',
                  billingPeriod: 'per month',
                  highlighted: false,
                  features: ['Multi-Tenant Ledger', 'IndexedDB Offline Parity', 'Priority Support'],
                  ctaText: 'Select Plan',
                };
                onUpdateConfig({ ...config, pricingTiers: [...config.pricingTiers, newTier] });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold bg-neutral-900 dark:bg-neutral-800 text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Tier</span>
            </button>
          </div>

          <div className="space-y-3">
            {config.pricingTiers.map((tier) => (
              <div
                key={tier.id}
                className="p-3.5 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tier.highlighted}
                      onChange={(e) =>
                        onUpdateConfig({
                          ...config,
                          pricingTiers: config.pricingTiers.map((t) =>
                            t.id === tier.id ? { ...t, highlighted: e.target.checked } : t
                          ),
                        })
                      }
                      className="rounded border-neutral-300"
                    />
                    <span>Highlight as Recommended</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfig({
                        ...config,
                        pricingTiers: config.pricingTiers.filter((t) => t.id !== tier.id),
                      })
                    }
                    className="p-1 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={tier.name}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        pricingTiers: config.pricingTiers.map((t) =>
                          t.id === tier.id ? { ...t, name: e.target.value } : t
                        ),
                      })
                    }
                    placeholder="Tier Name"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={tier.tagline}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        pricingTiers: config.pricingTiers.map((t) =>
                          t.id === tier.id ? { ...t, tagline: e.target.value } : t
                        ),
                      })
                    }
                    placeholder="Tagline"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={tier.price}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        pricingTiers: config.pricingTiers.map((t) =>
                          t.id === tier.id ? { ...t, price: e.target.value } : t
                        ),
                      })
                    }
                    placeholder="Price (e.g. 24000)"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={tier.billingPeriod}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        pricingTiers: config.pricingTiers.map((t) =>
                          t.id === tier.id ? { ...t, billingPeriod: e.target.value } : t
                        ),
                      })
                    }
                    placeholder="per month"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                  />
                  <input
                    type="text"
                    value={tier.ctaText}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        pricingTiers: config.pricingTiers.map((t) =>
                          t.id === tier.id ? { ...t, ctaText: e.target.value } : t
                        ),
                      })
                    }
                    placeholder="CTA Label"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-neutral-500 mb-1">
                    Included Features (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={tier.features.join('\n')}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        pricingTiers: config.pricingTiers.map((t) =>
                          t.id === tier.id
                            ? {
                                ...t,
                                features: e.target.value
                                  .split('\n')
                                  .map((line) => line.trim())
                                  .filter(Boolean),
                              }
                            : t
                        ),
                      })
                    }
                    className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs resize-none"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. TESTIMONIALS EDITOR */}
      {subTab === 'testimonials' && (
        <div className="space-y-4">
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Testimonials Section Title
              </label>
              <input
                type="text"
                value={config.testimonialsTitle}
                onChange={(e) => onUpdateConfig({ ...config, testimonialsTitle: e.target.value })}
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Testimonials Section Subtitle
              </label>
              <textarea
                rows={2}
                value={config.testimonialsSubtitle}
                onChange={(e) => onUpdateConfig({ ...config, testimonialsSubtitle: e.target.value })}
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs resize-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              Client Endorsements
            </span>
            <button
              type="button"
              onClick={() => {
                const newItem: TestimonialItem = {
                  id: `test-${Date.now()}`,
                  author: 'Arjun Deshmukh',
                  role: 'Managing Director',
                  company: 'Deccan Holdings',
                  quote: 'Seamless offline ledger continuity and zero-friction brand customization across branches.',
                  metricHighlight: '100% Parity',
                };
                onUpdateConfig({ ...config, testimonials: [...config.testimonials, newItem] });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold bg-neutral-900 dark:bg-neutral-800 text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Endorsement</span>
            </button>
          </div>

          <div className="space-y-3">
            {config.testimonials.map((tm) => (
              <div
                key={tm.id}
                className="p-3.5 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono text-neutral-500">{tm.author}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateConfig({
                        ...config,
                        testimonials: config.testimonials.filter((i) => i.id !== tm.id),
                      })
                    }
                    className="p-1 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={tm.author}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        testimonials: config.testimonials.map((i) =>
                          i.id === tm.id ? { ...i, author: e.target.value } : i
                        ),
                      })
                    }
                    placeholder="Author Name"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={tm.role}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        testimonials: config.testimonials.map((i) =>
                          i.id === tm.id ? { ...i, role: e.target.value } : i
                        ),
                      })
                    }
                    placeholder="Title / Role"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={tm.company}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        testimonials: config.testimonials.map((i) =>
                          i.id === tm.id ? { ...i, company: e.target.value } : i
                        ),
                      })
                    }
                    placeholder="Company"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                  />
                  <input
                    type="text"
                    value={tm.metricHighlight}
                    onChange={(e) =>
                      onUpdateConfig({
                        ...config,
                        testimonials: config.testimonials.map((i) =>
                          i.id === tm.id ? { ...i, metricHighlight: e.target.value } : i
                        ),
                      })
                    }
                    placeholder="Metric Highlight"
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                  />
                </div>

                <textarea
                  rows={2}
                  value={tm.quote}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...config,
                      testimonials: config.testimonials.map((i) =>
                        i.id === tm.id ? { ...i, quote: e.target.value } : i
                      ),
                    })
                  }
                  placeholder="Endorsement Quote"
                  className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs resize-none"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. CONTACT COPY EDITOR */}
      {subTab === 'contact' && (
        <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Inquiry Section Headline
            </label>
            <input
              type="text"
              value={config.contactTitle}
              onChange={(e) => onUpdateConfig({ ...config, contactTitle: e.target.value })}
              className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Inquiry Section Subtitle
            </label>
            <textarea
              rows={3}
              value={config.contactSubtitle}
              onChange={(e) => onUpdateConfig({ ...config, contactSubtitle: e.target.value })}
              className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs resize-none"
            />
          </div>
        </div>
      )}

      {/* 6. VISUAL BANNERS & CONVERTED MEDIA VAULT */}
      {subTab === 'media_vault' && (
        <div className="space-y-4">
          {/* Direct Upload to Media Library (Canvas WebP/AVIF Optimizer) */}
          <div className="p-3.5 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <div>
                  <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-100">
                    Upload to Media Library (HTML5 Canvas WebP Optimizer)
                  </div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                    Re-processes raw uploads to compact WebP/AVIF before storing metadata in state; raw source discarded.
                  </div>
                </div>
              </div>
              <select
                value={libraryUploadPurpose}
                onChange={(e) => setLibraryUploadPurpose(e.target.value as ImagePurpose)}
                className="px-2.5 py-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-200"
                title="Target resolution preset"
              >
                <option value="library">Web Asset (1600px max)</option>
                <option value="hero">Hero Visual (1920px max)</option>
                <option value="banner">Wide Banner (1920px max)</option>
                <option value="product">Catalog Photo (1280px max)</option>
                <option value="logo">Brand Logo (512px max)</option>
              </select>
            </div>

            <SmartImageUploader
              label="Drag & Drop or Select Image for Media Library"
              hint="Crop, set focal point, and auto-generate responsive WebP/AVIF srcset variants."
              purpose={libraryUploadPurpose}
              tenantId={tenantId}
              accentColor={config.branding.accentColor}
              compressionSettings={dynamicUiState?.imageCompression ?? DEFAULT_IMAGE_COMPRESSION_SETTINGS}
              onApplyQuality={updateGlobalCompressionQuality}
              onConverted={({ assetId, ephemeralRawFile }) => {
                if (ephemeralRawFile) {
                  ephemeralRawFilesRef.current[assetId] = ephemeralRawFile;
                }
                setSelectedCompareAssetId(assetId);
                refreshMediaVault();
              }}
            />
          </div>

          {dynamicUiState && onUpdateDynamicUiState && (
            <div className="space-y-3">
              <SmartImageUploader
                label="Parallax Banner Background Image"
                hint="Converts raw banner artwork to compact WebP/AVIF + responsive srcset; raw deleted."
                purpose="banner"
                currentUrl={dynamicUiState.parallaxBanner.backgroundImageUrl}
                tenantId={tenantId}
                accentColor={config.branding.accentColor}
                compressionSettings={dynamicUiState?.imageCompression ?? DEFAULT_IMAGE_COMPRESSION_SETTINGS}
                onApplyQuality={updateGlobalCompressionQuality}
                onConverted={({ assetId, dataUrl, srcSet, focalPoint, ephemeralRawFile }) => {
                  if (ephemeralRawFile) {
                    ephemeralRawFilesRef.current[assetId] = ephemeralRawFile;
                  }
                  onUpdateDynamicUiState({
                    ...dynamicUiState,
                    parallaxBanner: {
                      ...dynamicUiState.parallaxBanner,
                      backgroundImageUrl: dataUrl,
                      backgroundImageSrcSet: srcSet,
                      backgroundImageFocalPoint: focalPoint,
                    },
                  });
                  refreshMediaVault();
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SmartImageUploader
                  label="Comparison Slider: Before"
                  hint="Responsive WebP/AVIF + srcset · Raw auto-discarded."
                  purpose="card"
                  currentUrl={dynamicUiState.imageComparison.beforeImage}
                  tenantId={tenantId}
                  accentColor={config.branding.accentColor}
                  compressionSettings={dynamicUiState?.imageCompression ?? DEFAULT_IMAGE_COMPRESSION_SETTINGS}
                  onApplyQuality={updateGlobalCompressionQuality}
                  onConverted={({ assetId, dataUrl, srcSet, focalPoint, ephemeralRawFile }) => {
                    if (ephemeralRawFile) {
                      ephemeralRawFilesRef.current[assetId] = ephemeralRawFile;
                    }
                    onUpdateDynamicUiState({
                      ...dynamicUiState,
                      imageComparison: {
                        ...dynamicUiState.imageComparison,
                        beforeImage: dataUrl,
                        beforeImageSrcSet: srcSet,
                        beforeImageFocalPoint: focalPoint,
                      },
                    });
                    refreshMediaVault();
                  }}
                />
                <SmartImageUploader
                  label="Comparison Slider: After"
                  hint="Responsive WebP/AVIF + srcset · Raw auto-discarded."
                  purpose="card"
                  currentUrl={dynamicUiState.imageComparison.afterImage}
                  tenantId={tenantId}
                  accentColor={config.branding.accentColor}
                  compressionSettings={dynamicUiState?.imageCompression ?? DEFAULT_IMAGE_COMPRESSION_SETTINGS}
                  onApplyQuality={updateGlobalCompressionQuality}
                  onConverted={({ assetId, dataUrl, srcSet, focalPoint, ephemeralRawFile }) => {
                    if (ephemeralRawFile) {
                      ephemeralRawFilesRef.current[assetId] = ephemeralRawFile;
                    }
                    onUpdateDynamicUiState({
                      ...dynamicUiState,
                      imageComparison: {
                        ...dynamicUiState.imageComparison,
                        afterImage: dataUrl,
                        afterImageSrcSet: srcSet,
                        afterImageFocalPoint: focalPoint,
                      },
                    });
                    refreshMediaVault();
                  }}
                />
              </div>
            </div>
          )}

          {/* IndexedDB + State Converted Media Library */}
          <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-100">
                    Optimized Media Library ({mediaAssets.length})
                  </div>
                  <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatByteSize(totalSavedBytes)} total saved · Raw source files replaced with WebP/AVIF
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-pressed={showFormatCompare}
                  onClick={() => setShowFormatCompare((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-mono cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    showFormatCompare
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                      : 'bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                  title="Compare WebP vs Original format side-by-side along with resulting file sizes"
                >
                  <Columns2 className="w-3 h-3" />
                  <span>Compare Formats</span>
                </button>
                <button
                  type="button"
                  onClick={refreshMediaVault}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingMedia ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {showFormatCompare && (
              <FormatComparisonPanel
                rawFile={
                  selectedCompareAssetId
                    ? ephemeralRawFilesRef.current[selectedCompareAssetId] || null
                    : mediaAssets[0]
                    ? ephemeralRawFilesRef.current[mediaAssets[0].id] || null
                    : null
                }
                asset={
                  mediaAssets.find((a) => a.id === selectedCompareAssetId) ||
                  mediaAssets[0] ||
                  null
                }
                compressionSettings={dynamicUiState?.imageCompression ?? DEFAULT_IMAGE_COMPRESSION_SETTINGS}
                accentColor={config.branding.accentColor}
                onApplyQuality={updateGlobalCompressionQuality}
                onReoptimizedAsset={(updated) => {
                  setSelectedCompareAssetId(updated.id);
                  refreshMediaVault();
                }}
                onClose={() => setShowFormatCompare(false)}
              />
            )}

            {mediaAssets.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 py-4 text-center">
                No converted images in the Media Library yet. Upload an image above to automatically compress it to WebP/AVIF.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
                {mediaAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-md space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={asset.dataUrl}
                          alt={asset.originalName}
                          className="w-11 h-11 rounded object-contain bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                            {asset.originalName}
                          </div>
                          <div className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 tabular-nums">
                            {asset.purpose.toUpperCase()} ·{' '}
                            {asset.originalMimeType ? `${asset.originalMimeType.replace('image/', '').toUpperCase()} → ` : ''}
                            <strong className="text-emerald-700 dark:text-emerald-400">{asset.formatLabel}</strong> ·{' '}
                            {asset.width}x{asset.height} ·{' '}
                            {formatByteSize(asset.originalBytes)} → {formatByteSize(asset.convertedBytes)} (
                            {asset.savedPercent}% saved)
                            {typeof asset.quality === 'number' ? ` · Q:${Math.round(asset.quality * 100)}%` : ''}
                            {asset.aspectRatio && asset.aspectRatio !== 'free' ? ` · ${asset.aspectRatio}` : ''}
                            {asset.focalPoint
                              ? ` · Focal ${Math.round(asset.focalPoint.x * 100)}%,${Math.round(asset.focalPoint.y * 100)}%`
                              : ''}
                          </div>
                          {asset.variants && asset.variants.length > 1 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {asset.variants.map((v) => (
                                <span
                                  key={v.width}
                                  className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[9px] font-mono text-neutral-700 dark:text-neutral-300 tabular-nums"
                                >
                                  {v.width}w · {formatByteSize(v.bytes)}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCompareAssetId(asset.id);
                            setShowFormatCompare(true);
                          }}
                          className={`px-2 py-1 rounded border text-[10px] font-mono cursor-pointer whitespace-nowrap shrink-0 ${
                            showFormatCompare && (selectedCompareAssetId === asset.id || (!selectedCompareAssetId && mediaAssets[0]?.id === asset.id))
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                              : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                          }`}
                          title="Inspect Original vs WebP format sizes side-by-side"
                        >
                          Compare
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard?.writeText(asset.dataUrl);
                              setCopiedAssetId(asset.id);
                              setTimeout(() => setCopiedAssetId(null), 1800);
                            } catch {
                              // ignore clipboard restrictions
                            }
                          }}
                          className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded cursor-pointer"
                          title="Copy optimized Data URL"
                        >
                          {copiedAssetId === asset.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            delete ephemeralRawFilesRef.current[asset.id];
                            await deleteMediaAsset(asset.id);
                            refreshMediaVault();
                          }}
                          className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded cursor-pointer"
                          title="Delete asset from Media Library"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* 1-Click Apply Asset Shortcuts */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-neutral-100 dark:border-neutral-900">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig({
                            ...config,
                            branding: {
                              ...config.branding,
                              logoUrl: asset.dataUrl,
                              logoAssetId: asset.id,
                              logoAlt: config.branding.brandName,
                            },
                          })
                        }
                        className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-[10px] font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap"
                      >
                        Set as Logo
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig({
                            ...config,
                            hero: {
                              ...config.hero,
                              heroImageUrl: asset.dataUrl,
                              heroImageAssetId: asset.id,
                              heroImageSrcSet: asset.srcSet,
                              heroImageFocalPoint: asset.focalPoint,
                            },
                          })
                        }
                        className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-[10px] font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap"
                      >
                        Set as Hero Visual
                      </button>
                      {dynamicUiState && onUpdateDynamicUiState && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDynamicUiState({
                              ...dynamicUiState,
                              parallaxBanner: {
                                ...dynamicUiState.parallaxBanner,
                                backgroundImageUrl: asset.dataUrl,
                                backgroundImageSrcSet: asset.srcSet,
                                backgroundImageFocalPoint: asset.focalPoint,
                              },
                            })
                          }
                          className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-[10px] font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap"
                        >
                          Set as Banner
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig({
                            ...config,
                            seo: {
                              ...config.seo,
                              ogImageUrl: asset.dataUrl,
                            },
                          })
                        }
                        className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-[10px] font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap"
                      >
                        Set as SEO Image
                      </button>
                    </div>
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
