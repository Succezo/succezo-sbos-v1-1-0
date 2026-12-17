import React, { useState, useEffect, useRef } from 'react';
import { BrandingConfig, LandingBlockCustomization, ParallaxBannerConfig } from '../types';
import { Compass, Sparkles, ArrowRight } from 'lucide-react';
import { getButtonVariantClasses, resolveDesignSystem } from '../utils/designSystemEngine';
import { resolveBlockCustomization } from '../utils/landingBlockEngine';

interface ParallaxScrollBannerProps {
  config: ParallaxBannerConfig;
  accentColor?: string;
  onCtaClick?: () => void;
  branding?: BrandingConfig;
  blockCustomization?: LandingBlockCustomization;
}

export const ParallaxScrollBanner: React.FC<ParallaxScrollBannerProps> = ({
  config,
  accentColor = '#FF6B1A',
  onCtaClick,
  branding,
  blockCustomization,
}) => {
  const [scrollY, setScrollY] = useState(0);
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          if (containerRef.current) {
            const rect = containerRef.current.getBoundingClientRect();
            // Relative scroll position within viewport
            setScrollY(window.innerHeight - rect.top);
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setMouseOffset({ x, y });
  };

  const handleMouseLeave = () => {
    setMouseOffset({ x: 0, y: 0 });
  };

  if (!config.enabled) return null;

  const ds = resolveDesignSystem(branding);
  const btnClasses = getButtonVariantClasses(ds.button.styleVariant, ds.button.hoverEffect);
  const blockResolved = resolveBlockCustomization(
    'parallax_banner',
    blockCustomization,
    branding,
    branding?.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const resolvedAccent = blockCfg.colors.overrideEnabled ? blockResolved.cssVars['--block-accent'] : accentColor;
  const isSplitBlock = blockCfg.layoutVariant === 'split' || blockCfg.layoutVariant === 'asymmetric';
  const alignCls =
    blockCfg.textAlign === 'left'
      ? 'text-left'
      : blockCfg.textAlign === 'right'
      ? 'text-right'
      : 'text-center';

  // Parallax translation calculations
  const bgTranslateY = (scrollY - 300) * (config.speed || 0.35) * -0.4;
  const fgTranslateX = mouseOffset.x * 25;
  const fgTranslateY = mouseOffset.y * 20;

  return (
    <section
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative w-full min-h-[480px] lg:min-h-[580px] overflow-hidden bg-neutral-950 flex items-center justify-center border-y border-neutral-200 dark:border-neutral-800"
    >
      {/* Background Image Layer with Parallax Depth & Responsive SrcSet */}
      <div
        className="absolute inset-0 w-full h-[140%] -top-[20%] pointer-events-none transition-transform duration-300 ease-out will-change-transform"
        style={{
          transform: `translate3d(0, ${bgTranslateY}px, 0) scale(1.08)`,
          filter: 'brightness(0.32) contrast(1.15) saturate(0.9)',
        }}
      >
        <img
          src={config.backgroundImageUrl}
          srcSet={config.backgroundImageSrcSet}
          sizes="100vw"
          loading="lazy"
          alt={config.headline || config.eyebrow || 'Architectural Banner'}
          className="w-full h-full object-cover"
          style={
            config.backgroundImageFocalPoint
              ? {
                  objectPosition: `${Math.round(config.backgroundImageFocalPoint.x * 100)}% ${Math.round(
                    config.backgroundImageFocalPoint.y * 100
                  )}%`,
                }
              : undefined
          }
        />
      </div>

      {/* Atmospheric Overlays */}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/80 pointer-events-none" />
      <div
        className="absolute inset-0 opacity-25 pointer-events-none transition-opacity duration-700"
        style={{
          background: `radial-gradient(circle at ${50 + mouseOffset.x * 40}% ${50 + mouseOffset.y * 40}%, ${resolvedAccent} 0%, transparent 65%)`,
        }}
      />

      {/* Subtle Fine Grid Texture */}
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Foreground Parallax Monograph Content */}
      <div
        className={`relative z-10 ${blockResolved.containerClass} ${blockResolved.paddingClass} ${alignCls} transition-transform duration-200 ease-out will-change-transform`}
        style={{
          transform: `translate3d(${fgTranslateX}px, ${fgTranslateY}px, 0)`,
        }}
      >
        <div className={isSplitBlock ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center' : ''}>
          <div className={isSplitBlock ? 'lg:col-span-7' : ''}>
            {/* Monogram Seal & Eyebrow */}
            <div
              className={`flex items-center gap-3 mb-6 ${
                blockCfg.textAlign === 'left'
                  ? 'justify-start'
                  : blockCfg.textAlign === 'right'
                  ? 'justify-end'
                  : 'justify-center'
              }`}
            >
              <div className="w-8 h-[1px] bg-neutral-700" />
              <span className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.25em] text-neutral-400">
                <Compass className="w-3.5 h-3.5" style={{ color: resolvedAccent }} />
                {blockCfg.typography.kickerOverride || config.eyebrow || 'Monographic Spatial Horizon'}
              </span>
              <div className="w-8 h-[1px] bg-neutral-700" />
            </div>

            {/* Master Headline */}
            <h2
              className={`ds-block-heading-override text-3xl md:text-5xl lg:text-6xl font-serif font-light text-white tracking-tight leading-[1.15] mb-8 ${
                isSplitBlock ? '' : 'max-w-4xl mx-auto'
              } ${blockCfg.typography.headingGradient ? 'ds-gradient-heading' : ''}`}
              style={
                blockCfg.typography.headingGradient
                  ? { backgroundImage: `linear-gradient(120deg, #FFFFFF, ${resolvedAccent})` }
                  : undefined
              }
            >
              {config.headline}
            </h2>
          </div>

          <div className={isSplitBlock ? 'lg:col-span-5' : ''}>
            {/* High-Elegance Quote Box */}
            <div
              className={`${blockResolved.cardClass} relative ${
                isSplitBlock ? '' : 'max-w-2xl mx-auto'
              } mb-10 p-6 md:p-8 bg-neutral-950/70 border border-neutral-800/80 backdrop-blur-md`}
            >
              <div className="absolute top-0 left-0 w-8 h-[2px]" style={{ backgroundColor: resolvedAccent }} />
              <div className="absolute top-0 left-0 w-[2px] h-8" style={{ backgroundColor: resolvedAccent }} />
              <div className="absolute bottom-0 right-0 w-8 h-[2px]" style={{ backgroundColor: resolvedAccent }} />
              <div className="absolute bottom-0 right-0 w-[2px] h-8" style={{ backgroundColor: resolvedAccent }} />

              <p className="text-base md:text-lg text-neutral-300 font-serif italic leading-relaxed mb-4">
                &ldquo;{config.quote}&rdquo;
              </p>
              <div
                className={`flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-neutral-400 ${
                  blockCfg.textAlign === 'left'
                    ? 'justify-start'
                    : blockCfg.textAlign === 'right'
                    ? 'justify-end'
                    : 'justify-center'
                }`}
              >
                <span className="text-white font-medium">{config.author}</span>
                <span className="text-neutral-600">·</span>
                <span>{config.authorTitle}</span>
              </div>
            </div>

            {/* Quantitative Metrics Bar (Zero-Pill Discipline) */}
            {config.stats && config.stats.length > 0 && (
              <div
                className={`flex flex-wrap items-center gap-8 md:gap-14 pt-6 border-t border-neutral-800/80 ${
                  blockCfg.textAlign === 'left'
                    ? 'justify-start'
                    : blockCfg.textAlign === 'right'
                    ? 'justify-end'
                    : 'justify-center'
                }`}
              >
                {config.stats.map((stat, i) => (
                  <div key={i} className="flex flex-col items-center">
                    <span
                      className="text-2xl md:text-3xl font-serif font-light tracking-tight"
                      style={{ color: resolvedAccent }}
                    >
                      {stat.value}
                    </span>
                    <span className="text-[11px] font-mono tracking-widest uppercase text-neutral-400 mt-1">
                      {stat.label}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Interactive CTA */}
            {onCtaClick && (
              <div
                className={`mt-10 flex ${
                  blockCfg.textAlign === 'left'
                    ? 'justify-start'
                    : blockCfg.textAlign === 'right'
                    ? 'justify-end'
                    : 'justify-center'
                }`}
              >
                <button
                  onClick={onCtaClick}
                  className={`${btnClasses} ds-btn-primary sz-btn-corenge group inline-flex items-center gap-3 px-8 py-3.5 text-xs font-mono uppercase tracking-[0.18em] text-white font-bold cursor-pointer`}
                  style={{ backgroundColor: resolvedAccent }}
                >
                  <span>{config.accentBadge || 'Request Private Monograph'}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
