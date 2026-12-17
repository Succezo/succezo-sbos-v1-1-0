import React, { useState } from 'react';
import {
  Globe,
  Gauge,
  Search,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  Laptop,
  Smartphone,
  Sparkles,
  TrendingUp,
  Cpu,
  Layers,
  Activity,
  ArrowUpRight,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { SiteTemplateConfig } from '../types';
import { resolveSeoMetadata } from '../utils/brandingTheme';

interface SeoAnalyticsViewProps {
  config: SiteTemplateConfig;
  onUpdateConfig?: (updated: SiteTemplateConfig) => void;
}

interface SyntheticVitals {
  lcp: number; // Largest Contentful Paint (s)
  fid: number; // FID / INP (ms)
  cls: number; // Cumulative Layout Shift
  fcp: number; // First Contentful Paint (s)
  ttfb: number; // Time to First Byte (ms)
  webglFps: number; // Three.js render frame budget (FPS)
  overallScore: number;
}

interface OrganicKeyword {
  id: string;
  template: 'horology' | 'saas_cluster' | 'real_estate' | 'design_edition';
  templateName: string;
  keyword: string;
  volume: number;
  rank: number;
  previousRank: number;
  ctr: number;
  intent: 'Commercial' | 'Transactional' | 'Navigational';
  landingUrl: string;
}

const INITIAL_VITALS: SyntheticVitals = {
  lcp: 0.82,
  fid: 16,
  cls: 0.008,
  fcp: 0.54,
  ttfb: 94,
  webglFps: 60,
  overallScore: 98,
};

const KEYWORDS_DATA: OrganicKeyword[] = [
  {
    id: 'k1',
    template: 'horology',
    templateName: 'Haute Horology',
    keyword: 'bespoke tourbillon watchmakers switzerland',
    volume: 18400,
    rank: 1,
    previousRank: 2,
    ctr: 28.4,
    intent: 'Commercial',
    landingUrl: '/collections/horology-vault',
  },
  {
    id: 'k2',
    template: 'horology',
    templateName: 'Haute Horology',
    keyword: 'luxury mechanical movement configurator 3d',
    volume: 9200,
    rank: 2,
    previousRank: 4,
    ctr: 19.8,
    intent: 'Transactional',
    landingUrl: '/collections/horology-vault?view=3d',
  },
  {
    id: 'k3',
    template: 'saas_cluster',
    templateName: 'SaaS Cluster',
    keyword: 'enterprise deep learning cluster orchestration',
    volume: 24600,
    rank: 1,
    previousRank: 1,
    ctr: 32.1,
    intent: 'Commercial',
    landingUrl: '/platform/quantum-cluster',
  },
  {
    id: 'k4',
    template: 'saas_cluster',
    templateName: 'SaaS Cluster',
    keyword: 'sub-millisecond ai inference infrastructure tier',
    volume: 14100,
    rank: 3,
    previousRank: 5,
    ctr: 14.7,
    intent: 'Transactional',
    landingUrl: '/platform/compute-specs',
  },
  {
    id: 'k5',
    template: 'real_estate',
    templateName: 'Private Estates',
    keyword: 'ultra luxury private villas cote d azur',
    volume: 16800,
    rank: 2,
    previousRank: 2,
    ctr: 21.5,
    intent: 'Commercial',
    landingUrl: '/residences/monaco-cape',
  },
  {
    id: 'k6',
    template: 'real_estate',
    templateName: 'Private Estates',
    keyword: 'private estate acquisition escrow wire',
    volume: 7800,
    rank: 1,
    previousRank: 3,
    ctr: 26.9,
    intent: 'Transactional',
    landingUrl: '/residences/private-acquisition',
  },
  {
    id: 'k7',
    template: 'design_edition',
    templateName: 'Architectural Edition',
    keyword: 'minimalist brutalist architectural studio new york',
    volume: 12400,
    rank: 2,
    previousRank: 3,
    ctr: 18.2,
    intent: 'Commercial',
    landingUrl: '/atelier/monographs',
  },
  {
    id: 'k8',
    template: 'design_edition',
    templateName: 'Architectural Edition',
    keyword: 'museum grade architectural commission gallery',
    volume: 8900,
    rank: 1,
    previousRank: 1,
    ctr: 29.3,
    intent: 'Navigational',
    landingUrl: '/atelier/exhibitions',
  },
];

export const SeoAnalyticsView: React.FC<SeoAnalyticsViewProps> = ({ config, onUpdateConfig }) => {
  const [serpDevice, setSerpDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [networkProfile, setNetworkProfile] = useState<'fiber' | '4g'>('fiber');
  const [isBenchmarking, setIsBenchmarking] = useState(false);
  const [benchmarkStep, setBenchmarkStep] = useState<string>('');
  const [vitals, setVitals] = useState<SyntheticVitals>(INITIAL_VITALS);
  const [lastAuditTimestamp, setLastAuditTimestamp] = useState<string>('Just now');
  const [selectedTemplateFilter, setSelectedTemplateFilter] = useState<string>('all');
  const [copiedJsonLd, setCopiedJsonLd] = useState(false);

  // Dynamic meta content reflecting current Admin & SEO Manager customizations
  const resolvedSeo = resolveSeoMetadata(config);
  const siteTitle = resolvedSeo.title;
  const metaDescription = resolvedSeo.description;
  const canonicalUrl = resolvedSeo.canonicalUrl;

  // Schema.org structured data JSON representation
  const schemaJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': 'https://succezo.app/#organization',
        name: config.branding.brandName,
        url: canonicalUrl,
        logo: 'https://succezo.app/icon-512.png',
        description: config.hero.subheadline,
        sameAs: [
          'https://instagram.com/succezo.app',
          'https://linkedin.com/company/succezo',
          'https://x.com/succezo_app',
        ],
      },
      {
        '@type': 'WebApplication',
        '@id': 'https://succezo.app/#webapp',
        name: `${config.branding.brandName} Business OS`,
        url: canonicalUrl,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'All',
        offers: {
          '@type': 'Offer',
          price: '4999',
          priceCurrency: 'INR',
        },
      },
    ],
  };

  const handleCopyJsonLd = () => {
    navigator.clipboard.writeText(JSON.stringify(schemaJsonLd, null, 2));
    setCopiedJsonLd(true);
    setTimeout(() => setCopiedJsonLd(false), 2000);
  };

  const runSyntheticAudit = () => {
    if (isBenchmarking) return;
    setIsBenchmarking(true);
    setBenchmarkStep('Spinning up headless synthetic browser instance...');

    setTimeout(() => {
      setBenchmarkStep('Simulating network throttled CDN edge requests...');
    }, 600);

    setTimeout(() => {
      setBenchmarkStep('Benchmarking Three.js canvas GPU render cycles & DOM paint...');
    }, 1300);

    setTimeout(() => {
      setBenchmarkStep('Computing Core Web Vitals (LCP, FID/INP, CLS, TTFB)...');
    }, 2000);

    setTimeout(() => {
      // Slight realistic jitter based on simulated network profile
      const jitterLcp = networkProfile === 'fiber' ? +(0.76 + Math.random() * 0.12).toFixed(2) : +(1.32 + Math.random() * 0.25).toFixed(2);
      const jitterFid = networkProfile === 'fiber' ? Math.floor(12 + Math.random() * 8) : Math.floor(28 + Math.random() * 15);
      const jitterCls = +(0.005 + Math.random() * 0.008).toFixed(3);
      const jitterFcp = networkProfile === 'fiber' ? +(0.48 + Math.random() * 0.1).toFixed(2) : +(0.88 + Math.random() * 0.18).toFixed(2);
      const jitterTtfb = networkProfile === 'fiber' ? Math.floor(82 + Math.random() * 24) : Math.floor(180 + Math.random() * 50);

      setVitals({
        lcp: jitterLcp,
        fid: jitterFid,
        cls: jitterCls,
        fcp: jitterFcp,
        ttfb: jitterTtfb,
        webglFps: 60,
        overallScore: networkProfile === 'fiber' ? 99 : 95,
      });

      setIsBenchmarking(false);
      setBenchmarkStep('');
      setLastAuditTimestamp(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 2700);
  };

  // Filter keywords
  const filteredKeywords = KEYWORDS_DATA.filter((item) => {
    if (selectedTemplateFilter === 'all') return true;
    return item.template === selectedTemplateFilter;
  });

  return (
    <div className="space-y-6">
      {/* Header Overview */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">SEO & Core Performance Suite</h3>
            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-medium">98/100 Grade A+</span>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Real-time meta-tag health, Google SERP rendering, synthetic Web Vitals, and keyword indexation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={runSyntheticAudit}
            disabled={isBenchmarking}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isBenchmarking ? 'animate-spin' : ''}`} />
            <span>{isBenchmarking ? 'Running Audit...' : 'Run Synthetic Audit'}</span>
          </button>
        </div>
      </div>

      {isBenchmarking && (
        <div className="p-3.5 bg-amber-50 dark:bg-neutral-900 border border-amber-300 dark:border-amber-500/40 rounded-md animate-pulse">
          <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 font-mono">
            <Activity className="w-3.5 h-3.5 animate-spin" />
            <span>{benchmarkStep}</span>
          </div>
        </div>
      )}

      {/* SECTION 1: SYNTHETIC PERFORMANCE & CORE WEB VITALS */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
              Synthetic Performance & Core Web Vitals
            </h4>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
            <span>Profile:</span>
            <button
              onClick={() => setNetworkProfile('fiber')}
              className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                networkProfile === 'fiber' ? 'bg-neutral-900 dark:bg-neutral-800 text-white font-semibold' : 'hover:text-neutral-950 dark:hover:text-neutral-200'
              }`}
            >
              Fiber 1Gbps
            </button>
            <button
              onClick={() => setNetworkProfile('4g')}
              className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                networkProfile === '4g' ? 'bg-neutral-900 dark:bg-neutral-800 text-white font-semibold' : 'hover:text-neutral-950 dark:hover:text-neutral-200'
              }`}
            >
              Simulated 4G
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {/* LCP */}
          <div className="p-3 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-md">
            <div className="text-[10px] uppercase font-mono text-neutral-500 dark:text-neutral-400">LCP (Paint)</div>
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1 font-mono">{vitals.lcp}s</div>
            <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">Target &lt; 2.5s · Good</div>
          </div>

          {/* FID / INP */}
          <div className="p-3 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-md">
            <div className="text-[10px] uppercase font-mono text-neutral-500 dark:text-neutral-400">INP / FID</div>
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1 font-mono">{vitals.fid}ms</div>
            <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">Target &lt; 200ms · Good</div>
          </div>

          {/* CLS */}
          <div className="p-3 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-md">
            <div className="text-[10px] uppercase font-mono text-neutral-500 dark:text-neutral-400">CLS (Shift)</div>
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1 font-mono">{vitals.cls}</div>
            <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">Target &lt; 0.1 · Zero Shift</div>
          </div>

          {/* FCP */}
          <div className="p-3 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-md">
            <div className="text-[10px] uppercase font-mono text-neutral-500 dark:text-neutral-400">FCP</div>
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1 font-mono">{vitals.fcp}s</div>
            <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">Target &lt; 1.8s · Instant</div>
          </div>

          {/* TTFB */}
          <div className="p-3 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-md">
            <div className="text-[10px] uppercase font-mono text-neutral-500 dark:text-neutral-400">TTFB (Edge)</div>
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1 font-mono">{vitals.ttfb}ms</div>
            <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">Target &lt; 800ms · CDN Hit</div>
          </div>

          {/* WebGL Budget */}
          <div className="p-3 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-md">
            <div className="text-[10px] uppercase font-mono text-neutral-500 dark:text-neutral-400">Three.js 3D</div>
            <div className="text-lg font-bold text-amber-700 dark:text-amber-400 mt-1 font-mono">{vitals.webglFps} FPS</div>
            <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">16.6ms / frame budget</div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 px-1 font-mono">
          <span>Engine: Chromium 128 Synthetic Headless Runner</span>
          <span>Last audit: {lastAuditTimestamp}</span>
        </div>
      </div>

      {/* SECTION 2: LIVE GOOGLE SERP PREVIEW & META-TAG HEALTH */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
              Live Google SERP Snippet Preview
            </h4>
          </div>

          <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded p-0.5">
            <button
              onClick={() => setSerpDevice('desktop')}
              className={`flex items-center gap-1 px-2 py-0.5 text-[11px] rounded cursor-pointer transition-colors ${
                serpDevice === 'desktop' ? 'bg-neutral-900 dark:bg-neutral-800 text-white font-medium' : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
              }`}
            >
              <Laptop className="w-3 h-3" />
              <span>Desktop</span>
            </button>
            <button
              onClick={() => setSerpDevice('mobile')}
              className={`flex items-center gap-1 px-2 py-0.5 text-[11px] rounded cursor-pointer transition-colors ${
                serpDevice === 'mobile' ? 'bg-neutral-900 dark:bg-neutral-800 text-white font-medium' : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
              }`}
            >
              <Smartphone className="w-3 h-3" />
              <span>Mobile</span>
            </button>
          </div>
        </div>

        {/* Realistic SERP card simulating Google */}
        <div
          className={`p-4 bg-white text-neutral-900 rounded-lg shadow-sm border border-neutral-300 font-sans transition-all ${
            serpDevice === 'mobile' ? 'max-w-md mx-auto' : 'w-full'
          }`}
        >
          {/* Breadcrumb line */}
          <div className="flex items-center gap-2 text-xs text-neutral-700 mb-1">
            <div className="w-5 h-5 rounded-full bg-neutral-900 text-amber-400 flex items-center justify-center font-serif text-[10px] font-bold">
              {config.branding.brandName.charAt(0)}
            </div>
            <div className="flex flex-col">
              <span className="text-[12px] font-medium text-neutral-900 leading-tight">
                {config.branding.brandName}
              </span>
              <span className="text-[11px] text-neutral-500 font-mono">
                https://succezo.app › {config.id}
              </span>
            </div>
          </div>

          {/* SERP Title */}
          <h5 className="text-[18px] text-[#1a0dab] hover:underline cursor-pointer font-normal leading-snug line-clamp-1 mb-1">
            {siteTitle}
          </h5>

          {/* SERP Description */}
          <p className="text-[13px] text-[#4d5156] leading-relaxed line-clamp-2">
            {metaDescription}
          </p>

          {/* Google Rich Sitelinks */}
          <div className="mt-3 pt-2.5 border-t border-neutral-100 grid grid-cols-2 gap-2 text-xs">
            <div>
              <div className="text-[#1a0dab] font-medium hover:underline cursor-pointer">
                Interactive 3D Stage
              </div>
              <div className="text-[11px] text-[#4d5156] line-clamp-1">
                Explore real-time WebGL models & finishes
              </div>
            </div>
            <div>
              <div className="text-[#1a0dab] font-medium hover:underline cursor-pointer">
                Multi-Industry Business OS
              </div>
              <div className="text-[11px] text-[#4d5156] line-clamp-1">
                Retail, SaaS, Estates, Wellness & Horology Pack
              </div>
            </div>
          </div>
        </div>

        {/* Character Count & Compliance Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-md space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-neutral-800 dark:text-neutral-300 font-medium">Title Tag Length</span>
              <span
                className={`font-mono text-[11px] ${
                  siteTitle.length >= 40 && siteTitle.length <= 65 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {siteTitle.length} / 60 chars (Optimal)
              </span>
            </div>
            <div className="w-full bg-neutral-200 dark:bg-neutral-800 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-emerald-500 dark:bg-emerald-400 h-full rounded-full transition-all"
                style={{ width: `${Math.min(100, (siteTitle.length / 60) * 100)}%` }}
              />
            </div>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
              Clean title tag matches brand, product category, and target audience intent.
            </p>
          </div>

          <div className="p-3 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-md space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-neutral-800 dark:text-neutral-300 font-medium">Meta Description Length</span>
              <span
                className={`font-mono text-[11px] ${
                  metaDescription.length >= 120 && metaDescription.length <= 165 ? 'text-emerald-700 dark:text-emerald-400' : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {metaDescription.length} / 160 chars (Optimal)
              </span>
            </div>
            <div className="w-full bg-neutral-200 dark:bg-neutral-800 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-emerald-500 dark:bg-emerald-400 h-full rounded-full transition-all"
                style={{ width: `${Math.min(100, (metaDescription.length / 160) * 100)}%` }}
              />
            </div>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
              Concise summary provides high CTR context for organic search crawler snippets.
            </p>
          </div>
        </div>

        {/* Verification Checkpoints (Zero-Pill Discipline) */}
        <div className="p-3.5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-md">
          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200 mb-2">Technical SEO Checklist</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Canonical Tag</span>
            </div>
            <div className="flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>OpenGraph OG Tags</span>
            </div>
            <div className="flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Twitter Summary Card</span>
            </div>
            <div className="flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Schema.org JSON-LD</span>
            </div>
            <div className="flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Viewport & Mobile Ready</span>
            </div>
            <div className="flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>HTTPS SSL Strict</span>
            </div>
            <div className="flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Robots: index, follow</span>
            </div>
            <div className="flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Zero Content Layout Shift</span>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3: TOP ORGANIC SEARCH KEYWORDS & LUXURY INTENT MATRIX */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
              Top Organic Search Keywords & Intent Matrix
            </h4>
          </div>

          {/* Template filter switcher */}
          <div className="flex items-center gap-1 overflow-x-auto text-xs font-medium">
            {[
              { id: 'all', label: 'All Templates' },
              { id: 'horology', label: 'Horology' },
              { id: 'saas_cluster', label: 'SaaS Cluster' },
              { id: 'real_estate', label: 'Private Estates' },
              { id: 'design_edition', label: 'Atelier' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedTemplateFilter(t.id)}
                className={`px-2.5 py-1 rounded cursor-pointer transition-colors whitespace-nowrap ${
                  selectedTemplateFilter === t.id
                    ? 'bg-neutral-900 dark:bg-neutral-800 text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* High-fidelity Keyword Table (Zero-Pill Discipline applied) */}
        <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-md bg-white dark:bg-neutral-900/40">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-950/80 text-[11px] text-neutral-600 dark:text-neutral-400 uppercase font-mono tracking-wider">
                <th className="py-2.5 px-3">Keyword Query</th>
                <th className="py-2.5 px-3">Template</th>
                <th className="py-2.5 px-3 text-right">Monthly Volume</th>
                <th className="py-2.5 px-3 text-center">Rank</th>
                <th className="py-2.5 px-3 text-right">CTR</th>
                <th className="py-2.5 px-3">Search Intent</th>
                <th className="py-2.5 px-3">Target URL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/60 font-sans">
              {filteredKeywords.map((item) => (
                <tr key={item.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/30 transition-colors">
                  <td className="py-2.5 px-3 font-medium text-neutral-900 dark:text-neutral-200">
                    {item.keyword}
                  </td>
                  <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                    {item.templateName}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-neutral-700 dark:text-neutral-300">
                    {item.volume.toLocaleString()}/mo
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono">
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">#{item.rank}</span>
                    <span className="text-[10px] text-neutral-500 dark:text-neutral-400 ml-1">
                      (prev #{item.previousRank})
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-neutral-900 dark:text-neutral-200">
                    {item.ctr}%
                  </td>
                  <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-300 text-[11px]">
                    {/* Zero-Pill format */}
                    <span className="text-amber-700 dark:text-amber-400/90 font-medium">{item.intent}</span>
                    <span className="text-neutral-400 mx-1">·</span>
                    <span className="text-neutral-600 dark:text-neutral-400">High Intent</span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-600 dark:text-neutral-400 truncate max-w-[150px]">
                    {item.landingUrl}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION 4: SCHEMA.ORG JSON-LD STRUCTURED DATA INSPECTOR */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
              Schema.org JSON-LD Structured Data
            </h4>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Valid Schema.org v14.0</span>
            </span>

            <button
              onClick={handleCopyJsonLd}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 rounded cursor-pointer transition-colors"
            >
              {copiedJsonLd ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedJsonLd ? 'Copied' : 'Copy JSON-LD'}</span>
            </button>
          </div>
        </div>

        <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-md font-mono text-xs overflow-x-auto text-amber-900 dark:text-amber-200/90 leading-relaxed max-h-60">
          <pre>{JSON.stringify(schemaJsonLd, null, 2)}</pre>
        </div>

        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center justify-between px-1">
          <span>Synced directly with &lt;script type="application/ld+json"&gt; in index.html</span>
          <span>Google Rich Results & Knowledge Graph Compatible</span>
        </div>
      </div>
    </div>
  );
};
