import React from 'react';
import { TestimonialItem, BrandingConfig, LandingBlockCustomization } from '../types';
import { Quote } from 'lucide-react';
import { Tilt3DCard } from './Spatial3DPrimitives';
import { resolveDesignSystem } from '../utils/designSystemEngine';
import {
  getBlockGridClass,
  getBlockHeaderAlignment,
  getCardItemElevation,
  resolveBlockCustomization,
} from '../utils/landingBlockEngine';

interface TestimonialsSectionProps {
  title: string;
  subtitle: string;
  testimonials: TestimonialItem[];
  branding: BrandingConfig;
  blockCustomization?: LandingBlockCustomization;
}

export const TestimonialsSection: React.FC<TestimonialsSectionProps> = ({
  title,
  subtitle,
  testimonials,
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
    'testimonials',
    blockCustomization,
    branding,
    branding.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const headerAlign = getBlockHeaderAlignment(blockCfg.textAlign);
  const isSplitBlock = blockCfg.layoutVariant === 'split';
  const gridClass = getBlockGridClass(blockCfg.layoutVariant, blockCfg.columns, 2);

  return (
    <section className={`${blockResolved.paddingClass} border-b border-blue-200/70 dark:border-sky-300/15 bg-transparent transition-colors`}>
      <div className={blockResolved.containerClass}>
        <div className={isSplitBlock ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start' : ''}>
          {/* Header */}
          <div className={isSplitBlock ? 'lg:col-span-4 lg:sticky lg:top-24' : `${headerAlign.wrapper} mb-14`}>
            <div className="text-xs font-mono font-bold uppercase mb-2.5 sz-kicker">
              {blockCfg.typography.kickerOverride || 'Trust & Endorsements'}
            </div>
            <h2
              className={`ds-block-heading-override text-3xl sm:text-4xl lg:text-[2.65rem] text-slate-950 dark:text-white font-bold mb-4 leading-tight ${getHeaderFont()} ${
                blockCfg.typography.headingGradient ? 'ds-gradient-heading' : ''
              }`}
              style={{
                textWrap: 'balance',
                ...(blockCfg.typography.headingGradient
                  ? {
                      backgroundImage: `linear-gradient(120deg, ${blockResolved.cssVars['--block-heading']}, ${blockResolved.cssVars['--block-accent']})`,
                    }
                  : {}),
              }}
            >
              {title}
            </h2>
            <p className={`text-slate-700 dark:text-sky-100/80 text-base sm:text-lg leading-relaxed ${headerAlign.subtitle}`}>
              {subtitle}
            </p>
          </div>

          {/* Testimonials Grid */}
          <div className={`${isSplitBlock ? 'lg:col-span-8' : ''} ${gridClass}`}>
            {testimonials.map((t, idx) => (
              <Tilt3DCard
                key={t.id}
                enableTilt={blockResolved.tiltEnabled}
                tiltDepthDeg={blockResolved.tiltDepthDeg}
                elevation={getCardItemElevation(blockCfg.cardAndBorder.cardStyle, ds.spatial3d.cardElevation)}
                style={{ borderRadius: `${blockCfg.cardAndBorder.radiusPx ?? ds.spatial3d.cardRadiusPx}px` }}
                className={`${blockResolved.cardClass} p-8 sm:p-10 rounded-2xl border flex flex-col justify-between`}
              >
                <div>
                  <div className={`w-10 h-10 rounded-full ${idx % 2 === 0 ? 'sz-orb-corenge' : 'sz-orb-teal'} flex items-center justify-center text-white mb-6`}>
                    <Quote className="w-4 h-4" />
                  </div>
                  <p className="text-slate-800 dark:text-sky-50 text-base sm:text-lg leading-relaxed mb-8 italic">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                </div>

                <div className="pt-6 border-t border-blue-200/60 dark:border-sky-300/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-slate-950 dark:text-white">{t.author}</div>
                    <div className="text-xs text-slate-600 dark:text-sky-200/75">
                      {t.role} · {t.company}
                    </div>
                  </div>

                  <div className="text-xs font-mono sz-metric-corenge shrink-0 font-semibold">
                    {t.metricHighlight}
                  </div>
                </div>
              </Tilt3DCard>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
