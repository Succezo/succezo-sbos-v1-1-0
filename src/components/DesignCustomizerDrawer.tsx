import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Box,
  Check,
  Download,
  Layout,
  Monitor,
  Palette,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import type {
  BrandingConfig,
  ButtonHoverEffect,
  ButtonStyleVariant,
  DesignFontFamily,
  DesignSystemConfig,
  FontColorPatternMode,
  HeadingLevelKey,
  HeadingLevelStyle,
  NavShellPattern,
  NavShellPlacement,
  SectionVisibility,
} from '../types';
import {
  DEFAULT_DESIGN_SYSTEM,
  DEFAULT_DESIGN_SYSTEM_NAME,
  DESIGN_FONT_OPTIONS,
  DESIGN_FULL_PRESETS,
  FONT_COLOR_PATTERN_PRESETS,
  getButtonVariantClasses,
  getFontCssStack,
  resolveDesignSystem,
  resolveHeadingColorCss,
} from '../utils/designSystemEngine';
import {
  mergeBlockCustomization,
  resolveBlockCustomization,
} from '../utils/landingBlockEngine';
import { getContrastingTextColor } from '../utils/brandingTheme';
import { normalizeHexColor } from '../utils/fieldValidation';
import {
  BlockLayoutVisualControl,
  BlockPatternVisualGallery,
} from './BlockStudioVisualControls';

interface DesignCustomizerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  branding: BrandingConfig;
  onUpdateBranding: (updated: BrandingConfig) => void;
  themeMode: 'dark' | 'light';
  onToggleTheme?: () => void;
  contextLabel?: 'Landing Page' | 'Business OS Workspace';
  sections?: SectionVisibility[];
  onUpdateSections?: (sections: SectionVisibility[]) => void;
  onSyncGlobalBrand?: () => {
    syncedColorsCount: number;
    syncedTypographyCount: number;
    skippedColorOverrideIds: string[];
    skippedTypographyOverrideIds: string[];
  } | void;
}

type CustomizerTab = 'buttons' | 'typography' | 'colors' | 'navigation' | 'blocks' | 'spatial';

const HEADING_LEVELS: { key: HeadingLevelKey; label: string; sample: string }[] = [
  { key: 'h1', label: 'H1 · Hero Display', sample: 'Command Every Operation' },
  { key: 'h2', label: 'H2 · Section Title', sample: 'Modular Architecture' },
  { key: 'h3', label: 'H3 · Card Heading', sample: 'Real-Time Analytics' },
  { key: 'h4', label: 'H4 · Sub-Heading', sample: 'Operational Metrics' },
  { key: 'h5', label: 'H5 · Kicker / Micro', sample: 'Verified Compliance' },
];

const NAV_PLACEMENT_OPTIONS: {
  id: NavShellPlacement;
  label: string;
  desc: string;
}[] = [
  { id: 'top', label: 'Top Bar Only', desc: 'Classic full-width horizontal navbar' },
  { id: 'left', label: 'Left Rail Only', desc: 'Dedicated left vertical navigation rail' },
  { id: 'right', label: 'Right Rail Only', desc: 'Ergonomic right-hand vertical rail' },
  { id: 'top_left', label: 'Top + Left Rail', desc: 'Combined header bar with left dock' },
  { id: 'top_right', label: 'Top + Right Rail', desc: 'Combined header bar with right dock' },
];

const NAV_PATTERN_OPTIONS: { id: NavShellPattern; label: string }[] = [
  { id: 'solid', label: 'Solid Matte' },
  { id: 'glass', label: 'Frosted Glass' },
  { id: 'dots', label: 'Dot Matrix' },
  { id: 'grid', label: 'Hairline Grid' },
  { id: 'mesh', label: 'Ambient Mesh' },
];

export const DesignCustomizerDrawer: React.FC<DesignCustomizerDrawerProps> = ({
  isOpen,
  onClose,
  branding,
  onUpdateBranding,
  themeMode,
  onToggleTheme,
  contextLabel = 'Landing Page',
  sections,
  onUpdateSections,
  onSyncGlobalBrand,
}) => {
  const [activeTab, setActiveTab] = useState<CustomizerTab>('buttons');
  const [activeHeading, setActiveHeading] = useState<HeadingLevelKey>('h1');
  const [selectedStudioBlockId, setSelectedStudioBlockId] = useState<string>(
    sections?.[0]?.id || 'hero'
  );
  const [syncMessage, setSyncMessage] = useState<string>('');

  const ds = resolveDesignSystem(branding);
  const hasBlockStudioControls = Boolean(sections && sections.length > 0 && onUpdateSections);
  const targetBlock =
    sections?.find((s) => s.id === selectedStudioBlockId) || sections?.[0];
  const targetBlockId = targetBlock?.id || 'hero';
  const targetBlockCfg = mergeBlockCustomization(targetBlockId, targetBlock?.customization);
  const targetBlockResolved = resolveBlockCustomization(
    targetBlockId,
    targetBlockCfg,
    branding,
    themeMode
  );

  const commitDesignSystem = (updater: (prev: DesignSystemConfig) => DesignSystemConfig) => {
    const nextDs = updater(ds);
    onUpdateBranding({
      ...branding,
      designSystem: nextDs,
    });
  };

  const updateHeading = (level: HeadingLevelKey, patch: Partial<HeadingLevelStyle>) => {
    commitDesignSystem((prev) => ({
      ...prev,
      headings: {
        ...prev.headings,
        [level]: { ...prev.headings[level], ...patch },
      },
    }));
  };

  const handleExportDesignJson = () => {
    const payload = JSON.stringify(ds, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `succezo-design-system-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeHeadingCfg = ds.headings[activeHeading];
  const headingColorPreview = resolveHeadingColorCss(
    activeHeadingCfg.colorMode,
    ds.fontColors,
    themeMode
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="design-customizer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          data-testid="design-customizer-drawer"
          className="fixed inset-0 z-[90] flex justify-end bg-black/50 backdrop-blur-xs"
        >
          <div className="flex-1" onClick={onClose} />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="w-full max-w-lg h-full bg-white dark:bg-neutral-950 border-l border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col overflow-hidden text-neutral-950 dark:text-neutral-100"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 shrink-0" style={{ color: branding.accentColor }} />
                  <h2 className="text-sm font-bold truncate">Live Design &amp; Layout Studio</h2>
                </div>
                <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                  Design: {DESIGN_FULL_PRESETS.find((p) => p.id === ds.fontColors.presetId)?.name || FONT_COLOR_PATTERN_PRESETS.find((p) => p.id === ds.fontColors.presetId)?.name || DEFAULT_DESIGN_SYSTEM_NAME} · {contextLabel} · Scope: {ds.applyScope === 'whole_app' ? 'Whole Application' : 'Landing Page'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {onToggleTheme && (
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-[11px] font-mono hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    {themeMode === 'dark' ? 'Light' : 'Dark'}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="close-design-customizer-btn"
                  onClick={onClose}
                  className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                  aria-label="Close Design Studio"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scope & Tab Navigation */}
            <div className="px-5 py-2.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-neutral-600 dark:text-neutral-400">Apply Styles To:</span>
                <div className="inline-flex p-0.5 rounded-lg bg-neutral-200/70 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800">
                  <button
                    type="button"
                    data-testid="ds-scope-whole-app"
                    onClick={() => commitDesignSystem((p) => ({ ...p, applyScope: 'whole_app' }))}
                    className={`px-2.5 py-1 rounded-md text-[11px] cursor-pointer transition-colors ${
                      ds.applyScope === 'whole_app'
                        ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    Whole App
                  </button>
                  <button
                    type="button"
                    data-testid="ds-scope-landing-only"
                    onClick={() => commitDesignSystem((p) => ({ ...p, applyScope: 'landing_only' }))}
                    className={`px-2.5 py-1 rounded-md text-[11px] cursor-pointer transition-colors ${
                      ds.applyScope === 'landing_only'
                        ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    Landing Only
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    { id: 'buttons', label: 'Buttons', icon: Sliders },
                    { id: 'typography', label: 'H1–H5 Fonts', icon: Type },
                    { id: 'colors', label: '1–3 Colors', icon: Palette },
                    { id: 'navigation', label: 'Navigation', icon: Layout },
                    ...(hasBlockStudioControls
                      ? [{ id: 'blocks' as const, label: 'Block Patterns', icon: Sparkles }]
                      : []),
                    { id: 'spatial', label: '3D & Presets', icon: Box },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-testid={`ds-tab-${tab.id}`}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                          : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200/70 dark:hover:bg-neutral-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* TAB 1: BUTTONS & HOVER BOUNCE */}
              {activeTab === 'buttons' && (
                <div className="space-y-5">
                  <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 space-y-3">
                    <div className="text-[11px] font-mono text-neutral-500">Live Interactive Button Preview (Hover &amp; Click)</div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        style={{
                          backgroundColor: branding.accentColor,
                          color: getContrastingTextColor(branding.accentColor),
                        }}
                        className={`${getButtonVariantClasses(
                          ds.button.styleVariant,
                          ds.button.hoverEffect
                        )} ds-btn-primary px-5 py-2.5 text-xs font-semibold cursor-pointer`}
                      >
                        Primary Action CTA
                      </button>
                      <button
                        type="button"
                        className={`${getButtonVariantClasses(
                          ds.button.styleVariant,
                          ds.button.hoverEffect
                        )} px-4 py-2.5 text-xs font-medium border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 cursor-pointer`}
                      >
                        Secondary Action
                      </button>
                    </div>
                  </div>

                  {/* Button Radius */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">Button Corner Radius</span>
                      <span className="font-mono tabular-nums text-neutral-500">
                        {ds.button.radiusPx >= 9999 ? 'Full Pill (9999px)' : `${ds.button.radiusPx}px`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={32}
                      step={1}
                      data-testid="ds-button-radius-slider"
                      value={Math.min(32, ds.button.radiusPx)}
                      onChange={(e) =>
                        commitDesignSystem((p) => ({
                          ...p,
                          button: { ...p.button, radiusPx: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                    <div className="grid grid-cols-5 gap-1.5">
                      {[
                        { label: 'Sharp', px: 0 },
                        { label: 'Subtle', px: 6 },
                        { label: 'Rounded', px: 12 },
                        { label: 'Soft', px: 20 },
                        { label: 'Full Pill', px: 9999 },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            commitDesignSystem((p) => ({
                              ...p,
                              button: { ...p.button, radiusPx: preset.px },
                            }))
                          }
                          className={`px-2 py-1.5 rounded-md border text-[11px] font-mono cursor-pointer ${
                            ds.button.radiusPx === preset.px
                              ? 'border-amber-500 bg-amber-500/15 font-semibold'
                              : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Button Style Variant */}
                  <div className="space-y-2">
                    <span className="text-xs font-semibold block">Button Surface Style</span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'solid', label: 'Solid Flat' },
                          { id: 'tactile_3d', label: '3D Tactile' },
                          { id: 'glass', label: 'Frosted Glass' },
                          { id: 'outline', label: 'Outline Wire' },
                          { id: 'gradient', label: 'Color 2→3 Gradient' },
                        ] as { id: ButtonStyleVariant; label: string }[]
                      ).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          data-testid={`ds-btn-style-${v.id}`}
                          onClick={() =>
                            commitDesignSystem((p) => ({
                              ...p,
                              button: { ...p.button, styleVariant: v.id },
                            }))
                          }
                          className={`px-3 py-2 rounded-lg border text-xs text-left cursor-pointer ${
                            ds.button.styleVariant === v.id
                              ? 'border-amber-500 bg-amber-500/15 font-semibold'
                              : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                          }`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Hover Bounce & Spring Intensity */}
                  <div className="space-y-2">
                    <span className="text-xs font-semibold block">Hover Bounce Animation</span>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'none', label: 'Static (No Motion)' },
                          { id: 'lift', label: 'Crisp Hover Lift' },
                          { id: 'spring_bounce', label: 'Spring Bounce' },
                          { id: 'pop_3d', label: '3D Z-Pop' },
                        ] as { id: ButtonHoverEffect; label: string }[]
                      ).map((fx) => (
                        <button
                          key={fx.id}
                          type="button"
                          data-testid={`ds-btn-hover-${fx.id}`}
                          onClick={() =>
                            commitDesignSystem((p) => ({
                              ...p,
                              button: { ...p.button, hoverEffect: fx.id },
                            }))
                          }
                          className={`px-3 py-2 rounded-lg border text-xs text-left cursor-pointer ${
                            ds.button.hoverEffect === fx.id
                              ? 'border-amber-500 bg-amber-500/15 font-semibold'
                              : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                          }`}
                        >
                          {fx.label}
                        </button>
                      ))}
                    </div>
                    <div className="pt-2">
                      <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500">
                        <span>Spring Bounce Intensity</span>
                        <span className="tabular-nums">{ds.button.bounceIntensity.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={2.0}
                        step={0.1}
                        value={ds.button.bounceIntensity}
                        onChange={(e) =>
                          commitDesignSystem((p) => ({
                            ...p,
                            button: { ...p.button, bounceIntensity: Number(e.target.value) },
                          }))
                        }
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: H1-H5 TYPOGRAPHY */}
              {activeTab === 'typography' && (
                <div className="space-y-4">
                  {/* Body Font Selector */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold block">Body Copy Font Family</label>
                    <select
                      data-testid="ds-body-font-select"
                      value={ds.bodyFont}
                      onChange={(e) =>
                        commitDesignSystem((p) => ({
                          ...p,
                          bodyFont: e.target.value as DesignFontFamily,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs cursor-pointer"
                    >
                      {DESIGN_FONT_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label} ({f.category})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* H1 - H5 Level Selector */}
                  <div className="space-y-2">
                    <span className="text-xs font-semibold block">Select Heading Level (H1 to H5)</span>
                    <div className="grid grid-cols-5 gap-1.5">
                      {HEADING_LEVELS.map((lvl) => (
                        <button
                          key={lvl.key}
                          type="button"
                          data-testid={`ds-heading-select-${lvl.key}`}
                          onClick={() => setActiveHeading(lvl.key)}
                          className={`py-2 rounded-lg border text-xs font-mono uppercase cursor-pointer ${
                            activeHeading === lvl.key
                              ? 'border-amber-500 bg-amber-500/15 font-bold'
                              : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                          }`}
                        >
                          {lvl.key}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Live Specimen for Selected Heading */}
                  <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 space-y-1">
                    <div className="text-[10px] font-mono text-neutral-500">
                      {HEADING_LEVELS.find((l) => l.key === activeHeading)?.label} Preview
                    </div>
                    <div
                      style={{
                        fontFamily: getFontCssStack(activeHeadingCfg.fontFamily),
                        fontWeight: activeHeadingCfg.weight,
                        fontSize: `${Math.round(22 * activeHeadingCfg.scale)}px`,
                        color: headingColorPreview.isGradient ? undefined : headingColorPreview.color,
                        backgroundImage: headingColorPreview.isGradient
                          ? headingColorPreview.backgroundImage
                          : undefined,
                      }}
                      className={headingColorPreview.isGradient ? 'ds-gradient-heading leading-tight' : 'leading-tight'}
                    >
                      {HEADING_LEVELS.find((l) => l.key === activeHeading)?.sample}
                    </div>
                  </div>

                  {/* Controls for Active Heading */}
                  <div className="space-y-3 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800">
                    <div>
                      <label className="text-xs font-medium block mb-1">
                        {activeHeading.toUpperCase()} Font Family
                      </label>
                      <select
                        data-testid={`ds-${activeHeading}-font-select`}
                        value={activeHeadingCfg.fontFamily}
                        onChange={(e) =>
                          updateHeading(activeHeading, {
                            fontFamily: e.target.value as DesignFontFamily,
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs cursor-pointer"
                      >
                        {DESIGN_FONT_OPTIONS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label} · {f.category}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium block mb-1">Weight</label>
                        <select
                          value={activeHeadingCfg.weight}
                          onChange={(e) =>
                            updateHeading(activeHeading, {
                              weight: Number(e.target.value) as HeadingLevelStyle['weight'],
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-mono"
                        >
                          {[400, 500, 600, 700, 800].map((w) => (
                            <option key={w} value={w}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-medium block mb-1">Tracking</label>
                        <select
                          value={activeHeadingCfg.letterSpacing}
                          onChange={(e) =>
                            updateHeading(activeHeading, {
                              letterSpacing: e.target.value as HeadingLevelStyle['letterSpacing'],
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs"
                        >
                          <option value="tighter">Tighter (-0.04em)</option>
                          <option value="tight">Tight (-0.02em)</option>
                          <option value="normal">Normal (0em)</option>
                          <option value="wide">Wide (+0.03em)</option>
                          <option value="wider">Wider (+0.07em)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500">
                        <span>{activeHeading.toUpperCase()} Size Multiplier</span>
                        <span className="tabular-nums">{activeHeadingCfg.scale.toFixed(2)}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.85}
                        max={1.35}
                        step={0.05}
                        value={activeHeadingCfg.scale}
                        onChange={(e) =>
                          updateHeading(activeHeading, { scale: Number(e.target.value) })
                        }
                        className="w-full accent-amber-500 cursor-pointer"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium block mb-1.5">
                        {activeHeading.toUpperCase()} Font Color Pattern (Slots 1–3)
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'solid_1', label: 'Color 1' },
                            { id: 'solid_2', label: 'Color 2' },
                            { id: 'solid_3', label: 'Color 3' },
                            { id: 'gradient_1_2', label: '1 → 2 Gradient' },
                            { id: 'gradient_1_2_3', label: '1 → 2 → 3 Tri' },
                          ] as { id: FontColorPatternMode; label: string }[]
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            data-testid={`ds-${activeHeading}-colormode-${mode.id}`}
                            onClick={() => updateHeading(activeHeading, { colorMode: mode.id })}
                            className={`px-2 py-1.5 rounded-md border text-[11px] font-mono cursor-pointer ${
                              activeHeadingCfg.colorMode === mode.id
                                ? 'border-amber-500 bg-amber-500/15 font-semibold'
                                : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: 1-TO-3 FONT COLOR SLOTS */}
              {activeTab === 'colors' && (
                <div className="space-y-5">
                  <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
                    <span className="text-xs font-semibold block">
                      Font Color Pattern Slots (1 to 3)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {(
                        [
                          { key: 'color1', label: 'Color 1 · Primary' },
                          { key: 'color2', label: 'Color 2 · Accent' },
                          { key: 'color3', label: 'Color 3 · Highlight' },
                        ] as const
                      ).map((slot) => (
                        <div
                          key={slot.key}
                          className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1.5"
                        >
                          <span className="text-[11px] font-mono text-neutral-500 block">
                            {slot.label}
                          </span>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              data-testid={`ds-font-${slot.key}-picker`}
                              value={normalizeHexColor(ds.fontColors[slot.key], '#D4AF37')}
                              onChange={(e) =>
                                commitDesignSystem((p) => ({
                                  ...p,
                                  fontColors: {
                                    ...p.fontColors,
                                    [slot.key]: e.target.value,
                                    presetId: 'custom',
                                  },
                                }))
                              }
                              className="w-8 h-8 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer bg-transparent"
                            />
                            <input
                              type="text"
                              maxLength={7}
                              value={ds.fontColors[slot.key]}
                              onChange={(e) =>
                                commitDesignSystem((p) => ({
                                  ...p,
                                  fontColors: {
                                    ...p.fontColors,
                                    [slot.key]: e.target.value,
                                    presetId: 'custom',
                                  },
                                }))
                              }
                              onBlur={(e) =>
                                commitDesignSystem((p) => ({
                                  ...p,
                                  fontColors: {
                                    ...p.fontColors,
                                    [slot.key]: normalizeHexColor(e.target.value, '#D4AF37'),
                                  },
                                }))
                              }
                              className="w-full px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-[11px] font-mono"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Curated 3-Color Palettes */}
                  <div className="space-y-2">
                    <span className="text-xs font-semibold block">Curated 3-Color Patterns</span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {FONT_COLOR_PATTERN_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            commitDesignSystem((p) => ({
                              ...p,
                              fontColors: {
                                color1: preset.color1,
                                color2: preset.color2,
                                color3: preset.color3,
                                presetId: preset.id,
                              },
                            }))
                          }
                          className={`p-3 rounded-lg border text-left flex items-center justify-between gap-2 cursor-pointer ${
                            ds.fontColors.presetId === preset.id
                              ? 'border-amber-500 bg-amber-500/10'
                              : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                          }`}
                        >
                          <span className="text-xs font-medium truncate">{preset.name}</span>
                          <span className="flex items-center gap-1 shrink-0">
                            {[preset.color1, preset.color2, preset.color3].map((c, idx) => (
                              <span
                                key={idx}
                                className="w-4 h-4 rounded-full border border-neutral-300 dark:border-neutral-700"
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Batch Apply to All H1-H5 */}
                  <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2">
                    <span className="text-xs font-semibold block">
                      Quick Apply Pattern Across All H1–H5 Headings
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'solid_1', label: 'All Color 1' },
                          { id: 'gradient_1_2', label: 'All 1→2 Gradient' },
                          { id: 'gradient_1_2_3', label: 'All 1→2→3 Tri-Tone' },
                        ] as { id: FontColorPatternMode; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            commitDesignSystem((p) => ({
                              ...p,
                              headings: {
                                h1: { ...p.headings.h1, colorMode: opt.id },
                                h2: { ...p.headings.h2, colorMode: opt.id },
                                h3: { ...p.headings.h3, colorMode: opt.id },
                                h4: { ...p.headings.h4, colorMode: opt.id },
                                h5: { ...p.headings.h5, colorMode: opt.id },
                              },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-[11px] font-mono cursor-pointer"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: NAVIGATION SHELL COMBINATIONS & PATTERNS */}
              {activeTab === 'navigation' && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <span className="text-xs font-semibold block">
                      Navigation Shell Combination (Desktop &amp; Responsive Drawer)
                    </span>
                    <div className="space-y-2">
                      {NAV_PLACEMENT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`ds-nav-placement-${opt.id}`}
                          onClick={() =>
                            commitDesignSystem((p) => ({
                              ...p,
                              navigation: { ...p.navigation, placement: opt.id },
                            }))
                          }
                          className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer ${
                            ds.navigation.placement === opt.id
                              ? 'border-amber-500 bg-amber-500/12'
                              : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold">{opt.label}</div>
                            <div className="text-[11px] text-neutral-500">{opt.desc}</div>
                          </div>
                          {ds.navigation.placement === opt.id && (
                            <Check className="w-4 h-4 text-amber-500 shrink-0" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold block">Navigation Surface Pattern</span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {NAV_PATTERN_OPTIONS.map((pat) => (
                        <button
                          key={pat.id}
                          type="button"
                          data-testid={`ds-nav-pattern-${pat.id}`}
                          onClick={() =>
                            commitDesignSystem((p) => ({
                              ...p,
                              navigation: { ...p.navigation, pattern: pat.id },
                            }))
                          }
                          className={`px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                            ds.navigation.pattern === pat.id
                              ? 'border-amber-500 bg-amber-500/15 font-semibold'
                              : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                          }`}
                        >
                          {pat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                      <span className="text-[11px] font-mono text-neutral-500 block">
                        Nav Surface Tint
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={normalizeHexColor(
                            ds.navigation.surfaceColor,
                            themeMode === 'light' ? '#FFFFFF' : '#09090B'
                          )}
                          onChange={(e) =>
                            commitDesignSystem((p) => ({
                              ...p,
                              navigation: { ...p.navigation, surfaceColor: e.target.value },
                            }))
                          }
                          className="w-8 h-8 rounded cursor-pointer bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            commitDesignSystem((p) => ({
                              ...p,
                              navigation: { ...p.navigation, surfaceColor: '' },
                            }))
                          }
                          className="text-[11px] font-mono text-neutral-500 underline cursor-pointer"
                        >
                          Auto
                        </button>
                      </div>
                    </div>

                    <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                      <span className="text-[11px] font-mono text-neutral-500 block">
                        Pattern Accent Tint
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={normalizeHexColor(
                            ds.navigation.accentHighlight || branding.accentColor,
                            '#D4AF37'
                          )}
                          onChange={(e) =>
                            commitDesignSystem((p) => ({
                              ...p,
                              navigation: { ...p.navigation, accentHighlight: e.target.value },
                            }))
                          }
                          className="w-8 h-8 rounded cursor-pointer bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            commitDesignSystem((p) => ({
                              ...p,
                              navigation: { ...p.navigation, accentHighlight: '' },
                            }))
                          }
                          className="text-[11px] font-mono text-neutral-500 underline cursor-pointer"
                        >
                          Brand
                        </button>
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center justify-between p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold">Compact Navigation Rail</div>
                      <div className="text-[11px] text-neutral-500">
                        Slimmer sidebar width on desktop viewports
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={ds.navigation.compactRail}
                      onChange={(e) =>
                        commitDesignSystem((p) => ({
                          ...p,
                          navigation: { ...p.navigation, compactRail: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-amber-500"
                    />
                  </label>
                </div>
              )}

              {/* TAB 5A: PER-BLOCK PATTERNS & LAYOUTS */}
              {activeTab === 'blocks' && hasBlockStudioControls && sections && onUpdateSections && targetBlock && (
                <div className="space-y-5" data-testid="ds-block-patterns-panel">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold block">
                      Target LandingBlockShell Instance
                    </label>
                    <select
                      data-testid="ds-block-selector"
                      value={targetBlockId}
                      onChange={(e) => setSelectedStudioBlockId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs cursor-pointer"
                    >
                      {sections.map((sec) => (
                        <option key={sec.id} value={sec.id}>
                          {sec.name} ({mergeBlockCustomization(sec.id, sec.customization).pattern})
                        </option>
                      ))}
                    </select>
                  </div>

                  <BlockPatternVisualGallery
                    value={targetBlockCfg.pattern}
                    patternOpacity={targetBlockCfg.patternOpacity}
                    blockTitle={targetBlock.name}
                    surfaceVars={targetBlockResolved.cssVars}
                    onSelectPattern={(pat) => {
                      onUpdateSections(
                        sections.map((s) => {
                          if (s.id !== targetBlockId) return s;
                          const cur = mergeBlockCustomization(s.id, s.customization);
                          return {
                            ...s,
                            customization: {
                              ...cur,
                              pattern: pat,
                              patternOpacity:
                                pat !== 'none' && cur.patternOpacity === 0 ? 14 : cur.patternOpacity,
                            },
                          };
                        })
                      );
                    }}
                    onChangeOpacity={(opacity) => {
                      onUpdateSections(
                        sections.map((s) => {
                          if (s.id !== targetBlockId) return s;
                          const cur = mergeBlockCustomization(s.id, s.customization);
                          return {
                            ...s,
                            customization: { ...cur, patternOpacity: opacity },
                          };
                        })
                      );
                    }}
                  />

                  <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                    <BlockLayoutVisualControl
                      value={targetBlockCfg.layoutVariant}
                      sectionName={targetBlock.name}
                      accentColor={targetBlockResolved.cssVars['--block-accent'] || branding.accentColor}
                      onChange={(layoutVariant) => {
                        onUpdateSections(
                          sections.map((s) => {
                            if (s.id !== targetBlockId) return s;
                            const cur = mergeBlockCustomization(s.id, s.customization);
                            return {
                              ...s,
                              customization: { ...cur, layoutVariant },
                            };
                          })
                        );
                      }}
                    />
                  </div>
                </div>
              )}

              {/* TAB 5: 3D SPATIAL DEPTH, DENSITY & FULL PRESETS */}
              {activeTab === 'spatial' && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <span className="text-xs font-semibold block">One-Click Full Experience Presets</span>
                    <div className="space-y-2">
                      {DESIGN_FULL_PRESETS.map((preset) => {
                        const isActivePreset = ds.fontColors.presetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              const nextDs: DesignSystemConfig = {
                                ...ds,
                                ...preset.patch,
                                fontColors: preset.patch.fontColors
                                  ? { ...ds.fontColors, ...preset.patch.fontColors }
                                  : ds.fontColors,
                                button: { ...ds.button, ...preset.patch.button },
                                navigation: { ...ds.navigation, ...preset.patch.navigation },
                                spatial3d: { ...ds.spatial3d, ...preset.patch.spatial3d },
                              };
                              onUpdateBranding({
                                ...branding,
                                accentColor: preset.patch.fontColors?.color2 || branding.accentColor,
                                accentName: preset.patch.fontColors ? preset.name : branding.accentName,
                                colorScheme: preset.patch.fontColors
                                  ? {
                                      ...branding.colorScheme,
                                      secondaryColor: preset.patch.fontColors.color3,
                                      buttonTextColor: '#FFFFFF',
                                    }
                                  : branding.colorScheme,
                                designSystem: nextDs,
                              });
                            }}
                            className={`w-full p-3 rounded-xl border text-left cursor-pointer space-y-1 transition-colors ${
                              isActivePreset
                                ? 'border-orange-500 bg-orange-500/10'
                                : 'border-neutral-200 dark:border-neutral-800 hover:border-amber-500/70'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span>{preset.name}</span>
                              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                            </div>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{preset.description}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="flex items-center justify-between p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold">Interactive 3D Card Perspective Tilt</div>
                      <div className="text-[11px] text-neutral-500">
                        Pointer-reactive 3D depth with specular surface sheen
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="ds-3d-tilt-toggle"
                      checked={ds.spatial3d.enableTilt}
                      onChange={(e) =>
                        commitDesignSystem((p) => ({
                          ...p,
                          spatial3d: { ...p.spatial3d, enableTilt: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-amber-500"
                    />
                  </label>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">3D Tilt Angle Depth</span>
                      <span className="font-mono tabular-nums text-neutral-500">
                        ±{ds.spatial3d.tiltDepthDeg}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={10}
                      step={1}
                      value={ds.spatial3d.tiltDepthDeg}
                      onChange={(e) =>
                        commitDesignSystem((p) => ({
                          ...p,
                          spatial3d: { ...p.spatial3d, tiltDepthDeg: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">Card &amp; Container Corner Radius</span>
                      <span className="font-mono tabular-nums text-neutral-500">
                        {ds.spatial3d.cardRadiusPx}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={28}
                      step={2}
                      value={ds.spatial3d.cardRadiusPx}
                      onChange={(e) =>
                        commitDesignSystem((p) => ({
                          ...p,
                          spatial3d: { ...p.spatial3d, cardRadiusPx: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold block">Card Elevation Style</span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'flat', label: 'Flat Hairline' },
                          { id: 'soft_3d', label: 'Soft 3D' },
                          { id: 'elevated_glass', label: 'Glass Depth' },
                        ] as const
                      ).map((el) => (
                        <button
                          key={el.id}
                          type="button"
                          onClick={() =>
                            commitDesignSystem((p) => ({
                              ...p,
                              spatial3d: { ...p.spatial3d, cardElevation: el.id },
                            }))
                          }
                          className={`px-2.5 py-2 rounded-lg border text-xs cursor-pointer ${
                            ds.spatial3d.cardElevation === el.id
                              ? 'border-amber-500 bg-amber-500/15 font-semibold'
                              : 'border-neutral-200 dark:border-neutral-800'
                          }`}
                        >
                          {el.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-3.5 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 space-y-2 shrink-0">
              {syncMessage && (
                <div
                  data-testid="ds-sync-global-brand-notice"
                  className="px-3 py-1.5 rounded-md border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{syncMessage}</span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="ds-reset-defaults-btn"
                    onClick={() =>
                      onUpdateBranding({
                        ...branding,
                        accentColor: '#F97316',
                        accentName: DEFAULT_DESIGN_SYSTEM_NAME,
                        colorScheme: {
                          ...branding.colorScheme,
                          secondaryColor: '#14B8A6',
                          buttonTextColor: '#FFFFFF',
                        },
                        designSystem: DEFAULT_DESIGN_SYSTEM,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                  {onSyncGlobalBrand && (
                    <button
                      type="button"
                      data-testid="ds-sync-global-brand-btn"
                      onClick={() => {
                        const res = onSyncGlobalBrand();
                        if (res) {
                          setSyncMessage(
                            `Synced colors (${res.syncedColorsCount}) & typography (${res.syncedTypographyCount}) to non-overridden blocks`
                          );
                        } else {
                          setSyncMessage('Synced global brand to all non-overridden blocks');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Sync Global Brand</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportDesignJson}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    style={{
                      backgroundColor: branding.accentColor,
                      color: getContrastingTextColor(branding.accentColor),
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Done</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
