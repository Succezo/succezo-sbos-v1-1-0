import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Code2,
  Globe,
  Laptop,
  RotateCcw,
  Save,
  Search,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { SiteTemplateConfig, TenantBusinessProfile } from '../types';
import { resolveSeoMetadata, sanitizeCanonicalUrl } from '../utils/brandingTheme';

interface SeoManagerModuleProps {
  config: SiteTemplateConfig;
  onUpdateConfig: (updated: SiteTemplateConfig) => void;
  tenantProfile?: TenantBusinessProfile;
  accentColor: string;
}

const ROBOTS_PRESETS = [
  {
    value: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    label: 'Index & Follow (Recommended)',
  },
  {
    value: 'index, follow',
    label: 'Index & Follow (Standard)',
  },
  {
    value: 'noindex, follow',
    label: 'Noindex, Follow (Staging / Private)',
  },
  {
    value: 'noindex, nofollow',
    label: 'Noindex, Nofollow (Strict Private)',
  },
];

export const SeoManagerModule: React.FC<SeoManagerModuleProps> = ({
  config,
  onUpdateConfig,
  tenantProfile,
  accentColor,
}) => {
  const [titleInput, setTitleInput] = useState(config.seo?.title || '');
  const [descriptionInput, setDescriptionInput] = useState(config.seo?.description || '');
  const [canonicalInput, setCanonicalInput] = useState(
    config.seo?.canonicalUrl || tenantProfile?.websiteUrl || ''
  );
  const [keywordsInput, setKeywordsInput] = useState(config.seo?.keywords || '');
  const [robotsInput, setRobotsInput] = useState(
    config.seo?.robots || ROBOTS_PRESETS[0].value
  );
  const [ogImageInput, setOgImageInput] = useState(config.seo?.ogImageUrl || '');
  const [serpDevice, setSerpDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    setTitleInput(config.seo?.title || '');
    setDescriptionInput(config.seo?.description || '');
    setCanonicalInput(config.seo?.canonicalUrl || tenantProfile?.websiteUrl || '');
    setKeywordsInput(config.seo?.keywords || '');
    setRobotsInput(config.seo?.robots || ROBOTS_PRESETS[0].value);
    setOgImageInput(config.seo?.ogImageUrl || '');
  }, [config.id, config.seo, tenantProfile?.websiteUrl]);

  const draftConfig: SiteTemplateConfig = useMemo(
    () => ({
      ...config,
      seo: {
        ...config.seo,
        title: titleInput,
        description: descriptionInput,
        canonicalUrl: canonicalInput,
        keywords: keywordsInput,
        robots: robotsInput,
        ogImageUrl: ogImageInput,
      },
    }),
    [config, titleInput, descriptionInput, canonicalInput, keywordsInput, robotsInput, ogImageInput]
  );

  const resolvedPreview = useMemo(() => resolveSeoMetadata(draftConfig), [draftConfig]);

  // Read live DOM head tags to confirm injection parity
  const liveDomSnapshot = useMemo(() => {
    if (typeof document === 'undefined') {
      return {
        title: resolvedPreview.title,
        description: resolvedPreview.description,
        canonical: resolvedPreview.canonicalUrl,
        robots: resolvedPreview.robots,
      };
    }
    const descEl = document.head.querySelector('meta[name="description"]');
    const canonicalEl = document.head.querySelector('link[rel="canonical"]');
    const robotsEl = document.head.querySelector('meta[name="robots"]');
    return {
      title: document.title || '',
      description: descEl?.getAttribute('content') || '',
      canonical: canonicalEl?.getAttribute('href') || '',
      robots: robotsEl?.getAttribute('content') || '',
    };
  }, [config, resolvedPreview]);

  const isSyncedWithDom =
    liveDomSnapshot.title === resolvedPreview.title &&
    liveDomSnapshot.description === resolvedPreview.description &&
    liveDomSnapshot.canonical === resolvedPreview.canonicalUrl;

  const handleSaveAndInject = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCanonical = canonicalInput.trim() ? sanitizeCanonicalUrl(canonicalInput) : '';
    onUpdateConfig({
      ...config,
      seo: {
        title: titleInput.trim(),
        description: descriptionInput.trim(),
        canonicalUrl: cleanCanonical,
        keywords: keywordsInput.trim(),
        robots: robotsInput.trim() || ROBOTS_PRESETS[0].value,
        ogImageUrl: ogImageInput.trim(),
      },
    });
    setCanonicalInput(cleanCanonical);
    setSaveFeedback('Saved & injected into document head.');
    setTimeout(() => setSaveFeedback(null), 3500);
  };

  const handleAutoFillFromBrand = () => {
    const brandName = (config.branding.brandName || tenantProfile?.businessName || 'Succezo').trim();
    const tagline = (config.branding.tagline || config.industryLabel || 'Business Operating System').trim();
    const suggestedTitle = `${brandName} — ${tagline}`.slice(0, 65);
    const suggestedDesc = (config.hero.subheadline || config.description || '').trim().slice(0, 160);
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/`
        : 'https://succezo.app/';
    const suggestedCanonical = sanitizeCanonicalUrl(tenantProfile?.websiteUrl || origin, origin);
    const suggestedKeywords = [
      brandName,
      config.industryLabel,
      tenantProfile?.industry,
      'Business OS',
      'GST Billing',
      'CRM',
    ]
      .filter(Boolean)
      .join(', ');
    const suggestedOgImage =
      config.hero.heroImageUrl || config.branding.logoUrl || '/pwa-512x512.png';

    setTitleInput(suggestedTitle);
    setDescriptionInput(suggestedDesc);
    setCanonicalInput(suggestedCanonical);
    setKeywordsInput(suggestedKeywords);
    setOgImageInput(suggestedOgImage);
  };

  const handleResetOverrides = () => {
    setTitleInput('');
    setDescriptionInput('');
    setCanonicalInput('');
    setKeywordsInput('');
    setRobotsInput(ROBOTS_PRESETS[0].value);
    setOgImageInput('');
    onUpdateConfig({
      ...config,
      seo: {
        title: '',
        description: '',
        canonicalUrl: '',
        keywords: '',
        robots: ROBOTS_PRESETS[0].value,
        ogImageUrl: '',
      },
    });
    setSaveFeedback('Cleared custom overrides; dynamic brand defaults restored.');
    setTimeout(() => setSaveFeedback(null), 3500);
  };

  const titleLen = resolvedPreview.title.length;
  const descLen = resolvedPreview.description.length;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-base font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
            <Globe className="w-4 h-4" style={{ color: accentColor }} />
            <span>Global SEO &amp; Head Metadata Manager</span>
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Configure global title, meta description, canonical URL, robots policy, and OpenGraph tags. Changes inject live into{' '}
            <span className="font-mono">&lt;head&gt;</span> and persist across site config sync.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAutoFillFromBrand}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Auto-Fill from Brand</span>
          </button>

          <button
            type="button"
            onClick={handleResetOverrides}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Title Length</div>
          <div className="mt-1 text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-neutral-100">
            {titleLen} / 60
          </div>
          <div className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
            {titleLen >= 30 && titleLen <= 65 ? 'Optimal SERP range' : 'Adjust to 30-65 chars'}
          </div>
        </div>

        <div className="p-3.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Description Length</div>
          <div className="mt-1 text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-neutral-100">
            {descLen} / 160
          </div>
          <div className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
            {descLen >= 90 && descLen <= 165 ? 'Optimal snippet fit' : 'Target 90-160 chars'}
          </div>
        </div>

        <div className="p-3.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Active Brand Anchor</div>
          <div className="mt-1 text-sm font-semibold text-neutral-950 dark:text-neutral-100 truncate">
            {config.branding.brandName}
          </div>
          <div className="mt-0.5 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
            Template · {config.id}
          </div>
        </div>

        <div className="p-3.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">DOM Head Status</div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold">
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                isSyncedWithDom
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            />
            <span
              className={
                isSyncedWithDom
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              }
            >
              {isSyncedWithDom ? 'Injected Live' : 'Pending Save'}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
            title · meta · canonical
          </div>
        </div>
      </div>

      {saveFeedback && (
        <div className="p-3 rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{saveFeedback}</span>
        </div>
      )}

      {/* Main Editor + Live Preview Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Metadata Configuration Form */}
        <form
          onSubmit={handleSaveAndInject}
          className="lg:col-span-7 p-5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 space-y-4"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="seo-global-title" className="font-medium text-neutral-800 dark:text-neutral-200">
                Global Site Title (<span className="font-mono">&lt;title&gt;</span> &amp; <span className="font-mono">og:title</span>)
              </label>
              <span className="font-mono tabular-nums text-[11px] text-neutral-500 dark:text-neutral-400">
                {titleInput.length || resolvedPreview.title.length} chars
              </span>
            </div>
            <input
              id="seo-global-title"
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder={`${config.branding.brandName} — ${config.branding.tagline}`}
              className="w-full px-3 py-2 text-xs rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
            />
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Leave blank to dynamically inherit from Branding ({config.branding.brandName} — {config.branding.tagline}).
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="seo-global-desc" className="font-medium text-neutral-800 dark:text-neutral-200">
                Global Meta Description (<span className="font-mono">meta[name="description"]</span>)
              </label>
              <span className="font-mono tabular-nums text-[11px] text-neutral-500 dark:text-neutral-400">
                {descriptionInput.length || resolvedPreview.description.length} chars
              </span>
            </div>
            <textarea
              id="seo-global-desc"
              rows={3}
              value={descriptionInput}
              onChange={(e) => setDescriptionInput(e.target.value)}
              placeholder={config.hero.subheadline}
              className="w-full px-3 py-2 text-xs rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500 resize-y"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="seo-canonical-url" className="font-medium text-neutral-800 dark:text-neutral-200">
                Canonical URL (<span className="font-mono">&lt;link rel="canonical"&gt;</span>)
              </label>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined' && window.location?.origin) {
                    setCanonicalInput(`${window.location.origin}/`);
                  }
                }}
                className="text-[11px] font-mono text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
              >
                Use Current Origin
              </button>
            </div>
            <input
              id="seo-canonical-url"
              type="url"
              value={canonicalInput}
              onChange={(e) => setCanonicalInput(e.target.value)}
              placeholder="https://yourdomain.com/"
              className="w-full px-3 py-2 text-xs font-mono rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="seo-robots" className="block text-xs font-medium text-neutral-800 dark:text-neutral-200">
                Crawler Robots Directive
              </label>
              <select
                id="seo-robots"
                value={robotsInput}
                onChange={(e) => setRobotsInput(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
              >
                {ROBOTS_PRESETS.map((preset) => (
                  <option key={preset.value} value={preset.value}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="seo-og-image" className="block text-xs font-medium text-neutral-800 dark:text-neutral-200">
                Social Share Image (OG / Twitter URL)
              </label>
              <input
                id="seo-og-image"
                type="text"
                value={ogImageInput}
                onChange={(e) => setOgImageInput(e.target.value)}
                placeholder={config.hero.heroImageUrl || config.branding.logoUrl || '/pwa-512x512.png'}
                className="w-full px-3 py-2 text-xs font-mono rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="seo-keywords" className="block text-xs font-medium text-neutral-800 dark:text-neutral-200">
              Global Meta Keywords (Comma-separated)
            </label>
            <input
              id="seo-keywords"
              type="text"
              value={keywordsInput}
              onChange={(e) => setKeywordsInput(e.target.value)}
              placeholder="business os, accounting software, gst billing, crm pipeline"
              className="w-full px-3 py-2 text-xs rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 dark:border-neutral-800">
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Persists to IndexedDB, localStorage &amp; Cloud Firestore
            </span>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-neutral-950 dark:bg-amber-400 text-white dark:text-neutral-950 hover:opacity-90 cursor-pointer transition-opacity whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save &amp; Inject to Document Head</span>
            </button>
          </div>
        </form>

        {/* Right: SERP Preview & Live Head Inspector */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-4 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                <Search className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Search Engine Snippet Preview</span>
              </div>
              <div className="flex items-center gap-1 p-0.5 rounded bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setSerpDevice('desktop')}
                  className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded cursor-pointer whitespace-nowrap ${
                    serpDevice === 'desktop'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white font-medium'
                      : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  <Laptop className="w-3 h-3" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSerpDevice('mobile')}
                  className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded cursor-pointer whitespace-nowrap ${
                    serpDevice === 'mobile'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white font-medium'
                      : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  <span>Mobile</span>
                </button>
              </div>
            </div>

            <div
              className={`p-4 rounded-md bg-white text-neutral-900 border border-neutral-200 ${
                serpDevice === 'mobile' ? 'max-w-xs mx-auto' : 'w-full'
              }`}
            >
              <div className="text-[11px] font-mono text-neutral-500 truncate">
                {resolvedPreview.canonicalUrl}
              </div>
              <div className="mt-1 text-sm font-medium text-[#1a0dab] leading-snug line-clamp-2">
                {resolvedPreview.title}
              </div>
              <p className="mt-1 text-xs text-[#4d5156] leading-relaxed line-clamp-3">
                {resolvedPreview.description}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              <Code2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Rendered &lt;head&gt; Tags (DOM Verified)</span>
            </div>
            <pre className="p-3 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 overflow-x-auto leading-relaxed">
{`<title>${liveDomSnapshot.title || resolvedPreview.title}</title>
<meta name="description" content="${liveDomSnapshot.description || resolvedPreview.description}" />
<link rel="canonical" href="${liveDomSnapshot.canonical || resolvedPreview.canonicalUrl}" />
<meta name="robots" content="${liveDomSnapshot.robots || resolvedPreview.robots}" />${
  resolvedPreview.keywords ? `\n<meta name="keywords" content="${resolvedPreview.keywords}" />` : ''
}
<meta property="og:title" content="${resolvedPreview.title}" />
<meta property="og:url" content="${resolvedPreview.canonicalUrl}" />`}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
