import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Compass,
  Moon,
  Palette,
  Search,
  ShoppingBag,
  Sliders,
  Sun,
  User,
} from 'lucide-react';
import type { BrandingConfig, DesignSystemConfig, NavShellPlacement } from '../types';
import { sanitizeHeaderNavLinks, getContrastingTextColor } from '../utils/brandingTheme';
import { getNavSurfaceStyles as getDesignNavSurfaceStyles } from '../utils/designSystemEngine';

interface Tilt3DCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  enableTilt?: boolean;
  tiltDepthDeg?: number;
  elevation?: 'flat' | 'soft_3d' | 'elevated_glass';
  onClick?: () => void;
}

export const Tilt3DCard: React.FC<Tilt3DCardProps> = ({
  children,
  className = '',
  style,
  enableTilt = true,
  tiltDepthDeg = 6,
  elevation = 'soft_3d',
  onClick,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; gx: number; gy: number; active: boolean }>({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 50,
    active: false,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enableTilt || e.pointerType === 'touch') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const maxDeg = Math.max(1, Math.min(10, tiltDepthDeg || 6));
    const ry = (px - 0.5) * 2 * maxDeg;
    const rx = -(py - 0.5) * 2 * maxDeg;
    setTilt({ rx, ry, gx: Math.round(px * 100), gy: Math.round(py * 100), active: true });
  };

  const handlePointerLeave = () => {
    if (tilt.active) {
      setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
    }
  };

  const elevationClass =
    elevation === 'elevated_glass'
      ? 'backdrop-blur-md shadow-xl dark:shadow-black/40'
      : elevation === 'soft_3d'
      ? 'shadow-md hover:shadow-xl dark:shadow-black/30'
      : 'shadow-none';

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        perspective: '1000px',
        transform: tilt.active
          ? `perspective(1000px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateZ(6px)`
          : 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateZ(0px)',
        ...style,
      }}
      className={`ds-card-3d relative ${elevationClass} ${className}`}
    >
      {enableTilt && tilt.active && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-200"
          style={{
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.14), transparent 58%)`,
          }}
        />
      )}
      {children}
    </div>
  );
};

interface LandingSideNavRailProps {
  side: 'left' | 'right';
  branding: BrandingConfig;
  designSystem: DesignSystemConfig;
  themeMode: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenDesignStudio: () => void;
  onOpenCommandCenter: () => void;
  onOpenCart: () => void;
  cartItemCount: number;
  onOpenAdmin: () => void;
  onOpenBusinessOs?: () => void;
  isAdminLoggedIn: boolean;
}

export const LandingSideNavRail: React.FC<LandingSideNavRailProps> = ({
  side,
  branding,
  designSystem,
  themeMode,
  onToggleTheme,
  onOpenDesignStudio,
  onOpenCommandCenter,
  onOpenCart,
  cartItemCount,
  onOpenAdmin,
  onOpenBusinessOs,
  isAdminLoggedIn,
}) => {
  const navLinks = sanitizeHeaderNavLinks(branding.headerNavLinks);
  const surface = getDesignNavSurfaceStyles(designSystem.navigation, themeMode, branding.accentColor);
  const compact = designSystem.navigation.compactRail;
  const ctaTextColor =
    branding.colorScheme?.buttonTextColor || getContrastingTextColor(branding.accentColor);

  return (
    <motion.aside
      initial={{ x: side === 'left' ? -24 : 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      data-testid={`landing-nav-rail-${side}`}
      style={surface.style as React.CSSProperties}
      className={`hidden lg:flex flex-col justify-between shrink-0 sticky top-0 h-screen z-30 ${
        compact ? 'w-52 px-3' : 'w-64 px-5'
      } py-6 ${
        side === 'left'
          ? 'border-r border-neutral-200 dark:border-neutral-800/80'
          : 'border-l border-neutral-200 dark:border-neutral-800/80'
      } ${surface.className}`}
    >
      <div className="space-y-6 min-w-0">
        <a
          href="#"
          className="flex items-center gap-2.5 text-base font-bold text-neutral-950 dark:text-neutral-100 truncate"
        >
          {branding.logoUrl && (
            <img
              src={branding.logoUrl}
              alt={branding.logoAlt || branding.brandName}
              className="h-7 w-auto object-contain rounded shrink-0"
            />
          )}
          <span className="truncate">{branding.brandName}</span>
        </a>

        <nav className="flex flex-col gap-1" aria-label={`${side} landing navigation`}>
          {navLinks.map((link) => (
            <a
              key={link.id}
              href={link.href}
              className="px-3 py-2 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100/80 dark:hover:bg-neutral-800/70 transition-colors truncate"
            >
              {link.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="space-y-2.5 pt-4 border-t border-neutral-200 dark:border-neutral-800/80">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onToggleTheme}
            className="ds-btn flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-900/80 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer"
          >
            {themeMode === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{themeMode === 'dark' ? 'Light' : 'Dark'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCommandCenter}
            className="ds-btn flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-900/80 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" style={{ color: branding.accentColor }} />
            <span>⌘K</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenCart}
          className="ds-btn w-full flex items-center justify-between px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-900/80 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Cart</span>
          </span>
          <span className="font-mono text-[11px] tabular-nums">{cartItemCount}</span>
        </button>

        <button
          type="button"
          onClick={onOpenDesignStudio}
          className="ds-btn w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100/90 dark:bg-neutral-900 text-xs font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer"
        >
          <Palette className="w-3.5 h-3.5" style={{ color: branding.accentColor }} />
          <span>Design Studio</span>
        </button>

        {onOpenBusinessOs && isAdminLoggedIn && (
          <button
            type="button"
            onClick={onOpenBusinessOs}
            style={{ backgroundColor: branding.accentColor, color: ctaTextColor }}
            className="ds-btn ds-btn-primary w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Open Business OS</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenAdmin}
          className="ds-btn w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-mono text-neutral-700 dark:text-neutral-300 cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Admin Studio</span>
        </button>
      </div>
    </motion.aside>
  );
};

export function isTopBarVisible(placement: NavShellPlacement): boolean {
  return placement === 'top' || placement === 'top_left' || placement === 'top_right';
}

export function getSideRailPlacement(placement: NavShellPlacement): 'left' | 'right' | null {
  if (placement === 'left' || placement === 'top_left') return 'left';
  if (placement === 'right' || placement === 'top_right') return 'right';
  return null;
}

export { User };
