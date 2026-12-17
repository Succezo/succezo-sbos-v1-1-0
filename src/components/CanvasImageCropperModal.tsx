import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crop, Crosshair, RotateCcw, X, Check, ZoomIn } from 'lucide-react';
import { CropAspectRatio } from '../types';
import {
  computeCenteredCropRect,
  CropRect,
  ImagePurpose,
} from '../utils/imageConverter';
import { getContrastingTextColor } from '../utils/brandingTheme';

interface CanvasImageCropperModalProps {
  file: File;
  purpose: ImagePurpose;
  defaultAspectRatio?: CropAspectRatio;
  accentColor?: string;
  onConfirm: (result: {
    cropRect: CropRect;
    focalPoint: { x: number; y: number };
    aspectRatio: CropAspectRatio;
  }) => void;
  onSkipCrop: () => void;
  onCancel: () => void;
}

const ASPECT_OPTIONS: { id: CropAspectRatio; label: string; hint: string }[] = [
  { id: 'free', label: 'Free', hint: 'Original Ratio' },
  { id: '1:1', label: '1:1', hint: 'Product Square' },
  { id: '4:3', label: '4:3', hint: 'Editorial Card' },
  { id: '16:9', label: '16:9', hint: 'Hero / Banner' },
  { id: '3:4', label: '3:4', hint: 'Portrait' },
];

export const CanvasImageCropperModal: React.FC<CanvasImageCropperModalProps> = ({
  file,
  purpose,
  defaultAspectRatio,
  accentColor = '#2563EB',
  onConfirm,
  onSkipCrop,
  onCancel,
}) => {
  const initialRatio: CropAspectRatio =
    defaultAspectRatio && defaultAspectRatio !== 'free'
      ? defaultAspectRatio
      : purpose === 'product' || purpose === 'favicon' || purpose === 'avatar'
      ? '1:1'
      : purpose === 'hero' || purpose === 'banner'
      ? '16:9'
      : 'free';

  const [aspectRatio, setAspectRatio] = useState<CropAspectRatio>(initialRatio);
  const [zoom, setZoom] = useState<number>(1);
  const [focalPoint, setFocalPoint] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [imgSize, setImgSize] = useState<{ width: number; height: number } | null>(null);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [isDraggingFocal, setIsDraggingFocal] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const drawTransformRef = useRef<{ offsetX: number; offsetY: number; drawW: number; drawH: number }>({
    offsetX: 0,
    offsetY: 0,
    drawW: 1,
    drawH: 1,
  });

  // Load image transiently into Canvas memory and revoke ObjectURL on cleanup
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    let cancelled = false;

    img.onload = () => {
      if (cancelled) return;
      loadedImgRef.current = img;
      setImgSize({
        width: img.naturalWidth || img.width || 800,
        height: img.naturalHeight || img.height || 600,
      });
      setDecodeError(null);
    };
    img.onerror = () => {
      if (cancelled) return;
      setDecodeError('Unable to decode image for cropping preview.');
    };
    img.src = objectUrl;

    return () => {
      cancelled = true;
      loadedImgRef.current = null;
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const activeCropRect = useMemo<CropRect | null>(() => {
    if (!imgSize) return null;
    return computeCenteredCropRect(imgSize.width, imgSize.height, aspectRatio, zoom, focalPoint);
  }, [imgSize, aspectRatio, zoom, focalPoint]);

  // Draw live HTML5 Canvas crop + rule-of-thirds + focal reticle overlay
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = loadedImgRef.current;
    if (!canvas || !img || !imgSize || !activeCropRect) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    // Checkerboard / dark matte studio canvas backdrop
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, cw, ch);

    const pad = 18;
    const availW = cw - pad * 2;
    const availH = ch - pad * 2;
    const scale = Math.min(availW / imgSize.width, availH / imgSize.height);
    const drawW = imgSize.width * scale;
    const drawH = imgSize.height * scale;
    const offsetX = (cw - drawW) / 2;
    const offsetY = (ch - drawH) / 2;

    drawTransformRef.current = { offsetX, offsetY, drawW, drawH };

    // Draw full source image
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

    // Map crop rect into canvas display space
    const rx = offsetX + (activeCropRect.sx / imgSize.width) * drawW;
    const ry = offsetY + (activeCropRect.sy / imgSize.height) * drawH;
    const rw = (activeCropRect.sw / imgSize.width) * drawW;
    const rh = (activeCropRect.sh / imgSize.height) * drawH;

    // Dark vignette outside active crop region using evenodd clipping rule
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.68)';
    ctx.beginPath();
    ctx.rect(offsetX, offsetY, drawW, drawH);
    ctx.rect(rx, ry, rw, rh);
    ctx.fill('evenodd');
    ctx.restore();

    // Crop outline
    ctx.save();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(rx, ry, rw, rh);

    // Rule of thirds guidelines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx + rw / 3, ry);
    ctx.lineTo(rx + rw / 3, ry + rh);
    ctx.moveTo(rx + (2 * rw) / 3, ry);
    ctx.lineTo(rx + (2 * rw) / 3, ry + rh);
    ctx.moveTo(rx, ry + rh / 3);
    ctx.lineTo(rx + rw, ry + rh / 3);
    ctx.moveTo(rx, ry + (2 * rh) / 3);
    ctx.lineTo(rx + rw, ry + (2 * rh) / 3);
    ctx.stroke();

    // Corner brackets
    const bLen = Math.min(14, rw / 4, rh / 4);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(rx, ry + bLen);
    ctx.lineTo(rx, ry);
    ctx.lineTo(rx + bLen, ry);
    // Top-right
    ctx.moveTo(rx + rw - bLen, ry);
    ctx.lineTo(rx + rw, ry);
    ctx.lineTo(rx + rw, ry + bLen);
    // Bottom-left
    ctx.moveTo(rx, ry + rh - bLen);
    ctx.lineTo(rx, ry + rh);
    ctx.lineTo(rx + bLen, ry + rh);
    // Bottom-right
    ctx.moveTo(rx + rw - bLen, ry + rh);
    ctx.lineTo(rx + rw, ry + rh);
    ctx.lineTo(rx + rw, ry + rh - bLen);
    ctx.stroke();

    // Focal Point crosshair reticle
    const fxPx = offsetX + focalPoint.x * drawW;
    const fyPx = offsetY + focalPoint.y * drawH;
    ctx.beginPath();
    ctx.arc(fxPx, fyPx, 10, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FBBF24';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(fxPx, fyPx, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#FBBF24';
    ctx.fill();
    ctx.restore();
  }, [imgSize, activeCropRect, focalPoint, accentColor]);

  const updateFocalFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const canvasX = ((clientX - rect.left) / rect.width) * canvas.width;
    const canvasY = ((clientY - rect.top) / rect.height) * canvas.height;
    const { offsetX, offsetY, drawW, drawH } = drawTransformRef.current;
    const nx = Math.min(1, Math.max(0, (canvasX - offsetX) / drawW));
    const ny = Math.min(1, Math.max(0, (canvasY - offsetY) / drawH));
    setFocalPoint({ x: Math.round(nx * 100) / 100, y: Math.round(ny * 100) / 100 });
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900">
          <div className="flex items-center gap-2.5">
            <Crop className="w-4 h-4" style={{ color: accentColor }} />
            <div>
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                Canvas Crop &amp; Focal Point Studio
              </h3>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                Click or drag on canvas to set focal point · Crop happens before WebP/AVIF compression
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-md text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
            aria-label="Close cropper"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {decodeError ? (
            <div className="p-6 text-center text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 rounded-lg border border-rose-200 dark:border-rose-900">
              {decodeError}
            </div>
          ) : (
            <div className="relative rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-slate-950">
              <canvas
                ref={canvasRef}
                width={640}
                height={360}
                onMouseDown={(e) => {
                  setIsDraggingFocal(true);
                  updateFocalFromPointer(e.clientX, e.clientY);
                }}
                onMouseMove={(e) => {
                  if (isDraggingFocal) {
                    updateFocalFromPointer(e.clientX, e.clientY);
                  }
                }}
                onMouseUp={() => setIsDraggingFocal(false)}
                onMouseLeave={() => setIsDraggingFocal(false)}
                className="w-full h-auto block cursor-crosshair select-none"
              />
              {activeCropRect && imgSize && (
                <div className="px-3 py-1.5 bg-neutral-950/90 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-300 tabular-nums">
                  <span>
                    Source: {imgSize.width}×{imgSize.height}px → Crop: {activeCropRect.sw}×{activeCropRect.sh}px
                  </span>
                  <span className="flex items-center gap-1 text-amber-400">
                    <Crosshair className="w-3 h-3" />
                    Focal Point: {Math.round(focalPoint.x * 100)}%, {Math.round(focalPoint.y * 100)}%
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Aspect Ratio + Zoom Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                Crop Aspect Ratio
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {ASPECT_OPTIONS.map((opt) => {
                  const active = aspectRatio === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAspectRatio(opt.id)}
                      className={`px-2 py-1.5 rounded border text-center cursor-pointer transition-colors ${
                        active
                          ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 border-neutral-900 dark:border-neutral-100 font-semibold'
                          : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:border-neutral-400'
                      }`}
                      title={opt.hint}
                    >
                      <div className="text-[11px] font-mono">{opt.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                <span className="flex items-center gap-1">
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>Crop Zoom ({zoom.toFixed(2)}×)</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setFocalPoint({ x: 0.5, y: 0.5 });
                  }}
                  className="inline-flex items-center gap-1 text-[10px] font-mono text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Center</span>
                </button>
              </div>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSkipCrop}
            className="px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            Skip Crop (Full Image)
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!activeCropRect || Boolean(decodeError)}
              onClick={() => {
                if (activeCropRect) {
                  onConfirm({
                    cropRect: activeCropRect,
                    focalPoint,
                    aspectRatio,
                  });
                }
              }}
              style={{
                backgroundColor: accentColor,
                color: getContrastingTextColor(accentColor),
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold hover:brightness-110 disabled:opacity-40 cursor-pointer shadow-sm"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply Crop &amp; Compress</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
