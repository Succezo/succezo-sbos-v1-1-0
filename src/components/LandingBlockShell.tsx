import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useScroll, useTransform, type Variants } from 'framer-motion';
import { SlidersHorizontal } from 'lucide-react';
import type { BlockEntranceMotion, BrandingConfig, LandingBlockCustomization } from '../types';
import {
  computeScrollRelativeStaggerDelayMs,
  getBlockScrollRevealStyle,
  getBlockShellLayoutMeta,
  resolveBlockCustomization,
} from '../utils/landingBlockEngine';

const LUXURY_ENTRANCE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface LandingBlockShellProps {
  sectionId: string;
  sectionName: string;
  blockIndex?: number;
  totalBlocks?: number;
  customization?: LandingBlockCustomization;
  branding: BrandingConfig;
  themeMode: 'dark' | 'light';
  isHero?: boolean;
  isAdminLoggedIn?: boolean;
  onQuickEditBlock?: (sectionId: string) => void;
  children: React.ReactNode;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function resolveViewportAnchorBlockIndex(fallbackIndex: number): number {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Math.max(0, fallbackIndex - 1);
  }
  const nodes = document.querySelectorAll<HTMLElement>('[data-block-index]');
  const vh = window.innerHeight || 900;
  let minVisibleIdx: number | null = null;
  nodes.forEach((el) => {
    const idxVal = Number(el.dataset.blockIndex);
    if (!Number.isFinite(idxVal)) return;
    const rect = el.getBoundingClientRect();
    if (rect.bottom > 0 && rect.top < vh) {
      if (minVisibleIdx === null || idxVal < minVisibleIdx) {
        minVisibleIdx = idxVal;
      }
    }
  });
  return minVisibleIdx !== null ? minVisibleIdx : Math.max(0, fallbackIndex - 1);
}

function buildStaggeredEntranceVariants(params: {
  entrance: BlockEntranceMotion;
  durationMs: number;
  staggerStepMs: number;
  staggerDelayMs: number;
  isHero: boolean;
  reducedMotion: boolean;
}): { container: Variants; item: Variants } {
  const { entrance, durationMs, staggerStepMs, staggerDelayMs, isHero, reducedMotion } = params;

  if (reducedMotion || isHero || entrance === 'none') {
    return {
      container: {
        hidden: { opacity: 1, x: 0, y: 0, scale: 1 },
        visible: { opacity: 1, x: 0, y: 0, scale: 1, transition: { duration: 0 } },
      },
      item: {
        hidden: { opacity: 1, x: 0, y: 0, scale: 1 },
        visible: { opacity: 1, x: 0, y: 0, scale: 1, transition: { duration: 0 } },
      },
    };
  }

  const durationSec = Math.max(0.28, Math.min(1.2, (durationMs || 650) / 1000));
  const delaySec = Math.max(0, Math.min(0.48, (staggerDelayMs || 0) / 1000));
  const childStaggerSec = Math.max(0.045, Math.min(0.14, (staggerStepMs || 60) / 1000));

  let hiddenContainer: Record<string, number> = { opacity: 0, y: 28 };
  let hiddenItem: Record<string, number> = { opacity: 0, y: 18 };

  switch (entrance) {
    case 'slide_left':
      hiddenContainer = { opacity: 0, x: -28, y: 14 };
      hiddenItem = { opacity: 0, x: -16, y: 10 };
      break;
    case 'slide_right':
      hiddenContainer = { opacity: 0, x: 28, y: 14 };
      hiddenItem = { opacity: 0, x: 16, y: 10 };
      break;
    case 'scale_pop':
      hiddenContainer = { opacity: 0, y: 22, scale: 0.96 };
      hiddenItem = { opacity: 0, y: 14, scale: 0.97 };
      break;
    case 'perspective_3d':
      hiddenContainer = { opacity: 0, y: 26, rotateX: 4 };
      hiddenItem = { opacity: 0, y: 16 };
      break;
    case 'fade_up':
    default:
      hiddenContainer = { opacity: 0, y: 28 };
      hiddenItem = { opacity: 0, y: 18 };
      break;
  }

  return {
    container: {
      hidden: hiddenContainer,
      visible: {
        opacity: 1,
        x: 0,
        y: 0,
        scale: 1,
        rotateX: 0,
        transition: {
          duration: durationSec,
          delay: delaySec,
          ease: LUXURY_ENTRANCE_EASE,
          when: 'beforeChildren',
          delayChildren: delaySec + 0.04,
          staggerChildren: childStaggerSec,
        },
      },
    },
    item: {
      hidden: hiddenItem,
      visible: {
        opacity: 1,
        x: 0,
        y: 0,
        scale: 1,
        transition: {
          duration: Math.max(0.32, durationSec * 0.85),
          ease: LUXURY_ENTRANCE_EASE,
        },
      },
    },
  };
}

export const LandingBlockShell: React.FC<LandingBlockShellProps> = ({
  sectionId,
  sectionName,
  blockIndex = 0,
  totalBlocks = 1,
  customization,
  branding,
  themeMode,
  isHero = false,
  isAdminLoggedIn = false,
  onQuickEditBlock,
  children,
}) => {
  const resolved = resolveBlockCustomization(sectionId, customization, branding, themeMode);
  const { config, cssVars, patternClass, hasCustomColors, effectiveHeadingFontStack } = resolved;

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedMotion());
  const [staggerDelayMs, setStaggerDelayMs] = useState<number>(0);
  const [isRevealed, setIsRevealed] = useState<boolean>(
    () =>
      isHero ||
      config.motion.entrance === 'none' ||
      prefersReducedMotion() ||
      typeof IntersectionObserver === 'undefined'
  );
  const shellRef = useRef<HTMLDivElement>(null);

  const rawPerspectiveDeg = Math.max(
    0,
    Math.min(15, Number(config.motion.scrollPerspectiveIntensity ?? 4))
  );
  const activePerspectiveDeg =
    reducedMotion || config.motion.tiltMode === 'force_off' || config.motion.entrance === 'none'
      ? 0
      : rawPerspectiveDeg;

  const { scrollYProgress } = useScroll({
    target: shellRef,
    offset: ['start end', 'end start'],
  });
  const scrollRotateX = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    [activePerspectiveDeg, 0, -activePerspectiveDeg * 0.65]
  );
  const scrollScale = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    [activePerspectiveDeg > 0 ? 0.985 : 1, 1, activePerspectiveDeg > 0 ? 0.992 : 1]
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      const reduced = mq.matches;
      setReducedMotion(reduced);
      if (reduced) {
        setStaggerDelayMs(0);
        setIsRevealed(true);
      }
    };
    setReducedMotion(mq.matches);
    if (mq.matches) {
      setStaggerDelayMs(0);
      setIsRevealed(true);
    }
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (isHero || config.motion.entrance === 'none' || reducedMotion) {
      setStaggerDelayMs(0);
      setIsRevealed(true);
      return undefined;
    }

    const node = shellRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setStaggerDelayMs(0);
      setIsRevealed(true);
      return undefined;
    }

    if (isRevealed) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.intersectionRatio > 0) {
            const vh = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
            const anchorIdx = resolveViewportAnchorBlockIndex(blockIndex);
            const delay = computeScrollRelativeStaggerDelayMs({
              blockIndex,
              staggerStepMs: config.motion.staggerMs ?? 60,
              rectTop: entry.boundingClientRect.top,
              viewportHeight: vh,
              anchorIndex: anchorIdx,
              isHero,
              reducedMotion,
            });
            setStaggerDelayMs(delay);
            setIsRevealed(true);
            observer.unobserve(entry.target);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: 0.08,
        rootMargin: '0px 0px -40px 0px',
      }
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [
    isHero,
    blockIndex,
    config.motion.entrance,
    config.motion.staggerMs,
    reducedMotion,
    isRevealed,
  ]);

  const shellLayoutMeta = getBlockShellLayoutMeta(config.layoutVariant, config.textAlign);

  const revealStyle = getBlockScrollRevealStyle(
    config.motion.entrance,
    config.motion.durationMs,
    isRevealed,
    isHero,
    reducedMotion,
    staggerDelayMs
  );

  const shouldStartVisible =
    isHero || config.motion.entrance === 'none' || reducedMotion;

  const entranceVariants = useMemo(
    () =>
      buildStaggeredEntranceVariants({
        entrance: config.motion.entrance,
        durationMs: config.motion.durationMs,
        staggerStepMs: config.motion.staggerMs ?? 60,
        staggerDelayMs,
        isHero,
        reducedMotion,
      }),
    [
      config.motion.entrance,
      config.motion.durationMs,
      config.motion.staggerMs,
      staggerDelayMs,
      isHero,
      reducedMotion,
    ]
  );

  const mergedStyle: Record<string, string | number> = {
    ...cssVars,
    ...shellLayoutMeta.cssVars,
    '--block-heading-font': effectiveHeadingFontStack,
    '--block-perspective-deg': `${activePerspectiveDeg}deg`,
    '--block-reveal-transition': revealStyle.transition,
    perspective: activePerspectiveDeg > 0 ? '1200px' : 'none',
    willChange: isRevealed || shouldStartVisible ? 'auto' : 'opacity, transform',
  };

  const hasCustomTypography = config.typography.headingStyleOverride !== 'inherit';
  const hasBrandBgTint = !hasCustomColors && Boolean(branding.colorScheme?.backgroundColor);
  const childNodes = React.Children.toArray(children);

  return (
    <motion.div
      ref={shellRef}
      variants={entranceVariants.container}
      initial={shouldStartVisible ? 'visible' : 'hidden'}
      animate={isRevealed ? 'visible' : 'hidden'}
      data-testid={`landing-block-${sectionId}`}
      data-block-id={sectionId}
      data-block-index={String(blockIndex)}
      data-total-blocks={String(totalBlocks)}
      data-stagger-delay-ms={String(staggerDelayMs)}
      data-block-perspective-intensity={String(activePerspectiveDeg)}
      data-block-layout={config.layoutVariant}
      data-block-child-align={shellLayoutMeta.effectiveAlign}
      data-block-surface={config.surfaceStyle}
      data-block-pattern={config.pattern}
      data-block-align={config.textAlign}
      data-block-custom-colors={hasCustomColors ? 'true' : 'false'}
      data-block-custom-typography={hasCustomTypography ? 'true' : 'false'}
      data-block-brand-bg={hasBrandBgTint ? 'custom' : 'default'}
      data-motion-engine="framer-motion-stagger"
      data-revealed={isRevealed ? 'true' : 'false'}
      style={mergedStyle as React.CSSProperties}
      className="ds-block-root group/block relative w-full overflow-x-clip"
    >
      {/* Top Section Divider */}
      {config.dividerTop === 'hairline' && (
        <div className="w-full h-px bg-neutral-200 dark:bg-neutral-800/80" aria-hidden="true" />
      )}
      {config.dividerTop === 'gradient_fade' && (
        <div
          className="w-full h-px"
          style={{
            background: `linear-gradient(90deg, transparent, ${cssVars['--block-accent']}, transparent)`,
          }}
          aria-hidden="true"
        />
      )}
      {config.dividerTop === 'angled' && (
        <div
          className="w-full h-4 bg-gradient-to-r from-transparent via-neutral-500/10 to-transparent"
          style={{ clipPath: 'polygon(0 100%, 100% 0, 100% 100%)' }}
          aria-hidden="true"
        />
      )}

      {/* Pattern Overlay (Rendered non-blocking inside the block surface) */}
      {patternClass && config.patternOpacity > 0 && (
        <div
          aria-hidden="true"
          className={`ds-block-pattern-layer pointer-events-none absolute inset-0 z-[1] ${patternClass}`}
        />
      )}

      {/* Admin Quick-Edit Block Floating Action */}
      {isAdminLoggedIn && onQuickEditBlock && (
        <button
          type="button"
          data-testid={`quick-edit-block-${sectionId}`}
          onClick={() => onQuickEditBlock(sectionId)}
          className="opacity-85 sm:opacity-0 group-hover/block:opacity-100 focus:opacity-100 transition-opacity absolute top-3 right-4 z-30 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-neutral-950/90 dark:bg-white/95 text-white dark:text-neutral-950 border border-neutral-700/80 dark:border-neutral-300 shadow-lg text-[11px] font-medium whitespace-nowrap cursor-pointer"
          title={`Customize ${sectionName} layout, colors, patterns & motion`}
        >
          <SlidersHorizontal className="w-3 h-3" />
          <span>Customize Block · {sectionName}</span>
        </button>
      )}

      {/* Framer Motion Scroll-Based 3D Perspective Tilt, Staggered Cascade & Layout Alignment Layer */}
      <motion.div
        className={`ds-block-inner relative z-[2] w-full flex flex-col ${shellLayoutMeta.layoutClass} ${shellLayoutMeta.childFlexAlignClass}`}
        style={
          activePerspectiveDeg > 0
            ? {
                rotateX: scrollRotateX,
                scale: scrollScale,
                transformPerspective: 1100,
                transformStyle: 'preserve-3d',
              }
            : undefined
        }
      >
        {childNodes.map((child, idx) => (
          <motion.div
            key={idx}
            variants={entranceVariants.item}
            data-block-stagger-item="true"
            className="w-full"
          >
            {child}
          </motion.div>
        ))}
      </motion.div>

      {/* Bottom Section Divider */}
      {config.dividerBottom === 'gradient_fade' && (
        <div
          className="w-full h-px"
          style={{
            background: `linear-gradient(90deg, transparent, ${cssVars['--block-accent']}, transparent)`,
          }}
          aria-hidden="true"
        />
      )}
      {config.dividerBottom === 'angled' && (
        <div
          className="w-full h-4 bg-gradient-to-r from-transparent via-neutral-500/10 to-transparent"
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }}
          aria-hidden="true"
        />
      )}
    </motion.div>
  );
};
