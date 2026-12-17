import { BrandingConfig, SiteTemplateConfig } from '../types';

export interface ColorSchemePreset {
  id: string;
  name: string;
  accentColor: string;
  secondaryColor: string;
  buttonTextColor: string;
  surfaceTintDark: string;
  surfaceTintLight: string;
}

export const BRAND_COLOR_SCHEME_PRESETS: ColorSchemePreset[] = [
  {
    id: 'sz-glassed',
    name: 'SZ Glassed',
    accentColor: '#FF6B1A',
    secondaryColor: '#14B8A6',
    buttonTextColor: '#FFFFFF',
    surfaceTintDark: '#08193B',
    surfaceTintLight: '#EEF5FF',
  },
  {
    id: 'cobalt-slate',
    name: 'Succezo Cobalt',
    accentColor: '#3B82F6',
    secondaryColor: '#0EA5E9',
    buttonTextColor: '#FFFFFF',
    surfaceTintDark: '#0B1120',
    surfaceTintLight: '#F8FAFC',
  },
  {
    id: 'champagne-obsidian',
    name: 'Champagne Gold',
    accentColor: '#D4AF37',
    secondaryColor: '#F59E0B',
    buttonTextColor: '#0A0A0A',
    surfaceTintDark: '#111111',
    surfaceTintLight: '#FFFDF7',
  },
  {
    id: 'imperial-emerald',
    name: 'Imperial Emerald',
    accentColor: '#10B981',
    secondaryColor: '#14B8A6',
    buttonTextColor: '#042F2E',
    surfaceTintDark: '#071310',
    surfaceTintLight: '#F4FBF8',
  },
  {
    id: 'violet-royale',
    name: 'Violet Royale',
    accentColor: '#8B5CF6',
    secondaryColor: '#EC4899',
    buttonTextColor: '#FFFFFF',
    surfaceTintDark: '#100B1C',
    surfaceTintLight: '#FAF8FF',
  },
  {
    id: 'crimson-graphite',
    name: 'Crimson Editorial',
    accentColor: '#EF4444',
    secondaryColor: '#F97316',
    buttonTextColor: '#FFFFFF',
    surfaceTintDark: '#160B0C',
    surfaceTintLight: '#FFF8F8',
  },
  {
    id: 'bronze-ivory',
    name: 'Warm Bronze',
    accentColor: '#B45309',
    secondaryColor: '#D97706',
    buttonTextColor: '#FFFFFF',
    surfaceTintDark: '#15100B',
    surfaceTintLight: '#FAF7F2',
  },
];

/**
 * Pure helper: returns accessible dark or white foreground color for a hex background.
 */
export function getContrastingTextColor(hexColor: string): '#0A0A0A' | '#FFFFFF' {
  const clean = (hexColor || '').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#FFFFFF';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  // Relative YIQ luminance
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 165 ? '#0A0A0A' : '#FFFFFF';
}

export function getCornerRadiusValue(radius?: BrandingConfig['cornerRadius']): string {
  switch (radius) {
    case 'sharp':
      return '2px';
    case 'subtle':
      return '6px';
    case 'pill':
      return '20px';
    case 'rounded':
    default:
      return '12px';
  }
}

export function sanitizeHeaderNavLinks(
  links?: BrandingConfig['headerNavLinks']
): { id: string; label: string; href: string }[] {
  if (!links || links.length === 0) {
    return [
      { id: 'nav-cap', label: 'Capabilities', href: '#capabilities' },
      { id: 'nav-stage', label: '3D Stage', href: '#showcase' },
      { id: 'nav-store', label: 'Storefront', href: '#storefront' },
      { id: 'nav-journal', label: 'Journal & Archive', href: '#journal' },
      { id: 'nav-proof', label: 'Case Studies', href: '#proof' },
      { id: 'nav-pricing', label: 'Tiers', href: '#pricing' },
    ];
  }
  return links
    .filter((l) => l && l.label && l.label.trim().length > 0)
    .map((l, idx) => ({
      id: l.id || `nav-${idx}`,
      label: l.label.trim(),
      href: (l.href || '#').trim(),
    }));
}

export interface ResolvedSeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  keywords: string;
  robots: string;
  ogImageUrl: string;
}

export function sanitizeCanonicalUrl(rawUrl?: string, fallbackOrigin = 'https://succezo.app'): string {
  const trimmed = (rawUrl || '').trim();
  const base = (fallbackOrigin || 'https://succezo.app').replace(/\/+$/, '');
  if (!trimmed) return `${base}/`;
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${base}${trimmed}`;
  }
  // Reject dangerous schemes like javascript: or data:
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return `${base}/`;
  }
  return `https://${trimmed}`;
}

export function resolveSeoMetadata(
  config: SiteTemplateConfig,
  runtimeOrigin?: string
): ResolvedSeoMetadata {
  const fallbackOrigin =
    runtimeOrigin ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://succezo.app');

  const brandName = (config.branding?.brandName || 'Succezo Business OS').trim();
  const tagline = (config.branding?.tagline || '').trim();
  const defaultTitle = tagline ? `${brandName} — ${tagline}` : brandName;

  const title = (config.seo?.title || '').trim() || defaultTitle;
  const description =
    (config.seo?.description || '').trim() ||
    (config.hero?.subheadline || '').trim() ||
    (config.description || '').trim() ||
    'Multi-tenant Business Operating System with double-entry accounting, GST compliance, CRM, POS, and workflows.';
  const canonicalUrl = sanitizeCanonicalUrl(config.seo?.canonicalUrl, fallbackOrigin);
  const keywords = (config.seo?.keywords || '').trim();
  const robots =
    (config.seo?.robots || '').trim() ||
    'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  const ogImageUrl =
    (config.seo?.ogImageUrl || '').trim() ||
    (config.hero?.heroImageUrl || '').trim() ||
    (config.branding?.logoUrl || '').trim() ||
    '/pwa-512x512.png';

  return {
    title,
    description,
    canonicalUrl,
    keywords,
    robots,
    ogImageUrl,
  };
}

function upsertHeadMeta(attrName: 'name' | 'property', attrValue: string, content: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!content) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!href) {
    if (link) link.remove();
    return;
  }
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function applyBrandingToDocument(config: SiteTemplateConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const { branding } = config;
  const scheme = branding.colorScheme || {};
  const accent = branding.accentColor || '#FF6B1A';
  const secondary = scheme.secondaryColor || '#14B8A6';
  const btnText = scheme.buttonTextColor || getContrastingTextColor(accent);

  root.style.setProperty('--brand-accent', accent);
  root.style.setProperty('--brand-secondary', secondary);
  root.style.setProperty('--brand-btn-text', btnText);
  root.style.setProperty('--brand-radius', getCornerRadiusValue(branding.cornerRadius));
  root.style.setProperty('--sz-amber', accent);
  root.style.setProperty('--sz-teal', secondary);
  root.style.setProperty('--sz-cobalt', '#1D4ED8');

  if (scheme.borderColor) {
    root.style.setProperty('--brand-border', scheme.borderColor);
  } else {
    root.style.removeProperty('--brand-border');
  }
  if (scheme.surfaceColor) {
    root.style.setProperty('--brand-surface', scheme.surfaceColor);
  } else {
    root.style.removeProperty('--brand-surface');
  }
  if (scheme.backgroundColor) {
    root.style.setProperty('--brand-bg', scheme.backgroundColor);
  } else {
    root.style.removeProperty('--brand-bg');
  }

  // Body font family
  const bodyFontMap: Record<NonNullable<BrandingConfig['bodyFontFamily']>, string> = {
    'dm-sans': "'DM Sans', system-ui, -apple-system, sans-serif",
    jakarta: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  };
  const bodyFont = branding.bodyFontFamily ? bodyFontMap[branding.bodyFontFamily] : bodyFontMap['dm-sans'];
  root.style.setProperty('--font-body', bodyFont);

  // Sync page title, description, canonical link, robots, keywords & social share tags dynamically
  const resolvedSeo = resolveSeoMetadata(config);
  if (resolvedSeo.title) {
    document.title = resolvedSeo.title;
  }
  upsertHeadMeta('name', 'description', resolvedSeo.description);
  upsertHeadMeta('name', 'keywords', resolvedSeo.keywords);
  upsertHeadMeta('name', 'robots', resolvedSeo.robots);
  upsertCanonicalLink(resolvedSeo.canonicalUrl);

  upsertHeadMeta('property', 'og:site_name', branding.brandName || 'Succezo Business OS');
  upsertHeadMeta('property', 'og:title', resolvedSeo.title);
  upsertHeadMeta('property', 'og:description', resolvedSeo.description);
  upsertHeadMeta('property', 'og:url', resolvedSeo.canonicalUrl);
  upsertHeadMeta('property', 'og:image', resolvedSeo.ogImageUrl);

  upsertHeadMeta('name', 'twitter:title', resolvedSeo.title);
  upsertHeadMeta('name', 'twitter:description', resolvedSeo.description);
  upsertHeadMeta('name', 'twitter:image', resolvedSeo.ogImageUrl);

  // Sync favicon if converted custom logo/favicon exists
  const iconEl = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
  if (iconEl) {
    const customIcon = branding.faviconUrl || branding.logoUrl;
    if (customIcon) {
      iconEl.href = customIcon;
      if (customIcon.startsWith('data:image/webp')) iconEl.type = 'image/webp';
      else if (customIcon.startsWith('data:image/avif')) iconEl.type = 'image/avif';
      else iconEl.type = 'image/png';
    } else {
      iconEl.href = '/icon.svg';
      iconEl.type = 'image/svg+xml';
    }
  }
}
