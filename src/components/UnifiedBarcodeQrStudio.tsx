import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Barcode,
  Camera,
  CameraOff,
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Keyboard,
  Layers,
  Package,
  Palette,
  Printer,
  QrCode,
  RefreshCw,
  ScanLine,
  ShoppingCart,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import { ProductItem } from '../types';
import { ProductVariantItem } from '../data/inventoryPosData';
import {
  BarcodeQrCustomizationConfig,
  BarcodeQrFrameStyle,
  BarcodeQrSymbology,
  buildPublicProductShareUrl,
  createHidScannerBufferState,
  deriveEan13FromSku,
  loadBarcodeQrDefaults,
  processHidKeystrokeBuffer,
  PublicProductSharePayload,
  QrEyeStyle,
  QrLogoShape,
  QrModuleStyle,
  resolveScannedBarcodeOrQrPayload,
  saveBarcodeQrDefaults,
  ScannedProductMatch,
} from '../utils/barcodeQrEngine';
import {
  exportContainerSvgAsFile,
  StylizedBarcodeQrRenderer,
} from './StylizedBarcodeQrRenderer';
import { PublicProductPreviewModal } from './PublicProductPreviewModal';

export type ScanProcessAction = 'add_to_pos' | 'stock_in' | 'stock_out' | 'preview_only';

interface UnifiedBarcodeQrStudioProps {
  tenantId: string;
  brandName: string;
  accentColor?: string;
  products: ProductItem[];
  variants?: ProductVariantItem[];
  initialSubView?: 'builder' | 'scanner';
  onProcessScannedProduct?: (params: {
    match: ScannedProductMatch;
    action: ScanProcessAction;
    quantity: number;
  }) => void;
  onAddToCartFromPreview?: (product: ProductItem) => void;
  onSyncNotice?: (msg: string) => void;
}

const COLOR_SWATCHES = ['#0f172a', '#1e1b4b', '#064e3b', '#7c2d12', '#171717', '#b45309'];
const BG_SWATCHES = ['#ffffff', '#fafaf9', '#f8fafc', '#fefce8', '#f0fdf4'];

function generateBrandEmblemDataUrl(brandName: string, accentHex: string): string {
  const initials =
    String(brandName || 'SZ')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'SZ';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <rect width="128" height="128" rx="28" fill="${accentHex || '#d97706'}"/>
    <rect x="8" y="8" width="112" height="112" rx="22" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="4"/>
    <text x="64" y="76" text-anchor="middle" font-family="system-ui,sans-serif" font-size="48" font-weight="800" fill="#ffffff">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const UnifiedBarcodeQrStudio: React.FC<UnifiedBarcodeQrStudioProps> = ({
  tenantId,
  brandName,
  accentColor = '#d97706',
  products,
  variants = [],
  initialSubView = 'builder',
  onProcessScannedProduct,
  onAddToCartFromPreview,
  onSyncNotice,
}) => {
  const [subView, setSubView] = useState<'builder' | 'scanner'>(initialSubView);
  const [config, setConfig] = useState<BarcodeQrCustomizationConfig>(() =>
    loadBarcodeQrDefaults(tenantId, accentColor, brandName)
  );

  // Target selection for Builder
  const [targetMode, setTargetMode] = useState<'product' | 'storefront' | 'custom'>('product');
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const [customPayloadInput, setCustomPayloadInput] = useState<string>('SKU-CUSTOM-001');
  const [copiedLink, setCopiedLink] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [previewProductPayload, setPreviewProductPayload] =
    useState<PublicProductSharePayload | null>(null);

  // Scanner state (Camera + USB HID + File Upload)
  const [hidListenActive, setHidListenActive] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');
  const [scanAction, setScanAction] = useState<ScanProcessAction>('add_to_pos');
  const [scanQty, setScanQty] = useState<number>(1);
  const [lastMatch, setLastMatch] = useState<ScannedProductMatch | null>(null);
  const [scanHistory, setScanHistory] = useState<
    Array<{ id: string; raw: string; label: string; symbology: string; timestamp: string }>
  >([]);

  const previewRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const hidBufferRef = useRef(createHidScannerBufferState());
  const lastDecodedCooldownRef = useRef<{ value: string; ts: number }>({ value: '', ts: 0 });

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId]
  );

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://app.succezo.internal';

  const resolvedShareUrl = useMemo(() => {
    if (targetMode === 'product' && selectedProduct) {
      return buildPublicProductShareUrl({
        origin,
        product: selectedProduct,
        businessName: brandName,
        brandAccentHex: config.accentHex,
        customization: config,
      });
    }
    if (targetMode === 'storefront') {
      return `${origin}/#storefront`;
    }
    const trimmed = customPayloadInput.trim();
    return trimmed || `${origin}/#storefront`;
  }, [targetMode, selectedProduct, origin, brandName, config, customPayloadInput]);

  const resolvedLinearCode = useMemo(() => {
    if (targetMode === 'product' && selectedProduct) {
      return config.symbology === 'ean13'
        ? deriveEan13FromSku(selectedProduct.sku)
        : selectedProduct.sku;
    }
    if (targetMode === 'custom') {
      return customPayloadInput.trim() || 'CUSTOM-001';
    }
    return deriveEan13FromSku(brandName);
  }, [targetMode, selectedProduct, config.symbology, customPayloadInput, brandName]);

  const notify = useCallback(
    (msg: string) => {
      setStatusNotice(msg);
      onSyncNotice?.(msg);
      setTimeout(() => {
        setStatusNotice((curr) => (curr === msg ? null : curr));
      }, 3600);
    },
    [onSyncNotice]
  );

  // Process decoded string from Camera, USB HID, Image Upload, or Manual Trigger
  const handleDecodedPayload = useCallback(
    (rawPayload: string, sourceLabel: string) => {
      const clean = String(rawPayload || '').trim();
      if (!clean) return;

      const now = Date.now();
      if (
        lastDecodedCooldownRef.current.value === clean &&
        now - lastDecodedCooldownRef.current.ts < 1400
      ) {
        return;
      }
      lastDecodedCooldownRef.current = { value: clean, ts: now };

      const match = resolveScannedBarcodeOrQrPayload({
        rawPayload: clean,
        products,
        variants,
      });
      setLastMatch(match);

      const label =
        match.product?.title ||
        match.variant?.name ||
        match.sharedProductPayload?.title ||
        `Unmatched Code (${match.extractedKey})`;

      setScanHistory((prev) =>
        [
          {
            id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            raw: match.extractedKey,
            label: `${label} · ${sourceLabel}`,
            symbology: match.detectedSymbology.toUpperCase(),
            timestamp: new Date().toLocaleTimeString(),
          },
          ...prev,
        ].slice(0, 12)
      );

      if (match.matched) {
        if (scanAction === 'preview_only' && (match.product || match.sharedProductPayload)) {
          const prod = match.product;
          if (prod) {
            setPreviewProductPayload({
              v: 1,
              productId: prod.id,
              sku: prod.sku,
              ean13: deriveEan13FromSku(prod.sku),
              title: prod.title,
              subtitle: prod.subtitle,
              description: prod.description,
              price: prod.price,
              stock: prod.stock,
              category: prod.category,
              businessName: brandName,
              brandAccentHex: config.accentHex,
              logoDataUrl: config.logoDataUrl,
              fgColorHex: config.fgColorHex,
              bgColorHex: config.bgColorHex,
              moduleStyle: config.moduleStyle,
              eyeStyle: config.eyeStyle,
              attributes: prod.attributes,
            });
          } else if (match.sharedProductPayload) {
            setPreviewProductPayload(match.sharedProductPayload);
          }
        }
        onProcessScannedProduct?.({
          match,
          action: scanAction,
          quantity: Math.max(1, scanQty),
        });
        notify(`Scanned "${label}" via ${sourceLabel} (${match.detectedSymbology.toUpperCase()}).`);
      } else {
        notify(`Captured raw code "${match.extractedKey}" — no catalog SKU matched.`);
      }
    },
    [products, variants, scanAction, scanQty, brandName, config, onProcessScannedProduct, notify]
  );

  // Global USB / Bluetooth HID Keyboard-Wedge Scanner Listener (only triggers on fast burst < 65ms/char)
  useEffect(() => {
    if (!hidListenActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isFormField =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      // If typing deliberately in a form field other than our dedicated barcode input, skip slow human keystrokes
      if (isFormField && target?.getAttribute('data-testid') !== 'unified-hid-scan-input') {
        const res = processHidKeystrokeBuffer(hidBufferRef.current, e.key, Date.now(), 40);
        hidBufferRef.current = res.nextState;
        if (res.completedScan) {
          e.preventDefault();
          handleDecodedPayload(res.completedScan, 'USB HID Scanner');
        }
        return;
      }

      const res = processHidKeystrokeBuffer(hidBufferRef.current, e.key, Date.now(), 65);
      hidBufferRef.current = res.nextState;
      if (res.completedScan) {
        e.preventDefault();
        handleDecodedPayload(res.completedScan, 'USB HID Scanner');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hidListenActive, handleDecodedPayload]);

  // Camera Loop (BarcodeDetector + jsQR fallback)
  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API unavailable in this browser context. Use Image Upload or USB HID scan below.');
      return;
    }
    try {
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
      }, 60);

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

      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        const vid = videoRef.current;
        if (vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
          if (detector) {
            try {
              const found = await detector.detect(vid);
              if (found && found[0]?.rawValue) {
                handleDecodedPayload(found[0].rawValue, 'Mobile Camera');
              }
            } catch {
              // Fallback below
            }
          }
          if (ctx) {
            canvas.width = vid.videoWidth;
            canvas.height = vid.videoHeight;
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qr = jsQR(imgData.data, imgData.width, imgData.height);
            if (qr?.data) {
              handleDecodedPayload(qr.data, 'Mobile Camera QR');
            }
          }
        }
        rafRef.current = requestAnimationFrame(() => {
          void tick();
        });
      };

      rafRef.current = requestAnimationFrame(() => {
        void tick();
      });
    } catch {
      setCameraError(
        'Camera permission denied or device unavailable. Connect a USB HID scanner or upload a barcode image.'
      );
      stopCamera();
    }
  };

  // Upload Barcode/QR Image to Decode
  const handleImageFileDecode = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
          handleDecodedPayload(detected[0].rawValue, 'Image Barcode Upload');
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
          handleDecodedPayload(qr.data, 'Image QR Upload');
          return;
        }
      }
      notify('No readable QR or barcode found inside uploaded image.');
    } catch {
      notify('Could not decode uploaded barcode image.');
    }
  };

  const handleUploadQrLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setConfig((prev) => ({ ...prev, logoDataUrl: reader.result as string, eccLevel: 'H' }));
        notify('Embedded custom center image inside QR (ECC boosted to H for scan safety).');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCrossModuleDefaults = () => {
    saveBarcodeQrDefaults(tenantId, config);
    notify('Saved Barcode & Custom QR styling defaults across Inventory, POS & Storefront.');
  };

  const handleOpenPreviewModal = () => {
    if (!selectedProduct) return;
    setPreviewProductPayload({
      v: 1,
      productId: selectedProduct.id,
      sku: selectedProduct.sku,
      ean13: deriveEan13FromSku(selectedProduct.sku),
      title: selectedProduct.title,
      subtitle: selectedProduct.subtitle,
      description: selectedProduct.description,
      price: selectedProduct.price,
      stock: selectedProduct.stock,
      category: selectedProduct.category,
      businessName: brandName,
      brandAccentHex: config.accentHex,
      logoDataUrl: config.logoDataUrl,
      fgColorHex: config.fgColorHex,
      bgColorHex: config.bgColorHex,
      moduleStyle: config.moduleStyle,
      eyeStyle: config.eyeStyle,
      attributes: selectedProduct.attributes,
    });
  };

  return (
    <div data-testid="unified-barcode-qr-studio" className="space-y-5">
      {/* Top Studio Header & Sub-View Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
        <div>
          <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <QrCode className="w-4 h-4 shrink-0" style={{ color: config.accentHex }} />
            <span>Barcode &amp; Custom QR Studio · Hardware &amp; Camera Scanner</span>
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Generate Code 128, EAN-13 &amp; custom-logo QR tags and process live scans from USB/Bluetooth guns or mobile cameras.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-0.5 text-xs font-mono">
          <button
            type="button"
            data-testid="barcode-studio-tab-builder"
            onClick={() => setSubView('builder')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
              subView === 'builder'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Code Builder &amp; Customizer</span>
          </button>
          <button
            type="button"
            data-testid="barcode-studio-tab-scanner"
            onClick={() => setSubView('scanner')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
              subView === 'scanner'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>Live Camera &amp; HID Scanner</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="px-3.5 py-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-900 dark:text-emerald-200">
          {statusNotice}
        </div>
      )}

      {/* SUBVIEW A: BARCODE & CUSTOM QR BUILDER */}
      {subView === 'builder' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 7 Columns: Granular Customization Controls */}
          <div className="xl:col-span-7 p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs">
            {/* 1. Format & Target Source */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Barcode / QR Symbology
                </label>
                <select
                  data-testid="barcode-builder-symbology-select"
                  value={config.symbology}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      symbology: e.target.value as BarcodeQrSymbology,
                    }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                >
                  <option value="combo_qr_barcode">Combo: Custom QR + Linear Barcode</option>
                  <option value="qr">Custom Branded QR Only</option>
                  <option value="code128">Code 128 Linear Barcode</option>
                  <option value="ean13">EAN-13 Retail Checksum Barcode</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Target Payload Entity
                </label>
                <select
                  value={targetMode}
                  onChange={(e) => setTargetMode(e.target.value as any)}
                  className="w-full px-2.5 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                >
                  <option value="product">Catalog Product / SKU</option>
                  <option value="storefront">Website Storefront Hub</option>
                  <option value="custom">Custom URL or Serial Code</option>
                </select>
              </div>
            </div>

            {targetMode === 'product' && products.length > 0 && (
              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Select Inventory Product
                </label>
                <select
                  data-testid="barcode-builder-product-select"
                  value={selectedProduct?.id || ''}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white font-mono"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.title} (EAN: {deriveEan13FromSku(p.sku)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetMode === 'custom' && (
              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Custom Barcode / QR Data
                </label>
                <input
                  type="text"
                  value={customPayloadInput}
                  onChange={(e) => setCustomPayloadInput(e.target.value)}
                  placeholder="https://... or SKU-12345"
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white font-mono"
                />
              </div>
            )}

            {/* 2. Center Image / Logo Overlay & Resize */}
            <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5" style={{ color: config.accentHex }} />
                  <span>Center Image / Logo Inside QR</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white cursor-pointer font-mono text-[11px] hover:border-neutral-400">
                    <Upload className="w-3 h-3" />
                    <span>Upload Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      data-testid="qr-logo-upload-input"
                      onChange={handleUploadQrLogo}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    data-testid="qr-logo-brand-badge-btn"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        logoDataUrl: generateBrandEmblemDataUrl(brandName, prev.accentHex),
                        eccLevel: 'H',
                      }))
                    }
                    className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white font-mono text-[11px] cursor-pointer"
                  >
                    Use Brand Monogram
                  </button>
                  {config.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, logoDataUrl: '' }))}
                      className="p-1 rounded border border-neutral-300 dark:border-neutral-700 text-rose-600 cursor-pointer"
                      title="Remove center logo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <div>
                  <div className="flex justify-between text-[10px] font-mono text-neutral-500 mb-1">
                    <span>Logo Size</span>
                    <span className="tabular-nums">{config.logoScalePct}%</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={32}
                    data-testid="qr-logo-resize-slider"
                    value={config.logoScalePct}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, logoScalePct: Number(e.target.value) }))
                    }
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-neutral-500 mb-1">
                    Logo Frame Shape
                  </label>
                  <select
                    value={config.logoShape}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, logoShape: e.target.value as QrLogoShape }))
                    }
                    className="w-full px-2 py-1.5 rounded bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                  >
                    <option value="rounded">Rounded Square</option>
                    <option value="circle">Circle Crest</option>
                    <option value="square">Sharp Square</option>
                  </select>
                </div>

                <div>
                  <div className="flex justify-between text-[10px] font-mono text-neutral-500 mb-1">
                    <span>Barcode Height</span>
                    <span className="tabular-nums">{config.barcodeHeightPx}px</span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={110}
                    value={config.barcodeHeightPx}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        barcodeHeightPx: Number(e.target.value),
                      }))
                    }
                    className="w-full"
                  />
                </div>
              </div>
            </div>

            {/* 3. Colors, QR Module Styles & Corner Geometry */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Foreground Ink Color
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    aria-label="Barcode Foreground Color"
                    value={config.fgColorHex}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, fgColorHex: e.target.value }))
                    }
                    className="w-8 h-8 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer bg-transparent"
                  />
                  {COLOR_SWATCHES.slice(0, 4).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, fgColorHex: hex }))}
                      className="w-5 h-5 rounded border border-neutral-300 cursor-pointer"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Background Stock
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    aria-label="Barcode Background Color"
                    value={config.bgColorHex}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, bgColorHex: e.target.value }))
                    }
                    className="w-8 h-8 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer bg-transparent"
                  />
                  {BG_SWATCHES.slice(0, 4).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, bgColorHex: hex }))}
                      className="w-5 h-5 rounded border border-neutral-300 cursor-pointer"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Brand Eye / Frame Accent
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Brand Eye Accent Color"
                    value={config.accentHex}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, accentHex: e.target.value }))
                    }
                    className="w-8 h-8 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer bg-transparent"
                  />
                  <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-400">
                    {config.accentHex.toUpperCase()}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  QR Module Style
                </label>
                <select
                  data-testid="qr-module-style-select"
                  value={config.moduleStyle}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      moduleStyle: e.target.value as QrModuleStyle,
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                >
                  <option value="rounded">Rounded Blocks</option>
                  <option value="dots">Circular Micro-Dots</option>
                  <option value="square">Crisp Square Classic</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  QR Finder Eye Corners
                </label>
                <select
                  data-testid="qr-eye-style-select"
                  value={config.eyeStyle}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, eyeStyle: e.target.value as QrEyeStyle }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                >
                  <option value="rounded">Soft Rounded</option>
                  <option value="pill">Pill Ring</option>
                  <option value="square">Architectural Square</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Tag / Frame Layout
                </label>
                <select
                  value={config.frameStyle}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      frameStyle: e.target.value as BarcodeQrFrameStyle,
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                >
                  <option value="shelf_tag">Shelf Tag &amp; Subtitle</option>
                  <option value="badge_card">Brand Crest Card</option>
                  <option value="receipt_strip">Compact Thermal Strip</option>
                  <option value="none">Clean Borderless Code</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Tag Header Caption
                </label>
                <input
                  type="text"
                  value={config.frameTitle}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, frameTitle: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                />
              </div>

              <div className="flex items-end justify-between gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer text-neutral-700 dark:text-neutral-300 pb-1.5">
                  <input
                    type="checkbox"
                    checked={config.showHumanReadableText}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, showHumanReadableText: e.target.checked }))
                    }
                  />
                  <span>Show SKU / EAN-13 Text</span>
                </label>

                <button
                  type="button"
                  data-testid="save-barcode-qr-defaults-btn"
                  onClick={handleSaveCrossModuleDefaults}
                  className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-900 dark:bg-neutral-800 text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Save Cross-Module Style
                </button>
              </div>
            </div>
          </div>

          {/* Right 5 Columns: Live Rendered Code + Cross-Module Export & Rich Link Preview */}
          <div className="xl:col-span-5 p-5 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono uppercase text-neutral-500">Live Label &amp; QR Preview</span>
              <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                ECC {config.logoDataUrl ? 'H (Logo Safe)' : config.eccLevel}
              </span>
            </div>

            <div ref={previewRef} className="flex justify-center">
              <StylizedBarcodeQrRenderer
                payloadValue={resolvedShareUrl}
                linearValue={resolvedLinearCode}
                config={config}
                sizePx={196}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <button
                type="button"
                data-testid="download-stylized-png-btn"
                onClick={() =>
                  void exportContainerSvgAsFile({
                    containerEl: previewRef.current,
                    format: 'png',
                    filenameBase: `tag-${resolvedLinearCode.toLowerCase()}`,
                    bgColorHex: config.bgColorHex,
                  }).then((ok) => {
                    if (ok) notify('Exported high-DPI customized QR / Barcode PNG.');
                  })
                }
                style={{ backgroundColor: config.accentHex, color: '#ffffff' }}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-bold cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </button>

              <button
                type="button"
                data-testid="download-stylized-svg-btn"
                onClick={() =>
                  void exportContainerSvgAsFile({
                    containerEl: previewRef.current,
                    format: 'svg',
                    filenameBase: `tag-${resolvedLinearCode.toLowerCase()}`,
                  }).then((ok) => {
                    if (ok) notify('Downloaded vector SVG tag.');
                  })
                }
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Vector SVG</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    if (navigator.clipboard) {
                      await navigator.clipboard.writeText(resolvedShareUrl);
                      setCopiedLink(true);
                      notify('Copied branded preview link to clipboard.');
                      setTimeout(() => setCopiedLink(false), 2200);
                    }
                  } catch {
                    notify('Clipboard unavailable.');
                  }
                }}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copied' : 'Copy Share Link'}</span>
              </button>

              <button
                type="button"
                data-testid="preview-branded-share-modal-btn"
                onClick={handleOpenPreviewModal}
                disabled={!selectedProduct}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <ExternalLink className="w-3.5 h-3.5" style={{ color: config.accentHex }} />
                <span>Rich Link Preview</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* SUBVIEW B: LIVE MOBILE CAMERA + USB HID SCANNER PROCESSOR */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 7 Columns: Hardware / Camera Capture Deck */}
          <div className="xl:col-span-7 p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs">
            {/* On-The-Fly Processing Mode Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="sm:col-span-8">
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  On-The-Fly Action Upon Scan
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'add_to_pos', label: 'Add POS Cart' },
                      { id: 'stock_in', label: 'Stock In (+)' },
                      { id: 'stock_out', label: 'Stock Out (-)' },
                      { id: 'preview_only', label: 'Brand Preview' },
                    ] as Array<{ id: ScanProcessAction; label: string }>
                  ).map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      data-testid={`scan-action-${act.id}`}
                      onClick={() => setScanAction(act.id)}
                      className={`px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer whitespace-nowrap ${
                        scanAction === act.id
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 border-neutral-900 dark:border-white'
                          : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Units Per Scan
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={scanQty}
                  onChange={(e) => setScanQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white font-mono tabular-nums"
                />
              </div>
            </div>

            {/* Camera Video Viewport + Controls */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                  <Camera className="w-4 h-4" style={{ color: config.accentHex }} />
                  <span>Mobile / Webcam Live Barcode &amp; QR Reader</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 cursor-pointer font-mono text-[11px]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Scan Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleImageFileDecode(e)}
                      className="hidden"
                    />
                  </label>
                  {cameraActive ? (
                    <button
                      type="button"
                      data-testid="stop-mobile-camera-scan-btn"
                      onClick={stopCamera}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <CameraOff className="w-3.5 h-3.5" />
                      <span>Stop Camera</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="start-mobile-camera-scan-btn"
                      onClick={() => void startCamera()}
                      style={{ backgroundColor: config.accentHex, color: '#ffffff' }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Start Camera</span>
                    </button>
                  )}
                </div>
              </div>

              {cameraError && (
                <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-[11px]">
                  {cameraError}
                </div>
              )}

              <div className="relative h-52 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-950 overflow-hidden flex items-center justify-center">
                {cameraActive ? (
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center space-y-1.5 px-4">
                    <ScanLine className="w-7 h-7 mx-auto text-neutral-500" />
                    <div className="text-xs font-medium text-neutral-300">
                      Tap Start Camera to decode Code 128, EAN-13, or QR codes live
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500">
                      Supports mobile rear lenses &amp; USB/Bluetooth HID barcode guns
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* USB / Bluetooth HID Wedge + Manual Barcode Input */}
            <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                  <Keyboard className="w-3.5 h-3.5" style={{ color: config.accentHex }} />
                  <span>USB / Bluetooth HID Wedge Capture</span>
                </div>
                <button
                  type="button"
                  onClick={() => setHidListenActive((v) => !v)}
                  className={`px-2 py-0.5 rounded border font-mono text-[10px] cursor-pointer ${
                    hidListenActive
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'bg-neutral-100 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 text-neutral-500'
                  }`}
                >
                  {hidListenActive ? 'HID Listener Armed' : 'HID Listener Paused'}
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleDecodedPayload(manualBarcodeInput, 'Scanner Input');
                  setManualBarcodeInput('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  data-testid="unified-hid-scan-input"
                  value={manualBarcodeInput}
                  onChange={(e) => setManualBarcodeInput(e.target.value)}
                  placeholder="Scan barcode gun here or enter SKU / EAN-13 / QR URL..."
                  className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white font-mono"
                />
                <button
                  type="submit"
                  data-testid="unified-scan-process-btn"
                  className="px-3.5 py-2 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 font-semibold cursor-pointer whitespace-nowrap"
                >
                  Process
                </button>
              </form>

              {products.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                  <span className="text-neutral-500">Test EAN-13 / SKU Scans:</span>
                  {products.slice(0, 3).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleDecodedPayload(deriveEan13FromSku(p.sku), 'Quick Test EAN-13')}
                      className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 cursor-pointer hover:border-neutral-400"
                    >
                      {deriveEan13FromSku(p.sku)} ({p.sku})
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 5 Columns: Matched Product Feedback & Live Scan Log */}
          <div className="xl:col-span-5 space-y-4">
            <section className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs">
              <div className="font-bold text-neutral-950 dark:text-white pb-2 border-b border-neutral-200 dark:border-neutral-800">
                Latest Decoded Product / Code Match
              </div>
              {lastMatch ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-neutral-500">Symbology Detected</span>
                    <span className="font-bold text-neutral-950 dark:text-white">
                      {lastMatch.detectedSymbology.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-neutral-500">Extracted Key</span>
                    <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                      {lastMatch.extractedKey}
                    </span>
                  </div>
                  {lastMatch.product ? (
                    <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1">
                      <div className="font-bold text-emerald-950 dark:text-emerald-200">
                        {lastMatch.product.title}
                      </div>
                      <div className="font-mono text-[11px] text-emerald-800 dark:text-emerald-300">
                        SKU: {lastMatch.product.sku} · Stock: {lastMatch.product.stock}
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                      Code decoded cleanly, no direct catalog item matched.
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-5 text-center text-neutral-500">
                  Awaiting camera frame, image upload, or USB HID scan.
                </div>
              )}
            </section>

            <section className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
                <span className="font-bold text-neutral-950 dark:text-white">Live Scan Feed</span>
                <span className="font-mono text-[11px] tabular-nums text-neutral-500">
                  {scanHistory.length} events
                </span>
              </div>
              {scanHistory.length === 0 ? (
                <div className="py-4 text-center text-neutral-500">No scans captured yet.</div>
              ) : (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-56 overflow-y-auto">
                  {scanHistory.map((item) => (
                    <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                          {item.label}
                        </div>
                        <div className="font-mono text-[10px] text-neutral-500 truncate">
                          {item.symbology} · {item.raw}
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-[10px] text-neutral-500 shrink-0">
                        {item.timestamp}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      <PublicProductPreviewModal
        payload={previewProductPayload}
        onClose={() => setPreviewProductPayload(null)}
        onAddToCart={(prod) => {
          onAddToCartFromPreview?.(prod);
          notify(`Added "${prod.title}" from rich branded preview.`);
        }}
      />
    </div>
  );
};
