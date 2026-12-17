import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  SlidersHorizontal,
  Upload,
  Check,
  RefreshCw,
  X,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import {
  ConvertedMediaAsset,
  ImageCompressionSettings,
} from '../types';
import {
  clampCompressionQuality,
  compareImageFormatsWithCanvas,
  formatByteSize,
  FormatComparisonEntry,
  ImageFormatComparisonResult,
  reoptimizeConvertedMediaAsset,
} from '../utils/imageConverter';
import { getContrastingTextColor } from '../utils/brandingTheme';

interface FormatComparisonPanelProps {
  /** Transient in-session raw File if still held in memory (never persisted), or null. */
  rawFile?: File | null;
  /** Saved ConvertedMediaAsset from library if no rawFile is in memory. */
  asset?: ConvertedMediaAsset | null;
  compressionSettings?: ImageCompressionSettings;
  accentColor?: string;
  onApplyQuality?: (quality: number) => void;
  onReoptimizedAsset?: (updated: ConvertedMediaAsset) => void;
  onClose?: () => void;
}

export const FormatComparisonPanel: React.FC<FormatComparisonPanelProps> = ({
  rawFile: propRawFile = null,
  asset = null,
  compressionSettings,
  accentColor = '#d97706',
  onApplyQuality,
  onReoptimizedAsset,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeUrlsRef = useRef<string[]>([]);

  const [ephemeralTestFile, setEphemeralTestFile] = useState<File | null>(null);
  const [testQuality, setTestQuality] = useState<number>(
    clampCompressionQuality(asset?.quality ?? compressionSettings?.quality, 0.85)
  );
  const [viewMode, setViewMode] = useState<'side_by_side' | 'split'>('side_by_side');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [comparedFormatId, setComparedFormatId] = useState<'webp' | 'avif' | 'jpeg'>('webp');
  const [result, setResult] = useState<ImageFormatComparisonResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [reoptimizing, setReoptimizing] = useState(false);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeSource: File | ConvertedMediaAsset | null = ephemeralTestFile || propRawFile || asset;

  // Sync test quality if switching to a different asset
  useEffect(() => {
    if (asset?.quality) {
      setTestQuality(clampCompressionQuality(asset.quality, 0.85));
    } else if (compressionSettings?.quality) {
      setTestQuality(clampCompressionQuality(compressionSettings.quality, 0.85));
    }
  }, [asset?.id, propRawFile, compressionSettings?.quality]);

  const revokeUrls = (urls: string[]) => {
    for (const u of urls) {
      try {
        URL.revokeObjectURL(u);
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    return () => {
      revokeUrls(activeUrlsRef.current);
      activeUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!activeSource) {
      setResult(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);

    compareImageFormatsWithCanvas(activeSource, {
      quality: testQuality,
      maxWidth: compressionSettings?.maxWidth || 1600,
      maxHeight: compressionSettings?.maxHeight || 1600,
      includeAvif: true,
      includeJpeg: true,
    })
      .then((res) => {
        if (cancelled) {
          revokeUrls(res.ephemeralObjectUrls);
          return;
        }
        revokeUrls(activeUrlsRef.current);
        activeUrlsRef.current = res.ephemeralObjectUrls;
        setResult(res);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setErrorMsg(err?.message || 'Unable to generate format comparison.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeSource,
    testQuality,
    compressionSettings?.maxWidth,
    compressionSettings?.maxHeight,
  ]);

  const originalEntry: FormatComparisonEntry | undefined = result?.entries.find(
    (e) => e.id === 'original'
  );
  const targetEntry: FormatComparisonEntry | undefined =
    result?.entries.find((e) => e.id === comparedFormatId && e.supported) ||
    result?.entries.find((e) => e.id === 'webp' && e.supported);

  const handleApplyQualitySetting = () => {
    if (!onApplyQuality) return;
    onApplyQuality(testQuality);
    setAppliedNotice(`Global quality updated to Q:${testQuality.toFixed(2)}`);
    setTimeout(() => setAppliedNotice(null), 2400);
  };

  const handleReoptimizeSavedAsset = async () => {
    if (!asset || !onReoptimizedAsset) return;
    setReoptimizing(true);
    setErrorMsg(null);
    try {
      const updated = await reoptimizeConvertedMediaAsset(asset, {
        quality: testQuality,
        targetFormat: comparedFormatId === 'avif' ? 'avif' : 'webp',
        maxWidth: compressionSettings?.maxWidth,
        maxHeight: compressionSettings?.maxHeight,
        generateSrcSet: compressionSettings?.generateSrcSet ?? true,
        responsiveWidths: compressionSettings?.responsiveWidths,
      });
      onReoptimizedAsset(updated);
      setAppliedNotice(`Saved library asset at ${updated.formatLabel} Q:${testQuality.toFixed(2)}`);
      setTimeout(() => setAppliedNotice(null), 2600);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to re-optimize saved library asset.');
    } finally {
      setReoptimizing(false);
    }
  };

  return (
    <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex items-center gap-2 min-w-0">
          <Columns2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <div className="min-w-0">
            <h4 className="text-xs font-semibold text-neutral-950 dark:text-neutral-100 truncate">
              Format Comparison · {result?.sourceName || asset?.originalName || 'No Image Selected'}
            </h4>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate">
              {result?.hasTrueRawSource
                ? 'Live ephemeral raw file vs optimized WebP/AVIF benchmark (raw never stored)'
                : asset
                ? 'Comparing saved optimized asset against original upload baseline'
                : 'Select an asset from the library or load a local sample image to benchmark formats'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-3 h-3" />
            <span>Load Sample File</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/bmp,image/avif"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setEphemeralTestFile(file);
                }
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="hidden"
            />
          </label>

          {ephemeralTestFile && (
            <button
              type="button"
              onClick={() => setEphemeralTestFile(null)}
              className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer whitespace-nowrap shrink-0"
              title="Discard ephemeral sample file"
            >
              Discard Sample
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
              title="Close Format Comparison"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Controls Strip: Quality Slider + Format Target + View Mode */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-[11px] font-mono text-neutral-800 dark:text-neutral-200">
            <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-500" />
            <span>Quality:</span>
            <input
              type="range"
              min={0.1}
              max={1.0}
              step={0.05}
              value={testQuality}
              onChange={(e) => setTestQuality(Number(e.target.value))}
              className="w-28 accent-amber-500 cursor-pointer"
            />
            <span className="tabular-nums font-semibold w-9">{testQuality.toFixed(2)}</span>
          </label>

          <select
            value={comparedFormatId}
            onChange={(e) => setComparedFormatId(e.target.value as 'webp' | 'avif' | 'jpeg')}
            className="px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-200"
            title="Choose compressed format for comparison pane"
          >
            <option value="webp">Compare: Original vs WebP</option>
            <option value="avif">Compare: Original vs AVIF</option>
            <option value="jpeg">Compare: Original vs JPEG</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('side_by_side')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'side_by_side'
                  ? 'bg-neutral-900 dark:bg-neutral-800 text-white'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Side-by-Side
            </button>
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'split'
                  ? 'bg-neutral-900 dark:bg-neutral-800 text-white'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Split Overlay
            </button>
          </div>

          {onApplyQuality && (
            <button
              type="button"
              onClick={handleApplyQualitySetting}
              style={{
                backgroundColor: accentColor,
                color: getContrastingTextColor(accentColor),
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer hover:brightness-110 whitespace-nowrap shrink-0"
            >
              <Check className="w-3 h-3" />
              <span>Apply Q:{testQuality.toFixed(2)}</span>
            </button>
          )}

          {asset && onReoptimizedAsset && !ephemeralTestFile && (
            <button
              type="button"
              disabled={reoptimizing || loading}
              onClick={handleReoptimizeSavedAsset}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-600 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {reoptimizing ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
              <span>Re-optimize Asset</span>
            </button>
          )}
        </div>
      </div>

      {appliedNotice && (
        <div className="flex items-center gap-1.5 px-3 py-2 rounded bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{appliedNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-1.5 px-3 py-2 rounded bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-300">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!activeSource && (
        <div className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-300 dark:border-neutral-800 rounded-md">
          Upload an image or click <strong>Load Sample File</strong> above to inspect WebP vs Original size and visual clarity side-by-side.
        </div>
      )}

      {activeSource && loading && !result && (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>Rendering HTML5 Canvas format comparison...</span>
        </div>
      )}

      {result && originalEntry && targetEntry && (
        <div className="space-y-4">
          {/* Visual Comparison Stage */}
          {viewMode === 'side_by_side' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Left Pane: Original */}
              <div className="border border-neutral-200 dark:border-neutral-800 rounded-md overflow-hidden bg-neutral-50 dark:bg-neutral-900">
                <div className="px-3 py-2 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2 bg-white dark:bg-neutral-950">
                  <span className="text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                    {originalEntry.label}
                  </span>
                  <span className="text-[11px] font-mono text-neutral-700 dark:text-neutral-300 tabular-nums shrink-0">
                    {formatByteSize(originalEntry.bytes)}
                  </span>
                </div>
                <div className="aspect-video flex items-center justify-center p-2 bg-neutral-100 dark:bg-neutral-900/80">
                  <img
                    src={originalEntry.dataUrl}
                    alt="Original format baseline"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="px-3 py-1.5 border-t border-neutral-200 dark:border-neutral-800 text-[10px] font-mono text-neutral-600 dark:text-neutral-400 tabular-nums">
                  {originalEntry.mimeType} · {originalEntry.width}×{originalEntry.height}px
                </div>
              </div>

              {/* Right Pane: Compressed Format */}
              <div className="border border-emerald-300 dark:border-emerald-800/80 rounded-md overflow-hidden bg-neutral-50 dark:bg-neutral-900">
                <div className="px-3 py-2 border-b border-emerald-200 dark:border-emerald-900/60 flex items-center justify-between gap-2 bg-white dark:bg-neutral-950">
                  <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                    {targetEntry.label}
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                    {formatByteSize(targetEntry.bytes)}
                    {targetEntry.savedPercent > 0 ? ` · -${targetEntry.savedPercent}%` : ''}
                  </span>
                </div>
                <div className="aspect-video flex items-center justify-center p-2 bg-neutral-100 dark:bg-neutral-900/80">
                  <img
                    src={targetEntry.dataUrl}
                    alt={`${targetEntry.label} render`}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="px-3 py-1.5 border-t border-emerald-200 dark:border-emerald-900/60 text-[10px] font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {targetEntry.mimeType} · {targetEntry.width}×{targetEntry.height}px · {targetEntry.compressionRatio}× smaller
                </div>
              </div>
            </div>
          ) : (
            /* Split Divider Overlay View */
            <div className="space-y-2">
              <div className="relative aspect-video w-full rounded-md overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 select-none">
                <img
                  src={targetEntry.dataUrl}
                  alt={targetEntry.label}
                  className="absolute inset-0 w-full h-full object-contain p-2"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                >
                  <img
                    src={originalEntry.dataUrl}
                    alt={originalEntry.label}
                    className="w-full h-full object-contain p-2"
                  />
                </div>
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-500 pointer-events-none"
                  style={{ left: `${splitPercent}%` }}
                />
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-neutral-950/80 text-white text-[10px] font-mono tabular-nums">
                  {originalEntry.label} · {formatByteSize(originalEntry.bytes)}
                </div>
                <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-emerald-900/85 text-white text-[10px] font-mono tabular-nums">
                  {targetEntry.label} · {formatByteSize(targetEntry.bytes)} ({targetEntry.savedPercent}% saved)
                </div>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                <span>Split Divider</span>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={splitPercent}
                  onChange={(e) => setSplitPercent(Number(e.target.value))}
                  className="flex-1 accent-amber-500 cursor-pointer"
                />
                <span className="tabular-nums">{splitPercent}%</span>
              </div>
            </div>
          )}

          {/* Side-by-Side Format Metrics Table */}
          <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-md">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 font-mono uppercase text-[10px]">
                  <th className="px-3 py-2 font-medium">Format</th>
                  <th className="px-3 py-2 font-medium">Dimensions</th>
                  <th className="px-3 py-2 font-medium text-right">Size</th>
                  <th className="px-3 py-2 font-medium text-right">Saved</th>
                  <th className="px-3 py-2 font-medium text-right">Ratio</th>
                  <th className="px-3 py-2 font-medium text-right">1k Views Saved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 tabular-nums">
                {result.entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className={
                      entry.id === comparedFormatId
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'bg-white dark:bg-neutral-950'
                    }
                  >
                    <td className="px-3 py-2 font-medium text-neutral-900 dark:text-neutral-100">
                      <div>{entry.label}</div>
                      {entry.note && (
                        <div className="text-[10px] text-neutral-500 dark:text-neutral-400 font-normal">
                          {entry.note}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-neutral-600 dark:text-neutral-400">
                      {entry.width}×{entry.height}
                    </td>
                    <td className="px-3 py-2 font-mono text-right text-neutral-900 dark:text-neutral-100">
                      {entry.supported ? formatByteSize(entry.bytes) : 'Unsupported'}
                    </td>
                    <td className="px-3 py-2 font-mono text-right text-emerald-700 dark:text-emerald-400">
                      {entry.id === 'original' || !entry.supported
                        ? '—'
                        : `${entry.savedPercent}% (${formatByteSize(Math.max(0, entry.savedBytes))})`}
                    </td>
                    <td className="px-3 py-2 font-mono text-right text-neutral-700 dark:text-neutral-300">
                      {entry.id === 'original' || !entry.supported ? '1.00×' : `${entry.compressionRatio}×`}
                    </td>
                    <td className="px-3 py-2 font-mono text-right text-neutral-700 dark:text-neutral-300">
                      {entry.id === 'original' || !entry.supported
                        ? '—'
                        : formatByteSize(entry.bandwidthSavedPer1kViewsBytes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
