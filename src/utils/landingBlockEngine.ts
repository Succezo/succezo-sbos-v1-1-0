import type {
  BlockBorderStyle,
  BlockCardStyle,
  BlockContainerWidth,
  BlockEntranceMotion,
  BlockHeadingStyle,
  BlockLayoutVariant,
  BlockPaddingY,
  BlockPatternType,
  BlockShadowLevel,
  BlockSurfaceStyle,
  BlockTextAlign,
  BrandingConfig,
  LandingBlockCustomization,
  SectionVisibility,
  SiteTemplateConfig,
} from '../types';
import { getFontCssStack, resolveDesignSystem } from './designSystemEngine';
import { normalizeHexColor } from './fieldValidation';

export interface BlockPresetMeta {
  id: string;
  name: string;
  description: string;
  patch: {
    surfaceStyle?: BlockSurfaceStyle;
    pattern?: BlockPatternType;
    patternOpacity?: number;
    dividerTop?: LandingBlockCustomization['dividerTop'];
    dividerBottom?: LandingBlockCustomization['dividerBottom'];
    colors?: Partial<LandingBlockCustomization['colors']>;
    cardAndBorder?: Partial<LandingBlockCustomization['cardAndBorder']>;
    typography?: Partial<LandingBlockCustomization['typography']>;
    motion?: Partial<LandingBlockCustomization['motion']>;
  };
}

export const DEFAULT_LANDING_BLOCK_CUSTOMIZATION: LandingBlockCustomization = {
  layoutVariant: 'grid',
  columns: 'auto',
  containerWidth: 'standard',
  paddingY: 'balanced',
  textAlign: 'left',
  surfaceStyle: 'flat',
  pattern: 'none',
  patternOpacity: 14,
  dividerTop: 'none',
  dividerBottom: 'hairline',
  colors: {
    overrideEnabled: false,
    backgroundColor: '#040C1E',
    surfaceColor: '#13306E',
    textColor: '#F1F5F9',
    mutedTextColor: '#9FB8DE',
    headingColor: '#FFFFFF',
    accentColor: '#FF6B1A',
    gradientFrom: '#040C1E',
    gradientTo: '#0C2654',
    gradientAngleDeg: 145,
  },
  cardAndBorder: {
    cardStyle: 'inherit',
    radiusPx: 16,
    shadowLevel: 'subtle',
    borderStyle: 'solid',
    borderWidthPx: 1,
    glowRing: false,
  },
  typography: {
    headingStyleOverride: 'inherit',
    headingGradient: false,
    headingScale: 1,
    kickerOverride: '',
  },
  motion: {
    entrance: 'fade_up',
    durationMs: 650,
    staggerMs: 60,
    tiltMode: 'inherit',
    tiltDepthDeg: 6,
    scrollPerspectiveIntensity: 4,
  },
};

export function getDefaultBlockCustomization(sectionId: string): LandingBlockCustomization {
  const base: LandingBlockCustomization = {
    ...DEFAULT_LANDING_BLOCK_CUSTOMIZATION,
    colors: { ...DEFAULT_LANDING_BLOCK_CUSTOMIZATION.colors },
    cardAndBorder: { ...DEFAULT_LANDING_BLOCK_CUSTOMIZATION.cardAndBorder },
    typography: { ...DEFAULT_LANDING_BLOCK_CUSTOMIZATION.typography },
    motion: { ...DEFAULT_LANDING_BLOCK_CUSTOMIZATION.motion },
  };

  switch (sectionId) {
    case 'hero':
      return {
        ...base,
        layoutVariant: 'split',
        containerWidth: 'standard',
        paddingY: 'editorial',
        motion: {
          ...base.motion,
          entrance: 'fade_up',
          durationMs: 750,
          scrollPerspectiveIntensity: 2,
        },
      };
    case 'capabilities':
      return {
        ...base,
        layoutVariant: 'bento',
        columns: 3,
      };
    case 'storefront':
      return {
        ...base,
        layoutVariant: 'grid',
        columns: 3,
      };
    case 'proof':
    case 'testimonials':
      return {
        ...base,
        layoutVariant: 'grid',
        columns: 2,
      };
    case 'pricing':
      return {
        ...base,
        layoutVariant: 'grid',
        columns: 3,
      };
    case 'parallax_banner':
    case 'countdown_timer':
    case 'contact':
      return {
        ...base,
        layoutVariant: 'centered',
        textAlign: 'center',
        containerWidth: sectionId === 'contact' ? 'narrow' : 'standard',
      };
    default:
      return base;
  }
}

export const LANDING_BLOCK_PRESETS: BlockPresetMeta[] = [
  {
    id: 'minimal-monochrome',
    name: 'Minimal Monochrome',
    description: 'Clean neutral surface, crisp hairline borders, subtle fade entrance.',
    patch: {
      surfaceStyle: 'flat',
      pattern: 'none',
      patternOpacity: 0,
      colors: { overrideEnabled: false },
      cardAndBorder: { cardStyle: 'flat_hairline', radiusPx: 8, shadowLevel: 'none', borderStyle: 'solid', borderWidthPx: 1, glowRing: false },
      motion: { entrance: 'fade_up', tiltMode: 'force_off', tiltDepthDeg: 0, scrollPerspectiveIntensity: 0 },
    },
  },
  {
    id: 'sz-glassed',
    name: 'SZ Glassed',
    description: 'Deep midnight sapphire frosted glass cards with solar amber & aqua-teal aurora mesh.',
    patch: {
      surfaceStyle: 'gradient',
      pattern: 'mesh',
      patternOpacity: 24,
      colors: {
        overrideEnabled: true,
        backgroundColor: '#040C1E',
        surfaceColor: '#13306E',
        textColor: '#F1F5F9',
        mutedTextColor: '#9FB8DE',
        headingColor: '#FFFFFF',
        accentColor: '#FF6B1A',
        gradientFrom: '#040C1E',
        gradientTo: '#0C2654',
        gradientAngleDeg: 145,
      },
      cardAndBorder: { cardStyle: 'frosted_glass', radiusPx: 16, shadowLevel: 'elevated', borderStyle: 'solid', borderWidthPx: 1, glowRing: true },
      typography: { headingStyleOverride: 'serif_classic', headingGradient: false },
      motion: { entrance: 'perspective_3d', tiltMode: 'force_on', tiltDepthDeg: 6, scrollPerspectiveIntensity: 5 },
    },
  },
  {
    id: 'warm-editorial-paper',
    name: 'Warm Editorial Paper',
    description: 'Warm alabaster canvas, classic serif display typography, quiet luxury spacing.',
    patch: {
      surfaceStyle: 'flat',
      pattern: 'dots',
      patternOpacity: 12,
      colors: {
        overrideEnabled: true,
        backgroundColor: '#FAF8F5',
        surfaceColor: '#FFFFFF',
        textColor: '#1C1917',
        mutedTextColor: '#57534E',
        headingColor: '#0C0A09',
        accentColor: '#B45309',
        gradientFrom: '#FAF8F5',
        gradientTo: '#F5F0E6',
        gradientAngleDeg: 160,
      },
      cardAndBorder: { cardStyle: 'editorial_clean', radiusPx: 6, shadowLevel: 'subtle', borderStyle: 'solid', borderWidthPx: 1, glowRing: false },
      typography: { headingStyleOverride: 'serif_classic', headingGradient: false },
      motion: { entrance: 'fade_up', tiltMode: 'force_on', tiltDepthDeg: 4, scrollPerspectiveIntensity: 2 },
    },
  },
  {
    id: 'amber-blueprint-grid',
    name: 'Amber Blueprint Grid',
    description: 'Architectural hairline grid texture with tactile 3D amber highlights.',
    patch: {
      surfaceStyle: 'contrast_band',
      pattern: 'grid',
      patternOpacity: 18,
      colors: {
        overrideEnabled: true,
        backgroundColor: '#0F172A',
        surfaceColor: '#1E293B',
        textColor: '#F8FAFC',
        mutedTextColor: '#94A3B8',
        headingColor: '#F8FAFC',
        accentColor: '#F59E0B',
        gradientFrom: '#0F172A',
        gradientTo: '#1E293B',
        gradientAngleDeg: 120,
      },
      cardAndBorder: { cardStyle: 'elevated_3d', radiusPx: 12, shadowLevel: 'dramatic', borderStyle: 'solid', borderWidthPx: 1, glowRing: true },
      typography: { headingStyleOverride: 'mono_technical', headingGradient: true },
      motion: { entrance: 'scale_pop', tiltMode: 'force_on', tiltDepthDeg: 8, scrollPerspectiveIntensity: 7 },
    },
  },
  {
    id: 'cobalt-kinetic-3d',
    name: 'Cobalt Kinetic 3D',
    description: 'Vibrant cobalt gradient wash, concentric rings pattern, and deep 3D card tilt.',
    patch: {
      surfaceStyle: 'gradient',
      pattern: 'rings',
      patternOpacity: 20,
      colors: {
        overrideEnabled: true,
        backgroundColor: '#0B1120',
        surfaceColor: '#162033',
        textColor: '#F1F5F9',
        mutedTextColor: '#94A3B8',
        headingColor: '#FFFFFF',
        accentColor: '#38BDF8',
        gradientFrom: '#0B1120',
        gradientTo: '#172554',
        gradientAngleDeg: 145,
      },
      cardAndBorder: { cardStyle: 'elevated_3d', radiusPx: 20, shadowLevel: 'dramatic', borderStyle: 'solid', borderWidthPx: 1, glowRing: true },
      typography: { headingStyleOverride: 'geometric_bold', headingGradient: true },
      motion: { entrance: 'perspective_3d', tiltMode: 'force_on', tiltDepthDeg: 9, scrollPerspectiveIntensity: 9 },
    },
  },
  {
    id: 'emerald-noir-bento',
    name: 'Emerald Noir Bento',
    description: 'Dark diagonal pinstripe texture with crisp emerald technical accents.',
    patch: {
      surfaceStyle: 'framed',
      pattern: 'diagonal',
      patternOpacity: 16,
      colors: {
        overrideEnabled: true,
        backgroundColor: '#061311',
        surfaceColor: '#0D211D',
        textColor: '#ECFDF5',
        mutedTextColor: '#A7F3D0',
        headingColor: '#FFFFFF',
        accentColor: '#10B981',
        gradientFrom: '#061311',
        gradientTo: '#064E3B',
        gradientAngleDeg: 135,
      },
      cardAndBorder: { cardStyle: 'frosted_glass', radiusPx: 14, shadowLevel: 'elevated', borderStyle: 'dashed', borderWidthPx: 1, glowRing: false },
      typography: { headingStyleOverride: 'display_editorial', headingGradient: false },
      motion: { entrance: 'slide_left', tiltMode: 'force_on', tiltDepthDeg: 6, scrollPerspectiveIntensity: 5 },
    },
  },
];

function computeRelativeLuminance(hex: string): number | null {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function computeContrastRatio(hexA: string, hexB: string): number {
  const l1 = computeRelativeLuminance(hexA);
  const l2 = computeRelativeLuminance(hexB);
  if (l1 === null || l2 === null) return 7;
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return Number(((bright + 0.05) / (dark + 0.05)).toFixed(2));
}

export function ensureWcagReadableColor(fgHex: string, bgHex: string, minRatio = 4.5): string {
  const ratio = computeContrastRatio(fgHex, bgHex);
  if (ratio >= minRatio) return fgHex;
  const bgLum = computeRelativeLuminance(bgHex);
  if (bgLum === null) return fgHex;
  return bgLum > 0.45 ? '#0A0A0A' : '#F8FAFC';
}

export interface ResolvedBlockStyle {
  config: LandingBlockCustomization;
  hasCustomColors: boolean;
  isDarkSurface: boolean;
  contrastRatio: number;
  containerClass: string;
  paddingClass: string;
  alignClass: string;
  patternClass: string;
  cardClass: string;
  headingFontStack: string | null;
  effectiveHeadingFontStack: string;
  cssVars: Record<string, string>;
  tiltEnabled: boolean;
  tiltDepthDeg: number;
}

export function mergeBlockCustomization(
  sectionId: string,
  partial?: Partial<LandingBlockCustomization> | null
): LandingBlockCustomization {
  const defaults = getDefaultBlockCustomization(sectionId);
  if (!partial) return defaults;
  return {
    ...defaults,
    ...partial,
    colors: { ...defaults.colors, ...(partial.colors || {}) },
    cardAndBorder: { ...defaults.cardAndBorder, ...(partial.cardAndBorder || {}) },
    typography: { ...defaults.typography, ...(partial.typography || {}) },
    motion: { ...defaults.motion, ...(partial.motion || {}) },
  };
}

export function resolveBlockCustomization(
  sectionId: string,
  customization: Partial<LandingBlockCustomization> | undefined | null,
  branding?: BrandingConfig,
  themeMode: 'dark' | 'light' = branding?.themeMode || 'dark'
): ResolvedBlockStyle {
  const cfg = mergeBlockCustomization(sectionId, customization);
  const ds = resolveDesignSystem(branding);
  const hasCustomColors = Boolean(cfg.colors.overrideEnabled);

  const defaultBg = themeMode === 'light' ? '#FFFFFF' : '#0A0A0A';
  const defaultSurface = themeMode === 'light' ? '#FAFAFA' : '#171717';
  const defaultText = themeMode === 'light' ? '#171717' : '#F5F5F5';
  const defaultHeading = themeMode === 'light' ? '#0A0A0A' : '#FFFFFF';
  const defaultMuted = themeMode === 'light' ? '#525252' : '#A3A3A3';

  const bgHex = hasCustomColors
    ? cfg.colors.backgroundColor
    : normalizeHexColor(branding?.colorScheme?.backgroundColor || defaultBg, defaultBg);
  const bgLum = computeRelativeLuminance(bgHex);
  const isDarkSurface = bgLum !== null ? bgLum < 0.42 : themeMode === 'dark';

  const safeText = hasCustomColors
    ? ensureWcagReadableColor(cfg.colors.textColor, bgHex, 4.5)
    : ensureWcagReadableColor(
        normalizeHexColor(branding?.colorScheme?.textColor || defaultText, defaultText),
        bgHex,
        4.5
      );
  const safeHeading = hasCustomColors
    ? ensureWcagReadableColor(cfg.colors.headingColor, bgHex, 3.2)
    : ensureWcagReadableColor(
        normalizeHexColor(
          (branding ? ds.fontColors.color1 : defaultHeading) || defaultHeading,
          defaultHeading
        ),
        bgHex,
        3.2
      );
  const safeMuted = hasCustomColors
    ? ensureWcagReadableColor(cfg.colors.mutedTextColor, bgHex, 3.0)
    : ensureWcagReadableColor(
        normalizeHexColor(branding?.colorScheme?.mutedTextColor || defaultMuted, defaultMuted),
        bgHex,
        3.0
      );
  const accentHex = hasCustomColors
    ? cfg.colors.accentColor || branding?.accentColor || '#D97706'
    : branding?.accentColor || ds.fontColors.color2 || '#D97706';
  const secondaryHex =
    branding?.colorScheme?.secondaryColor || ds.fontColors.color3 || accentHex;

  const containerClass = getBlockContainerClass(cfg.containerWidth);
  const paddingClass = getBlockPaddingClass(cfg.paddingY);
  const alignClass =
    cfg.textAlign === 'center'
      ? 'text-center items-center'
      : cfg.textAlign === 'right'
      ? 'text-right items-end'
      : 'text-left items-start';
  const patternClass = getBlockPatternClass(cfg.pattern);
  const cardClass = getBlockCardClasses(cfg.cardAndBorder);
  const headingFontStack = getBlockHeadingFontStack(cfg.typography.headingStyleOverride);
  const globalHeadingFamily =
    sectionId === 'hero' ? ds.headings.h1.fontFamily : ds.headings.h2.fontFamily;
  const effectiveHeadingFontStack =
    headingFontStack || getFontCssStack(globalHeadingFamily);

  const tiltEnabled =
    cfg.motion.tiltMode === 'force_on'
      ? true
      : cfg.motion.tiltMode === 'force_off'
      ? false
      : ds.spatial3d.enableTilt;
  const tiltDepthDeg = tiltEnabled
    ? cfg.motion.tiltMode === 'force_on'
      ? cfg.motion.tiltDepthDeg
      : ds.spatial3d.tiltDepthDeg
    : 0;

  const cssVars: Record<string, string> = {
    '--block-bg': bgHex,
    '--block-surface': hasCustomColors
      ? cfg.colors.surfaceColor
      : normalizeHexColor(branding?.colorScheme?.surfaceColor || defaultSurface, defaultSurface),
    '--block-text': safeText,
    '--block-muted': safeMuted,
    '--block-heading': safeHeading,
    '--block-accent': accentHex,
    '--block-grad-from': hasCustomColors ? (cfg.colors.gradientFrom || bgHex) : bgHex,
    '--block-grad-to': hasCustomColors ? (cfg.colors.gradientTo || accentHex) : secondaryHex,
    '--block-grad-angle': `${cfg.colors.gradientAngleDeg ?? 135}deg`,
    '--block-pattern-opacity': String(Math.max(0, Math.min(40, cfg.patternOpacity ?? 14))),
    '--block-card-radius': `${cfg.cardAndBorder.radiusPx ?? ds.spatial3d.cardRadiusPx}px`,
    '--block-border-style': cfg.cardAndBorder.borderStyle || 'solid',
    '--block-border-width': `${cfg.cardAndBorder.borderWidthPx ?? 1}px`,
    '--block-heading-scale': String(Math.max(0.8, Math.min(1.3, cfg.typography.headingScale || 1))),
    '--block-heading-font': effectiveHeadingFontStack,
    '--block-body-font': getFontCssStack(ds.bodyFont),
  };

  return {
    config: cfg,
    hasCustomColors,
    isDarkSurface,
    contrastRatio: computeContrastRatio(safeText, bgHex),
    containerClass,
    paddingClass,
    alignClass,
    patternClass,
    cardClass,
    headingFontStack,
    effectiveHeadingFontStack,
    cssVars,
    tiltEnabled,
    tiltDepthDeg,
  };
}

export function getBlockContainerClass(width: BlockContainerWidth): string {
  switch (width) {
    case 'narrow':
      return 'max-w-4xl mx-auto px-4 sm:px-6';
    case 'wide':
      return 'max-w-[90rem] mx-auto px-4 sm:px-8';
    case 'full':
      return 'w-full px-4 sm:px-8';
    case 'standard':
    default:
      return 'max-w-7xl mx-auto px-4 sm:px-6';
  }
}

export function getBlockPaddingClass(paddingY: BlockPaddingY): string {
  switch (paddingY) {
    case 'compact':
      return 'py-10 sm:py-12 lg:py-16';
    case 'editorial':
      return 'py-20 sm:py-28 lg:py-36';
    case 'balanced':
    default:
      return 'py-16 sm:py-20 lg:py-28';
  }
}

export function getBlockPatternClass(pattern: BlockPatternType): string {
  switch (pattern) {
    case 'dots':
      return 'ds-block-pattern-dots';
    case 'grid':
      return 'ds-block-pattern-grid';
    case 'diagonal':
      return 'ds-block-pattern-diagonal';
    case 'mesh':
      return 'ds-block-pattern-mesh';
    case 'rings':
      return 'ds-block-pattern-rings';
    case 'none':
    default:
      return '';
  }
}

export function getBlockCardClasses(cardAndBorder: LandingBlockCustomization['cardAndBorder']): string {
  const shadowCls =
    cardAndBorder.shadowLevel === 'none'
      ? 'shadow-none'
      : cardAndBorder.shadowLevel === 'dramatic'
      ? 'shadow-2xl'
      : cardAndBorder.shadowLevel === 'elevated'
      ? 'shadow-lg'
      : 'shadow-xs';

  const styleCls =
    cardAndBorder.cardStyle === 'frosted_glass'
      ? 'backdrop-blur-md bg-white/75 dark:bg-neutral-900/55'
      : cardAndBorder.cardStyle === 'editorial_clean'
      ? 'bg-transparent border-neutral-300 dark:border-neutral-800'
      : cardAndBorder.cardStyle === 'elevated_3d'
      ? 'ds-block-card-3d'
      : cardAndBorder.cardStyle === 'flat_hairline'
      ? 'shadow-none'
      : '';

  const ringCls = cardAndBorder.glowRing ? 'ring-1 ring-amber-500/25' : '';
  return `ds-block-card ${styleCls} ${shadowCls} ${ringCls}`.trim();
}

export function getBlockGridClass(
  layoutVariant: BlockLayoutVariant,
  columns: LandingBlockCustomization['columns'],
  defaultDesktopCols: 1 | 2 | 3 | 4 = 3
): string {
  const resolvedCols = columns === 'auto' ? (layoutVariant === 'split' ? 2 : defaultDesktopCols) : columns;
  if (layoutVariant === 'centered' && columns === 'auto') {
    return 'grid grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto gap-6';
  }
  switch (resolvedCols) {
    case 1:
      return 'grid grid-cols-1 gap-6';
    case 2:
      return 'grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8';
    case 4:
      return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6';
    case 3:
    default:
      return 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6';
  }
}

export function getBlockHeadingFontStack(styleOverride: BlockHeadingStyle): string | null {
  switch (styleOverride) {
    case 'display_editorial':
      return getFontCssStack('outfit');
    case 'geometric_bold':
      return getFontCssStack('bricolage');
    case 'mono_technical':
      return getFontCssStack('mono');
    case 'serif_classic':
      return getFontCssStack('playfair');
    case 'inherit':
    default:
      return null;
  }
}

export function getBlockMotionVariants(
  entrance: BlockEntranceMotion,
  durationMs: number,
  isHero: boolean
) {
  const dur = Math.max(0.18, Math.min(1.4, (durationMs || (isHero ? 750 : 650)) / 1000));
  switch (entrance) {
    case 'none':
      return {
        initial: { opacity: 1 },
        whileInView: { opacity: 1 },
        transition: { duration: 0 },
      };
    case 'slide_left':
      return {
        initial: { opacity: 0, x: -28 },
        whileInView: { opacity: 1, x: 0 },
        transition: { duration: dur, ease: [0.16, 1, 0.3, 1] as const },
      };
    case 'slide_right':
      return {
        initial: { opacity: 0, x: 28 },
        whileInView: { opacity: 1, x: 0 },
        transition: { duration: dur, ease: [0.16, 1, 0.3, 1] as const },
      };
    case 'scale_pop':
      return {
        initial: { opacity: 0, scale: 0.94 },
        whileInView: { opacity: 1, scale: 1 },
        transition: { duration: dur, ease: [0.16, 1, 0.3, 1] as const },
      };
    case 'perspective_3d':
      return {
        initial: { opacity: 0, y: 24, rotateX: 6 },
        whileInView: { opacity: 1, y: 0, rotateX: 0 },
        transition: { duration: dur, ease: [0.16, 1, 0.3, 1] as const },
      };
    case 'fade_up':
    default:
      return {
        initial: isHero ? { opacity: 0 } : { opacity: 0, y: 28 },
        whileInView: { opacity: 1, y: 0 },
        transition: { duration: dur, ease: [0.16, 1, 0.3, 1] as const },
      };
  }
}

export function applyPresetToBlockCustomization(
  sectionId: string,
  current: LandingBlockCustomization | undefined,
  preset: BlockPresetMeta
): LandingBlockCustomization {
  const base = mergeBlockCustomization(sectionId, current);
  return {
    ...base,
    surfaceStyle: preset.patch.surfaceStyle ?? base.surfaceStyle,
    pattern: preset.patch.pattern ?? base.pattern,
    patternOpacity: preset.patch.patternOpacity ?? base.patternOpacity,
    dividerTop: preset.patch.dividerTop ?? base.dividerTop,
    dividerBottom: preset.patch.dividerBottom ?? base.dividerBottom,
    colors: { ...base.colors, ...(preset.patch.colors || {}) },
    cardAndBorder: { ...base.cardAndBorder, ...(preset.patch.cardAndBorder || {}) },
    typography: { ...base.typography, ...(preset.patch.typography || {}) },
    motion: { ...base.motion, ...(preset.patch.motion || {}) },
    presetId: preset.id,
  };
}

export function extractSectionStylesRecord(
  sections: SectionVisibility[]
): Record<string, LandingBlockCustomization> {
  const out: Record<string, LandingBlockCustomization> = {};
  for (const sec of sections) {
    if (sec.customization) {
      out[sec.id] = sec.customization;
    }
  }
  return out;
}

export function hydrateSectionsWithTemplateStyles(
  sections: SectionVisibility[],
  siteConfig?: SiteTemplateConfig
): SectionVisibility[] {
  const styles = siteConfig?.sectionStyles;
  if (!styles) return sections;
  return sections.map((sec) => {
    const templateStyle = styles[sec.id];
    if (!templateStyle) return sec;
    return {
      ...sec,
      customization: sec.customization
        ? mergeBlockCustomization(sec.id, sec.customization)
        : mergeBlockCustomization(sec.id, templateStyle),
    };
  });
}

export type BlockHeaderAlignClass = {
  wrapper: string;
  subtitle: string;
};

export function getBlockHeaderAlignment(align: BlockTextAlign): BlockHeaderAlignClass {
  if (align === 'center') {
    return {
      wrapper: 'max-w-3xl mx-auto text-center',
      subtitle: 'mx-auto',
    };
  }
  if (align === 'right') {
    return {
      wrapper: 'max-w-3xl ml-auto text-right',
      subtitle: 'ml-auto',
    };
  }
  return {
    wrapper: 'max-w-3xl text-left',
    subtitle: '',
  };
}

export function getCardItemElevation(
  cardStyle: BlockCardStyle,
  fallbackElevation: 'flat' | 'soft_3d' | 'elevated_glass'
): 'flat' | 'soft_3d' | 'elevated_glass' {
  if (cardStyle === 'frosted_glass') return 'elevated_glass';
  if (cardStyle === 'elevated_3d') return 'soft_3d';
  if (cardStyle === 'flat_hairline' || cardStyle === 'editorial_clean') return 'flat';
  return fallbackElevation;
}

export function isBorderedSurface(surfaceStyle: BlockSurfaceStyle): boolean {
  return surfaceStyle === 'framed' || surfaceStyle === 'elevated';
}

export function getBorderCss(borderStyle: BlockBorderStyle, borderWidthPx: number): {
  borderStyle?: string;
  borderWidth?: string;
} {
  if (borderStyle === 'none' || borderWidthPx <= 0) {
    return { borderStyle: 'none', borderWidth: '0px' };
  }
  return {
    borderStyle,
    borderWidth: `${borderWidthPx}px`,
  };
}

export interface SyncGlobalBrandResult {
  sections: SectionVisibility[];
  syncedBlockIds: string[];
  syncedColorsCount: number;
  syncedTypographyCount: number;
  skippedColorOverrideIds: string[];
  skippedTypographyOverrideIds: string[];
}

/**
 * Propagates current global theme colors and typography choices to all non-overridden
 * LandingBlockShell section configurations while preserving any explicit per-block overrides.
 */
export function syncGlobalBrandToBlocks(
  sections: SectionVisibility[],
  branding: BrandingConfig,
  themeMode: 'dark' | 'light' = branding.themeMode || 'dark'
): SyncGlobalBrandResult {
  const ds = resolveDesignSystem(branding);
  const defaultBg = themeMode === 'light' ? '#FFFFFF' : '#0A0A0A';
  const defaultSurface = themeMode === 'light' ? '#FAFAFA' : '#141417';
  const defaultText = themeMode === 'light' ? '#171717' : '#F5F5F5';
  const defaultHeading = themeMode === 'light' ? '#0A0A0A' : '#FFFFFF';
  const defaultMuted = themeMode === 'light' ? '#525252' : '#A3A3A3';

  const bgHex = normalizeHexColor(branding.colorScheme?.backgroundColor || defaultBg, defaultBg);
  const surfaceHex = normalizeHexColor(
    branding.colorScheme?.surfaceColor || defaultSurface,
    defaultSurface
  );
  const accentHex = normalizeHexColor(branding.accentColor || ds.fontColors.color2 || '#D97706', '#D97706');
  const secondaryHex = normalizeHexColor(
    branding.colorScheme?.secondaryColor || ds.fontColors.color3 || accentHex,
    accentHex
  );
  const headingHex = ensureWcagReadableColor(
    normalizeHexColor(ds.fontColors.color1 || defaultHeading, defaultHeading),
    bgHex,
    3.2
  );
  const textHex = ensureWcagReadableColor(
    normalizeHexColor(branding.colorScheme?.textColor || defaultText, defaultText),
    bgHex,
    4.5
  );
  const mutedHex = ensureWcagReadableColor(
    normalizeHexColor(branding.colorScheme?.mutedTextColor || defaultMuted, defaultMuted),
    bgHex,
    3.0
  );

  const heroHeadingScale = Math.max(
    0.85,
    Math.min(1.25, Number((ds.headings.h1?.scale ?? 1).toFixed(2)))
  );
  const sectionHeadingScale = Math.max(
    0.85,
    Math.min(1.25, Number((ds.headings.h2?.scale ?? 1).toFixed(2)))
  );
  const heroHeadingGradient =
    ds.headings.h1?.colorMode === 'gradient_1_2' ||
    ds.headings.h1?.colorMode === 'gradient_1_2_3';
  const sectionHeadingGradient =
    ds.headings.h2?.colorMode === 'gradient_1_2' ||
    ds.headings.h2?.colorMode === 'gradient_1_2_3';

  const syncedBlockIds: string[] = [];
  const skippedColorOverrideIds: string[] = [];
  const skippedTypographyOverrideIds: string[] = [];
  let syncedColorsCount = 0;
  let syncedTypographyCount = 0;

  const updatedSections = sections.map((sec) => {
    const current = mergeBlockCustomization(sec.id, sec.customization);
    const hasColorOverride = Boolean(current.colors.overrideEnabled);
    const hasTypographyOverride = current.typography.headingStyleOverride !== 'inherit';

    const nextColors = hasColorOverride
      ? current.colors
      : {
          ...current.colors,
          overrideEnabled: false,
          backgroundColor: bgHex,
          surfaceColor: surfaceHex,
          textColor: textHex,
          mutedTextColor: mutedHex,
          headingColor: headingHex,
          accentColor: accentHex,
          gradientFrom: bgHex,
          gradientTo: secondaryHex,
        };

    const nextTypography = hasTypographyOverride
      ? current.typography
      : {
          ...current.typography,
          headingStyleOverride: 'inherit' as BlockHeadingStyle,
          headingScale: sec.id === 'hero' ? heroHeadingScale : sectionHeadingScale,
          headingGradient: sec.id === 'hero' ? heroHeadingGradient : sectionHeadingGradient,
        };

    const nextCardAndBorder =
      current.cardAndBorder.cardStyle === 'inherit'
        ? {
            ...current.cardAndBorder,
            radiusPx: ds.spatial3d.cardRadiusPx,
          }
        : current.cardAndBorder;

    if (hasColorOverride) {
      skippedColorOverrideIds.push(sec.id);
    } else {
      syncedColorsCount += 1;
    }

    if (hasTypographyOverride) {
      skippedTypographyOverrideIds.push(sec.id);
    } else {
      syncedTypographyCount += 1;
    }

    if (!hasColorOverride || !hasTypographyOverride) {
      syncedBlockIds.push(sec.id);
    }

    return {
      ...sec,
      customization: {
        ...current,
        colors: nextColors,
        typography: nextTypography,
        cardAndBorder: nextCardAndBorder,
      },
    };
  });

  return {
    sections: updatedSections,
    syncedBlockIds,
    syncedColorsCount,
    syncedTypographyCount,
    skippedColorOverrideIds,
    skippedTypographyOverrideIds,
  };
}

export interface BlockScrollRevealStyle {
  opacity: number;
  transform: string;
  transition: string;
  willChange: string;
}

export interface StaggerDelayInput {
  blockIndex: number;
  staggerStepMs: number;
  rectTop: number;
  viewportHeight: number;
  anchorIndex?: number;
  isHero?: boolean;
  reducedMotion?: boolean;
}

/**
 * Computes each landing block's staggered entry delay (ms) based on its index
 * relative to the currently visible viewport scroll anchor and viewport depth.
 */
export function computeScrollRelativeStaggerDelayMs({
  blockIndex,
  staggerStepMs,
  rectTop,
  viewportHeight,
  anchorIndex,
  isHero = false,
  reducedMotion = false,
}: StaggerDelayInput): number {
  if (reducedMotion || isHero || staggerStepMs <= 0) return 0;

  const step = Math.max(0, Math.min(200, staggerStepMs));
  const safeIdx = Math.max(0, blockIndex);
  const effectiveAnchor =
    anchorIndex !== undefined ? Math.max(0, anchorIndex) : Math.max(0, safeIdx - 1);
  const relativeIdx = Math.min(4, Math.max(0, safeIdx - effectiveAnchor));
  const viewportRatio =
    viewportHeight > 0 ? Math.max(0, Math.min(1, rectTop / viewportHeight)) : 0;

  // Blend sequence rank relative to top visible block with vertical viewport depth
  const rawDelay = (relativeIdx * 0.75 + viewportRatio * 0.85) * step;
  return Math.max(0, Math.min(480, Math.round(rawDelay)));
}

/**
 * Computes GPU-composited fade-in and slide-up reveal styles driven by IntersectionObserver state.
 */
export function getBlockScrollRevealStyle(
  entrance: BlockEntranceMotion,
  durationMs: number,
  isRevealed: boolean,
  isHero: boolean,
  reducedMotion = false,
  delayMs = 0
): BlockScrollRevealStyle {
  if (reducedMotion || entrance === 'none') {
    return {
      opacity: 1,
      transform: 'none',
      transition: 'none',
      willChange: 'auto',
    };
  }

  const dur = Math.max(180, Math.min(1200, durationMs || (isHero ? 700 : 650)));
  const clampedDelay = Math.max(0, Math.min(480, Math.round(delayMs || 0)));
  const delaySuffix = clampedDelay > 0 ? ` ${clampedDelay}ms` : '';
  const transition = `opacity ${dur}ms cubic-bezier(0.16, 1, 0.3, 1)${delaySuffix}, transform ${dur}ms cubic-bezier(0.16, 1, 0.3, 1)${delaySuffix}`;

  if (isRevealed) {
    return {
      opacity: 1,
      transform:
        entrance === 'perspective_3d'
          ? 'perspective(960px) translate3d(0, 0, 0) rotateX(0deg)'
          : entrance === 'scale_pop'
          ? 'translate3d(0, 0, 0) scale(1)'
          : 'translate3d(0, 0, 0)',
      transition,
      willChange: 'auto',
    };
  }

  switch (entrance) {
    case 'slide_left':
      return {
        opacity: 0,
        transform: 'translate3d(-28px, 18px, 0)',
        transition,
        willChange: 'opacity, transform',
      };
    case 'slide_right':
      return {
        opacity: 0,
        transform: 'translate3d(28px, 18px, 0)',
        transition,
        willChange: 'opacity, transform',
      };
    case 'scale_pop':
      return {
        opacity: 0,
        transform: 'translate3d(0, 22px, 0) scale(0.96)',
        transition,
        willChange: 'opacity, transform',
      };
    case 'perspective_3d':
      return {
        opacity: 0,
        transform: 'perspective(960px) translate3d(0, 26px, 0) rotateX(4deg)',
        transition,
        willChange: 'opacity, transform',
      };
    case 'fade_up':
    default:
      return {
        opacity: 0,
        transform: 'translate3d(0, 28px, 0)',
        transition,
        willChange: 'opacity, transform',
      };
  }
}

export interface BlockLayoutVisualMeta {
  id: BlockLayoutVariant;
  label: string;
  alignmentSummary: string;
  description: string;
}

export const BLOCK_LAYOUT_VISUAL_OPTIONS: BlockLayoutVisualMeta[] = [
  {
    id: 'split',
    label: 'Split',
    alignmentSummary: '2-Column Asymmetric Split',
    description: 'Sticky narrative column paired beside structured showcase cards.',
  },
  {
    id: 'grid',
    label: 'Grid',
    alignmentSummary: 'Balanced Multi-Column Grid',
    description: 'Uniform symmetric card tracks aligned across viewports.',
  },
  {
    id: 'bento',
    label: 'Bento',
    alignmentSummary: 'Dense Featured Bento Matrix',
    description: 'Mixed-span editorial tiles with dense grid auto-flow.',
  },
  {
    id: 'asymmetric',
    label: 'Asymmetric',
    alignmentSummary: 'Editorial 7:5 Weighted Offset',
    description: 'High-contrast staggered rhythm prioritizing focal hero blocks.',
  },
  {
    id: 'centered',
    label: 'Centered',
    alignmentSummary: 'Single-Axis Centered Stack',
    description: 'Center-aligned headline stack with balanced frame symmetry.',
  },
];

export interface BlockPatternGalleryItem {
  id: BlockPatternType;
  label: string;
  spec: string;
  patternClass: string;
  description: string;
}

export const BLOCK_PATTERN_GALLERY: BlockPatternGalleryItem[] = [
  {
    id: 'dots',
    label: 'Dots',
    spec: '18px radial matrix',
    patternClass: 'ds-block-pattern-dots',
    description: 'Crisp micro-dot architectural matrix.',
  },
  {
    id: 'grid',
    label: 'Grid',
    spec: '28px ortho hairline',
    patternClass: 'ds-block-pattern-grid',
    description: 'Precision drafting-table hairline grid.',
  },
  {
    id: 'mesh',
    label: 'Mesh',
    spec: 'Dual-stop radial glow',
    patternClass: 'ds-block-pattern-mesh',
    description: 'Soft ambient radial gradient wash.',
  },
  {
    id: 'rings',
    label: 'Rings',
    spec: '30px concentric orbit',
    patternClass: 'ds-block-pattern-rings',
    description: 'Repeating orbital resonance rings.',
  },
  {
    id: 'diagonal',
    label: 'Diagonal',
    spec: '-45° crisp hatch',
    patternClass: 'ds-block-pattern-diagonal',
    description: 'Tailored architectural diagonal pinstripe.',
  },
  {
    id: 'none',
    label: 'Clean Solid',
    spec: 'No overlay texture',
    patternClass: '',
    description: 'Pure unpatterned surface canvas.',
  },
];

export interface BlockShellLayoutMeta {
  layoutClass: string;
  effectiveAlign: BlockTextAlign;
  childFlexAlignClass: string;
  cssVars: Record<string, string>;
}

/**
 * Resolves LandingBlockShell wrapper CSS classes, child alignment classes,
 * and CSS layout variables for any internal layout variant.
 */
export function getBlockShellLayoutMeta(
  layoutVariant: BlockLayoutVariant,
  textAlign: BlockTextAlign
): BlockShellLayoutMeta {
  const effectiveAlign: BlockTextAlign =
    layoutVariant === 'centered' && textAlign === 'left' ? 'center' : textAlign;

  const childFlexAlignClass =
    effectiveAlign === 'center'
      ? 'items-center text-center'
      : effectiveAlign === 'right'
      ? 'items-end text-right'
      : 'items-start text-left';

  const flexJustify =
    effectiveAlign === 'center'
      ? 'center'
      : effectiveAlign === 'right'
      ? 'flex-end'
      : 'flex-start';

  return {
    layoutClass: `ds-block-layout-${layoutVariant}`,
    effectiveAlign,
    childFlexAlignClass,
    cssVars: {
      '--block-child-align': effectiveAlign,
      '--block-flex-justify': flexJustify,
      '--block-grid-auto-flow': layoutVariant === 'bento' ? 'dense' : 'row',
      '--block-layout-max-width': layoutVariant === 'centered' ? '64rem' : '100%',
    },
  };
}

