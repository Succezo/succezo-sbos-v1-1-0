import React from 'react';
import { PricingTierItem, BrandingConfig, LandingBlockCustomization } from '../types';
import { Check } from 'lucide-react';
import { useCurrency } from '../utils/currencyFormatter';
import { getContrastingTextColor } from '../utils/brandingTheme';
import { Tilt3DCard } from './Spatial3DPrimitives';
import { getButtonVariantClasses, resolveDesignSystem } from '../utils/designSystemEngine';
import {
  getBlockGridClass,
  getBlockHeaderAlignment,
  getCardItemElevation,
  resolveBlockCustomization,
} from '../utils/landingBlockEngine';

interface PricingTiersSectionProps {
  title: string;
  subtitle: string;
  pricingTiers: PricingTierItem[];
  branding: BrandingConfig;
  onSelectTier: (tierName: string) => void;
  blockCustomization?: LandingBlockCustomization;
}

export const PricingTiersSection: React.FC<PricingTiersSectionProps> = ({
  title,
  subtitle,
  pricingTiers,
  branding,
  onSelectTier,
  blockCustomization,
}) => {
  const { formatPrice } = useCurrency();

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

  const formatDisplayPrice = (price: string) => {
    if (!price) return formatPrice(0);
    const cleaned = price.replace(/,/g, '');
    const match = cleaned.match(/\d+/);
    if (!match) return price;

    let baseInr = parseFloat(match[0]);
    if (price.includes('$') && baseInr < 100000) {
      baseInr = baseInr * 86.5;
    }
    return formatPrice(baseInr);
  };

  const ds = resolveDesignSystem(branding);
  const btnClasses = getButtonVariantClasses(ds.button.styleVariant, ds.button.hoverEffect);
  const blockResolved = resolveBlockCustomization(
    'pricing',
    blockCustomization,
    branding,
    branding.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const headerAlign = getBlockHeaderAlignment(blockCfg.textAlign);
  const isSplitBlock = blockCfg.layoutVariant === 'split';
  const gridClass = getBlockGridClass(blockCfg.layoutVariant, blockCfg.columns, 3);

  return (
    <section id="pricing" className={`${blockResolved.paddingClass} border-b border-blue-200/70 dark:border-sky-300/15 bg-transparent transition-colors`}>
      <div className={blockResolved.containerClass}>
        <div className={isSplitBlock ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start' : ''}>
          {/* Header */}
          <div className={isSplitBlock ? 'lg:col-span-4 lg:sticky lg:top-24' : `${headerAlign.wrapper} mb-14`}>
            <div className="text-xs font-mono font-bold uppercase mb-2.5 sz-kicker">
              {blockCfg.typography.kickerOverride || 'Act 3 | The Business & Commitments'}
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

          {/* Pricing Cards + Signature Copper-Orange Summary Bar */}
          <div className={`${isSplitBlock ? 'lg:col-span-8' : ''} space-y-6`}>
            <div className={`${gridClass} items-stretch`}>
              {pricingTiers.map((tier, idx) => {
                const isHighlighted = tier.highlighted;
                const accentHex = blockCfg.colors.overrideEnabled
                  ? blockResolved.cssVars['--block-accent']
                  : branding.accentColor;
                const orbCls = isHighlighted ? 'sz-orb-corenge' : idx === 0 ? 'sz-orb-teal' : 'sz-orb-cobalt';
                return (
                  <Tilt3DCard
                    key={tier.id}
                    enableTilt={blockResolved.tiltEnabled}
                    tiltDepthDeg={blockResolved.tiltDepthDeg}
                    elevation={getCardItemElevation(blockCfg.cardAndBorder.cardStyle, ds.spatial3d.cardElevation)}
                    style={{ borderRadius: `${blockCfg.cardAndBorder.radiusPx ?? ds.spatial3d.cardRadiusPx}px` }}
                    className={`${blockResolved.cardClass} ${isHighlighted ? 'sz-callout-corenge' : ''} p-8 sm:p-9 rounded-2xl transition-all flex flex-col justify-between border relative`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-5">
                        <div className={`w-11 h-11 rounded-full ${orbCls} flex items-center justify-center text-white font-mono text-xs font-bold shrink-0`}>
                          0{idx + 1}
                        </div>
                        {isHighlighted && (
                          <span className="text-[11px] font-mono uppercase tracking-widest sz-kicker font-bold">
                            Recommended Mandate
                          </span>
                        )}
                      </div>

                      <h3 className="ds-block-heading-override text-2xl font-bold text-slate-950 dark:text-white mb-1">{tier.name}</h3>
                      <p className="text-xs text-slate-600 dark:text-sky-100/75 mb-6">{tier.tagline}</p>

                      <div className="mb-8 pb-6 border-b border-blue-200/60 dark:border-sky-300/20">
                        <span className="text-3xl sm:text-4xl font-extrabold sz-metric-corenge font-mono tabular-nums">
                          {formatDisplayPrice(tier.price)}
                        </span>
                        <span className="text-xs text-slate-600 dark:text-sky-100/75 ml-2">{tier.billingPeriod}</span>
                      </div>

                      <ul className="space-y-3.5 mb-8">
                        {tier.features.map((feat, fIdx) => (
                          <li key={fIdx} className="flex items-start gap-2.5 text-xs text-slate-800 dark:text-sky-100/85">
                            <Check className="w-4 h-4 text-teal-600 dark:text-teal-300 shrink-0 mt-0.5" />
                            <span className="leading-relaxed">{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      onClick={() => onSelectTier(tier.name)}
                      style={
                        isHighlighted
                          ? {
                              backgroundColor: accentHex,
                              color:
                                branding.colorScheme?.buttonTextColor ||
                                getContrastingTextColor(accentHex),
                              borderColor: accentHex,
                            }
                          : undefined
                      }
                      className={`${btnClasses} ${
                        isHighlighted
                          ? 'ds-btn-primary sz-btn-corenge font-bold'
                          : 'bg-white/80 hover:bg-white text-slate-900 border-blue-200 dark:bg-[#102960]/80 dark:hover:bg-[#16367d] dark:text-white dark:border-sky-300/30 font-semibold'
                      } w-full py-3.5 px-4 text-xs rounded-xl transition-all cursor-pointer border hover:brightness-110 active:scale-[0.98] whitespace-nowrap shrink-0 text-center`}
                    >
                      {tier.ctaText}
                    </button>
                  </Tilt3DCard>
                );
              })}
            </div>

            {/* Signature Copper-Orange Summary Banner (Mirrors Act 3 Slide 10) */}
            <div className="sz-callout-corenge rounded-2xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <p className="text-slate-900 dark:text-white font-semibold">
                Value expands <span className="sz-metric-corenge font-bold">as teams activate additional modules, branches, and AI chiefs.</span>
              </p>
              <span className="text-xs font-mono text-slate-600 dark:text-sky-100/75 whitespace-nowrap shrink-0">
                Hosted Cloud or Self-Hosted VPC
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
