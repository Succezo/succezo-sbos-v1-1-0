import React, { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  X,
  ScanLine,
  Package,
  AlertTriangle,
  MapPin,
  Plus,
  Minus,
  CheckCircle2,
  RefreshCw,
  Upload,
  Keyboard,
  ArrowRight,
} from 'lucide-react';
import { ProductItem } from '../types';
import {
  ProductVariantItem,
  WarehouseLocation,
  DEFAULT_WAREHOUSE_BINS,
} from '../data/inventoryPosData';
import {
  QuickAdjustActionType,
  ScannedProductMatch,
  createHidScannerBufferState,
  deriveEan13FromSku,
  processHidKeystrokeBuffer,
  resolveScannedBarcodeOrQrPayload,
  resolveVariantBinCode,
  validateAndComputeQuickAdjustDelta,
} from '../utils/barcodeQrEngine';

export interface QuickAdjustSubmissionPayload {
  actionType: QuickAdjustActionType;
  sku: string;
  title: string;
  productId?: string;
  variantId?: string;
  locationId: string;
  deltaQuantity: number;
  damageQuantity: number;
  damageDisposition: 'scrap' | 'quarantine';
  damageCategory: string;
  newBinCode: string;
  notes: string;
}

interface QuickAdjustInventoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: ProductItem[];
  variants: ProductVariantItem[];
  locations: WarehouseLocation[];
  activeLocationId: string;
  onApplyQuickAdjust: (payload: QuickAdjustSubmissionPayload) => Promise<void> | void;
  initialVariantId?: string | null;
}

export const QuickAdjustInventoryModal: React.FC<QuickAdjustInventoryModalProps> = ({
  isOpen,
  onClose,
  products,
  variants,
  locations,
  activeLocationId,
  onApplyQuickAdjust,
  initialVariantId = null,
}) => {
  const [matchedScan, setMatchedScan] = useState<ScannedProductMatch | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSourceLabel, setScanSourceLabel] = useState<string>('Mobile Camera');

  // Simplified Quick Adjust Form State
  const [actionMode, setActionMode] = useState<QuickAdjustActionType>('stock_adjust');
  const [stockDelta, setStockDelta] = useState<number>(1);
  const [damageQty, setDamageQty] = useState<number>(1);
  const [damageDisposition, setDamageDisposition] = useState<'scrap' | 'quarantine'>('quarantine');
  const [damageCategory, setDamageCategory] = useState<string>('Transit / Handling Damage');
  const [targetLocationId, setTargetLocationId] = useState<string>(activeLocationId);
  const [newBinCode, setNewBinCode] = useState<string>('');
  const [reasonNote, setReasonNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completionMessage, setCompletionMessage] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const hidBufferRef = useRef(createHidScannerBufferState());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const populateMatchDefaults = useCallback(
    (match: ScannedProductMatch, locId: string) => {
      const currentBin = resolveVariantBinCode(match.variant, locId);
      setTargetLocationId(locId);
      setNewBinCode(currentBin);
      setStockDelta(1);
      setDamageQty(1);
      setReasonNote('');
      setCompletionMessage(null);
      setScanError(null);
    },
    []
  );

  const handleDecodedBarcode = useCallback(
    (rawPayload: string, source: string) => {
      const clean = String(rawPayload || '').trim();
      if (!clean) return;
      const match = resolveScannedBarcodeOrQrPayload({
        rawPayload: clean,
        products,
        variants,
      });
      if (!match.matched) {
        setScanError(`Scanned "${match.extractedKey}" — no catalog product or SKU variant matched.`);
        return;
      }
      stopCamera();
      setScanSourceLabel(source);
      setMatchedScan(match);
      populateMatchDefaults(match, activeLocationId);
    },
    [products, variants, activeLocationId, stopCamera, populateMatchDefaults]
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setScanError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Mobile camera unavailable in this browser context. Scan via USB HID scanner or enter SKU below.');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 40);

      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;
      const detector = DetectorCtor
        ? new DetectorCtor({
            formats: ['qr_code', 'code_128', 'ean_13', 'ean_8', 'upc_a'],
          })
        : null;

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const scanFrame = async () => {
        if (!streamRef.current || !videoRef.current) return;
        const vid = videoRef.current;
        if (vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
          if (detector) {
            try {
              const found = await detector.detect(vid);
              if (found && found[0]?.rawValue) {
                handleDecodedBarcode(found[0].rawValue, 'Mobile Camera');
                return;
              }
            } catch {
              // continue to jsQR fallback
            }
          }
          if (ctx) {
            canvas.width = vid.videoWidth;
            canvas.height = vid.videoHeight;
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qr = jsQR(imgData.data, imgData.width, imgData.height);
            if (qr?.data) {
              handleDecodedBarcode(qr.data, 'Mobile Camera QR');
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(() => {
          void scanFrame();
        });
      };

      rafRef.current = requestAnimationFrame(() => {
        void scanFrame();
      });
    } catch {
      setCameraError(
        'Camera permission blocked or no optical sensor found. Use USB HID scanner, image upload, or quick SKU buttons below.'
      );
      stopCamera();
    }
  }, [stopCamera, handleDecodedBarcode]);

  // Activate camera automatically when modal opens in scan mode
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setMatchedScan(null);
      setCompletionMessage(null);
      setScanError(null);
      return;
    }

    setTargetLocationId(activeLocationId);
    if (initialVariantId) {
      const presetVariant = variants.find((v) => v.id === initialVariantId);
      if (presetVariant) {
        const match = resolveScannedBarcodeOrQrPayload({
          rawPayload: presetVariant.sku,
          products,
          variants,
        });
        setMatchedScan(match);
        setScanSourceLabel('Matrix Direct Select');
        populateMatchDefaults(match, activeLocationId);
        stopCamera();
        return;
      }
    }

    setMatchedScan(null);
    void startCamera();
    return () => {
      stopCamera();
    };
  }, [isOpen, initialVariantId, activeLocationId]);

  // USB / Bluetooth HID keyboard-wedge scanner listener while scanner stage is open
  useEffect(() => {
    if (!isOpen || matchedScan) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const res = processHidKeystrokeBuffer(hidBufferRef.current, e.key, Date.now(), 65);
      hidBufferRef.current = res.nextState;
      if (res.completedScan) {
        e.preventDefault();
        handleDecodedBarcode(res.completedScan, 'USB HID Scanner');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, matchedScan, handleDecodedBarcode]);

  const handleImageUploadDecode = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;
      if (DetectorCtor) {
        const detector = new DetectorCtor({
          formats: ['qr_code', 'code_128', 'ean_13', 'ean_8', 'upc_a'],
        });
        const detected = await detector.detect(bitmap);
        if (detected?.[0]?.rawValue) {
          handleDecodedBarcode(detected[0].rawValue, 'Uploaded Image Barcode');
          return;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(imgData.data, imgData.width, imgData.height);
        if (qr?.data) {
          handleDecodedBarcode(qr.data, 'Uploaded Image QR');
          return;
        }
      }
      setScanError('Could not detect a readable QR code or barcode in the uploaded image.');
    } catch {
      setScanError('Unable to decode selected image file.');
    }
  };

  if (!isOpen) return null;

  // Live variant/product lookup so stock & bin display reflect immediate updates
  const liveVariant = matchedScan?.variant
    ? variants.find((v) => v.id === matchedScan.variant!.id) || matchedScan.variant
    : undefined;
  const liveProduct = matchedScan?.product
    ? products.find((p) => p.id === matchedScan.product!.id) || matchedScan.product
    : liveVariant
    ? products.find((p) => p.id === liveVariant.productId)
    : undefined;

  const resolvedSku = liveVariant?.sku || liveProduct?.sku || matchedScan?.extractedKey || '';
  const resolvedTitle =
    liveVariant?.name || liveProduct?.title || matchedScan?.sharedProductPayload?.title || resolvedSku;
  const currentLocationStock = liveVariant
    ? liveVariant.stockByLocation[targetLocationId] || 0
    : liveProduct?.stock || 0;
  const currentBin = resolveVariantBinCode(liveVariant, targetLocationId);
  const activeLocationObj = locations.find((l) => l.id === targetLocationId) || locations[0];

  const computation = validateAndComputeQuickAdjustDelta({
    currentStock: currentLocationStock,
    actionType: actionMode,
    stockDelta,
    damageQty,
    newBinCode,
  });

  const handleScanNext = () => {
    setMatchedScan(null);
    setCompletionMessage(null);
    setManualBarcodeInput('');
    void startCamera();
  };

  const handleSubmitQuickAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedScan || !computation.valid || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onApplyQuickAdjust({
        actionType: actionMode,
        sku: resolvedSku,
        title: resolvedTitle,
        productId: liveProduct?.id,
        variantId: liveVariant?.id,
        locationId: targetLocationId,
        deltaQuantity: computation.delta,
        damageQuantity: actionMode === 'log_damage' ? Math.max(1, Math.round(damageQty)) : 0,
        damageDisposition,
        damageCategory,
        newBinCode: computation.normalizedBinCode || newBinCode.trim().toUpperCase(),
        notes: reasonNote.trim(),
      });

      if (actionMode === 'stock_adjust') {
        const sign = computation.delta > 0 ? `+${computation.delta}` : `${computation.delta}`;
        setCompletionMessage(
          `Stock updated (${sign} units) at ${activeLocationObj?.code || targetLocationId}. New balance: ${computation.nextStock} units.`
        );
      } else if (actionMode === 'log_damage') {
        setCompletionMessage(
          `Logged ${Math.max(1, Math.round(damageQty))} damaged unit(s) as ${
            damageDisposition === 'quarantine' ? 'Quarantine Hold' : 'Scrap Write-Off'
          }. Sellable stock is now ${computation.nextStock}.`
        );
      } else {
        setCompletionMessage(
          `Relocated ${resolvedSku} at ${activeLocationObj?.code || targetLocationId} to bin ${computation.normalizedBinCode}.`
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      data-testid="quick-adjust-modal"
      className="fixed inset-0 z-50 bg-neutral-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Adjust Inventory Scanner Modal"
    >
      <div className="w-full max-w-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400 font-semibold">
              Quick Adjust Mode · {activeLocationObj?.code || 'WAREHOUSE'}
            </div>
            <h3 className="text-base font-bold text-neutral-950 dark:text-neutral-100 truncate">
              {matchedScan ? 'On-the-Fly Stock, Damage & Bin Adjust' : 'Mobile Camera Barcode & QR Scanner'}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {matchedScan && (
              <button
                type="button"
                data-testid="quick-adjust-scan-next-btn"
                onClick={handleScanNext}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Scan Next</span>
              </button>
            )}
            <button
              type="button"
              data-testid="quick-adjust-close-btn"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              aria-label="Close Quick Adjust"
              className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* STAGE 1: MOBILE CAMERA BARCODE & QR SCANNER */}
        {!matchedScan ? (
          <div className="p-5 space-y-4">
            <div className="relative rounded-xl overflow-hidden bg-neutral-950 border border-neutral-800 aspect-[4/3] sm:aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive ? 'opacity-100' : 'opacity-25'}`}
              />
              {/* Scanning reticle */}
              <div className="pointer-events-none absolute inset-6 sm:inset-10 border border-amber-400/50 rounded-lg">
                <div className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-amber-400 rounded-tl" />
                <div className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-amber-400 rounded-tr" />
                <div className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-amber-400 rounded-bl" />
                <div className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-amber-400 rounded-br" />
                {cameraActive && (
                  <div className="absolute inset-x-2 top-1/2 h-0.5 bg-amber-400/80 shadow-[0_0_8px_#fbbf24] animate-pulse" />
                )}
              </div>

              {!cameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center gap-3">
                  <ScanLine className="w-8 h-8 text-amber-400" />
                  <p className="text-xs text-neutral-200 max-w-sm">
                    {cameraError || 'Initializing rear camera optical scanner for QR, Code128, and EAN-13 labels...'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Activate Mobile Camera</span>
                  </button>
                </div>
              )}
            </div>

            {scanError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{scanError}</span>
              </div>
            )}

            {/* Manual Barcode / USB HID / Image Fallback */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleDecodedBarcode(manualBarcodeInput, 'Barcode Entry / HID');
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Keyboard className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  data-testid="quick-adjust-manual-scan-input"
                  value={manualBarcodeInput}
                  onChange={(e) => setManualBarcodeInput(e.target.value)}
                  placeholder="Scan with USB HID or enter SKU / EAN-13 / QR URL..."
                  className="w-full pl-9 pr-3 py-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <button
                type="submit"
                data-testid="quick-adjust-manual-scan-btn"
                className="px-4 py-2.5 rounded-lg bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Lookup Code
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Photo</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUploadDecode}
                className="hidden"
              />
            </form>

            {/* Instant Catalog Quick-Test Triggers */}
            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
              <div className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                Quick SKU Scan Triggers
              </div>
              <div className="flex flex-wrap gap-1.5">
                {variants.slice(0, 5).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    data-testid={`quick-adjust-trigger-${v.sku}`}
                    onClick={() => handleDecodedBarcode(v.sku, 'Instant Tag Scan')}
                    className="px-2.5 py-1.5 rounded-md bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:border-amber-500 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer transition-colors"
                  >
                    {v.sku}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* STAGE 2: SIMPLIFIED QUICK ADJUST FORM */
          <form onSubmit={handleSubmitQuickAdjust} className="p-5 space-y-4">
            {/* Scanned Item Identity Strip */}
            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                    {scanSourceLabel} · {matchedScan.detectedSymbology.toUpperCase()} · {resolvedSku} · EAN {deriveEan13FromSku(resolvedSku)}
                  </div>
                  <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 mt-0.5 truncate">
                    {resolvedTitle}
                  </h4>
                </div>
                <div className="text-right shrink-0 font-mono tabular-nums">
                  <div className="text-[10px] text-neutral-500">On Hand</div>
                  <div
                    data-testid="quick-adjust-current-stock"
                    className="text-lg font-bold text-neutral-950 dark:text-neutral-100"
                  >
                    {currentLocationStock}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800 text-xs font-mono">
                <span className="text-neutral-600 dark:text-neutral-400">
                  Warehouse: <strong className="text-neutral-900 dark:text-neutral-200">{activeLocationObj?.name}</strong>
                </span>
                <span data-testid="quick-adjust-current-bin" className="text-amber-700 dark:text-amber-400 font-semibold">
                  Bin: {currentBin}
                </span>
              </div>
            </div>

            {/* 3-Action Mode Switcher */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                data-testid="quick-adjust-mode-stock"
                onClick={() => {
                  setActionMode('stock_adjust');
                  setCompletionMessage(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  actionMode === 'stock_adjust'
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-amber-300 shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>Stock Level</span>
              </button>
              <button
                type="button"
                data-testid="quick-adjust-mode-damage"
                onClick={() => {
                  setActionMode('log_damage');
                  setCompletionMessage(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  actionMode === 'log_damage'
                    ? 'bg-white dark:bg-neutral-950 text-rose-700 dark:text-rose-300 shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Log Damage</span>
              </button>
              <button
                type="button"
                data-testid="quick-adjust-mode-bin"
                onClick={() => {
                  setActionMode('change_bin');
                  setNewBinCode(currentBin);
                  setCompletionMessage(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  actionMode === 'change_bin'
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-amber-300 shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Bin Location</span>
              </button>
            </div>

            {/* Action-Specific Controls */}
            {actionMode === 'stock_adjust' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Quantity Delta (+ / -)
                  </span>
                  <div className="flex items-center gap-1.5 font-mono">
                    {[-5, -1, 1, 5, 10].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setStockDelta(preset)}
                        className={`px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer ${
                          stockDelta === preset
                            ? 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 border-transparent'
                            : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        {preset > 0 ? `+${preset}` : preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Delta Units
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setStockDelta((d) => d - 1)}
                        className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        data-testid="quick-adjust-stock-delta-input"
                        value={stockDelta}
                        onChange={(e) => setStockDelta(Math.round(Number(e.target.value) || 0))}
                        className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-xs font-mono tabular-nums text-center text-neutral-900 dark:text-neutral-100"
                      />
                      <button
                        type="button"
                        onClick={() => setStockDelta((d) => d + 1)}
                        className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between font-mono tabular-nums text-xs">
                    <span className="text-neutral-600 dark:text-neutral-400">New Balance</span>
                    <span className="font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-1.5">
                      <span>{currentLocationStock}</span>
                      <ArrowRight className="w-3 h-3 text-amber-500" />
                      <span className="text-emerald-700 dark:text-emerald-400">{computation.nextStock}</span>
                    </span>
                  </div>
                </div>
              </div>
            )}

            {actionMode === 'log_damage' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Damaged Units
                    </label>
                    <input
                      type="number"
                      min={1}
                      data-testid="quick-adjust-damage-qty-input"
                      value={damageQty}
                      onChange={(e) => setDamageQty(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                      className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-xs font-mono tabular-nums text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Disposition
                    </label>
                    <select
                      data-testid="quick-adjust-damage-disposition-select"
                      value={damageDisposition}
                      onChange={(e) => setDamageDisposition(e.target.value as 'scrap' | 'quarantine')}
                      className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-900 dark:text-neutral-100"
                    >
                      <option value="quarantine">Quarantine Hold (QA Inspection)</option>
                      <option value="scrap">Write-Off / Scrap Loss</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    Damage Cause
                  </label>
                  <select
                    value={damageCategory}
                    onChange={(e) => setDamageCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-900 dark:text-neutral-100"
                  >
                    <option value="Transit / Handling Damage">Transit / Handling Damage</option>
                    <option value="Packaging / Seal Breach">Packaging / Seal Breach</option>
                    <option value="Calibration / Hardware Defect">Calibration / Hardware Defect</option>
                    <option value="Environmental / Moisture Exposure">Environmental / Moisture Exposure</option>
                  </select>
                </div>
              </div>
            )}

            {actionMode === 'change_bin' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Warehouse Location
                    </label>
                    <select
                      value={targetLocationId}
                      onChange={(e) => {
                        const loc = e.target.value;
                        setTargetLocationId(loc);
                        setNewBinCode(resolveVariantBinCode(liveVariant, loc));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-900 dark:text-neutral-100"
                    >
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.code} — {loc.city}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      New Bin / Rack Code
                    </label>
                    <input
                      type="text"
                      data-testid="quick-adjust-bin-input"
                      value={newBinCode}
                      onChange={(e) => setNewBinCode(e.target.value.toUpperCase())}
                      placeholder="e.g. VAULT-A1-04"
                      className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-xs font-mono uppercase text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DEFAULT_WAREHOUSE_BINS.map((binPreset) => (
                    <button
                      key={binPreset}
                      type="button"
                      onClick={() => setNewBinCode(binPreset)}
                      className={`px-2.5 py-1 rounded border text-[11px] font-mono cursor-pointer ${
                        newBinCode === binPreset
                          ? 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 border-transparent font-semibold'
                          : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {binPreset}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Optional Audit Note */}
            <div>
              <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                Audit Reference Note (optional)
              </label>
              <input
                type="text"
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder="Cycle count ref, aisle transfer slip, or inspection note..."
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-900 dark:text-neutral-100"
              />
            </div>

            {!computation.valid && computation.error && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                {computation.error}
              </div>
            )}

            {completionMessage && (
              <div
                data-testid="quick-adjust-success-banner"
                className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{completionMessage}</span>
              </div>
            )}

            {/* Footer CTAs */}
            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleScanNext}
                className="px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
              >
                Scan Another Item
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    onClose();
                  }}
                  className="px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Done
                </button>
                <button
                  type="submit"
                  data-testid="quick-adjust-submit-btn"
                  disabled={!computation.valid || isSubmitting}
                  className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : actionMode === 'stock_adjust'
                    ? 'Apply Stock Adjustment'
                    : actionMode === 'log_damage'
                    ? 'Record Damage Write-Off'
                    : 'Assign New Bin'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
