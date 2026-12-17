import React, { useState, useEffect } from 'react';
import { BrandingConfig, CountdownTimerConfig, LandingBlockCustomization } from '../types';
import { Clock, ShieldCheck, Flame, ArrowRight, Award } from 'lucide-react';
import { Tilt3DCard } from './Spatial3DPrimitives';
import { getButtonVariantClasses, resolveDesignSystem } from '../utils/designSystemEngine';
import {
  getBlockHeaderAlignment,
  getCardItemElevation,
  resolveBlockCustomization,
} from '../utils/landingBlockEngine';

interface LuxuryCountdownTimerProps {
  config: CountdownTimerConfig;
  accentColor?: string;
  onReserveClick?: () => void;
  branding?: BrandingConfig;
  blockCustomization?: LandingBlockCustomization;
}

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isExpired: boolean;
}

export const LuxuryCountdownTimer: React.FC<LuxuryCountdownTimerProps> = ({
  config,
  accentColor = '#FF6B1A',
  onReserveClick,
  branding,
  blockCustomization,
}) => {
  const calculateTimeRemaining = (): TimeRemaining => {
    const target = new Date(config.targetDate).getTime();
    const now = Date.now();
    const diff = target - now;

    if (diff <= 0) {
      return { days: 0, hours: 0, minutes: 0, seconds: 0, isExpired: true };
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    return { days, hours, minutes, seconds, isExpired: false };
  };

  const [timeLeft, setTimeLeft] = useState<TimeRemaining>(calculateTimeRemaining);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeRemaining());
    }, 1000);

    return () => clearInterval(timer);
  }, [config.targetDate]);

  if (!config.enabled) return null;

  const ds = resolveDesignSystem(branding);
  const btnClasses = getButtonVariantClasses(ds.button.styleVariant, ds.button.hoverEffect);
  const blockResolved = resolveBlockCustomization(
    'countdown_timer',
    blockCustomization,
    branding,
    branding?.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const headerAlign = getBlockHeaderAlignment(blockCfg.textAlign);
  const resolvedAccent = blockCfg.colors.overrideEnabled ? blockResolved.cssVars['--block-accent'] : accentColor;
  const isSplitBlock = blockCfg.layoutVariant === 'split' || blockCfg.layoutVariant === 'asymmetric';

  const totalSlots = config.allocationSlotsTotal || 6;
  const claimedSlots = config.allocationSlotsClaimed || 4;
  const remainingSlots = Math.max(0, totalSlots - claimedSlots);
  const percentageClaimed = Math.min(100, Math.round((claimedSlots / totalSlots) * 100));

  const formatDigit = (num: number) => num.toString().padStart(2, '0');

  return (
    <section className={`relative w-full ${blockResolved.paddingClass} bg-transparent border-y border-blue-200/70 dark:border-sky-300/15 text-slate-950 dark:text-white overflow-hidden transition-colors`}>
      {/* Background Ambient Glow */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] rounded-full blur-[120px] opacity-15 pointer-events-none"
        style={{ backgroundColor: resolvedAccent }}
      />

      <div className={`relative ${blockResolved.containerClass}`}>
        <div className={isSplitBlock ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center' : ''}>
          {/* Header Ribbon */}
          <div
            className={
              isSplitBlock
                ? 'lg:col-span-5 flex flex-col items-start text-left'
                : `${headerAlign.wrapper} mb-10 flex flex-col ${
                    blockCfg.textAlign === 'left'
                      ? 'items-start'
                      : blockCfg.textAlign === 'right'
                      ? 'items-end'
                      : 'items-center'
                  }`
            }
          >
            <div className="flex items-center gap-2 text-xs font-mono tracking-[0.25em] uppercase text-neutral-600 dark:text-neutral-400 mb-3">
              <Clock className="w-3.5 h-3.5" style={{ color: resolvedAccent }} />
              <span>{blockCfg.typography.kickerOverride || config.badge || 'Limited Salon Allocation Window'}</span>
            </div>

            <h3
              className={`ds-block-heading-override text-2xl md:text-4xl font-serif font-light tracking-tight max-w-2xl mb-3 text-neutral-950 dark:text-white ${
                blockCfg.typography.headingGradient ? 'ds-gradient-heading' : ''
              }`}
              style={
                blockCfg.typography.headingGradient
                  ? {
                      backgroundImage: `linear-gradient(120deg, ${blockResolved.cssVars['--block-heading']}, ${resolvedAccent})`,
                    }
                  : undefined
              }
            >
              {config.title}
            </h3>

            <p className={`text-sm md:text-base text-neutral-700 dark:text-neutral-400 max-w-xl font-light ${isSplitBlock ? 'mb-6' : headerAlign.subtitle}`}>
              {config.subtitle}
            </p>

            {isSplitBlock && (
              <button
                onClick={onReserveClick}
                disabled={timeLeft.isExpired || remainingSlots === 0}
                className={`${btnClasses} ds-btn-primary sz-btn-corenge inline-flex items-center justify-center gap-3 px-8 py-3.5 text-xs font-mono uppercase tracking-[0.18em] text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer rounded-xl`}
                style={{ backgroundColor: resolvedAccent }}
              >
                <span>{config.ctaText || 'Request Priority Allocation Pass'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className={isSplitBlock ? 'lg:col-span-7' : ''}>
            {/* Central Digital Timepiece Grid */}
            <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2 md:gap-5 ${isSplitBlock ? 'mb-6' : 'max-w-3xl mx-auto mb-10'}`}>
              {[
                { label: 'DAYS', value: formatDigit(timeLeft.days) },
                { label: 'HOURS', value: formatDigit(timeLeft.hours) },
                { label: 'MINUTES', value: formatDigit(timeLeft.minutes) },
                { label: 'SECONDS', value: formatDigit(timeLeft.seconds) },
              ].map((item, index) => (
                <Tilt3DCard
                  key={index}
                  enableTilt={blockResolved.tiltEnabled}
                  tiltDepthDeg={blockResolved.tiltDepthDeg}
                  elevation={getCardItemElevation(blockCfg.cardAndBorder.cardStyle, 'soft_3d')}
                  className={`${blockResolved.cardClass} relative flex flex-col items-center justify-center p-4 md:p-6 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 backdrop-blur-sm group hover:border-neutral-400 dark:hover:border-neutral-700 transition-colors shadow-sm dark:shadow-none rounded-lg`}
                >
                  <div
                    className="absolute top-0 left-0 w-3 h-[2px]"
                    style={{ backgroundColor: resolvedAccent }}
                  />
                  <div
                    className={`text-3xl md:text-6xl font-serif font-light tracking-tight tabular-nums mb-1 ${
                      item.label === 'SECONDS' ? '' : 'text-neutral-950 dark:text-white'
                    }`}
                    style={item.label === 'SECONDS' ? { color: resolvedAccent } : undefined}
                  >
                    {item.value}
                  </div>
                  <span className="text-[10px] md:text-xs font-mono tracking-[0.2em] uppercase text-neutral-600 dark:text-neutral-400">
                    {item.label}
                  </span>
                </Tilt3DCard>
              ))}
            </div>

            {/* Allocation Scarcity Meter */}
            <div className={`${blockResolved.cardClass} ${isSplitBlock ? '' : 'max-w-xl mx-auto mb-10'} p-5 sz-callout-corenge rounded-2xl`}>
              <div className="flex items-center justify-between text-xs font-mono mb-2.5">
                <span className="flex items-center gap-1.5 text-slate-800 dark:text-sky-100">
                  <span className="text-slate-600 dark:text-sky-200/80 uppercase tracking-wider">Remaining Custody Slots:</span>
                  <strong className="text-slate-950 dark:text-white font-mono">{remainingSlots} of {totalSlots}</strong>
                </span>
                <span className="sz-metric-corenge font-mono tracking-wider font-bold">{percentageClaimed}% Allocated</span>
              </div>

              {/* Signature 3D Cylindrical Coral-Orange Track Bar */}
              <div className="w-full h-3 sz-bar-track overflow-hidden rounded-full p-0.5">
                <div
                  className="h-full rounded-full sz-bar-corenge transition-all duration-1000 ease-out"
                  style={{ width: `${percentageClaimed}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 dark:text-sky-200/75 mt-2.5">
                <span>Verified Diplomatic Escrow</span>
                <span>{config.highlightNote || 'Allocation passes granted in chronological sequence'}</span>
              </div>
            </div>

            {/* Action Button (Centered/Standard layout) */}
            {!isSplitBlock && (
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <button
                  onClick={onReserveClick}
                  disabled={timeLeft.isExpired || remainingSlots === 0}
                  className={`${btnClasses} ds-btn-primary sz-btn-corenge w-full sm:w-auto inline-flex items-center justify-center gap-3 px-8 py-3.5 text-xs font-mono uppercase tracking-[0.18em] text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer rounded-xl`}
                  style={{ backgroundColor: resolvedAccent }}
                >
                  <span>{config.ctaText || 'Request Priority Allocation Pass'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
