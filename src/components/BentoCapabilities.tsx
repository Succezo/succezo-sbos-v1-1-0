import React from 'react';
import { CapabilityItem, BrandingConfig, LandingBlockCustomization } from '../types';
import { CheckCircle2 } from 'lucide-react';
import { Tilt3DCard } from './Spatial3DPrimitives';
import { resolveDesignSystem, resolveHeadingColorCss } from '../utils/designSystemEngine';
import {
  getBlockGridClass,
  getBlockHeaderAlignment,
  getCardItemElevation,
  resolveBlockCustomization,
} from '../utils/landingBlockEngine';

interface BentoCapabilitiesProps {
  title: string;
  subtitle: string;
  capabilities: CapabilityItem[];
  branding: BrandingConfig;
  blockCustomization?: LandingBlockCustomization;
}

export const BentoCapabilities: React.FC<BentoCapabilitiesProps> = ({
  title,
  subtitle,
  capabilities,
  branding,
  blockCustomization,
}) => {
  const getHeaderFont = () => {
    switch (branding.fontFamily) {
      case 'cinzel':
        return 'font-cinzel tracking-wider';
      case 'cormorant':
        return 'font-cormorant';
      case 'serif':
        return 'font-serif-luxury';
      case 'sans':
      default:
        return 'font-sans-modern font-bold tracking-tight';
    }
  };

  const ds = resolveDesignSystem(branding);
  const blockResolved = resolveBlockCustomization(
    'capabilities',
    blockCustomization,
    branding,
    branding.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const headerAlign = getBlockHeaderAlignment(blockCfg.textAlign);

  const h2ColorMeta = resolveHeadingColorCss(
    ds.headings.h2.colorMode,
    ds.fontColors,
    branding.themeMode || 'dark'
  );
  const h3ColorMeta = resolveHeadingColorCss(
    ds.headings.h3.colorMode,
    ds.fontColors,
    branding.themeMode || 'dark'
  );

  const useHeadingGradient = h2ColorMeta.isGradient || blockCfg.typography.headingGradient;
  const headingGradImg = h2ColorMeta.isGradient
    ? h2ColorMeta.backgroundImage
    : `linear-gradient(120deg, ${blockResolved.cssVars['--block-heading']}, ${blockResolved.cssVars['--block-accent']})`;

  const isSplitBlock = blockCfg.layoutVariant === 'split';
  const gridClass =
    blockCfg.layoutVariant === 'bento' || blockCfg.layoutVariant === 'asymmetric'
      ? `grid grid-cols-1 ${blockCfg.columns === 2 ? 'md:grid-cols-2' : blockCfg.columns === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-5 sm:gap-6`
      : getBlockGridClass(blockCfg.layoutVariant, blockCfg.columns, 3);

  return (
    <section
      id="capabilities"
      className={`${blockResolved.paddingClass} border-b border-blue-200/70 dark:border-sky-300/15 bg-transparent transition-colors`}
    >
      <div className={blockResolved.containerClass}>
        <div className={isSplitBlock ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start' : ''}>
          {/* Section Header */}
          <div className={isSplitBlock ? 'lg:col-span-4 lg:sticky lg:top-24' : `${headerAlign.wrapper} mb-12 sm:mb-14`}>
            <div className="text-xs font-mono font-bold uppercase mb-2.5 sz-kicker">
              {blockCfg.typography.kickerOverride || 'Act 1 | Disciplines & Capabilities'}
            </div>
            <h2
              className={`ds-block-heading-override text-3xl sm:text-4xl lg:text-[2.65rem] text-slate-950 dark:text-white font-bold mb-4 leading-tight ${getHeaderFont()} ${
                useHeadingGradient ? 'ds-gradient-heading' : ''
              }`}
              style={{
                textWrap: 'balance',
                ...(useHeadingGradient ? { backgroundImage: headingGradImg } : {}),
              }}
            >
              {title}
            </h2>
            <p className={`text-slate-700 dark:text-sky-100/80 text-base sm:text-lg leading-relaxed ${headerAlign.subtitle}`}>
              {subtitle}
            </p>
          </div>

          {/* Asymmetric Bento / Grid with 3D Interactive Tilt & Glossy Orbs */}
          <div className={`${isSplitBlock ? 'lg:col-span-8' : ''} space-y-6`}>
            <div className={gridClass}>
              {capabilities.map((item, idx) => {
                const isDouble =
                  (blockCfg.layoutVariant === 'bento' && item.span === 'double') ||
                  (blockCfg.layoutVariant === 'asymmetric' && idx % 3 === 0);
                const orbClass = idx % 2 === 0 ? 'sz-orb-corenge' : 'sz-orb-teal';
                return (
                  <Tilt3DCard
                    key={item.id}
                    enableTilt={blockResolved.tiltEnabled}
                    tiltDepthDeg={blockResolved.tiltDepthDeg}
                    elevation={getCardItemElevation(blockCfg.cardAndBorder.cardStyle, ds.spatial3d.cardElevation)}
                    style={{ borderRadius: `${blockCfg.cardAndBorder.radiusPx ?? ds.spatial3d.cardRadiusPx}px` }}
                    className={`${blockResolved.cardClass} p-6 sm:p-8 border flex flex-col justify-between ${
                      isDouble ? 'md:col-span-2' : 'md:col-span-1'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-6">
                        <div className={`w-12 h-12 rounded-full ${orbClass} flex items-center justify-center text-white font-mono text-sm font-bold shrink-0`}>
                          {item.number}
                        </div>
                        <span className="text-xs font-mono text-slate-600 dark:text-sky-200/75">
                          {item.badgeCategory}
                        </span>
                      </div>

                      <h3
                        className={`ds-block-heading-override text-xl font-bold text-slate-950 dark:text-white mb-3 leading-snug ${
                          h3ColorMeta.isGradient ? 'ds-gradient-heading' : ''
                        }`}
                        style={h3ColorMeta.isGradient ? { backgroundImage: h3ColorMeta.backgroundImage } : undefined}
                      >
                        {item.title}
                      </h3>

                      <p className="text-slate-700 dark:text-sky-100/75 text-sm leading-relaxed mb-6 font-normal">
                        {item.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-blue-200/60 dark:border-sky-300/20 flex items-start gap-2.5 text-xs text-slate-800 dark:text-sky-100/90">
                      <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-300 shrink-0 mt-0.5" />
                      <span className="leading-tight font-medium">{item.outcome}</span>
                    </div>
                  </Tilt3DCard>
                );
              })}
            </div>

            {/* Signature Teal Summary Callout Strip */}
            <div className="sz-callout-teal rounded-2xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <p className="text-slate-900 dark:text-white font-semibold">
                The data already exists across your operations. <span className="text-teal-700 dark:text-teal-300 font-semibold">What unites it is one deterministic OS layer.</span>
              </p>
              <span className="text-xs font-mono text-slate-600 dark:text-sky-200/80 whitespace-nowrap shrink-0">
                32 Modular Services · 12 Domain Handoffs
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
