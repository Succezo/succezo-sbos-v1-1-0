import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Check,
  Copy,
  Eye,
  EyeOff,
  LayoutGrid,
  Move,
  Palette,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Type,
} from 'lucide-react';
import type {
  BlockBorderStyle,
  BlockCardStyle,
  BlockContainerWidth,
  BlockDividerStyle,
  BlockEntranceMotion,
  BlockHeadingStyle,
  BlockLayoutVariant,
  BlockPaddingY,
  BlockPatternType,
  BlockShadowLevel,
  BlockSurfaceStyle,
  BlockTextAlign,
  BlockTiltMode,
  BrandingConfig,
  LandingBlockCustomization,
  SectionVisibility,
} from '../types';
import {
  applyPresetToBlockCustomization,
  getDefaultBlockCustomization,
  LANDING_BLOCK_PRESETS,
  mergeBlockCustomization,
  resolveBlockCustomization,
  syncGlobalBrandToBlocks,
} from '../utils/landingBlockEngine';
import { getContrastingTextColor } from '../utils/brandingTheme';
import { normalizeHexColor } from '../utils/fieldValidation';
import {
  BlockLayoutVisualControl,
  BlockPatternVisualGallery,
} from './BlockStudioVisualControls';

interface AdminBlockStudioProps {
  sections: SectionVisibility[];
  onUpdateSections: (sections: SectionVisibility[]) => void;
  branding: BrandingConfig;
  themeMode?: 'dark' | 'light';
  focusedSectionId?: string | null;
  onClearFocusedSection?: () => void;
  onSyncAllStylesToTemplate?: (sections: SectionVisibility[]) => void;
}

type StudioTab = 'layout' | 'pattern' | 'colors' | 'cards' | 'typography' | 'motion';

export const AdminBlockStudio: React.FC<AdminBlockStudioProps> = ({
  sections,
  onUpdateSections,
  branding,
  themeMode,
  focusedSectionId,
  onClearFocusedSection,
  onSyncAllStylesToTemplate,
}) => {
  const [selectedBlockId, setSelectedBlockId] = useState<string>(
    focusedSectionId || sections[0]?.id || 'hero'
  );
  const [studioTab, setStudioTab] = useState<StudioTab>('layout');
  const [copyTargetId, setCopyTargetId] = useState<string>('');
  const [copiedNotice, setCopiedNotice] = useState<string>('');
  const [brandSyncNotice, setBrandSyncNotice] = useState<string>('');
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const brandSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (brandSyncTimerRef.current) clearTimeout(brandSyncTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (focusedSectionId && sections.some((s) => s.id === focusedSectionId)) {
      setSelectedBlockId(focusedSectionId);
      onClearFocusedSection?.();
    }
  }, [focusedSectionId, sections, onClearFocusedSection]);

  const effectiveThemeMode: 'dark' | 'light' = themeMode || branding.themeMode || 'dark';
  const activeSection =
    sections.find((s) => s.id === selectedBlockId) || sections[0];
  const activeId = activeSection?.id || 'hero';
  const activeConfig = mergeBlockCustomization(activeId, activeSection?.customization);
  const resolved = resolveBlockCustomization(
    activeId,
    activeConfig,
    branding,
    effectiveThemeMode
  );

  const [patternBaselineByBlock, setPatternBaselineByBlock] = useState<
    Record<string, BlockPatternType>
  >({});

  useEffect(() => {
    setPatternBaselineByBlock((prev) =>
      prev[activeId] !== undefined
        ? prev
        : { ...prev, [activeId]: activeConfig.pattern }
    );
  }, [activeId, activeConfig.pattern]);

  const commitSections = (next: SectionVisibility[]) => {
    onUpdateSections(next);
    onSyncAllStylesToTemplate?.(next);
  };

  const toggleSection = (id: string) => {
    commitSections(
      sections.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const moveSection = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    [next[index], next[target]] = [next[target], next[index]];
    commitSections(next);
  };

  const updateActiveBlock = (
    updater: (prev: LandingBlockCustomization) => LandingBlockCustomization
  ) => {
    commitSections(
      sections.map((s) => {
        if (s.id !== activeId) return s;
        const current = mergeBlockCustomization(s.id, s.customization);
        return {
          ...s,
          customization: updater(current),
        };
      })
    );
  };

  const handleCopyStyleToBlock = () => {
    if (!copyTargetId || copyTargetId === activeId) return;
    commitSections(
      sections.map((s) =>
        s.id === copyTargetId
          ? {
              ...s,
              customization: JSON.parse(JSON.stringify(activeConfig)),
            }
          : s
      )
    );
    const targetName = sections.find((s) => s.id === copyTargetId)?.name || copyTargetId;
    setCopiedNotice(`Copied to ${targetName}`);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setCopiedNotice(''), 2200);
  };

  const handleResetActiveBlock = () => {
    commitSections(
      sections.map((s) =>
        s.id === activeId
          ? { ...s, customization: getDefaultBlockCustomization(s.id) }
          : s
      )
    );
  };

  const handleResetAllBlocks = () => {
    commitSections(
      sections.map((s) => ({
        ...s,
        customization: getDefaultBlockCustomization(s.id),
      }))
    );
  };

  const handleSyncGlobalBrand = () => {
    const res = syncGlobalBrandToBlocks(sections, branding, effectiveThemeMode);
    commitSections(res.sections);
    const skippedCount = new Set([
      ...res.skippedColorOverrideIds,
      ...res.skippedTypographyOverrideIds,
    ]).size;
    setBrandSyncNotice(
      `Synced global colors (${res.syncedColorsCount} blocks) & typography (${res.syncedTypographyCount} blocks)` +
        (skippedCount > 0 ? ` · Preserved ${skippedCount} overridden block(s)` : '')
    );
    if (brandSyncTimerRef.current) clearTimeout(brandSyncTimerRef.current);
    brandSyncTimerRef.current = setTimeout(() => setBrandSyncNotice(''), 3500);
  };

  const copyTargets = sections.filter((s) => s.id !== activeId);
  const effectiveCopyTarget =
    copyTargets.some((s) => s.id === copyTargetId)
      ? copyTargetId
      : copyTargets[0]?.id || '';

  return (
    <div className="space-y-6" data-testid="admin-block-studio">
      {/* Header, Sync Global Brand & Global Reset */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
            Section Layout &amp; Block Studio
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Reorder landing blocks, toggle visibility, sync global brand tokens, and customize every block&apos;s layout, pattern, colors, borders, typography, and 3D motion.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            data-testid="admin-sync-global-brand-btn"
            onClick={handleSyncGlobalBrand}
            style={{
              backgroundColor: branding.accentColor,
              color: getContrastingTextColor(branding.accentColor),
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold shadow-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            title="Propagate current theme colors and typography choices to all non-overridden LandingBlockShells"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Global Brand</span>
          </button>
          <button
            type="button"
            data-testid="admin-reset-all-blocks-btn"
            onClick={handleResetAllBlocks}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All Blocks</span>
          </button>
        </div>
      </div>

      {brandSyncNotice && (
        <div
          data-testid="admin-sync-global-brand-notice"
          className="px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2"
        >
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{brandSyncNotice}</span>
        </div>
      )}

      {/* Ordered Block List */}
      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
        {sections.map((sec, idx) => {
          const cfg = mergeBlockCustomization(sec.id, sec.customization);
          const isSelected = sec.id === activeId;
          return (
            <div
              key={sec.id}
              data-testid={`admin-block-row-${sec.id}`}
              className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs transition-colors ${
                isSelected
                  ? 'bg-neutral-100 dark:bg-neutral-900 border-amber-500/70 shadow-xs'
                  : 'bg-neutral-50 dark:bg-neutral-900/50 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => toggleSection(sec.id)}
                  className={`p-1 rounded cursor-pointer transition-colors shrink-0 ${
                    sec.enabled
                      ? 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300'
                      : 'text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-400'
                  }`}
                  title={sec.enabled ? 'Section Visible (Click to hide)' : 'Section Hidden (Click to show)'}
                >
                  {sec.enabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  data-testid={`admin-select-block-${sec.id}`}
                  onClick={() => setSelectedBlockId(sec.id)}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div
                    className={`truncate font-medium ${
                      sec.enabled
                        ? 'text-neutral-950 dark:text-neutral-100'
                        : 'text-neutral-500 line-through'
                    }`}
                  >
                    {sec.name}
                  </div>
                  <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                    {cfg.layoutVariant} · {cfg.pattern === 'none' ? 'no pattern' : cfg.pattern}
                    {cfg.colors.overrideEnabled ? ' · custom palette' : ' · global theme'}
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedBlockId(sec.id)}
                  className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                      : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800'
                  }`}
                >
                  {isSelected ? 'Editing' : 'Edit Style'}
                </button>
                <button
                  type="button"
                  onClick={() => moveSection(idx, 'up')}
                  disabled={idx === 0}
                  className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  title="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveSection(idx, 'down')}
                  disabled={idx === sections.length - 1}
                  className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  title="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Block Studio Inspector */}
      {activeSection && (
        <div
          data-testid="admin-block-inspector"
          className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/70 p-4 space-y-4 shadow-sm"
        >
          {/* Inspector Header + Presets & Copy */}
          <div className="flex flex-col gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                  Block Inspector
                </div>
                <h4 className="text-sm font-bold text-neutral-950 dark:text-white truncate">
                  {activeSection.name}
                </h4>
              </div>
              <button
                type="button"
                data-testid="admin-reset-active-block-btn"
                onClick={handleResetActiveBlock}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Block</span>
              </button>
            </div>

            {/* Quick Presets Strip */}
            <div>
              <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mb-1.5">
                Quick Block Personalities
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {LANDING_BLOCK_PRESETS.map((preset) => {
                  const isApplied = activeConfig.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`block-preset-${preset.id}`}
                      onClick={() =>
                        updateActiveBlock((prev) =>
                          applyPresetToBlockCustomization(activeId, prev, preset)
                        )
                      }
                      className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                        isApplied
                          ? 'border-amber-500 bg-amber-500/10 text-neutral-950 dark:text-white'
                          : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600 text-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px] font-semibold truncate">
                        <span className="truncate">{preset.name}</span>
                        {isApplied && <Check className="w-3 h-3 text-amber-500 shrink-0" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Copy Style To Another Block */}
            {copyTargets.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                  Copy style to:
                </span>
                <select
                  value={effectiveCopyTarget}
                  onChange={(e) => setCopyTargetId(e.target.value)}
                  className="flex-1 min-w-[140px] px-2 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-[11px] text-neutral-900 dark:text-neutral-100"
                >
                  {copyTargets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  data-testid="admin-copy-block-style-btn"
                  onClick={() => {
                    if (!copyTargetId && effectiveCopyTarget) {
                      commitSections(
                        sections.map((s) =>
                          s.id === effectiveCopyTarget
                            ? { ...s, customization: JSON.parse(JSON.stringify(activeConfig)) }
                            : s
                        )
                      );
                      setCopiedNotice('Copied style');
                      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
                      noticeTimerRef.current = setTimeout(() => setCopiedNotice(''), 2000);
                      return;
                    }
                    handleCopyStyleToBlock();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedNotice || 'Apply Copy'}</span>
                </button>
              </div>
            )}
          </div>

          {/* 6-Tab Inspector Bar */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-1">
            {(
              [
                { id: 'layout', label: 'Layout', icon: LayoutGrid },
                { id: 'pattern', label: 'Pattern & Surface', icon: Sparkles },
                { id: 'colors', label: 'Colors', icon: Palette },
                { id: 'cards', label: 'Cards & Borders', icon: Box },
                { id: 'typography', label: 'Typography', icon: Type },
                { id: 'motion', label: '3D & Motion', icon: Move },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isTabActive = studioTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`block-studio-tab-${tab.id}`}
                  onClick={() => setStudioTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isTabActive
                      ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                      : 'bg-neutral-100 dark:bg-neutral-800/80 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: STRUCTURAL LAYOUT */}
          {studioTab === 'layout' && (
            <div className="space-y-4">
              <BlockLayoutVisualControl
                value={activeConfig.layoutVariant}
                sectionName={activeSection.name}
                accentColor={resolved.cssVars['--block-accent'] || branding.accentColor}
                onChange={(nextLayout) =>
                  updateActiveBlock((p) => ({ ...p, layoutVariant: nextLayout }))
                }
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Desktop Columns
                  </label>
                  <div className="grid grid-cols-5 gap-1">
                    {(['auto', 1, 2, 3, 4] as const).map((col) => (
                      <button
                        key={String(col)}
                        type="button"
                        onClick={() => updateActiveBlock((p) => ({ ...p, columns: col }))}
                        className={`py-1.5 rounded border text-[11px] font-mono cursor-pointer ${
                          activeConfig.columns === col
                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                            : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {col === 'auto' ? 'Auto' : col}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Header &amp; Content Alignment
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['left', 'center', 'right'] as BlockTextAlign[]).map((align) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() => updateActiveBlock((p) => ({ ...p, textAlign: align }))}
                        className={`py-1.5 rounded border text-[11px] capitalize cursor-pointer ${
                          activeConfig.textAlign === align
                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                            : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {align}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Container Width
                  </label>
                  <select
                    value={activeConfig.containerWidth}
                    onChange={(e) =>
                      updateActiveBlock((p) => ({
                        ...p,
                        containerWidth: e.target.value as BlockContainerWidth,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100"
                  >
                    <option value="narrow">Narrow Monograph (896px)</option>
                    <option value="standard">Standard Canvas (1280px)</option>
                    <option value="wide">Wide Enterprise (1440px)</option>
                    <option value="full">Full-Bleed Edge to Edge</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Vertical Spacing Density
                  </label>
                  <select
                    value={activeConfig.paddingY}
                    onChange={(e) =>
                      updateActiveBlock((p) => ({
                        ...p,
                        paddingY: e.target.value as BlockPaddingY,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100"
                  >
                    <option value="compact">Compact</option>
                    <option value="balanced">Balanced</option>
                    <option value="editorial">Editorial Airy</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PATTERN & SURFACE */}
          {studioTab === 'pattern' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Block Canvas Surface Style
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'flat', label: 'Minimal Flat' },
                      { id: 'elevated', label: 'Soft Elevated' },
                      { id: 'glass', label: 'Frosted Glass' },
                      { id: 'gradient', label: 'Gradient Banner' },
                      { id: 'contrast_band', label: 'Contrast Band' },
                      { id: 'framed', label: 'Outlined Frame' },
                    ] as { id: BlockSurfaceStyle; label: string }[]
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      data-testid={`block-surface-${s.id}`}
                      onClick={() => updateActiveBlock((p) => ({ ...p, surfaceStyle: s.id }))}
                      className={`px-2.5 py-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                        activeConfig.surfaceStyle === s.id
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                          : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <BlockPatternVisualGallery
                value={activeConfig.pattern}
                patternOpacity={activeConfig.patternOpacity}
                blockTitle={activeSection.name}
                surfaceVars={resolved.cssVars}
                previousPattern={patternBaselineByBlock[activeId]}
                onSelectPattern={(pat) =>
                  updateActiveBlock((p) => ({
                    ...p,
                    pattern: pat,
                    patternOpacity: pat !== 'none' && p.patternOpacity === 0 ? 14 : p.patternOpacity,
                  }))
                }
                onChangeOpacity={(opacity) =>
                  updateActiveBlock((p) => ({
                    ...p,
                    patternOpacity: opacity,
                  }))
                }
                onRevertPattern={() => {
                  const prevPat = patternBaselineByBlock[activeId];
                  if (prevPat !== undefined) {
                    updateActiveBlock((p) => ({ ...p, pattern: prevPat }));
                  }
                }}
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Top Divider
                  </label>
                  <select
                    value={activeConfig.dividerTop}
                    onChange={(e) =>
                      updateActiveBlock((p) => ({
                        ...p,
                        dividerTop: e.target.value as BlockDividerStyle,
                      }))
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100"
                  >
                    <option value="none">None</option>
                    <option value="hairline">Hairline Border</option>
                    <option value="gradient_fade">Accent Gradient Line</option>
                    <option value="angled">Angled Edge</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Bottom Divider
                  </label>
                  <select
                    value={activeConfig.dividerBottom}
                    onChange={(e) =>
                      updateActiveBlock((p) => ({
                        ...p,
                        dividerBottom: e.target.value as BlockDividerStyle,
                      }))
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100"
                  >
                    <option value="none">None</option>
                    <option value="hairline">Hairline Border</option>
                    <option value="gradient_fade">Accent Gradient Line</option>
                    <option value="angled">Angled Edge</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: COLOR OVERRIDES */}
          {studioTab === 'colors' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                <div>
                  <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Override Global Theme Colors
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {activeConfig.colors.overrideEnabled
                      ? `Custom palette active · Contrast ${resolved.contrastRatio}:1`
                      : 'Inheriting active global theme palette cleanly'}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="block-toggle-custom-colors"
                  onClick={() =>
                    updateActiveBlock((p) => ({
                      ...p,
                      colors: {
                        ...p.colors,
                        overrideEnabled: !p.colors.overrideEnabled,
                      },
                    }))
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    activeConfig.colors.overrideEnabled
                      ? 'bg-amber-500 text-neutral-950'
                      : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  {activeConfig.colors.overrideEnabled ? 'Custom On' : 'Inherit'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    { key: 'backgroundColor', label: 'Block Background' },
                    { key: 'surfaceColor', label: 'Card Surface' },
                    { key: 'headingColor', label: 'Heading Color' },
                    { key: 'textColor', label: 'Body Text' },
                    { key: 'mutedTextColor', label: 'Muted / Subtext' },
                    { key: 'accentColor', label: 'Block Accent' },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="space-y-1">
                    <label className="block text-[11px] text-neutral-600 dark:text-neutral-400">
                      {item.label}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={normalizeHexColor(activeConfig.colors[item.key], '#171717')}
                        onChange={(e) =>
                          updateActiveBlock((p) => ({
                            ...p,
                            colors: {
                              ...p.colors,
                              overrideEnabled: true,
                              [item.key]: e.target.value,
                            },
                          }))
                        }
                        className="w-8 h-8 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        maxLength={7}
                        value={activeConfig.colors[item.key]}
                        onChange={(e) =>
                          updateActiveBlock((p) => ({
                            ...p,
                            colors: {
                              ...p.colors,
                              overrideEnabled: true,
                              [item.key]: e.target.value,
                            },
                          }))
                        }
                        onBlur={(e) =>
                          updateActiveBlock((p) => ({
                            ...p,
                            colors: {
                              ...p.colors,
                              [item.key]: normalizeHexColor(e.target.value, '#171717'),
                            },
                          }))
                        }
                        className="w-full px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-[11px] font-mono text-neutral-900 dark:text-neutral-100"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
                <div className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
                  Banner Gradient Stops (Used when Surface is Gradient Banner)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-neutral-500 mb-1">From</label>
                    <input
                      type="color"
                      value={normalizeHexColor(activeConfig.colors.gradientFrom, '#0F172A')}
                      onChange={(e) =>
                        updateActiveBlock((p) => ({
                          ...p,
                          surfaceStyle: 'gradient',
                          colors: {
                            ...p.colors,
                            overrideEnabled: true,
                            gradientFrom: e.target.value,
                          },
                        }))
                      }
                      className="w-full h-8 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-neutral-500 mb-1">To</label>
                    <input
                      type="color"
                      value={normalizeHexColor(activeConfig.colors.gradientTo, '#1E293B')}
                      onChange={(e) =>
                        updateActiveBlock((p) => ({
                          ...p,
                          surfaceStyle: 'gradient',
                          colors: {
                            ...p.colors,
                            overrideEnabled: true,
                            gradientTo: e.target.value,
                          },
                        }))
                      }
                      className="w-full h-8 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-neutral-500 mb-1">
                      Angle ({activeConfig.colors.gradientAngleDeg}°)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={15}
                      value={activeConfig.colors.gradientAngleDeg}
                      onChange={(e) =>
                        updateActiveBlock((p) => ({
                          ...p,
                          colors: {
                            ...p.colors,
                            gradientAngleDeg: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full accent-amber-500 mt-2 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: CARDS & BORDERS */}
          {studioTab === 'cards' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Card Surface Finish
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'inherit', label: 'Inherit Global' },
                      { id: 'flat_hairline', label: 'Flat Hairline' },
                      { id: 'elevated_3d', label: 'Elevated 3D' },
                      { id: 'frosted_glass', label: 'Frosted Glass' },
                      { id: 'editorial_clean', label: 'Editorial Clean' },
                    ] as { id: BlockCardStyle; label: string }[]
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        updateActiveBlock((p) => ({
                          ...p,
                          cardAndBorder: { ...p.cardAndBorder, cardStyle: st.id },
                        }))
                      }
                      className={`px-2.5 py-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        activeConfig.cardAndBorder.cardStyle === st.id
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                          : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-medium text-neutral-700 dark:text-neutral-300">
                    Card Corner Radius
                  </span>
                  <span className="font-mono tabular-nums text-neutral-500">
                    {activeConfig.cardAndBorder.radiusPx}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={32}
                  step={2}
                  value={activeConfig.cardAndBorder.radiusPx}
                  onChange={(e) =>
                    updateActiveBlock((p) => ({
                      ...p,
                      cardAndBorder: {
                        ...p.cardAndBorder,
                        radiusPx: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-neutral-600 dark:text-neutral-400 mb-1">
                    Shadow Depth
                  </label>
                  <select
                    value={activeConfig.cardAndBorder.shadowLevel}
                    onChange={(e) =>
                      updateActiveBlock((p) => ({
                        ...p,
                        cardAndBorder: {
                          ...p.cardAndBorder,
                          shadowLevel: e.target.value as BlockShadowLevel,
                        },
                      }))
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-[11px] text-neutral-900 dark:text-neutral-100"
                  >
                    <option value="none">None</option>
                    <option value="subtle">Subtle</option>
                    <option value="elevated">Elevated</option>
                    <option value="dramatic">Dramatic</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-600 dark:text-neutral-400 mb-1">
                    Border Style
                  </label>
                  <select
                    value={activeConfig.cardAndBorder.borderStyle}
                    onChange={(e) =>
                      updateActiveBlock((p) => ({
                        ...p,
                        cardAndBorder: {
                          ...p.cardAndBorder,
                          borderStyle: e.target.value as BlockBorderStyle,
                        },
                      }))
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-[11px] text-neutral-900 dark:text-neutral-100"
                  >
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="double">Double</option>
                    <option value="none">Borderless</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-600 dark:text-neutral-400 mb-1">
                    Width ({activeConfig.cardAndBorder.borderWidthPx}px)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={1}
                    value={activeConfig.cardAndBorder.borderWidthPx}
                    onChange={(e) =>
                      updateActiveBlock((p) => ({
                        ...p,
                        cardAndBorder: {
                          ...p.cardAndBorder,
                          borderWidthPx: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-amber-500 mt-2 cursor-pointer"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer">
                <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                  Ambient Glow Ring around Cards
                </span>
                <input
                  type="checkbox"
                  checked={activeConfig.cardAndBorder.glowRing}
                  onChange={(e) =>
                    updateActiveBlock((p) => ({
                      ...p,
                      cardAndBorder: {
                        ...p.cardAndBorder,
                        glowRing: e.target.checked,
                      },
                    }))
                  }
                  className="accent-amber-500"
                />
              </label>
            </div>
          )}

          {/* TAB 5: TYPOGRAPHY OVERRIDES */}
          {studioTab === 'typography' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  Block Eyebrow / Kicker Override
                </label>
                <input
                  type="text"
                  value={activeConfig.typography.kickerOverride}
                  onChange={(e) =>
                    updateActiveBlock((p) => ({
                      ...p,
                      typography: { ...p.typography, kickerOverride: e.target.value },
                    }))
                  }
                  placeholder="Leave blank to use default section kicker"
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Heading Font Style Override
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'inherit', label: 'Inherit Global' },
                      { id: 'display_editorial', label: 'Outfit Display' },
                      { id: 'geometric_bold', label: 'Bricolage Bold' },
                      { id: 'serif_classic', label: 'Playfair Serif' },
                      { id: 'mono_technical', label: 'JetBrains Mono' },
                    ] as { id: BlockHeadingStyle; label: string }[]
                  ).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() =>
                        updateActiveBlock((p) => ({
                          ...p,
                          typography: {
                            ...p.typography,
                            headingStyleOverride: h.id,
                          },
                        }))
                      }
                      className={`px-2.5 py-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        activeConfig.typography.headingStyleOverride === h.id
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                          : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-medium text-neutral-700 dark:text-neutral-300">
                    Heading Scale Multiplier
                  </span>
                  <span className="font-mono tabular-nums text-neutral-500">
                    {activeConfig.typography.headingScale.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.85}
                  max={1.25}
                  step={0.05}
                  value={activeConfig.typography.headingScale}
                  onChange={(e) =>
                    updateActiveBlock((p) => ({
                      ...p,
                      typography: {
                        ...p.typography,
                        headingScale: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <label className="flex items-center justify-between p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer">
                <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                  Apply Multi-Stop Gradient to Block Heading
                </span>
                <input
                  type="checkbox"
                  checked={activeConfig.typography.headingGradient}
                  onChange={(e) =>
                    updateActiveBlock((p) => ({
                      ...p,
                      typography: {
                        ...p.typography,
                        headingGradient: e.target.checked,
                      },
                    }))
                  }
                  className="accent-amber-500"
                />
              </label>
            </div>
          )}

          {/* TAB 6: 3D & ENTRANCE MOTION */}
          {studioTab === 'motion' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Entrance Reveal Animation
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'fade_up', label: 'Fade Up' },
                      { id: 'slide_left', label: 'Slide from Left' },
                      { id: 'slide_right', label: 'Slide from Right' },
                      { id: 'scale_pop', label: 'Spring Scale Pop' },
                      { id: 'perspective_3d', label: '3D Perspective' },
                      { id: 'none', label: 'Static (Instant)' },
                    ] as { id: BlockEntranceMotion; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        updateActiveBlock((p) => ({
                          ...p,
                          motion: { ...p.motion, entrance: m.id },
                        }))
                      }
                      className={`px-2.5 py-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        activeConfig.motion.entrance === m.id
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                          : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-neutral-700 dark:text-neutral-300">Duration</span>
                    <span className="font-mono tabular-nums text-neutral-500">
                      {activeConfig.motion.durationMs}ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={250}
                    max={1100}
                    step={50}
                    value={activeConfig.motion.durationMs}
                    onChange={(e) =>
                      updateActiveBlock((p) => ({
                        ...p,
                        motion: {
                          ...p.motion,
                          durationMs: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-neutral-700 dark:text-neutral-300">Staggered Entry Step</span>
                    <span className="font-mono tabular-nums text-neutral-500">
                      {activeConfig.motion.staggerMs}ms
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="block-stagger-step-slider"
                    min={0}
                    max={160}
                    step={20}
                    value={activeConfig.motion.staggerMs}
                    onChange={(e) =>
                      updateActiveBlock((p) => ({
                        ...p,
                        motion: {
                          ...p.motion,
                          staggerMs: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
              </div>

              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-neutral-800 dark:text-neutral-200">
                    3D Perspective Intensity
                  </span>
                  <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                    {(activeConfig.motion.scrollPerspectiveIntensity ?? 4) === 0
                      ? '0° (Flat)'
                      : `${activeConfig.motion.scrollPerspectiveIntensity ?? 4}°`}
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="block-scroll-perspective-slider"
                  min={0}
                  max={15}
                  step={1}
                  value={activeConfig.motion.scrollPerspectiveIntensity ?? 4}
                  onChange={(e) =>
                    updateActiveBlock((p) => ({
                      ...p,
                      motion: {
                        ...p.motion,
                        scrollPerspectiveIntensity: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full accent-amber-500 cursor-pointer"
                />
                <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                  Maps viewport scroll progress into Framer Motion 3D perspective tilt while staggered entry sequencing cascades blocks relative to scroll position.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Interactive 3D Tilt Override
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'inherit', label: 'Inherit Global' },
                      { id: 'force_on', label: 'Force 3D Tilt On' },
                      { id: 'force_off', label: 'Flat (No Tilt)' },
                    ] as { id: BlockTiltMode; label: string }[]
                  ).map((tm) => (
                    <button
                      key={tm.id}
                      type="button"
                      onClick={() =>
                        updateActiveBlock((p) => ({
                          ...p,
                          motion: { ...p.motion, tiltMode: tm.id },
                        }))
                      }
                      className={`px-2.5 py-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        activeConfig.motion.tiltMode === tm.id
                          ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                          : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {tm.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeConfig.motion.tiltMode !== 'force_off' && (
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-medium text-neutral-700 dark:text-neutral-300">
                      Block Tilt Intensity
                    </span>
                    <span className="font-mono tabular-nums text-neutral-500">
                      {activeConfig.motion.tiltDepthDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={1}
                    value={activeConfig.motion.tiltDepthDeg}
                    onChange={(e) =>
                      updateActiveBlock((p) => ({
                        ...p,
                        motion: {
                          ...p.motion,
                          tiltMode: 'force_on',
                          tiltDepthDeg: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
