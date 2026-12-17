import React from 'react';
import { CaseStudyItem, BrandingConfig, LandingBlockCustomization } from '../types';
import { ExternalLink, Award } from 'lucide-react';
import { Tilt3DCard } from './Spatial3DPrimitives';
import { resolveDesignSystem } from '../utils/designSystemEngine';
import {
  getBlockGridClass,
  getBlockHeaderAlignment,
  getCardItemElevation,
  resolveBlockCustomization,
} from '../utils/landingBlockEngine';

interface CaseStudiesSectionProps {
  title: string;
  subtitle: string;
  caseStudies: CaseStudyItem[];
  branding: BrandingConfig;
  onOpenInquiry: (client: string) => void;
  blockCustomization?: LandingBlockCustomization;
}

export const CaseStudiesSection: React.FC<CaseStudiesSectionProps> = ({
  title,
  subtitle,
  caseStudies,
  branding,
  onOpenInquiry,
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
    'proof',
    blockCustomization,
    branding,
    branding.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const headerAlign = getBlockHeaderAlignment(blockCfg.textAlign);
  const isSplitBlock = blockCfg.layoutVariant === 'split';
  const gridClass = getBlockGridClass(blockCfg.layoutVariant, blockCfg.columns, 2);

  return (
    <section id="proof" className={`${blockResolved.paddingClass} border-b border-blue-200/70 dark:border-sky-300/15 bg-transparent transition-colors`}>
      <div className={blockResolved.containerClass}>
        <div className={isSplitBlock ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start' : ''}>
          {/* Header */}
          <div className={isSplitBlock ? 'lg:col-span-4 lg:sticky lg:top-24' : `${headerAlign.wrapper} mb-14`}>
            <div className="text-xs font-mono font-bold uppercase mb-2.5 sz-kicker">
              {blockCfg.typography.kickerOverride || 'Act 2 | Proven Performance & Impact'}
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

          {/* Case Study Cards */}
          <div className={`${isSplitBlock ? 'lg:col-span-8' : ''} ${gridClass}`}>
            {caseStudies.map((cs, idx) => {
              const isFeaturedBento =
                (blockCfg.layoutVariant === 'bento' || blockCfg.layoutVariant === 'asymmetric') &&
                idx === 0 &&
                blockCfg.columns !== 1;
              const barPercent = idx % 2 === 0 ? '82%' : '68%';
              const barCls = idx % 2 === 0 ? 'sz-bar-corenge' : 'sz-bar-teal';
              const orbCls = idx % 2 === 0 ? 'sz-orb-corenge' : 'sz-orb-teal';
              return (
                <Tilt3DCard
                  key={cs.id}
                  enableTilt={blockResolved.tiltEnabled}
                  tiltDepthDeg={blockResolved.tiltDepthDeg}
                  elevation={getCardItemElevation(blockCfg.cardAndBorder.cardStyle, ds.spatial3d.cardElevation)}
                  style={{ borderRadius: `${blockCfg.cardAndBorder.radiusPx ?? ds.spatial3d.cardRadiusPx}px` }}
                  className={`${blockResolved.cardClass} ${
                    isFeaturedBento ? 'md:col-span-2' : ''
                  } p-8 sm:p-10 rounded-2xl border transition-all flex flex-col justify-between group`}
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-sky-200/80 mb-6 font-mono">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-7 h-7 rounded-full ${orbCls} inline-flex items-center justify-center text-white shrink-0`}>
                          <Award className="w-3.5 h-3.5" />
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">{cs.client}</span>
                      </div>
                      <span>{cs.year}</span>
                    </div>

                    <div className="mb-5">
                      <div className="text-3xl sm:text-4xl font-extrabold sz-metric-corenge font-mono tabular-nums tracking-tight">
                        {cs.metric}
                      </div>
                      <div className="text-xs font-medium text-slate-600 dark:text-sky-100/75 mt-1">
                        {cs.metricLabel}
                      </div>
                      {/* Signature 3D Luminous Cylindrical Progress Scale */}
                      <div className="mt-3.5 h-3 w-full rounded-full sz-bar-track overflow-hidden p-0.5">
                        <div
                          className={`h-full rounded-full ${barCls}`}
                          style={{ width: barPercent }}
                        />
                      </div>
                    </div>

                    <h3 className="ds-block-heading-override text-xl font-bold text-slate-950 dark:text-white mb-3">
                      {cs.projectTitle}
                    </h3>

                    <p className="text-slate-700 dark:text-sky-100/75 text-sm leading-relaxed mb-6">
                      {cs.summary}
                    </p>
                  </div>

                  <div className="pt-6 border-t border-blue-200/60 dark:border-sky-300/20 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="text-slate-700 dark:text-sky-100/80 font-medium">
                      {cs.deliverable}
                    </div>

                    <button
                      onClick={() => onOpenInquiry(cs.client)}
                      className="ds-btn ds-btn-primary sz-btn-corenge flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Request Brief</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </Tilt3DCard>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
