import { ConvertedMediaAsset, CropAspectRatio, ResponsiveImageVariant } from '../types';
import { deleteMediaAsset, saveMediaAsset } from './offlineUgcDb';

export type ImagePurpose = 'logo' | 'favicon' | 'hero' | 'banner' | 'card' | 'product' | 'avatar' | 'library';
export type TargetImageFormat = 'auto' | 'webp' | 'avif';

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface ImageConvertOptions {
  purpose: ImagePurpose;
  targetFormat?: TargetImageFormat;
  quality?: number;
  maxWidth?: number;
  maxHeight?: number;
  tenantId?: string;
  previousAssetId?: string;
  cropRect?: CropRect;
  focalPoint?: { x: number; y: number };
  aspectRatio?: CropAspectRatio;
  generateSrcSet?: boolean;
  responsiveWidths?: number[];
}

export interface PurposePreset {
  maxWidth: number;
  maxHeight: number;
  quality: number;
  label: string;
}

export const IMAGE_PURPOSE_PRESETS: Record<ImagePurpose, PurposePreset> = {
  logo: { maxWidth: 512, maxHeight: 256, quality: 0.92, label: 'Brand Logo (512x256 max)' },
  favicon: { maxWidth: 192, maxHeight: 192, quality: 0.92, label: 'Favicon / App Icon (192x192 max)' },
  hero: { maxWidth: 1920, maxHeight: 1080, quality: 0.86, label: 'Hero Stage Visual (1920x1080 max)' },
  banner: { maxWidth: 1920, maxHeight: 1080, quality: 0.85, label: 'Parallax Banner (1920x1080 max)' },
  card: { maxWidth: 1280, maxHeight: 960, quality: 0.85, label: 'Editorial / Case Visual (1280px max)' },
  product: { maxWidth: 1280, maxHeight: 1280, quality: 0.86, label: 'Catalog Product Image (1280px max)' },
  avatar: { maxWidth: 400, maxHeight: 400, quality: 0.86, label: 'Author / Team Avatar (400px max)' },
  library: { maxWidth: 1600, maxHeight: 1600, quality: 0.85, label: 'Media Library Asset (1600px max)' },
};

export const DEFAULT_RESPONSIVE_BREAKPOINTS = [480, 960, 1440];

/**
 * Pure helper: clamps image compression quality safely between 0.1 and 1.0.
 */
export function clampCompressionQuality(quality: number | undefined, fallback = 0.85): number {
  const val = typeof quality === 'number' && Number.isFinite(quality) ? quality : fallback;
  return Math.round(Math.min(1, Math.max(0.1, val)) * 100) / 100;
}

/**
 * Pure helper: parses crop aspect ratio string to numeric width/height ratio (or null for free crop).
 */
export function parseAspectRatioValue(ratio: CropAspectRatio | undefined): number | null {
  switch (ratio) {
    case '1:1':
      return 1;
    case '4:3':
      return 4 / 3;
    case '16:9':
      return 16 / 9;
    case '3:4':
      return 3 / 4;
    default:
      return null;
  }
}

/**
 * Pure helper: computes a bounded source pixel crop rectangle { sx, sy, sw, sh }
 * honoring aspectRatio, zoom (>= 1), and normalized focalPoint { x: 0..1, y: 0..1 }.
 */
export function computeCenteredCropRect(
  srcWidth: number,
  srcHeight: number,
  aspectRatio: CropAspectRatio = 'free',
  zoom = 1,
  focalPoint: { x: number; y: number } = { x: 0.5, y: 0.5 }
): CropRect {
  const W = Math.max(1, Math.round(srcWidth));
  const H = Math.max(1, Math.round(srcHeight));
  const safeZoom = Math.min(5, Math.max(1, Number.isFinite(zoom) ? zoom : 1));
  const fx = Math.min(1, Math.max(0, Number.isFinite(focalPoint.x) ? focalPoint.x : 0.5));
  const fy = Math.min(1, Math.max(0, Number.isFinite(focalPoint.y) ? focalPoint.y : 0.5));

  const targetRatio = parseAspectRatioValue(aspectRatio);
  let baseW = W;
  let baseH = H;

  if (targetRatio !== null) {
    const srcRatio = W / H;
    if (srcRatio > targetRatio) {
      baseH = H;
      baseW = Math.round(H * targetRatio);
    } else {
      baseW = W;
      baseH = Math.round(W / targetRatio);
    }
  }

  const sw = Math.max(1, Math.min(W, Math.round(baseW / safeZoom)));
  const sh = Math.max(1, Math.min(H, Math.round(baseH / safeZoom)));

  const centerX = fx * W;
  const centerY = fy * H;
  const sx = Math.max(0, Math.min(W - sw, Math.round(centerX - sw / 2)));
  const sy = Math.max(0, Math.min(H - sh, Math.round(centerY - sh / 2)));

  return { sx, sy, sw, sh };
}

/**
 * Pure helper: returns ascending unique responsive widths <= primaryWidth without upscaling.
 */
export function computeResponsiveWidths(
  primaryWidth: number,
  breakpoints: number[] = DEFAULT_RESPONSIVE_BREAKPOINTS
): number[] {
  const safePrimary = Math.max(1, Math.round(primaryWidth));
  const widths = breakpoints
    .map((w) => Math.round(w))
    .filter((w) => Number.isFinite(w) && w >= 120 && w < safePrimary);
  const unique = Array.from(new Set([...widths, safePrimary])).sort((a, b) => a - b);
  return unique;
}

/**
 * Pure helper: formats responsive image variants into a valid HTML img srcset attribute value.
 */
export function buildSrcSetString(variants: ResponsiveImageVariant[]): string {
  return [...variants]
    .sort((a, b) => a.width - b.width)
    .map((v) => `${v.dataUrl} ${v.width}w`)
    .join(', ');
}

/**
 * Pure helper: computes proportional dimensions within [maxWidth, maxHeight] without upscaling.
 */
export function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(srcWidth));
  const safeH = Math.max(1, Math.round(srcHeight));
  const ratio = Math.min(1, maxWidth / safeW, maxHeight / safeH);
  return {
    width: Math.max(1, Math.round(safeW * ratio)),
    height: Math.max(1, Math.round(safeH * ratio)),
  };
}

/**
 * Pure helper: calculates compression savings percentage safely.
 */
export function computeCompressionSavings(originalBytes: number, convertedBytes: number): number {
  if (!originalBytes || originalBytes <= 0) return 0;
  const pct = Math.round(((originalBytes - convertedBytes) / originalBytes) * 100);
  return Math.max(-100, Math.min(99, pct));
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

let cachedAvifSupport: boolean | null = null;

export async function detectAvifEncodeSupport(): Promise<boolean> {
  if (cachedAvifSupport !== null) return cachedAvifSupport;
  if (typeof document === 'undefined') {
    cachedAvifSupport = false;
    return false;
  }
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    const blob = await new Promise<Blob | null>((resolve) =>
      c.toBlob((b) => resolve(b), 'image/avif', 0.8)
    );
    cachedAvifSupport = Boolean(blob && blob.type === 'image/avif');
  } catch {
    cachedAvifSupport = false;
  }
  return cachedAvifSupport;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read converted image buffer.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElementFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    img.src = url;
  });
}

async function encodeCanvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/avif' | 'image/png',
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), mimeType, quality);
  });
}

/**
 * Converts a raw uploaded image File into a crisp, space-efficient WebP/AVIF asset
 * (honoring optional canvas crop rectangle, focal point, custom quality 0.1-1.0,
 * custom max dimensions, and automatic multi-resolution responsive srcset variants),
 * stores ONLY the converted asset in IndexedDB `media_assets`, and immediately discards raw buffers.
 */
export async function convertRawImageAndDiscard(
  file: File,
  options: ImageConvertOptions
): Promise<ConvertedMediaAsset & { rawFileDiscarded: true }> {
  const preset = IMAGE_PURPOSE_PRESETS[options.purpose];
  const maxWidth = Math.max(64, Math.round(options.maxWidth || preset.maxWidth));
  const maxHeight = Math.max(64, Math.round(options.maxHeight || preset.maxHeight));
  const quality = clampCompressionQuality(options.quality, preset.quality);
  const requestedFormat = options.targetFormat || 'auto';
  const tenantId = options.tenantId || 'global';
  const originalName = file.name || 'uploaded-image';
  const originalBytes = file.size;
  const shouldGenerateSrcSet =
    options.generateSrcSet ?? (options.purpose !== 'favicon' && options.purpose !== 'avatar');

  let tempObjectUrl: string | null = null;
  let bitmap: ImageBitmap | null = null;
  const canvas = document.createElement('canvas');
  const variantCanvas = document.createElement('canvas');

  try {
    let srcWidth = 0;
    let srcHeight = 0;

    if (typeof createImageBitmap === 'function' && !file.type.includes('svg')) {
      try {
        bitmap = await createImageBitmap(file);
        srcWidth = bitmap.width;
        srcHeight = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    let fallbackImg: HTMLImageElement | null = null;
    if (!bitmap) {
      tempObjectUrl = URL.createObjectURL(file);
      fallbackImg = await loadImageElementFromUrl(tempObjectUrl);
      srcWidth = fallbackImg.naturalWidth || fallbackImg.width || maxWidth;
      srcHeight = fallbackImg.naturalHeight || fallbackImg.height || maxHeight;
    }

    // Clamp source crop rectangle to decoded pixel bounds
    const rawCrop = options.cropRect;
    const sx = rawCrop ? Math.max(0, Math.min(srcWidth - 1, Math.round(rawCrop.sx))) : 0;
    const sy = rawCrop ? Math.max(0, Math.min(srcHeight - 1, Math.round(rawCrop.sy))) : 0;
    const sw = rawCrop
      ? Math.max(1, Math.min(srcWidth - sx, Math.round(rawCrop.sw)))
      : srcWidth;
    const sh = rawCrop
      ? Math.max(1, Math.min(srcHeight - sy, Math.round(rawCrop.sh)))
      : srcHeight;

    const { width, height } = computeTargetDimensions(sw, sh, maxWidth, maxHeight);
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D image conversion context unavailable in this browser.');
    }

    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (bitmap) {
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
    } else if (fallbackImg) {
      ctx.drawImage(fallbackImg, sx, sy, sw, sh, 0, 0, width, height);
    }

    let chosenMime: 'image/webp' | 'image/avif' | 'image/png' = 'image/webp';
    if (requestedFormat === 'avif' || requestedFormat === 'auto') {
      const avifSupported = await detectAvifEncodeSupport();
      if (avifSupported) {
        chosenMime = 'image/avif';
      }
    }

    let convertedBlob = await encodeCanvasToBlob(canvas, chosenMime, quality);

    if (chosenMime === 'image/avif') {
      const webpBlob = await encodeCanvasToBlob(canvas, 'image/webp', quality);
      if (
        webpBlob &&
        webpBlob.type === 'image/webp' &&
        (!convertedBlob || convertedBlob.type !== 'image/avif' || webpBlob.size < convertedBlob.size)
      ) {
        convertedBlob = webpBlob;
        chosenMime = 'image/webp';
      }
    }

    if (!convertedBlob || (convertedBlob.type !== 'image/webp' && convertedBlob.type !== 'image/avif')) {
      const webpRetry = await encodeCanvasToBlob(canvas, 'image/webp', quality);
      if (webpRetry && webpRetry.type === 'image/webp') {
        convertedBlob = webpRetry;
        chosenMime = 'image/webp';
      } else {
        convertedBlob = await encodeCanvasToBlob(canvas, 'image/png', 0.92);
        chosenMime = 'image/png';
      }
    }

    if (!convertedBlob) {
      throw new Error('Image conversion produced an empty output.');
    }

    const dataUrl = await blobToDataUrl(convertedBlob);
    const convertedBytes = convertedBlob.size;
    const savedPercent = computeCompressionSavings(originalBytes, convertedBytes);
    const formatLabel =
      chosenMime === 'image/avif' ? 'AVIF' : chosenMime === 'image/webp' ? 'WebP' : 'PNG';

    // Generate responsive multi-resolution srcset variants (strictly downscaled, never upscaled)
    const variants: ResponsiveImageVariant[] = [];
    if (shouldGenerateSrcSet && chosenMime !== 'image/png') {
      const targetWidths = computeResponsiveWidths(
        width,
        options.responsiveWidths || DEFAULT_RESPONSIVE_BREAKPOINTS
      );
      const vCtx = variantCanvas.getContext('2d');
      for (const targetW of targetWidths) {
        if (targetW === width) {
          variants.push({ width, height, bytes: convertedBytes, dataUrl });
          continue;
        }
        const targetH = Math.max(1, Math.round((height / width) * targetW));
        if (vCtx) {
          variantCanvas.width = targetW;
          variantCanvas.height = targetH;
          vCtx.clearRect(0, 0, targetW, targetH);
          vCtx.imageSmoothingEnabled = true;
          vCtx.imageSmoothingQuality = 'high';
          vCtx.drawImage(canvas, 0, 0, width, height, 0, 0, targetW, targetH);
          const vBlob = await encodeCanvasToBlob(variantCanvas, chosenMime, quality);
          if (vBlob) {
            const vDataUrl = await blobToDataUrl(vBlob);
            variants.push({
              width: targetW,
              height: targetH,
              bytes: vBlob.size,
              dataUrl: vDataUrl,
            });
          }
        }
      }
    } else {
      variants.push({ width, height, bytes: convertedBytes, dataUrl });
    }

    const srcSet = variants.length > 0 ? buildSrcSetString(variants) : undefined;

    const asset: ConvertedMediaAsset = {
      id: `media-${options.purpose}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId,
      purpose: options.purpose,
      mimeType: chosenMime,
      originalMimeType: file.type || 'image/raw',
      formatLabel,
      quality,
      width,
      height,
      originalName,
      originalBytes,
      convertedBytes,
      savedPercent,
      dataUrl,
      focalPoint: options.focalPoint,
      aspectRatio: options.aspectRatio,
      srcSet,
      variants: variants.length > 1 ? variants : undefined,
      createdAt: new Date().toISOString(),
    };

    if (options.previousAssetId && options.previousAssetId !== asset.id) {
      await deleteMediaAsset(options.previousAssetId).catch(() => {});
    }
    await saveMediaAsset(asset);

    return {
      ...asset,
      rawFileDiscarded: true,
    };
  } finally {
    if (bitmap) {
      try {
        bitmap.close();
      } catch {
        // ignore
      }
    }
    if (tempObjectUrl) {
      URL.revokeObjectURL(tempObjectUrl);
    }
    canvas.width = 0;
    canvas.height = 0;
    variantCanvas.width = 0;
    variantCanvas.height = 0;
  }
}

/**
 * HTML5 Canvas media-library entry point: defaults to WebP ('image/webp') so
 * every admin upload is compressed before entering app state & IndexedDB metadata.
 */
export async function compressImageWithCanvas(
  file: File,
  options: Partial<ImageConvertOptions> = {}
): Promise<ConvertedMediaAsset & { rawFileDiscarded: true }> {
  return convertRawImageAndDiscard(file, {
    purpose: options.purpose || 'library',
    targetFormat: options.targetFormat || 'webp',
    ...options,
  });
}

export interface FormatComparisonSummary {
  savedBytes: number;
  savedPercent: number;
  compressionRatio: number;
  bandwidthSavedPer1kViewsBytes: number;
}

export interface FormatComparisonEntry {
  id: 'original' | 'webp' | 'avif' | 'jpeg';
  label: string;
  mimeType: string;
  bytes: number;
  width: number;
  height: number;
  dataUrl: string;
  savedBytes: number;
  savedPercent: number;
  compressionRatio: number;
  bandwidthSavedPer1kViewsBytes: number;
  isEphemeralObjectUrl?: boolean;
  supported: boolean;
  note?: string;
}

export interface ImageFormatComparisonResult {
  sourceName: string;
  originalBytes: number;
  originalMimeType: string;
  originalWidth: number;
  originalHeight: number;
  hasTrueRawSource: boolean;
  quality: number;
  maxWidth: number;
  maxHeight: number;
  entries: FormatComparisonEntry[];
  ephemeralObjectUrls: string[];
}

/**
 * Pure helper: computes exact byte savings, compression multiplier, and per-1k-views bandwidth saved.
 */
export function computeFormatComparisonSummary(
  originalBytes: number,
  convertedBytes: number
): FormatComparisonSummary {
  const safeOrig = Number.isFinite(originalBytes) && originalBytes > 0 ? Math.round(originalBytes) : 0;
  const safeConv = Number.isFinite(convertedBytes) && convertedBytes >= 0 ? Math.round(convertedBytes) : 0;
  if (safeOrig === 0) {
    return {
      savedBytes: 0,
      savedPercent: 0,
      compressionRatio: 1,
      bandwidthSavedPer1kViewsBytes: 0,
    };
  }
  const savedBytes = safeOrig - safeConv;
  const savedPercent = computeCompressionSavings(safeOrig, safeConv);
  const compressionRatio =
    safeConv > 0 ? Math.round((safeOrig / safeConv) * 100) / 100 : 1;
  const bandwidthSavedPer1kViewsBytes = Math.max(0, savedBytes) * 1000;
  return {
    savedBytes,
    savedPercent,
    compressionRatio,
    bandwidthSavedPer1kViewsBytes,
  };
}

/**
 * Generates an ephemeral in-memory side-by-side comparison across Original, WebP,
 * and optional AVIF/JPEG renders using HTML5 Canvas without writing raw files to any persistent store.
 * Callers MUST revoke `ephemeralObjectUrls` on unmount or refresh.
 */
export async function compareImageFormatsWithCanvas(
  source: File | ConvertedMediaAsset,
  options: {
    quality?: number;
    maxWidth?: number;
    maxHeight?: number;
    includeAvif?: boolean;
    includeJpeg?: boolean;
  } = {}
): Promise<ImageFormatComparisonResult> {
  const quality = clampCompressionQuality(options.quality, 0.85);
  const maxWidth = Math.max(64, Math.round(options.maxWidth || 1600));
  const maxHeight = Math.max(64, Math.round(options.maxHeight || 1600));
  const isFile = typeof File !== 'undefined' && source instanceof File;

  const ephemeralObjectUrls: string[] = [];
  const canvas = document.createElement('canvas');
  let bitmap: ImageBitmap | null = null;

  try {
    let srcWidth = 0;
    let srcHeight = 0;
    let originalBytes = 0;
    let originalMimeType = 'image/png';
    let sourceName = 'image';
    let originalPreviewUrl = '';
    let hasTrueRawSource = false;

    if (typeof File !== 'undefined' && source instanceof File) {
      hasTrueRawSource = true;
      sourceName = source.name || 'uploaded-image';
      originalBytes = source.size;
      originalMimeType = source.type || 'image/raw';
      const objUrl = URL.createObjectURL(source);
      ephemeralObjectUrls.push(objUrl);
      originalPreviewUrl = objUrl;

      if (typeof createImageBitmap === 'function' && !originalMimeType.includes('svg')) {
        try {
          bitmap = await createImageBitmap(source);
          srcWidth = bitmap.width;
          srcHeight = bitmap.height;
        } catch {
          bitmap = null;
        }
      }
      if (!bitmap) {
        const img = await loadImageElementFromUrl(objUrl);
        srcWidth = img.naturalWidth || img.width || maxWidth;
        srcHeight = img.naturalHeight || img.height || maxHeight;
        const { width, height } = computeTargetDimensions(srcWidth, srcHeight, maxWidth, maxHeight);
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('2D canvas context unavailable.');
        ctx.clearRect(0, 0, width, height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
      } else {
        const { width, height } = computeTargetDimensions(srcWidth, srcHeight, maxWidth, maxHeight);
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('2D canvas context unavailable.');
        ctx.clearRect(0, 0, width, height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bitmap, 0, 0, width, height);
      }
    } else {
      const assetSource = source as ConvertedMediaAsset;
      hasTrueRawSource = false;
      sourceName = assetSource.originalName;
      originalBytes = assetSource.originalBytes || assetSource.convertedBytes;
      originalMimeType = assetSource.originalMimeType || assetSource.mimeType;
      originalPreviewUrl = assetSource.dataUrl;
      const img = await loadImageElementFromUrl(assetSource.dataUrl);
      srcWidth = img.naturalWidth || assetSource.width || maxWidth;
      srcHeight = img.naturalHeight || assetSource.height || maxHeight;
      const { width, height } = computeTargetDimensions(srcWidth, srcHeight, maxWidth, maxHeight);
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas context unavailable.');
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);
    }

    const outWidth = canvas.width;
    const outHeight = canvas.height;
    const entries: FormatComparisonEntry[] = [
      {
        id: 'original',
        label: hasTrueRawSource ? 'Original (Raw Upload)' : 'Original (Upload Baseline)',
        mimeType: originalMimeType,
        bytes: originalBytes,
        width: srcWidth,
        height: srcHeight,
        dataUrl: originalPreviewUrl,
        savedBytes: 0,
        savedPercent: 0,
        compressionRatio: 1,
        bandwidthSavedPer1kViewsBytes: 0,
        isEphemeralObjectUrl: isFile,
        supported: true,
        note: hasTrueRawSource
          ? 'Ephemeral session preview only — discarded on save/close'
          : 'Original raw upload was discarded; baseline bytes preserved in metadata',
      },
    ];

    const encodeToEntry = async (
      id: 'webp' | 'avif' | 'jpeg',
      mime: 'image/webp' | 'image/avif' | 'image/jpeg',
      label: string
    ): Promise<FormatComparisonEntry> => {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), mime, quality));
      if (!blob || blob.type !== mime) {
        return {
          id,
          label,
          mimeType: mime,
          bytes: 0,
          width: outWidth,
          height: outHeight,
          dataUrl: '',
          savedBytes: 0,
          savedPercent: 0,
          compressionRatio: 1,
          bandwidthSavedPer1kViewsBytes: 0,
          supported: false,
          note: `${label} encoding unsupported in this browser engine`,
        };
      }
      const dataUrl = await blobToDataUrl(blob);
      const summary = computeFormatComparisonSummary(originalBytes, blob.size);
      return {
        id,
        label,
        mimeType: mime,
        bytes: blob.size,
        width: outWidth,
        height: outHeight,
        dataUrl,
        savedBytes: summary.savedBytes,
        savedPercent: summary.savedPercent,
        compressionRatio: summary.compressionRatio,
        bandwidthSavedPer1kViewsBytes: summary.bandwidthSavedPer1kViewsBytes,
        supported: true,
      };
    };

    entries.push(await encodeToEntry('webp', 'image/webp', `WebP (Q:${quality.toFixed(2)})`));
    if (options.includeAvif !== false) {
      entries.push(await encodeToEntry('avif', 'image/avif', `AVIF (Q:${quality.toFixed(2)})`));
    }
    if (options.includeJpeg) {
      entries.push(await encodeToEntry('jpeg', 'image/jpeg', `JPEG (Q:${quality.toFixed(2)})`));
    }

    return {
      sourceName,
      originalBytes,
      originalMimeType,
      originalWidth: srcWidth,
      originalHeight: srcHeight,
      hasTrueRawSource,
      quality,
      maxWidth,
      maxHeight,
      entries,
      ephemeralObjectUrls,
    };
  } catch (err) {
    for (const url of ephemeralObjectUrls) {
      URL.revokeObjectURL(url);
    }
    throw err;
  } finally {
    if (bitmap) {
      try {
        bitmap.close();
      } catch {
        // ignore
      }
    }
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Re-optimizes an existing converted media asset at updated quality/dimensions
 * and persists the updated WebP/AVIF asset to IndexedDB.
 */
export async function reoptimizeConvertedMediaAsset(
  asset: ConvertedMediaAsset,
  options: {
    quality: number;
    targetFormat?: TargetImageFormat;
    maxWidth?: number;
    maxHeight?: number;
    generateSrcSet?: boolean;
    responsiveWidths?: number[];
  }
): Promise<ConvertedMediaAsset> {
  const resp = await fetch(asset.dataUrl);
  const blob = await resp.blob();
  const tempFile = new File([blob], asset.originalName || 'reoptimized-image', {
    type: asset.mimeType || 'image/webp',
  });
  const updated = await convertRawImageAndDiscard(tempFile, {
    purpose: asset.purpose,
    targetFormat: options.targetFormat || 'webp',
    quality: clampCompressionQuality(options.quality, asset.quality ?? 0.85),
    maxWidth: options.maxWidth,
    maxHeight: options.maxHeight,
    tenantId: asset.tenantId,
    previousAssetId: asset.id,
    focalPoint: asset.focalPoint,
    aspectRatio: asset.aspectRatio,
    generateSrcSet: options.generateSrcSet ?? true,
    responsiveWidths: options.responsiveWidths,
  });

  // Preserve original upload baseline metadata accurately
  const savedPercent = computeCompressionSavings(asset.originalBytes, updated.convertedBytes);
  const merged: ConvertedMediaAsset = {
    ...updated,
    originalBytes: asset.originalBytes,
    originalMimeType: asset.originalMimeType || updated.originalMimeType,
    originalName: asset.originalName || updated.originalName,
    savedPercent,
  };
  await saveMediaAsset(merged);
  return merged;
}

