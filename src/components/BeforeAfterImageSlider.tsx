import React, { useState, useRef, useCallback, useEffect } from 'react';
import { BrandingConfig, ImageComparisonConfig, ImageComparisonPreset, LandingBlockCustomization } from '../types';
import { SlidersHorizontal, Sparkles, Layers, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { resolveBlockCustomization } from '../utils/landingBlockEngine';

interface BeforeAfterImageSliderProps {
  config: ImageComparisonConfig;
  accentColor?: string;
  onOpenCaseStudy?: (preset: ImageComparisonPreset) => void;
  branding?: BrandingConfig;
  blockCustomization?: LandingBlockCustomization;
}

export const BeforeAfterImageSlider: React.FC<BeforeAfterImageSliderProps> = ({
  config,
  accentColor = '#D4AF37',
  onOpenCaseStudy,
  branding,
  blockCustomization,
}) => {
  const [sliderPosition, setSliderPosition] = useState(50); // percentage 0 - 100
  const [isDragging, setIsDragging] = useState(false);
  const [activePresetId, setActivePresetId] = useState(config.activePresetId || config.presets?.[0]?.id || 'horology-finish');
  const containerRef = useRef<HTMLDivElement>(null);

  const activePreset = config.presets?.find((p) => p.id === activePresetId) || {
    id: 'default',
    label: 'Atelier Finishing',
    title: config.title || 'Microscopic Hand-Anglage Finishing',
    subtitle: config.subtitle || 'Comparing raw monolithic titanium milling to 900-hour black mirror hand finishing',
    beforeImage: config.beforeImage,
    afterImage: config.afterImage,
    beforeLabel: config.beforeLabel || 'Raw Titanium Blank',
    afterLabel: config.afterLabel || 'Hand-Anglage Finished',
    metric: config.metric || '0.01 Micron',
    metricLabel: config.metricLabel || 'Flawless optical mirror tolerance',
  };

  const handleMove = useCallback((clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const clamped = Math.max(0, Math.min(rect.width, x));
    const percent = (clamped / rect.width) * 100;
    setSliderPosition(percent);
  }, []);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (!isDragging) return;
    if (e.touches.length > 0) {
      handleMove(e.touches[0].clientX);
    }
  }, [isDragging, handleMove]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging) return;
    handleMove(e.clientX);
  }, [isDragging, handleMove]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', handleTouchMove);
      window.addEventListener('touchend', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleMouseUp);
    };
  }, [isDragging, handleMouseMove, handleMouseUp, handleTouchMove]);

  if (!config.enabled) return null;

  const blockResolved = resolveBlockCustomization(
    'comparison_slider',
    blockCustomization,
    branding,
    branding?.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const resolvedAccent = blockCfg.colors.overrideEnabled ? blockResolved.cssVars['--block-accent'] : accentColor;
  const isSplitBlock = blockCfg.layoutVariant === 'split' || blockCfg.layoutVariant === 'asymmetric';
  const useHeadingGradient = blockCfg.typography.headingGradient;
  const headingGradImg = `linear-gradient(120deg, ${blockResolved.cssVars['--block-heading']}, ${resolvedAccent})`;

  return (
    <section className={`relative w-full ${blockResolved.paddingClass} bg-white dark:bg-neutral-950 border-y border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-white select-none transition-colors`}>
      <div className={blockResolved.containerClass}>
        <div className={isSplitBlock ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start' : ''}>
          {/* Section Header */}
          <div
            className={
              isSplitBlock
                ? 'lg:col-span-4 space-y-6'
                : 'flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 pb-6 border-b border-neutral-200 dark:border-neutral-800/80'
            }
          >
            <div className={blockCfg.textAlign === 'center' && !isSplitBlock ? 'text-center mx-auto' : ''}>
              <div
                className={`flex items-center gap-2 text-xs font-mono tracking-[0.25em] uppercase text-neutral-600 dark:text-neutral-400 mb-2 ${
                  blockCfg.textAlign === 'center' && !isSplitBlock ? 'justify-center' : ''
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: resolvedAccent }} />
                <span>{blockCfg.typography.kickerOverride || 'Interactive Case Study Inspector'}</span>
              </div>
              <h3
                className={`ds-block-heading-override text-2xl md:text-4xl font-serif font-light tracking-tight text-neutral-950 dark:text-white ${
                  useHeadingGradient ? 'ds-gradient-heading' : ''
                }`}
                style={useHeadingGradient ? { backgroundImage: headingGradImg } : undefined}
              >
                {activePreset.title}
              </h3>
              <p className="text-sm md:text-base text-neutral-700 dark:text-neutral-400 font-light mt-1 max-w-xl">
                {activePreset.subtitle}
              </p>
            </div>

            {/* Metric Callout */}
            <div className={`${blockResolved.cardClass} flex items-baseline gap-3 p-4 bg-neutral-100 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800/80 rounded-lg`}>
              <span className="text-2xl md:text-3xl font-serif font-semibold dark:font-light" style={{ color: resolvedAccent }}>
                {activePreset.metric}
              </span>
              <span className="text-[11px] font-mono tracking-wider uppercase text-neutral-700 dark:text-neutral-400">
                {activePreset.metricLabel}
              </span>
            </div>
          </div>

          <div className={isSplitBlock ? 'lg:col-span-8' : ''}>
            {/* Preset Selector Tabs (Zero-Pill Discipline) */}
            {config.presets && config.presets.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-6 scrollbar-none">
                <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 pr-3 border-r border-neutral-300 dark:border-neutral-800 shrink-0">
                  Case Study Dossiers:
                </span>
                {config.presets.map((preset) => {
                  const isActive = preset.id === activePresetId;
                  return (
                    <button
                      key={preset.id}
                      onClick={() => setActivePresetId(preset.id)}
                      className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider transition-all whitespace-nowrap shrink-0 border cursor-pointer ${
                        isActive
                          ? 'border-neutral-300 dark:border-neutral-600 bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-sm font-semibold'
                          : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900/50'
                      }`}
                      style={isActive ? { borderBottomColor: resolvedAccent, borderBottomWidth: '2px' } : {}}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* The Comparison Viewport */}
            <div
              ref={containerRef}
              onMouseDown={(e) => {
                setIsDragging(true);
                handleMove(e.clientX);
              }}
              onTouchStart={(e) => {
                setIsDragging(true);
                if (e.touches.length > 0) handleMove(e.touches[0].clientX);
              }}
              className={`${blockResolved.cardClass} relative w-full aspect-[16/9] md:aspect-[21/9] max-h-[560px] overflow-hidden bg-neutral-200 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 cursor-ew-resize group rounded-xl`}
            >
          {/* After (Right / Full-layer beneath) */}
          <img
            src={activePreset.afterImage}
            srcSet={
              activePreset.afterImage === config.afterImage
                ? config.afterImageSrcSet
                : activePreset.afterImageSrcSet
            }
            sizes="(max-width: 768px) 100vw, 1152px"
            alt={activePreset.afterLabel}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            style={
              activePreset.afterImage === config.afterImage && config.afterImageFocalPoint
                ? {
                    objectPosition: `${Math.round(config.afterImageFocalPoint.x * 100)}% ${Math.round(
                      config.afterImageFocalPoint.y * 100
                    )}%`,
                  }
                : undefined
            }
            loading="lazy"
          />

          {/* After Label (Right side) */}
          <div className="absolute top-4 right-4 z-10 px-3 py-1 bg-black/75 backdrop-blur-md border border-neutral-800 text-[11px] font-mono tracking-wider uppercase text-neutral-100">
            <span className="text-amber-400 mr-1.5">●</span>
            {activePreset.afterLabel}
          </div>

          {/* Before (Left clipped layer) */}
          <div
            className="absolute inset-0 overflow-hidden pointer-events-none"
            style={{ width: `${sliderPosition}%` }}
          >
            <img
              src={activePreset.beforeImage}
              srcSet={
                activePreset.beforeImage === config.beforeImage
                  ? config.beforeImageSrcSet
                  : activePreset.beforeImageSrcSet
              }
              sizes="(max-width: 768px) 100vw, 1152px"
              alt={activePreset.beforeLabel}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none max-w-none"
              style={{
                width: containerRef.current ? `${containerRef.current.clientWidth}px` : '100%',
                height: '100%',
                ...(activePreset.beforeImage === config.beforeImage && config.beforeImageFocalPoint
                  ? {
                      objectPosition: `${Math.round(config.beforeImageFocalPoint.x * 100)}% ${Math.round(
                        config.beforeImageFocalPoint.y * 100
                      )}%`,
                    }
                  : {}),
              }}
              loading="lazy"
            />

            {/* Before Label (Left side) */}
            <div className="absolute top-4 left-4 z-10 px-3 py-1 bg-black/75 backdrop-blur-md border border-neutral-800 text-[11px] font-mono tracking-wider uppercase text-neutral-300">
              <span className="text-neutral-400 mr-1.5">○</span>
              {activePreset.beforeLabel}
            </div>
          </div>

          {/* The Draggable Divider Handle Line */}
          <div
            className="absolute top-0 bottom-0 w-[2px] z-20 pointer-events-none transition-shadow"
            style={{
              left: `${sliderPosition}%`,
              backgroundColor: resolvedAccent,
              boxShadow: `0 0 12px ${resolvedAccent}`,
            }}
          >
            {/* Center Thumb */}
            <div
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white dark:bg-neutral-950 border-2 flex items-center justify-center shadow-2xl transition-transform group-hover:scale-110"
              style={{ borderColor: resolvedAccent }}
            >
              <div className="flex items-center gap-0.5">
                <div className="w-0.5 h-3 bg-neutral-700 dark:bg-neutral-400" />
                <div className="w-0.5 h-3 bg-neutral-700 dark:bg-neutral-400" />
              </div>
            </div>
          </div>

          {/* Bottom Hint */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 px-3 py-0.5 bg-black/80 backdrop-blur-sm border border-neutral-800/80 text-[10px] font-mono uppercase tracking-widest text-neutral-200 pointer-events-none">
            Drag divider horizontally to inspect finishing fidelity · {Math.round(sliderPosition)}%
          </div>
        </div>

        {/* Footnote */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-neutral-600 dark:text-neutral-400 mt-4 px-1">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-500" />
            <span>Forensic Attestation & Microscopic Optical Scanning</span>
          </span>
          {onOpenCaseStudy && (
            <button
              onClick={() => onOpenCaseStudy(activePreset)}
              className="hover:underline cursor-pointer tracking-wider font-semibold"
              style={{ color: resolvedAccent }}
            >
              Examine Full Case Study Monograph →
            </button>
          )}
        </div>
          </div>
        </div>
      </div>
    </section>
  );
};
