import React, { Suspense, lazy } from 'react';
import { ArrowRight, ArrowUpRight, ChevronRight, ShieldCheck, Layers, Cpu, CheckCircle2 } from 'lucide-react';
import { HeroConfig, BrandingConfig, ModelType, MaterialFinish, LandingBlockCustomization } from '../types';
import { getContrastingTextColor } from '../utils/brandingTheme';
import type { IndustryPackDefinition } from '../data/industryPacks';
import { Tilt3DCard } from './Spatial3DPrimitives';
import {
  getButtonVariantClasses,
  resolveDesignSystem,
  resolveHeadingColorCss,
} from '../utils/designSystemEngine';
import {
  getCardItemElevation,
  resolveBlockCustomization,
} from '../utils/landingBlockEngine';

const LazyThreeStage = lazy(() =>
  import('./ThreeStage').then((mod) => ({ default: mod.ThreeStage }))
);

interface HeroSectionProps {
  hero: HeroConfig;
  branding: BrandingConfig;
  modelType: ModelType;
  defaultFinish: MaterialFinish;
  onPrimaryCta: () => void;
  onModelChange: (m: ModelType) => void;
  enable3DShowcase?: boolean;
  activeIndustryPack?: IndustryPackDefinition | null;
  onLaunchIndustryModule?: (pack: IndustryPackDefinition) => void;
  blockCustomization?: LandingBlockCustomization;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  hero,
  branding,
  modelType,
  defaultFinish,
  onPrimaryCta,
  onModelChange,
  enable3DShowcase = false,
  activeIndustryPack = null,
  onLaunchIndustryModule,
  blockCustomization,
}) => {
  const getDisplayFont = () => {
    switch (branding.fontFamily) {
      case 'cinzel':
        return 'font-cinzel tracking-wider';
      case 'cormorant':
        return 'font-cormorant font-semibold';
      case 'serif':
        return 'font-serif-luxury font-medium';
      case 'sans':
      default:
        return 'font-sans-modern font-bold tracking-tight';
    }
  };

  const ctaTextColor =
    branding.colorScheme?.buttonTextColor || getContrastingTextColor(branding.accentColor);
  const ds = resolveDesignSystem(branding);
  const blockResolved = resolveBlockCustomization(
    'hero',
    blockCustomization,
    branding,
    branding.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const isCenteredHero = blockCfg.layoutVariant === 'centered';
  const isAsymmetricHero = blockCfg.layoutVariant === 'asymmetric';
  const btnClasses = getButtonVariantClasses(ds.button.styleVariant, ds.button.hoverEffect);
  const h1ColorMeta = resolveHeadingColorCss(
    ds.headings.h1.colorMode,
    ds.fontColors,
    branding.themeMode || 'dark'
  );
  const useHeadingGradient = h1ColorMeta.isGradient || blockCfg.typography.headingGradient;
  const headingGradImg = h1ColorMeta.isGradient
    ? h1ColorMeta.backgroundImage
    : `linear-gradient(120deg, ${blockResolved.cssVars['--block-heading']}, ${blockResolved.cssVars['--block-accent']})`;

  const paddingCls =
    blockCfg.paddingY === 'compact'
      ? 'pt-8 pb-10 lg:pt-12 lg:pb-14'
      : blockCfg.paddingY === 'editorial'
      ? 'pt-12 pb-16 sm:pt-14 sm:pb-20 lg:pt-20 lg:pb-28'
      : 'pt-10 pb-14 sm:pt-12 sm:pb-16 lg:pt-16 lg:pb-24';

  return (
    <section className={`relative w-full ${paddingCls} border-b border-neutral-200/80 dark:border-sky-300/15 overflow-hidden bg-transparent`}>
      <div className={blockResolved.containerClass}>
        <div
          className={
            isCenteredHero
              ? 'flex flex-col items-center text-center gap-10 max-w-5xl mx-auto'
              : 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center'
          }
        >
          {/* Value Proposition & CTAs */}
          <div
            className={`${
              isCenteredHero
                ? 'w-full flex flex-col items-center z-10'
                : isAsymmetricHero
                ? 'lg:col-span-7 flex flex-col justify-center z-10'
                : 'lg:col-span-6 flex flex-col justify-center z-10'
            } ${
              blockCfg.textAlign === 'center'
                ? 'items-center text-center'
                : blockCfg.textAlign === 'right'
                ? 'items-end text-right'
                : ''
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold mb-4 uppercase sz-kicker">
              <span>{branding.brandName}</span>
              <span aria-hidden="true" className="opacity-65">|</span>
              <span>{blockCfg.typography.kickerOverride || hero.eyebrow}</span>
            </div>

            <h1
              className={`ds-block-heading-override text-3xl sm:text-5xl lg:text-[3.5rem] text-neutral-950 dark:text-white leading-[1.08] mb-5 ${getDisplayFont()} ${
                useHeadingGradient ? 'ds-gradient-heading' : ''
              }`}
              style={{
                textWrap: 'balance',
                transform: blockCfg.typography.headingScale !== 1 ? `scale(${blockCfg.typography.headingScale})` : undefined,
                transformOrigin: blockCfg.textAlign === 'center' ? 'center' : blockCfg.textAlign === 'right' ? 'right center' : 'left center',
                ...(useHeadingGradient ? { backgroundImage: headingGradImg } : {}),
              }}
            >
              {hero.headline}
            </h1>

            <p className={`text-base sm:text-lg text-slate-700 dark:text-sky-100/85 leading-relaxed mb-4 max-w-xl font-normal ${isCenteredHero || blockCfg.textAlign === 'center' ? 'mx-auto' : ''}`}>
              {hero.subheadline}
            </p>

            {branding.tagline && (
              <p className={`text-sm sm:text-base italic font-medium sz-metric-corenge mb-7 ${isCenteredHero || blockCfg.textAlign === 'center' ? 'mx-auto' : ''}`}>
                {branding.tagline}
              </p>
            )}

            <div className={`flex flex-wrap items-center gap-3 sm:gap-4 mb-10 ${isCenteredHero || blockCfg.textAlign === 'center' ? 'justify-center' : ''}`}>
              <button
                onClick={onPrimaryCta}
                style={{
                  backgroundColor: blockCfg.colors.overrideEnabled ? blockResolved.cssVars['--block-accent'] : branding.accentColor,
                  color: ctaTextColor,
                }}
                className={`${btnClasses} ds-btn-primary sz-btn-corenge flex items-center gap-2 px-7 py-3.5 text-sm font-bold hover:brightness-110 cursor-pointer whitespace-nowrap shrink-0`}
              >
                <span>{hero.primaryCtaText}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href="#capabilities"
                className={`${btnClasses} flex items-center gap-1.5 px-5 py-3.5 text-sm font-medium text-slate-900 dark:text-sky-100 hover:text-black dark:hover:text-white bg-white/80 dark:bg-[#0d224b]/75 hover:bg-white dark:hover:bg-[#132f66]/85 border border-blue-200 dark:border-sky-300/30 backdrop-blur-md cursor-pointer whitespace-nowrap shrink-0`}
              >
                <span>{hero.secondaryCtaText}</span>
                <ChevronRight className="w-4 h-4 text-slate-600 dark:text-sky-300" />
              </a>
            </div>

            <div className="w-full pt-6 border-t border-blue-200/80 dark:border-sky-300/20 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
              {hero.stats.map((stat, i) => (
                <div key={i} className="sz-glass-panel rounded-xl border p-3.5 flex flex-col">
                  <span className="text-2xl sm:text-3xl font-bold sz-metric-corenge font-mono tabular-nums tracking-tight">
                    {stat.value}
                  </span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white mt-1">{stat.label}</span>
                  <span className="text-[11px] text-slate-600 dark:text-sky-100/70 mt-0.5 line-clamp-1">{stat.context}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive 3D Tilt Container */}
          <div
            id="showcase"
            className={
              isCenteredHero
                ? 'w-full relative'
                : isAsymmetricHero
                ? 'lg:col-span-5 relative w-full'
                : 'lg:col-span-6 relative w-full'
            }
          >
            <Tilt3DCard
              enableTilt={blockResolved.tiltEnabled && !enable3DShowcase}
              tiltDepthDeg={blockResolved.tiltDepthDeg}
              elevation={getCardItemElevation(blockCfg.cardAndBorder.cardStyle, ds.spatial3d.cardElevation)}
              style={{ borderRadius: `${blockCfg.cardAndBorder.radiusPx ?? ds.spatial3d.cardRadiusPx}px` }}
              className={`ds-block-card w-full bg-gradient-to-b from-neutral-100 via-neutral-50 to-neutral-200/80 dark:from-neutral-900/40 dark:via-neutral-950/60 dark:to-neutral-950/80 border border-neutral-200 dark:border-neutral-800/90 overflow-hidden ${blockResolved.cardClass}`}
            >
            {enable3DShowcase ? (
              <Suspense
                fallback={
                  <div className="h-[420px] flex items-center justify-center text-xs font-mono text-neutral-500">
                    Loading Optional 3D Showcase Stage...
                  </div>
                }
              >
                <LazyThreeStage
                  modelType={modelType}
                  accentColor={branding.accentColor}
                  defaultFinish={defaultFinish}
                  themeMode={branding.themeMode}
                  onModelChange={onModelChange}
                />
              </Suspense>
            ) : hero.heroImageUrl ? (
              <div className="flex flex-col">
                <div className="relative aspect-[16/10] w-full bg-neutral-100 dark:bg-neutral-950 overflow-hidden">
                  <img
                    src={hero.heroImageUrl}
                    srcSet={hero.heroImageSrcSet}
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    alt={hero.heroImageAlt || hero.headline}
                    className="w-full h-full object-cover"
                    style={
                      hero.heroImageFocalPoint
                        ? {
                            objectPosition: `${Math.round(hero.heroImageFocalPoint.x * 100)}% ${Math.round(
                              hero.heroImageFocalPoint.y * 100
                            )}%`,
                          }
                        : undefined
                    }
                  />
                </div>
                <div className="px-6 py-4 bg-white/95 dark:bg-neutral-950/90 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4 text-xs">
                  <span className="font-medium text-neutral-900 dark:text-neutral-200 truncate">
                    {hero.heroImageCaption || branding.tagline}
                  </span>
                  <span className="font-mono text-[11px] shrink-0" style={{ color: branding.accentColor }}>
                    {branding.brandName}
                  </span>
                </div>
              </div>
            ) : activeIndustryPack ? (
              <div className="p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                      {activeIndustryPack.landingPreset.eyebrow}
                    </div>
                    <h2 className="text-lg font-bold text-neutral-950 dark:text-neutral-100 mt-1">
                      {activeIndustryPack.name}
                    </h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                      {activeIndustryPack.audience}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 whitespace-nowrap shrink-0">
                    {activeIndustryPack.defaultTaxCategory.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeIndustryPack.domainFeatures.map((feature, idx) => (
                    <div
                      key={feature}
                      className="p-3.5 rounded-xl bg-white dark:bg-neutral-900/90 border border-neutral-200 dark:border-neutral-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500">
                        <span>MODULE 0{idx + 1}</span>
                        <CheckCircle2 className="w-3.5 h-3.5" style={{ color: branding.accentColor }} />
                      </div>
                      <div className="text-xs font-semibold text-neutral-950 dark:text-white">
                        {feature}
                      </div>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400 line-clamp-2">
                        {activeIndustryPack.landingPreset.capabilities[idx]?.outcome || activeIndustryPack.description}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="p-3.5 rounded-xl sz-callout-corenge flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-[11px] font-mono text-slate-800 dark:text-sky-100/90">
                    Mode: {activeIndustryPack.defaultOperatingMode.toUpperCase()} · Target: {activeIndustryPack.primaryVerticalTab}
                  </span>
                  {onLaunchIndustryModule && (
                    <button
                      type="button"
                      onClick={() => onLaunchIndustryModule(activeIndustryPack)}
                      style={{ backgroundColor: branding.accentColor, color: ctaTextColor }}
                      className={`${btnClasses} ds-btn-primary sz-btn-corenge flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer`}
                    >
                      <span>Launch {activeIndustryPack.sampleLabelPrefix} Workspace</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-200/60 dark:border-sky-300/20 pb-4">
                  <div>
                    <div className="text-[10px] font-mono font-bold uppercase sz-kicker">
                      {branding.brandName} · CORE ENGINE
                    </div>
                    <h2 className="text-xl font-bold text-slate-950 dark:text-white mt-1 font-serif-luxury">
                      Deterministic Multi-Mode Workspace
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono text-slate-700 dark:text-sky-100/80 whitespace-nowrap">
                    PostgreSQL · Firestore · Hybrid
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="p-4 rounded-xl bg-white/80 dark:bg-[#0f2659]/70 border border-blue-200/70 dark:border-sky-300/25 space-y-2.5">
                    <div className="w-10 h-10 rounded-full sz-orb-corenge flex items-center justify-center text-white">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-slate-950 dark:text-white">GST &amp; Double-Entry</div>
                    <p className="text-[11px] text-slate-600 dark:text-sky-100/75 leading-relaxed">
                      Paise-exact CGST/SGST/IGST journals with immutable reversals.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-white/80 dark:bg-[#0f2659]/70 border border-blue-200/70 dark:border-sky-300/25 space-y-2.5">
                    <div className="w-10 h-10 rounded-full sz-orb-teal flex items-center justify-center text-white">
                      <Cpu className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-slate-950 dark:text-white">Hybrid AI Gateway</div>
                    <p className="text-[11px] text-slate-600 dark:text-sky-100/75 leading-relaxed">
                      Gemini Cloud + Local Ollama with 4-tier capability guardrails.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-white/80 dark:bg-[#0f2659]/70 border border-blue-200/70 dark:border-sky-300/25 space-y-2.5">
                    <div className="w-10 h-10 rounded-full sz-orb-cobalt flex items-center justify-center text-white">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-slate-950 dark:text-white">35 Industry Verticals</div>
                    <p className="text-[11px] text-slate-600 dark:text-sky-100/75 leading-relaxed">
                      FMCG, Pharma, Dairy, Auto, Restaurant, Hotel, Logistics &amp; more.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl sz-callout-corenge flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-slate-800 dark:text-sky-100/90 leading-snug">
                    <strong className="sz-metric-corenge font-bold">The edge:</strong> unified governance, real-time books, and instant sector deployment.
                  </span>
                  <span className="text-slate-950 dark:text-white font-mono text-[11px] font-semibold shrink-0">
                    SZ Glassed Core
                  </span>
                </div>
              </div>
            )}
            </Tilt3DCard>
          </div>
        </div>
      </div>
    </section>
  );
};
