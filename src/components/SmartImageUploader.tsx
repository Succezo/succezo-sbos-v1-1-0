import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Trash2,
  CheckCircle2,
  Image as ImageIcon,
  RefreshCw,
  AlertCircle,
  Crop,
  Columns2,
} from 'lucide-react';
import {
  clampCompressionQuality,
  convertRawImageAndDiscard,
  CropRect,
  formatByteSize,
  IMAGE_PURPOSE_PRESETS,
  ImagePurpose,
  TargetImageFormat,
} from '../utils/imageConverter';
import { deleteMediaAsset } from '../utils/offlineUgcDb';
import { getContrastingTextColor } from '../utils/brandingTheme';
import {
  ConvertedMediaAsset,
  CropAspectRatio,
  ImageCompressionSettings,
} from '../types';
import { CanvasImageCropperModal } from './CanvasImageCropperModal';
import { FormatComparisonPanel } from './FormatComparisonPanel';

interface SmartImageUploaderProps {
  label: string;
  hint?: string;
  purpose: ImagePurpose;
  currentUrl?: string;
  currentAssetId?: string;
  tenantId?: string;
  accentColor?: string;
  compressionSettings?: ImageCompressionSettings;
  onConverted: (result: {
    asset: ConvertedMediaAsset;
    dataUrl: string;
    assetId: string;
    srcSet?: string;
    focalPoint?: { x: number; y: number };
    formatLabel: string;
    width: number;
    height: number;
    originalBytes: number;
    convertedBytes: number;
    savedPercent: number;
    ephemeralRawFile?: File;
  }) => void;
  onApplyQuality?: (quality: number) => void;
  onClear?: () => void;
}

export const SmartImageUploader: React.FC<SmartImageUploaderProps> = ({
  label,
  hint,
  purpose,
  currentUrl,
  currentAssetId,
  tenantId = 'global',
  accentColor = '#3B82F6',
  compressionSettings,
  onConverted,
  onApplyQuality,
  onClear,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const preset = IMAGE_PURPOSE_PRESETS[purpose];

  const [targetFormat, setTargetFormat] = useState<TargetImageFormat>(
    compressionSettings?.targetFormat || 'webp'
  );
  const [targetQuality, setTargetQuality] = useState<number>(
    clampCompressionQuality(compressionSettings?.quality, preset.quality)
  );
  const [enableCropBeforeCompress, setEnableCropBeforeCompress] = useState<boolean>(
    compressionSettings?.enableCropper ?? purpose !== 'favicon'
  );
  const [pendingRawFile, setPendingRawFile] = useState<File | null>(null);
  const [ephemeralSessionFile, setEphemeralSessionFile] = useState<File | null>(null);
  const [lastConvertedAsset, setLastConvertedAsset] = useState<ConvertedMediaAsset | null>(null);
  const [showFormatCompare, setShowFormatCompare] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastStats, setLastStats] = useState<{
    originalBytes: number;
    convertedBytes: number;
    savedPercent: number;
    formatLabel: string;
    width: number;
    height: number;
    variantWidths?: number[];
  } | null>(null);

  // Clear volatile in-memory raw file reference on unmount
  useEffect(() => {
    return () => {
      setEphemeralSessionFile(null);
    };
  }, []);

  useEffect(() => {
    if (!compressionSettings) return;
    setTargetFormat(compressionSettings.targetFormat || 'webp');
    setTargetQuality(clampCompressionQuality(compressionSettings.quality, preset.quality));
    setEnableCropBeforeCompress(compressionSettings.enableCropper);
  }, [
    compressionSettings?.targetFormat,
    compressionSettings?.quality,
    compressionSettings?.enableCropper,
    preset.quality,
  ]);

  const effectiveMaxWidth =
    purpose === 'logo' || purpose === 'favicon' || purpose === 'avatar'
      ? preset.maxWidth
      : compressionSettings?.maxWidth || preset.maxWidth;
  const effectiveMaxHeight =
    purpose === 'logo' || purpose === 'favicon' || purpose === 'avatar'
      ? preset.maxHeight
      : compressionSettings?.maxHeight || preset.maxHeight;

  const runConversion = async (
    file: File,
    cropOptions?: {
      cropRect: CropRect;
      focalPoint: { x: number; y: number };
      aspectRatio: CropAspectRatio;
    }
  ) => {
    setErrorMsg(null);
    setIsConverting(true);
    try {
      const converted = await convertRawImageAndDiscard(file, {
        purpose,
        targetFormat,
        quality: clampCompressionQuality(targetQuality, preset.quality),
        maxWidth: effectiveMaxWidth,
        maxHeight: effectiveMaxHeight,
        tenantId,
        previousAssetId: currentAssetId,
        cropRect: cropOptions?.cropRect,
        focalPoint: cropOptions?.focalPoint,
        aspectRatio: cropOptions?.aspectRatio,
        generateSrcSet:
          compressionSettings?.generateSrcSet ?? (purpose !== 'favicon' && purpose !== 'avatar'),
        responsiveWidths: compressionSettings?.responsiveWidths,
      });

      setLastStats({
        originalBytes: converted.originalBytes,
        convertedBytes: converted.convertedBytes,
        savedPercent: converted.savedPercent,
        formatLabel: converted.formatLabel,
        width: converted.width,
        height: converted.height,
        variantWidths: converted.variants?.map((v) => v.width),
      });

      setLastConvertedAsset(converted);
      setEphemeralSessionFile(file);

      onConverted({
        asset: converted,
        dataUrl: converted.dataUrl,
        assetId: converted.id,
        srcSet: converted.srcSet,
        focalPoint: converted.focalPoint,
        formatLabel: converted.formatLabel,
        width: converted.width,
        height: converted.height,
        originalBytes: converted.originalBytes,
        convertedBytes: converted.convertedBytes,
        savedPercent: converted.savedPercent,
        ephemeralRawFile: file,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to convert uploaded image.');
    } finally {
      setIsConverting(false);
      setPendingRawFile(null);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPEG, WebP, GIF, SVG, or AVIF).');
      return;
    }
    setErrorMsg(null);

    // SVG files or when cropper toggle is disabled bypass modal and convert immediately
    if (enableCropBeforeCompress && !file.type.includes('svg')) {
      setPendingRawFile(file);
      return;
    }

    await runConversion(file);
  };

  const handleRemove = async () => {
    if (currentAssetId) {
      await deleteMediaAsset(currentAssetId).catch(() => {});
    }
    setLastStats(null);
    setEphemeralSessionFile(null);
    setLastConvertedAsset(null);
    setShowFormatCompare(false);
    setErrorMsg(null);
    if (onClear) onClear();
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const dropped = e.dataTransfer?.files?.[0];
        if (dropped) handleFileSelected(dropped);
      }}
      className={`p-3.5 border rounded-lg space-y-3 transition-colors ${
        isDragging
          ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-500 dark:border-amber-400'
          : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <label className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            {label}
          </label>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
            {hint ||
              `${effectiveMaxWidth}×${effectiveMaxHeight}px max · Q:${targetQuality.toFixed(2)} · Auto-converted & raw discarded.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <select
            value={targetFormat}
            onChange={(e) => setTargetFormat(e.target.value as TargetImageFormat)}
            className="px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-200"
            title="Converted output format"
          >
            <option value="webp">WebP (Compact)</option>
            <option value="avif">AVIF (Smallest)</option>
            <option value="auto">Auto Best</option>
          </select>

          <label
            className="inline-flex items-center gap-1 px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer"
            title="Quality 0.1 to 1.0"
          >
            <span>Q:</span>
            <input
              type="range"
              min={0.1}
              max={1.0}
              step={0.05}
              value={targetQuality}
              onChange={(e) => setTargetQuality(Number(e.target.value))}
              className="w-14 accent-amber-500 cursor-pointer"
            />
            <span className="tabular-nums w-7 text-right">{targetQuality.toFixed(2)}</span>
          </label>

          <button
            type="button"
            onClick={() => setEnableCropBeforeCompress((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-mono cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              enableCropBeforeCompress
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                : 'bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
            }`}
            title="Toggle interactive HTML5 Canvas crop & focal point tool before compression"
          >
            <Crop className="w-3 h-3" />
            <span>{enableCropBeforeCompress ? 'Crop: ON' : 'Crop: OFF'}</span>
          </button>

          <button
            type="button"
            aria-pressed={showFormatCompare}
            onClick={() => setShowFormatCompare((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-mono cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              showFormatCompare
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                : 'bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
            }`}
            title="Compare Original vs WebP/AVIF formats and resulting file sizes side-by-side"
          >
            <Columns2 className="w-3 h-3" />
            <span>Compare Formats</span>
          </button>
        </div>
      </div>

      {/* Preview + Controls */}
      <div className="flex items-center gap-3">
        <div className="w-16 h-16 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex items-center justify-center overflow-hidden shrink-0">
          {currentUrl ? (
            <img
              src={currentUrl}
              alt={label}
              className="w-full h-full object-contain p-1"
            />
          ) : (
            <ImageIcon className="w-5 h-5 text-neutral-400 dark:text-neutral-600" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <label
              style={{
                backgroundColor: accentColor,
                color: getContrastingTextColor(accentColor),
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer hover:brightness-110 transition-all shadow-sm"
            >
              {isConverting ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                {isConverting
                  ? 'Converting...'
                  : currentUrl
                  ? 'Replace & Optimize Image'
                  : 'Upload & Optimize Image'}
              </span>
              <input
                ref={inputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,image/bmp,image/svg+xml,image/avif"
                onChange={(e) => handleFileSelected(e.target.files?.[0])}
                className="hidden"
              />
            </label>

            {currentUrl && onClear && (
              <button
                type="button"
                onClick={handleRemove}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>

          {lastStats && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {formatByteSize(lastStats.originalBytes)} RAW → {formatByteSize(lastStats.convertedBytes)} {lastStats.formatLabel} ({lastStats.width}x{lastStats.height}
                {lastStats.savedPercent > 0 ? `, ${lastStats.savedPercent}% saved` : ''})
                {lastStats.variantWidths && lastStats.variantWidths.length > 1
                  ? ` · srcset: ${lastStats.variantWidths.map((w) => `${w}w`).join('/')}`
                  : ''}
                {' · Raw file discarded'}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-1.5 text-[11px] text-rose-700 dark:text-rose-400">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </div>

      {/* Inline Side-by-Side Format Comparison Drawer */}
      {showFormatCompare && (
        <FormatComparisonPanel
          rawFile={ephemeralSessionFile}
          asset={lastConvertedAsset}
          compressionSettings={compressionSettings}
          accentColor={accentColor}
          onApplyQuality={(q) => {
            setTargetQuality(q);
            if (onApplyQuality) onApplyQuality(q);
          }}
          onClose={() => setShowFormatCompare(false)}
        />
      )}

      {/* Canvas Cropper & Focal Point Modal (opened prior to compression) */}
      {pendingRawFile && (
        <CanvasImageCropperModal
          file={pendingRawFile}
          purpose={purpose}
          defaultAspectRatio={compressionSettings?.defaultAspectRatio}
          accentColor={accentColor}
          onConfirm={(cropResult) => {
            const fileToConvert = pendingRawFile;
            setPendingRawFile(null);
            runConversion(fileToConvert, cropResult);
          }}
          onSkipCrop={() => {
            const fileToConvert = pendingRawFile;
            setPendingRawFile(null);
            runConversion(fileToConvert);
          }}
          onCancel={() => {
            setPendingRawFile(null);
            if (inputRef.current) inputRef.current.value = '';
          }}
        />
      )}
    </div>
  );
};
