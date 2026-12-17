import React, { useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import type { BlockLayoutVariant, BlockPatternType } from '../types';
import {
  BLOCK_LAYOUT_VISUAL_OPTIONS,
  BLOCK_PATTERN_GALLERY,
  getBlockPatternClass,
} from '../utils/landingBlockEngine';

interface BlockLayoutVisualControlProps {
  value: BlockLayoutVariant;
  onChange: (layout: BlockLayoutVariant) => void;
  sectionName?: string;
  accentColor?: string;
}

const LayoutWireframeGlyph: React.FC<{
  variant: BlockLayoutVariant;
  active: boolean;
}> = ({ variant, active }) => {
  const accentFill = active
    ? 'bg-amber-500/80 dark:bg-amber-400/85'
    : 'bg-neutral-400/70 dark:bg-neutral-600/80';
  const blockFill = active
    ? 'bg-neutral-800/15 dark:bg-white/15 border-neutral-400/50 dark:border-neutral-500/50'
    : 'bg-neutral-200/80 dark:bg-neutral-800/80 border-neutral-300/60 dark:border-neutral-700/60';

  switch (variant) {
    case 'split':
      return (
        <div className="w-full h-11 rounded border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-950/70 p-1.5 grid grid-cols-12 gap-1.5 items-center">
          <div className="col-span-5 space-y-1">
            <div className={`h-1.5 w-3/4 rounded-xs ${accentFill}`} />
            <div className={`h-1 w-full rounded-xs ${blockFill}`} />
            <div className={`h-1 w-2/3 rounded-xs ${blockFill}`} />
          </div>
          <div className={`col-span-7 h-full rounded-xs border ${blockFill}`} />
        </div>
      );
    case 'grid':
      return (
        <div className="w-full h-11 rounded border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-950/70 p-1.5 grid grid-cols-3 gap-1">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`h-full rounded-xs border p-1 flex flex-col justify-between ${blockFill}`}
            >
              <div className={`h-1 w-2/3 rounded-xs ${i === 0 ? accentFill : blockFill}`} />
              <div className={`h-1.5 w-full rounded-xs ${blockFill}`} />
            </div>
          ))}
        </div>
      );
    case 'bento':
      return (
        <div className="w-full h-11 rounded border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-950/70 p-1.5 grid grid-cols-3 grid-rows-2 gap-1">
          <div className={`col-span-2 row-span-1 rounded-xs border ${accentFill} opacity-80`} />
          <div className={`col-span-1 row-span-1 rounded-xs border ${blockFill}`} />
          <div className={`col-span-1 row-span-1 rounded-xs border ${blockFill}`} />
          <div className={`col-span-2 row-span-1 rounded-xs border ${blockFill}`} />
        </div>
      );
    case 'asymmetric':
      return (
        <div className="w-full h-11 rounded border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-950/70 p-1.5 grid grid-cols-12 gap-1">
          <div className={`col-span-7 h-full rounded-xs border ${accentFill} opacity-80`} />
          <div className="col-span-5 grid grid-rows-2 gap-1">
            <div className={`rounded-xs border ${blockFill}`} />
            <div className={`rounded-xs border ${blockFill}`} />
          </div>
        </div>
      );
    case 'centered':
    default:
      return (
        <div className="w-full h-11 rounded border border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-950/70 p-1.5 flex flex-col items-center justify-center gap-1">
          <div className={`h-1.5 w-1/2 rounded-xs ${accentFill}`} />
          <div className="w-4/5 grid grid-cols-2 gap-1 h-4">
            <div className={`rounded-xs border ${blockFill}`} />
            <div className={`rounded-xs border ${blockFill}`} />
          </div>
        </div>
      );
  }
};

export const BlockLayoutVisualControl: React.FC<BlockLayoutVisualControlProps> = ({
  value,
  onChange,
  sectionName = 'Selected Block',
  accentColor = '#D97706',
}) => {
  const [hoveredLayout, setHoveredLayout] = useState<BlockLayoutVariant | null>(null);
  const previewLayout = hoveredLayout || value;
  const activeMeta =
    BLOCK_LAYOUT_VISUAL_OPTIONS.find((item) => item.id === previewLayout) ||
    BLOCK_LAYOUT_VISUAL_OPTIONS[0];

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
          Visual Internal Layout Selector
        </label>
        <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
          {hoveredLayout ? `Previewing: ${activeMeta.label}` : activeMeta.alignmentSummary}
        </span>
      </div>

      {/* Live Alignment Preview Stage */}
      <div
        data-testid="block-layout-preview-stage"
        data-preview-layout={previewLayout}
        className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/90 dark:bg-neutral-950/80 space-y-2"
      >
        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
          <span className="truncate">{sectionName} · {activeMeta.label} Shell</span>
          <span className="shrink-0">
            {previewLayout === 'centered' ? 'align: center' : 'align: structured'}
          </span>
        </div>

        <div
          className={`min-h-[54px] rounded-md border border-dashed border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900/70 p-2 transition-all ${
            previewLayout === 'centered'
              ? 'flex flex-col items-center text-center gap-1.5'
              : previewLayout === 'split'
              ? 'grid grid-cols-12 gap-2 items-center'
              : previewLayout === 'bento'
              ? 'grid grid-cols-3 gap-1.5'
              : previewLayout === 'asymmetric'
              ? 'grid grid-cols-12 gap-1.5 items-start'
              : 'grid grid-cols-3 gap-1.5'
          }`}
        >
          {previewLayout === 'split' && (
            <>
              <div className="col-span-5 space-y-1">
                <div className="h-2 w-4/5 rounded-xs" style={{ backgroundColor: accentColor }} />
                <div className="h-1.5 w-full rounded-xs bg-neutral-200 dark:bg-neutral-700" />
              </div>
              <div className="col-span-7 grid grid-cols-2 gap-1">
                <div className="h-8 rounded-xs bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700" />
                <div className="h-8 rounded-xs bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700" />
              </div>
            </>
          )}
          {previewLayout === 'grid' &&
            [0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-8 rounded-xs bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 p-1"
              >
                <div
                  className="h-1.5 w-2/3 rounded-xs"
                  style={{ backgroundColor: i === 0 ? accentColor : undefined }}
                />
              </div>
            ))}
          {previewLayout === 'bento' && (
            <>
              <div
                className="col-span-2 h-8 rounded-xs border border-neutral-200 dark:border-neutral-700 p-1 opacity-85"
                style={{ backgroundColor: `${accentColor}22` }}
              >
                <div className="h-1.5 w-1/2 rounded-xs" style={{ backgroundColor: accentColor }} />
              </div>
              <div className="col-span-1 h-8 rounded-xs bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700" />
            </>
          )}
          {previewLayout === 'asymmetric' && (
            <>
              <div
                className="col-span-7 h-9 rounded-xs border border-neutral-200 dark:border-neutral-700 p-1"
                style={{ backgroundColor: `${accentColor}20` }}
              >
                <div className="h-1.5 w-3/5 rounded-xs" style={{ backgroundColor: accentColor }} />
              </div>
              <div className="col-span-5 h-7 rounded-xs bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700" />
            </>
          )}
          {previewLayout === 'centered' && (
            <>
              <div className="h-2 w-2/5 rounded-xs" style={{ backgroundColor: accentColor }} />
              <div className="w-3/4 grid grid-cols-2 gap-1.5">
                <div className="h-5 rounded-xs bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700" />
                <div className="h-5 rounded-xs bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700" />
              </div>
            </>
          )}
        </div>
      </div>

      {/* 5-Mode Visual Wireframe Selector Cards */}
      <div
        data-testid="block-layout-visual-grid"
        className="grid grid-cols-2 sm:grid-cols-3 gap-2"
      >
        {BLOCK_LAYOUT_VISUAL_OPTIONS.map((mode) => {
          const isActive = value === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              data-testid={`block-layout-${mode.id}`}
              aria-pressed={isActive}
              onClick={() => onChange(mode.id)}
              onMouseEnter={() => setHoveredLayout(mode.id)}
              onMouseLeave={() => setHoveredLayout(null)}
              onFocus={() => setHoveredLayout(mode.id)}
              onBlur={() => setHoveredLayout(null)}
              title={mode.description}
              className={`p-2 rounded-lg border text-left transition-all cursor-pointer flex flex-col gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-500 ${
                isActive
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 border-neutral-950 dark:border-white shadow-xs'
                  : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-neutral-600'
              }`}
            >
              <LayoutWireframeGlyph variant={mode.id} active={isActive} />
              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
                <span className="truncate">{mode.label}</span>
                {isActive && <Check className="w-3 h-3 shrink-0 text-amber-500" />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface BlockPatternVisualGalleryProps {
  value: BlockPatternType;
  patternOpacity: number;
  onSelectPattern: (pattern: BlockPatternType) => void;
  onChangeOpacity?: (opacity: number) => void;
  blockTitle?: string;
  surfaceVars?: Record<string, string>;
  previousPattern?: BlockPatternType;
  onRevertPattern?: () => void;
}

export const BlockPatternVisualGallery: React.FC<BlockPatternVisualGalleryProps> = ({
  value,
  patternOpacity,
  onSelectPattern,
  onChangeOpacity,
  blockTitle = 'Landing Block',
  surfaceVars,
  previousPattern,
  onRevertPattern,
}) => {
  const [hoveredPattern, setHoveredPattern] = useState<BlockPatternType | null>(null);
  const previewPattern = hoveredPattern ?? value;
  const previewItem =
    BLOCK_PATTERN_GALLERY.find((p) => p.id === previewPattern) ||
    BLOCK_PATTERN_GALLERY[BLOCK_PATTERN_GALLERY.length - 1];
  const previewPatternClass = getBlockPatternClass(previewPattern);

  const stageCssVars: Record<string, string> = {
    '--block-bg': surfaceVars?.['--block-bg'] || '#0F172A',
    '--block-accent': surfaceVars?.['--block-accent'] || '#D97706',
    '--block-grad-to': surfaceVars?.['--block-grad-to'] || '#38BDF8',
    '--block-heading': surfaceVars?.['--block-heading'] || '#F8FAFC',
    '--block-muted': surfaceVars?.['--block-muted'] || '#94A3B8',
    '--block-pattern-opacity': String(Math.max(0, Math.min(40, patternOpacity))),
  };

  const canRevert =
    Boolean(onRevertPattern) &&
    previousPattern !== undefined &&
    previousPattern !== value;

  return (
    <div className="space-y-3" style={stageCssVars as React.CSSProperties}>
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
          Visual Background Pattern Gallery
        </label>
        <div className="flex items-center gap-2">
          {canRevert && (
            <button
              type="button"
              data-testid="block-pattern-revert-btn"
              onClick={onRevertPattern}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 text-[10px] font-mono text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Revert</span>
            </button>
          )}
          <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
            Click swatch to preview &amp; apply
          </span>
        </div>
      </div>

      {/* Live Click-to-Preview Block Stage */}
      <div
        data-testid="block-pattern-preview-stage"
        data-preview-pattern={previewPattern}
        className="relative overflow-hidden rounded-xl border border-neutral-300/80 dark:border-neutral-700/80 p-3.5 min-h-[82px] flex flex-col justify-between transition-colors"
        style={{
          backgroundColor: stageCssVars['--block-bg'],
          color: stageCssVars['--block-heading'],
        }}
      >
        {previewPatternClass && (
          <div
            aria-hidden="true"
            className={`ds-block-pattern-swatch pointer-events-none absolute inset-0 ${previewPatternClass}`}
            style={{
              opacity:
                patternOpacity <= 0
                  ? 0
                  : Math.max(0.28, Math.min(0.85, (patternOpacity / 40) * 0.85)),
            }}
          />
        )}
        <div className="relative z-10 flex items-center justify-between gap-2 text-[10px] font-mono opacity-80">
          <span className="truncate">{blockTitle}</span>
          <span className="shrink-0 tabular-nums">
            {hoveredPattern ? `Previewing: ${previewItem.label}` : `Applied: ${previewItem.label}`} · {patternOpacity}%
          </span>
        </div>
        <div className="relative z-10 mt-2 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">
              {previewItem.label} Pattern Layer
            </div>
            <div className="text-[11px] opacity-75 truncate">
              {previewItem.description}
            </div>
          </div>
          <span
            className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/30"
            style={{ backgroundColor: stageCssVars['--block-accent'] }}
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Click-to-Preview Visual Swatch Grid */}
      <div
        data-testid="block-pattern-gallery"
        className="grid grid-cols-2 sm:grid-cols-3 gap-2"
      >
        {BLOCK_PATTERN_GALLERY.map((pat) => {
          const isSelected = value === pat.id;
          return (
            <button
              key={pat.id}
              type="button"
              data-testid={`block-pattern-${pat.id}`}
              aria-pressed={isSelected}
              onClick={() => onSelectPattern(pat.id)}
              onMouseEnter={() => setHoveredPattern(pat.id)}
              onMouseLeave={() => setHoveredPattern(null)}
              onFocus={() => setHoveredPattern(pat.id)}
              onBlur={() => setHoveredPattern(null)}
              className={`group rounded-lg border overflow-hidden text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                isSelected
                  ? 'border-amber-500 ring-1 ring-amber-500/40 bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-neutral-600'
              }`}
            >
              {/* Rendered CSS Pattern Swatch Thumbnail */}
              <div
                className="relative h-14 w-full overflow-hidden border-b border-neutral-200/70 dark:border-neutral-800/80"
                style={{
                  backgroundColor: stageCssVars['--block-bg'],
                  color: stageCssVars['--block-heading'],
                }}
              >
                {pat.patternClass ? (
                  <div
                    aria-hidden="true"
                    className={`ds-block-pattern-swatch absolute inset-0 transition-transform duration-300 group-hover:scale-105 ${pat.patternClass}`}
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-[10px] font-mono opacity-45">
                    Solid Canvas
                  </div>
                )}
                {isSelected && (
                  <span
                    className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-amber-500 text-neutral-950 flex items-center justify-center shadow-xs"
                    aria-hidden="true"
                  >
                    <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                  </span>
                )}
              </div>

              <div className="px-2.5 py-1.5">
                <div className="text-[11px] font-semibold truncate">{pat.label}</div>
                <div
                  className={`text-[10px] font-mono truncate ${
                    isSelected
                      ? 'opacity-80'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  {pat.spec}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {onChangeOpacity && (
        <div className="pt-1">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-medium text-neutral-700 dark:text-neutral-300">
              Pattern Intensity
            </span>
            <span className="font-mono tabular-nums text-neutral-500">
              {patternOpacity}%
            </span>
          </div>
          <input
            type="range"
            data-testid="block-pattern-opacity-slider"
            min={0}
            max={40}
            step={2}
            value={patternOpacity}
            onChange={(e) => onChangeOpacity(Number(e.target.value))}
            className="w-full accent-amber-500 cursor-pointer"
          />
        </div>
      )}
    </div>
  );
};
