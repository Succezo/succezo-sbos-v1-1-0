import type {
  BrandingConfig,
  ButtonHoverEffect,
  ButtonStyleVariant,
  DesignFontFamily,
  DesignSystemConfig,
  FontColorPatternMode,
  HeadingLevelKey,
  HeadingLevelStyle,
  NavShellPattern,
  NavShellPlacement,
} from '../types';

export interface FontOptionMeta {
  id: DesignFontFamily;
  label: string;
  category: 'Geometric Sans' | 'Condensed' | 'Editorial Serif' | 'Monospace';
  cssStack: string;
}

export const DESIGN_FONT_OPTIONS: FontOptionMeta[] = [
  {
    id: 'plus-jakarta',
    label: 'Plus Jakarta Sans',
    category: 'Geometric Sans',
    cssStack: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'outfit',
    label: 'Outfit',
    category: 'Geometric Sans',
    cssStack: "'Outfit', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'bricolage',
    label: 'Bricolage Grotesque',
    category: 'Geometric Sans',
    cssStack: "'Bricolage Grotesque', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'manrope',
    label: 'Manrope',
    category: 'Geometric Sans',
    cssStack: "'Manrope', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'dm-sans',
    label: 'DM Sans',
    category: 'Geometric Sans',
    cssStack: "'DM Sans', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'archivo',
    label: 'Archivo',
    category: 'Condensed',
    cssStack: "'Archivo', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'playfair',
    label: 'Playfair Display',
    category: 'Editorial Serif',
    cssStack: "'Playfair Display', Georgia, serif",
  },
  {
    id: 'cormorant',
    label: 'Cormorant Garamond',
    category: 'Editorial Serif',
    cssStack: "'Cormorant Garamond', Georgia, serif",
  },
  {
    id: 'cinzel',
    label: 'Cinzel',
    category: 'Editorial Serif',
    cssStack: "'Cinzel', Georgia, serif",
  },
  {
    id: 'mono',
    label: 'JetBrains Mono',
    category: 'Monospace',
    cssStack: "'JetBrains Mono', ui-monospace, monospace",
  },
];

export interface FontColorPatternPreset {
  id: string;
  name: string;
  color1: string;
  color2: string;
  color3: string;
}

export const FONT_COLOR_PATTERN_PRESETS: FontColorPatternPreset[] = [
  {
    id: 'sz-glassed',
    name: 'SZ Glassed',
    color1: '#FFFFFF',
    color2: '#FF6B1A',
    color3: '#14B8A6',
  },
  {
    id: 'amber-obsidian',
    name: 'Amber Gold & Slate',
    color1: '#F8FAFC',
    color2: '#F59E0B',
    color3: '#38BDF8',
  },
  {
    id: 'cobalt-cyan',
    name: 'Cobalt & Cyan',
    color1: '#0F172A',
    color2: '#2563EB',
    color3: '#06B6D4',
  },
  {
    id: 'emerald-mint',
    name: 'Emerald & Teal',
    color1: '#064E3B',
    color2: '#10B981',
    color3: '#2DD4BF',
  },
  {
    id: 'crimson-copper',
    name: 'Crimson & Copper',
    color1: '#18181B',
    color2: '#E11D48',
    color3: '#F97316',
  },
  {
    id: 'violet-rose',
    name: 'Violet & Rose',
    color1: '#1E1B4B',
    color2: '#7C3AED',
    color3: '#EC4899',
  },
  {
    id: 'bronze-ivory',
    name: 'Champagne & Bronze',
    color1: '#292524',
    color2: '#D97706',
    color3: '#CA8A04',
  },
];

export interface DesignFullPreset {
  id: string;
  name: string;
  description: string;
  patch: Partial<DesignSystemConfig>;
}

export const DESIGN_FULL_PRESETS: DesignFullPreset[] = [
  {
    id: 'sz-glassed',
    name: 'SZ Glassed',
    description: 'Cosmic orbital midnight-sapphire frosted glass, editorial serif display typography, royal-cobalt glass cards, glossy 3D orbs, and luminous coral-orange CTAs.',
    patch: {
      bodyFont: 'dm-sans',
      headings: {
        h1: { fontFamily: 'playfair', weight: 700, scale: 1.0, letterSpacing: 'tight', colorMode: 'solid_1' },
        h2: { fontFamily: 'playfair', weight: 700, scale: 1.0, letterSpacing: 'tight', colorMode: 'solid_1' },
        h3: { fontFamily: 'plus-jakarta', weight: 700, scale: 1.0, letterSpacing: 'normal', colorMode: 'solid_1' },
        h4: { fontFamily: 'plus-jakarta', weight: 600, scale: 1.0, letterSpacing: 'normal', colorMode: 'solid_2' },
        h5: { fontFamily: 'mono', weight: 600, scale: 1.0, letterSpacing: 'wide', colorMode: 'solid_2' },
      },
      fontColors: { color1: '#FFFFFF', color2: '#FF6B1A', color3: '#14B8A6', presetId: 'sz-glassed' },
      button: { radiusPx: 12, styleVariant: 'glass', hoverEffect: 'spring_bounce', bounceIntensity: 1.15 },
      navigation: { placement: 'top', pattern: 'glass', surfaceColor: '', accentHighlight: '#FF6B1A', compactRail: false },
      spatial3d: { enableTilt: true, tiltDepthDeg: 6, cardRadiusPx: 16, cardElevation: 'elevated_glass', density: 'balanced' },
    },
  },
  {
    id: 'tactile-3d-studio',
    name: 'Tactile 3D Studio',
    description: 'Perspective 3D cards, spring bounce buttons, Outfit + DM Sans, top bar + left rail.',
    patch: {
      bodyFont: 'dm-sans',
      button: { radiusPx: 10, styleVariant: 'tactile_3d', hoverEffect: 'spring_bounce', bounceIntensity: 1.2 },
      navigation: { placement: 'top_left', pattern: 'glass', surfaceColor: '', accentHighlight: '', compactRail: false },
      spatial3d: { enableTilt: true, tiltDepthDeg: 6, cardRadiusPx: 14, cardElevation: 'soft_3d', density: 'balanced' },
    },
  },
  {
    id: 'editorial-serif-luxury',
    name: 'Editorial Luxury',
    description: 'Playfair & Cormorant display headings, subtle radius, glass navigation.',
    patch: {
      bodyFont: 'plus-jakarta',
      button: { radiusPx: 4, styleVariant: 'outline', hoverEffect: 'lift', bounceIntensity: 0.8 },
      navigation: { placement: 'top', pattern: 'glass', surfaceColor: '', accentHighlight: '', compactRail: false },
      spatial3d: { enableTilt: true, tiltDepthDeg: 4, cardRadiusPx: 8, cardElevation: 'elevated_glass', density: 'airy' },
    },
  },
  {
    id: 'command-rail-pro',
    name: 'Command Rail Pro',
    description: 'Right navigation rail, Bricolage Grotesque headings, pill pop buttons, dot matrix pattern.',
    patch: {
      bodyFont: 'manrope',
      button: { radiusPx: 9999, styleVariant: 'gradient', hoverEffect: 'pop_3d', bounceIntensity: 1.5 },
      navigation: { placement: 'right', pattern: 'dots', surfaceColor: '', accentHighlight: '', compactRail: false },
      spatial3d: { enableTilt: true, tiltDepthDeg: 7, cardRadiusPx: 16, cardElevation: 'soft_3d', density: 'compact' },
    },
  },
  {
    id: 'minimal-architect',
    name: 'Swiss Architect',
    description: 'Sharp 2px geometry, Archivo headings, left rail with hairline grid pattern.',
    patch: {
      bodyFont: 'plus-jakarta',
      button: { radiusPx: 2, styleVariant: 'solid', hoverEffect: 'lift', bounceIntensity: 0.6 },
      navigation: { placement: 'left', pattern: 'grid', surfaceColor: '', accentHighlight: '', compactRail: false },
      spatial3d: { enableTilt: false, tiltDepthDeg: 0, cardRadiusPx: 4, cardElevation: 'flat', density: 'balanced' },
    },
  },
];

export const DEFAULT_DESIGN_SYSTEM_NAME = 'SZ Glassed';

export const DEFAULT_DESIGN_SYSTEM: DesignSystemConfig = {
  applyScope: 'whole_app',
  bodyFont: 'dm-sans',
  headings: {
    h1: { fontFamily: 'playfair', weight: 700, scale: 1.0, letterSpacing: 'tight', colorMode: 'solid_1' },
    h2: { fontFamily: 'playfair', weight: 700, scale: 1.0, letterSpacing: 'tight', colorMode: 'solid_1' },
    h3: { fontFamily: 'plus-jakarta', weight: 700, scale: 1.0, letterSpacing: 'normal', colorMode: 'solid_1' },
    h4: { fontFamily: 'plus-jakarta', weight: 600, scale: 1.0, letterSpacing: 'normal', colorMode: 'solid_2' },
    h5: { fontFamily: 'mono', weight: 600, scale: 1.0, letterSpacing: 'wide', colorMode: 'solid_2' },
  },
  fontColors: {
    color1: '#FFFFFF',
    color2: '#FF6B1A',
    color3: '#14B8A6',
    presetId: 'sz-glassed',
  },
  button: {
    radiusPx: 12,
    styleVariant: 'glass',
    hoverEffect: 'spring_bounce',
    bounceIntensity: 1.15,
  },
  navigation: {
    placement: 'top',
    pattern: 'glass',
    surfaceColor: '',
    accentHighlight: '#FF6B1A',
    compactRail: false,
  },
  spatial3d: {
    enableTilt: true,
    tiltDepthDeg: 6,
    cardRadiusPx: 16,
    cardElevation: 'elevated_glass',
    density: 'balanced',
  },
};

export function resolveDesignSystem(branding?: BrandingConfig): DesignSystemConfig {
  const ds = branding?.designSystem;
  if (!ds) {
    const legacyFont: DesignFontFamily =
      branding?.fontFamily === 'cinzel'
        ? 'cinzel'
        : branding?.fontFamily === 'cormorant'
        ? 'cormorant'
        : branding?.fontFamily === 'serif'
        ? 'playfair'
        : 'outfit';
    const legacyBody: DesignFontFamily =
      branding?.bodyFontFamily === 'jakarta'
        ? 'plus-jakarta'
        : branding?.bodyFontFamily === 'mono'
        ? 'mono'
        : 'dm-sans';
    const legacyRadius =
      branding?.cornerRadius === 'sharp'
        ? 2
        : branding?.cornerRadius === 'subtle'
        ? 6
        : branding?.cornerRadius === 'pill'
        ? 9999
        : 10;
    const isLight = branding?.themeMode === 'light';
    return {
      ...DEFAULT_DESIGN_SYSTEM,
      bodyFont: legacyBody,
      headings: {
        ...DEFAULT_DESIGN_SYSTEM.headings,
        h1: { ...DEFAULT_DESIGN_SYSTEM.headings.h1, fontFamily: legacyFont },
        h2: { ...DEFAULT_DESIGN_SYSTEM.headings.h2, fontFamily: legacyFont },
      },
      fontColors: {
        ...DEFAULT_DESIGN_SYSTEM.fontColors,
        color1: isLight ? '#0A0A0A' : '#F8FAFC',
        color2: branding?.accentColor || DEFAULT_DESIGN_SYSTEM.fontColors.color2,
        color3: branding?.colorScheme?.secondaryColor || DEFAULT_DESIGN_SYSTEM.fontColors.color3,
      },
      button: {
        ...DEFAULT_DESIGN_SYSTEM.button,
        radiusPx: legacyRadius,
      },
    };
  }

  return {
    ...DEFAULT_DESIGN_SYSTEM,
    ...ds,
    headings: {
      h1: { ...DEFAULT_DESIGN_SYSTEM.headings.h1, ...ds.headings?.h1 },
      h2: { ...DEFAULT_DESIGN_SYSTEM.headings.h2, ...ds.headings?.h2 },
      h3: { ...DEFAULT_DESIGN_SYSTEM.headings.h3, ...ds.headings?.h3 },
      h4: { ...DEFAULT_DESIGN_SYSTEM.headings.h4, ...ds.headings?.h4 },
      h5: { ...DEFAULT_DESIGN_SYSTEM.headings.h5, ...ds.headings?.h5 },
    },
    fontColors: { ...DEFAULT_DESIGN_SYSTEM.fontColors, ...ds.fontColors },
    button: { ...DEFAULT_DESIGN_SYSTEM.button, ...ds.button },
    navigation: { ...DEFAULT_DESIGN_SYSTEM.navigation, ...ds.navigation },
    spatial3d: { ...DEFAULT_DESIGN_SYSTEM.spatial3d, ...ds.spatial3d },
  };
}

export function getFontCssStack(fontId: DesignFontFamily): string {
  return DESIGN_FONT_OPTIONS.find((f) => f.id === fontId)?.cssStack || "'Plus Jakarta Sans', system-ui, sans-serif";
}

export function getLetterSpacingEm(spacing: HeadingLevelStyle['letterSpacing']): string {
  switch (spacing) {
    case 'tighter':
      return '-0.04em';
    case 'tight':
      return '-0.02em';
    case 'wide':
      return '0.03em';
    case 'wider':
      return '0.07em';
    case 'normal':
    default:
      return '0em';
  }
}

function normalizeContrastForTheme(hex: string, themeMode: 'dark' | 'light'): string {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return themeMode === 'light' ? '#0A0A0A' : '#F8FAFC';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  // Prevent unreadable near-white text in light mode or near-black text in dark mode
  if (themeMode === 'light' && yiq > 218) return '#0F172A';
  if (themeMode === 'dark' && yiq < 42) return '#F8FAFC';
  return `#${clean}`;
}

export function resolveHeadingColorCss(
  mode: FontColorPatternMode,
  colors: { color1: string; color2: string; color3: string },
  themeMode: 'dark' | 'light'
): { color: string; backgroundImage: string; isGradient: boolean } {
  const c1 = normalizeContrastForTheme(colors.color1, themeMode);
  const c2 = normalizeContrastForTheme(colors.color2, themeMode);
  const c3 = normalizeContrastForTheme(colors.color3, themeMode);

  switch (mode) {
    case 'solid_2':
      return { color: c2, backgroundImage: 'none', isGradient: false };
    case 'solid_3':
      return { color: c3, backgroundImage: 'none', isGradient: false };
    case 'gradient_1_2':
      return {
        color: c1,
        backgroundImage: `linear-gradient(120deg, ${c1} 0%, ${c2} 100%)`,
        isGradient: true,
      };
    case 'gradient_1_2_3':
      return {
        color: c1,
        backgroundImage: `linear-gradient(120deg, ${c1} 0%, ${c2} 52%, ${c3} 100%)`,
        isGradient: true,
      };
    case 'solid_1':
    default:
      return { color: c1, backgroundImage: 'none', isGradient: false };
  }
}

export function getNavSurfaceStyles(
  nav: DesignSystemConfig['navigation'],
  themeMode: 'dark' | 'light',
  accentColor: string
): { className: string; style: Record<string, string> } {
  const baseDark = nav.surfaceColor || '#08152F';
  const baseLight = nav.surfaceColor || '#F2F7FF';
  const bg = themeMode === 'light' ? baseLight : baseDark;
  const accent = nav.accentHighlight || accentColor || '#F97316';

  const patternClass =
    nav.pattern === 'glass'
      ? 'ds-nav-pattern-glass'
      : nav.pattern === 'dots'
      ? 'ds-nav-pattern-dots'
      : nav.pattern === 'grid'
      ? 'ds-nav-pattern-grid'
      : nav.pattern === 'mesh'
      ? 'ds-nav-pattern-mesh'
      : 'ds-nav-pattern-solid';

  return {
    className: patternClass,
    style: {
      '--ds-nav-surface': bg,
      '--ds-nav-accent': accent,
    },
  };
}

export function applyDesignSystemToDocument(
  designSystem: DesignSystemConfig,
  themeMode: 'dark' | 'light',
  accentColor: string
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  const activePresetId = designSystem.fontColors.presetId || 'sz-glassed';
  const matchedPreset =
    DESIGN_FULL_PRESETS.find((p) => p.id === activePresetId) ||
    FONT_COLOR_PATTERN_PRESETS.find((p) => p.id === activePresetId);

  root.dataset.szDesign = activePresetId;
  root.dataset.dsDesignName = matchedPreset?.name || DEFAULT_DESIGN_SYSTEM_NAME;
  root.dataset.dsScope = designSystem.applyScope;
  root.dataset.dsBtnStyle = designSystem.button.styleVariant;
  root.dataset.dsBtnBounce = designSystem.button.hoverEffect;
  root.dataset.dsNavPlacement = designSystem.navigation.placement;
  root.dataset.dsNavPattern = designSystem.navigation.pattern;
  root.dataset.dsTilt = designSystem.spatial3d.enableTilt ? 'on' : 'off';
  root.dataset.dsDensity = designSystem.spatial3d.density;

  root.style.setProperty('--ds-body-font', getFontCssStack(designSystem.bodyFont));
  root.style.setProperty('--ds-btn-radius', `${designSystem.button.radiusPx}px`);
  root.style.setProperty('--ds-card-radius', `${designSystem.spatial3d.cardRadiusPx}px`);
  root.style.setProperty('--ds-tilt-deg', `${designSystem.spatial3d.enableTilt ? designSystem.spatial3d.tiltDepthDeg : 0}deg`);

  const intensity = Math.max(0.4, Math.min(2, designSystem.button.bounceIntensity || 1));
  const hoverScale =
    designSystem.button.hoverEffect === 'none'
      ? 1
      : designSystem.button.hoverEffect === 'lift'
      ? 1.015
      : designSystem.button.hoverEffect === 'pop_3d'
      ? 1 + 0.035 * intensity
      : 1 + 0.025 * intensity;
  const hoverY =
    designSystem.button.hoverEffect === 'none'
      ? 0
      : designSystem.button.hoverEffect === 'lift'
      ? -2
      : -3 * intensity;

  root.style.setProperty('--ds-btn-hover-scale', hoverScale.toFixed(3));
  root.style.setProperty('--ds-btn-hover-y', `${hoverY.toFixed(1)}px`);
  root.style.setProperty('--ds-color-1', designSystem.fontColors.color1);
  root.style.setProperty('--ds-color-2', designSystem.fontColors.color2 || accentColor);
  root.style.setProperty('--ds-color-3', designSystem.fontColors.color3 || accentColor);

  (['h1', 'h2', 'h3', 'h4', 'h5'] as HeadingLevelKey[]).forEach((level) => {
    const cfg = designSystem.headings[level];
    const resolvedColor = resolveHeadingColorCss(cfg.colorMode, designSystem.fontColors, themeMode);
    root.style.setProperty(`--ds-${level}-font`, getFontCssStack(cfg.fontFamily));
    root.style.setProperty(`--ds-${level}-weight`, String(cfg.weight));
    root.style.setProperty(`--ds-${level}-scale`, String(cfg.scale));
    root.style.setProperty(`--ds-${level}-tracking`, getLetterSpacingEm(cfg.letterSpacing));
    root.style.setProperty(`--ds-${level}-color`, resolvedColor.color);
    root.style.setProperty(`--ds-${level}-gradient`, resolvedColor.backgroundImage);
    root.style.setProperty(`--ds-${level}-is-gradient`, resolvedColor.isGradient ? '1' : '0');
  });
}

export function getButtonVariantClasses(
  styleVariant: ButtonStyleVariant,
  hoverEffect: ButtonHoverEffect
): string {
  const styleCls =
    styleVariant === 'tactile_3d'
      ? 'ds-btn-tactile-3d'
      : styleVariant === 'glass'
      ? 'ds-btn-glass'
      : styleVariant === 'outline'
      ? 'ds-btn-outline'
      : styleVariant === 'gradient'
      ? 'ds-btn-gradient'
      : 'ds-btn-solid';

  const bounceCls =
    hoverEffect === 'spring_bounce'
      ? 'ds-hover-bounce'
      : hoverEffect === 'pop_3d'
      ? 'ds-hover-pop3d'
      : hoverEffect === 'lift'
      ? 'ds-hover-lift'
      : '';

  return `ds-btn ${styleCls} ${bounceCls}`.trim();
}
