import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  QrCode,
  Camera,
  CameraOff,
  ScanLine,
  Download,
  Copy,
  Check,
  Package,
  Truck,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  Upload,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import QRCode from 'qrcode';
import {
  AssetOperationalStatus,
  AssetQrItemKind,
  AssetQrTagRecord,
  ProductItem,
  QrMovementAction,
  QrScanMovementLog,
  WorkspaceDataMode,
} from '../types';
import { authorizedFetch } from '../utils/apiClient';
import {
  ASSET_OPERATIONAL_STATUSES,
  QR_MOVEMENT_ACTIONS,
  computeQrMovementResult,
  encodeAssetQrPayload,
  resolveTagFromQrPayload,
} from '../utils/qrAssetEngine';
import { DataPortabilityBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson } from '../utils/dataPortability';

export interface AssetInventoryQrEngineProps {
  tenantId: string;
  dataMode: WorkspaceDataMode;
  brandName: string;
  currentUserEmail: string;
  products: ProductItem[];
  onUpdateProducts: (updated: ProductItem[]) => void;
  accentColor?: string;
  onSyncNotice?: (msg: string) => void;
}

function getStatusTagClasses(status: AssetOperationalStatus): string {
  switch (status) {
    case 'In Stock':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'Deployed':
      return 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800';
    case 'In Transit':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'Maintenance':
      return 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800';
    case 'Damaged':
      return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700';
  }
}

export const AssetInventoryQrEngine: React.FC<AssetInventoryQrEngineProps> = ({
  tenantId,
  dataMode,
  brandName,
  currentUserEmail,
  products,
  onUpdateProducts,
  accentColor = '#0f172a',
  onSyncNotice,
}) => {
  const [subView, setSubView] = useState<'scanner' | 'generator'>('generator');
  const [tags, setTags] = useState<AssetQrTagRecord[]>([]);
  const [movements, setMovements] = useState<QrScanMovementLog[]>([]);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Generator Form State
  const [kind, setKind] = useState<AssetQrItemKind>('product');
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const [customCode, setCustomCode] = useState<string>('AST-FLEET-01');
  const [customTitle, setCustomTitle] = useState<string>('Cold-Chain Refrigerated Van #01');
  const [customCategory, setCustomCategory] = useState<string>('Delivery Fleet');
  const [locationInput, setLocationInput] = useState<string>('Bengaluru Hub · Bay 03');
  const [custodianInput, setCustodianInput] = useState<string>(currentUserEmail || 'Operations Desk');
  const [initialStatus, setInitialStatus] = useState<AssetOperationalStatus>('In Stock');
  const [initialQty, setInitialQty] = useState<string>('1');
  const [activeTagId, setActiveTagId] = useState<string>('');
  const [copiedPayload, setCopiedPayload] = useState(false);

  // Scanner & Movement State
  const [cameraActive, setCameraActive] = useState(false);
  const [barcodeDetectorSupported, setBarcodeDetectorSupported] = useState(false);
  const [scanInputPayload, setScanInputPayload] = useState('');
  const [matchedTagId, setMatchedTagId] = useState('');
  const [lastSourceMethod, setLastSourceMethod] = useState<'camera_qr' | 'image_qr' | 'manual_payload'>('manual_payload');
  const [movementAction, setMovementAction] = useState<QrMovementAction>('stock_in');
  const [quantityInput, setQuantityInput] = useState<string>('5');
  const [nextStatus, setNextStatus] = useState<AssetOperationalStatus>('Deployed');
  const [scanLocation, setScanLocation] = useState<string>('Field Client Site');
  const [scanNotes, setScanNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const svgContainerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanLoopRef = useRef<number | null>(null);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId]
  );

  // Seed initial tags cleanly from catalog or server
  const loadServerQrData = async () => {
    try {
      const res = await authorizedFetch('/api/erp/qr-assets', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (!res.ok) throw new Error('offline');
      const data = await res.json();
      if (Array.isArray(data.tags) && data.tags.length > 0) {
        setTags(data.tags);
        setActiveTagId((prev) => prev || data.tags[0].id);
      } else if (products.length > 0 || dataMode === 'demo_sandbox') {
        const seeded = buildStarterTags();
        setTags(seeded);
        setActiveTagId((prev) => prev || seeded[0]?.id || '');
      }
      if (Array.isArray(data.movements)) {
        setMovements(data.movements);
      }
    } catch {
      if (tags.length === 0) {
        const seeded = buildStarterTags();
        setTags(seeded);
        setActiveTagId(seeded[0]?.id || '');
      }
    }
  };

  const buildStarterTags = (): AssetQrTagRecord[] => {
    const now = new Date().toISOString();
    const list: AssetQrTagRecord[] = products.slice(0, 3).map((p) => {
      const id = `qr-prod-${p.id}`;
      return {
        id,
        tenantId,
        kind: 'product',
        productId: p.id,
        skuOrCode: p.sku,
        title: p.title,
        category: p.category,
        location: 'Central Warehouse · Rack A1',
        custodian: currentUserEmail || 'Inventory Lead',
        status: 'In Stock',
        quantityOnHand: p.stock,
        qrPayload: encodeAssetQrPayload({ kind: 'product', id, skuOrCode: p.sku, tenantId }),
        createdAt: now,
        updatedAt: now,
      };
    });
    if (dataMode === 'demo_sandbox' || list.length === 0) {
      const assetId = 'qr-ast-van-01';
      list.push({
        id: assetId,
        tenantId,
        kind: 'asset',
        skuOrCode: 'AST-VAN-01',
        title: 'Insulated Delivery Van · KA-01-SZ-8821',
        category: 'Field Fleet Asset',
        location: 'Indiranagar Dispatch Zone',
        custodian: 'Raghavendra K (Field Exec)',
        status: 'Deployed',
        quantityOnHand: 1,
        qrPayload: encodeAssetQrPayload({ kind: 'asset', id: assetId, skuOrCode: 'AST-VAN-01', tenantId }),
        createdAt: now,
        updatedAt: now,
      });
    }
    return list;
  };

  useEffect(() => {
    setBarcodeDetectorSupported(typeof window !== 'undefined' && 'BarcodeDetector' in window);
    void loadServerQrData();
    return () => {
      stopCamera();
    };
  }, [tenantId]);

  const activeTag = useMemo(
    () => tags.find((t) => t.id === activeTagId) || tags[0] || null,
    [tags, activeTagId]
  );

  const matchedTag = useMemo(() => {
    if (matchedTagId) {
      const found = tags.find((t) => t.id === matchedTagId);
      if (found) return found;
    }
    if (scanInputPayload.trim()) {
      return resolveTagFromQrPayload(tags, scanInputPayload).tag || null;
    }
    return null;
  }, [matchedTagId, scanInputPayload, tags]);

  const stopCamera = () => {
    if (scanLoopRef.current !== null) {
      window.clearInterval(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const applyDetectedQrPayload = (payloadText: string, method: 'camera_qr' | 'image_qr' | 'manual_payload') => {
    setScanInputPayload(payloadText);
    setLastSourceMethod(method);
    const resolved = resolveTagFromQrPayload(tags, payloadText);
    if (resolved.tag) {
      setMatchedTagId(resolved.tag.id);
      setNextStatus(resolved.tag.status);
      setScanLocation(resolved.tag.location);
      setNotice({
        type: 'ok',
        text: `QR matched ${resolved.tag.kind.toUpperCase()}: ${resolved.tag.title} (${resolved.tag.skuOrCode}). Ready to log movement.`,
      });
      if (method === 'camera_qr') {
        stopCamera();
      }
    } else if (!resolved.parsed.valid) {
      setNotice({ type: 'err', text: resolved.parsed.error || 'Could not parse scanned QR code.' });
    } else {
      setNotice({
        type: 'err',
        text: `Decoded "${resolved.parsed.skuOrCode}", but no matching QR tag is registered in this workspace yet.`,
      });
    }
  };

  const startCameraScanner = async () => {
    setNotice(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setNotice({
        type: 'err',
        text: 'Browser camera API is unavailable in this sandbox. Upload a QR image or paste/simulate a scan below.',
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      const DetectorCtor = (window as unknown as { BarcodeDetector?: new (opts?: { formats?: string[] }) => { detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
      if (DetectorCtor) {
        const detector = new DetectorCtor({ formats: ['qr_code'] });
        scanLoopRef.current = window.setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            const raw = barcodes?.[0]?.rawValue;
            if (raw) {
              applyDetectedQrPayload(raw, 'camera_qr');
            }
          } catch {
            // Frame decode skipped
          }
        }, 400);
      }
    } catch {
      setNotice({
        type: 'err',
        text: 'Camera permission was denied or no camera hardware detected. Use image upload or payload scan fallback.',
      });
      setCameraActive(false);
    }
  };

  const handleImageFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    const DetectorCtor = (window as unknown as { BarcodeDetector?: new (opts?: { formats?: string[] }) => { detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
    if (DetectorCtor && typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        const results = await new DetectorCtor({ formats: ['qr_code'] }).detect(bitmap);
        if (results?.[0]?.rawValue) {
          applyDetectedQrPayload(results[0].rawValue, 'image_qr');
          return;
        }
      } catch {
        // Fallback below
      }
    }
    // Clean fallback: check if filename encodes a known SKU/code
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const directTag = tags.find(
      (t) =>
        baseName.toLowerCase().includes(t.skuOrCode.toLowerCase()) ||
        baseName.toLowerCase().includes(t.id.toLowerCase())
    );
    if (directTag) {
      applyDetectedQrPayload(directTag.qrPayload, 'image_qr');
    } else {
      setNotice({
        type: 'err',
        text: 'Unable to extract a Succezo QR payload from that image in this browser. Paste the QR string or pick a tag to scan.',
      });
    }
  };

  const handleRegisterQrTag = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const skuOrCode =
      kind === 'product' && selectedProduct ? selectedProduct.sku : customCode.trim();
    const title =
      kind === 'product' && selectedProduct ? selectedProduct.title : customTitle.trim();
    const category =
      kind === 'product' && selectedProduct ? selectedProduct.category : customCategory.trim() || 'Field Asset';
    const qty =
      kind === 'product' && selectedProduct
        ? selectedProduct.stock
        : Math.max(0, Math.floor(Number(initialQty || 1)));

    if (!skuOrCode || !title) {
      setNotice({ type: 'err', text: 'SKU/Asset Code and Title are required.' });
      return;
    }

    const body = {
      kind,
      productId: kind === 'product' && selectedProduct ? selectedProduct.id : undefined,
      skuOrCode,
      title,
      category,
      location: locationInput.trim() || 'Main Warehouse',
      custodian: custodianInput.trim() || currentUserEmail || 'Operations Lead',
      status: initialStatus,
      quantityOnHand: qty,
    };

    try {
      const res = await authorizedFetch('/api/erp/qr-assets', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.tag) {
          setTags((prev) => [data.tag, ...prev.filter((t) => t.id !== data.tag.id)]);
          setActiveTagId(data.tag.id);
          setNotice({ type: 'ok', text: `QR Tag generated & synced for ${data.tag.skuOrCode}.` });
          return;
        }
      }
    } catch {
      // Offline optimistic fallback below
    }

    const now = new Date().toISOString();
    const id = `qr-${kind}-${Date.now().toString(36)}`;
    const localTag: AssetQrTagRecord = {
      id,
      tenantId,
      kind,
      productId: body.productId,
      skuOrCode: body.skuOrCode,
      title: body.title,
      category: body.category,
      location: body.location,
      custodian: body.custodian,
      status: body.status,
      quantityOnHand: body.quantityOnHand,
      qrPayload: encodeAssetQrPayload({ kind, id, skuOrCode: body.skuOrCode, tenantId }),
      createdAt: now,
      updatedAt: now,
    };
    setTags((prev) => [localTag, ...prev]);
    setActiveTagId(localTag.id);
    setNotice({ type: 'ok', text: `QR Tag created for ${localTag.skuOrCode}.` });
  };

  const handleLogQrMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedTag) {
      setNotice({ type: 'err', text: 'Scan or select a registered QR tag before logging movement.' });
      return;
    }
    setIsSubmitting(true);
    setNotice(null);

    const payloadBody = {
      tagId: matchedTag.id,
      qrPayload: scanInputPayload || matchedTag.qrPayload,
      action: movementAction,
      quantityInput:
        movementAction === 'stock_in' || movementAction === 'stock_out' || movementAction === 'audit_count'
          ? Number(quantityInput || 0)
          : undefined,
      nextStatus,
      location: scanLocation.trim() || matchedTag.location,
      custodian: currentUserEmail || matchedTag.custodian,
      actorName: currentUserEmail || 'Field Executive',
      sourceMethod: lastSourceMethod,
      notes: scanNotes.trim(),
    };

    try {
      const localCheck = computeQrMovementResult({
        tag: matchedTag,
        action: movementAction,
        quantityInput: payloadBody.quantityInput,
        nextStatus,
        location: payloadBody.location,
        custodian: payloadBody.custodian,
        actorName: payloadBody.actorName,
        sourceMethod: lastSourceMethod,
        notes: payloadBody.notes,
        products,
      });

      if (localCheck.ok === false) {
        setNotice({ type: 'err', text: localCheck.error });
        setIsSubmitting(false);
        return;
      }

      let serverTag = localCheck.updatedTag;
      let serverLog = localCheck.movementLog;
      try {
        const res = await authorizedFetch('/api/erp/qr-assets/scan', {
          method: 'POST',
          headers: { 'x-tenant-id': tenantId },
          body: JSON.stringify(payloadBody),
        });
        const data = await res.json();
        if (!res.ok) {
          setNotice({ type: 'err', text: data?.error || 'Scan movement rejected by server.' });
          setIsSubmitting(false);
          return;
        }
        if (data.tag) serverTag = data.tag;
        if (data.movement) serverLog = data.movement;
      } catch {
        // Offline client-side movement fallback
      }

      setTags((prev) => prev.map((t) => (t.id === serverTag.id ? serverTag : t)));
      setMovements((prev) => [serverLog, ...prev]);
      if (localCheck.stockDelta !== 0) {
        onUpdateProducts(localCheck.updatedProducts);
      }
      setScanNotes('');
      const msg = `Logged ${movementAction.replace('_', ' ')} on ${serverTag.skuOrCode} (Qty: ${serverTag.quantityOnHand}, Status: ${serverTag.status}).`;
      setNotice({ type: 'ok', text: msg });
      onSyncNotice?.(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyPayload = async () => {
    if (!activeTag || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(activeTag.qrPayload);
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadSvg = () => {
    if (!activeTag) return;
    const svg = svgContainerRef.current?.querySelector('svg');
    if (!svg) return;
    const serialized = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qr-tag-${activeTag.skuOrCode.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = async () => {
    if (!activeTag) return;
    const dataUrl = await QRCode.toDataURL(activeTag.qrPayload, {
      width: 1024,
      margin: 2,
      errorCorrectionLevel: 'H',
    });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `qr-tag-${activeTag.skuOrCode.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const productTagCount = tags.filter((t) => t.kind === 'product').length;
  const assetTagCount = tags.filter((t) => t.kind === 'asset').length;
  const totalTrackedUnits = tags.reduce((acc, t) => acc + Number(t.quantityOnHand || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            Field Operations & Warehouse Telemetry · {brandName}
          </p>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 flex items-center gap-2">
            <QrCode className="w-5 h-5" style={{ color: accentColor }} />
            Asset & Inventory QR Engine
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
            Generate printable QR tags for SKUs & field equipment and scan with a mobile camera to adjust live stock and asset status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-950 p-1">
            <button
              type="button"
              onClick={() => setSubView('generator')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                subView === 'generator'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              QR Generator & Tags ({tags.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('scanner')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                subView === 'scanner'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Field Scanner & Log ({movements.length})
            </button>
          </div>
          <DataPortabilityBar
            entityLabel="QR Movements"
            onExportCsv={() =>
              exportToCsv(
                `succezo-qr-movements-${tenantId}`,
                [
                  { key: 'scannedAt', header: 'Timestamp' },
                  { key: 'skuOrCode', header: 'SKU / Asset Code' },
                  { key: 'title', header: 'Item' },
                  { key: 'action', header: 'Action' },
                  { key: 'quantityDelta', header: 'Delta' },
                  { key: 'newQuantity', header: 'New Qty' },
                  { key: 'newStatus', header: 'Status' },
                  { key: 'location', header: 'Location' },
                  { key: 'scannedBy', header: 'Scanned By' },
                ],
                movements
              )
            }
            onExportJson={() => exportToJson(`succezo-qr-registry-${tenantId}`, { tags, movements })}
          />
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-mono text-[11px] underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Card Operational Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            Tagged SKUs
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {productTagCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">Linked to POS catalog</p>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            Tracked Field Assets
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {assetTagCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">Fleet, tools & terminals</p>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            Total Tagged Units
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {totalTrackedUnits}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">Live on-hand quantity</p>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            Movements Logged
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {movements.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">Camera & QR audit trail</p>
        </div>
      </div>

      {subView === 'generator' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Register / Generate QR Tag */}
          <form
            onSubmit={handleRegisterQrTag}
            className="lg:col-span-7 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-neutral-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Register & Encode QR Tag
              </h3>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-neutral-800 p-0.5 bg-slate-50 dark:bg-neutral-950">
                <button
                  type="button"
                  onClick={() => setKind('product')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1 ${
                    kind === 'product'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-neutral-400'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" /> Catalog SKU
                </button>
                <button
                  type="button"
                  onClick={() => setKind('asset')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1 ${
                    kind === 'asset'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-neutral-400'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5" /> Fixed / Field Asset
                </button>
              </div>
            </div>

            {kind === 'product' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                    Select Catalog Product
                  </label>
                  <select
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.title} (Stock: {p.stock})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                    Asset Tag Code
                  </label>
                  <input
                    type="text"
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value)}
                    placeholder="AST-FLEET-01"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                    Asset Category
                  </label>
                  <input
                    type="text"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="Delivery Fleet / Machinery"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                    Asset Description / Serial Name
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Insulated Van KA-01-SZ-8821"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Warehouse / Branch Location
                </label>
                <input
                  type="text"
                  value={locationInput}
                  onChange={(e) => setLocationInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Assigned Custodian
                </label>
                <input
                  type="text"
                  value={custodianInput}
                  onChange={(e) => setCustodianInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Initial Operational Status
                </label>
                <select
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value as AssetOperationalStatus)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                >
                  {ASSET_OPERATIONAL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              {kind === 'asset' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                    Unit Count
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={initialQty}
                    onChange={(e) => setInitialQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                  />
                </div>
              )}
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 whitespace-nowrap"
              >
                Generate & Save QR Tag
              </button>
            </div>
          </form>

          {/* Right: Live Printable QR Sticker Preview */}
          <div className="lg:col-span-5 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-5 flex flex-col justify-between gap-4">
            {activeTag ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300">
                      {activeTag.kind === 'asset' ? 'Asset Tag' : 'SKU Inventory Tag'}
                    </span>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white mt-2">
                      {activeTag.title}
                    </h4>
                    <p className="text-xs font-mono text-slate-500 dark:text-neutral-400">
                      {activeTag.skuOrCode} · Qty: {activeTag.quantityOnHand}
                    </p>
                  </div>
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${getStatusTagClasses(activeTag.status)}`}>
                    {activeTag.status}
                  </span>
                </div>

                <div
                  ref={svgContainerRef}
                  className="mx-auto p-4 bg-white rounded-xl border border-slate-200 shadow-xs flex flex-col items-center gap-2"
                >
                  <QRCodeSVG
                    value={activeTag.qrPayload}
                    size={188}
                    level="H"
                    includeMargin={true}
                  />
                  <p className="text-[10px] font-mono text-slate-700 text-center max-w-[230px] break-all">
                    {activeTag.qrPayload}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadSvg}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-neutral-700 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-800 flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" /> Export SVG
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-neutral-700 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-800 flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" /> Print PNG
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyPayload}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-neutral-700 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-800 flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    {copiedPayload ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedPayload ? 'Copied URI' : 'Copy QR Payload'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSubView('scanner');
                      applyDetectedQrPayload(activeTag.qrPayload, 'manual_payload');
                    }}
                    className="px-3 py-2 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <ScanLine className="w-3.5 h-3.5" /> Open in Scanner
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">Register a product or asset to preview its QR tag.</p>
            )}
          </div>

          {/* Registry Table */}
          <div className="lg:col-span-12 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Registered QR Asset & Inventory Labels
              </h3>
              <span className="text-xs font-mono text-slate-500 dark:text-neutral-400">
                {tags.length} active tags
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-neutral-950 text-slate-500 dark:text-neutral-400 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">Item / Asset</th>
                    <th className="px-4 py-2.5">Kind</th>
                    <th className="px-4 py-2.5">Location & Custodian</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                  {tags.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/60 dark:hover:bg-neutral-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-white">
                        {t.skuOrCode}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{t.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-neutral-400">{t.category}</p>
                      </td>
                      <td className="px-4 py-3 font-mono uppercase text-[11px] text-slate-600 dark:text-neutral-300">
                        {t.kind}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-neutral-300">
                        <p>{t.location}</p>
                        <p className="text-[11px] text-slate-400">{t.custodian}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                        {t.quantityOnHand}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${getStatusTagClasses(t.status)}`}>
                          {t.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setActiveTagId(t.id)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-neutral-700 text-xs font-medium text-slate-700 dark:text-neutral-200 hover:bg-slate-100 dark:hover:bg-neutral-800"
                        >
                          View QR
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSubView('scanner');
                            applyDetectedQrPayload(t.qrPayload, 'manual_payload');
                          }}
                          className="px-2.5 py-1 rounded bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold hover:opacity-90"
                        >
                          Scan & Log
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Field Scanner & Instant Movement Logger */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Camera / Image / Payload Capture Panel */}
          <div className="lg:col-span-5 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Camera className="w-4 h-4" /> Camera QR Capture
              </h3>
              <span className="text-[11px] font-mono text-slate-500 dark:text-neutral-400">
                {barcodeDetectorSupported ? 'BarcodeDetector Ready' : 'Fallback Decode Mode'}
              </span>
            </div>

            <div className="relative rounded-xl border border-slate-200 dark:border-neutral-800 bg-slate-950 overflow-hidden aspect-video flex items-center justify-center">
              {cameraActive ? (
                <>
                  <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                  <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-emerald-400/80 rounded-lg" />
                </>
              ) : (
                <div className="text-center px-4 py-6 space-y-2">
                  <ScanLine className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-300">
                    Start camera to scan printed Succezo QR tags, or upload/paste a QR payload below.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startCameraScanner}
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" /> Start Camera Scanner
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="flex-1 px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <CameraOff className="w-3.5 h-3.5" /> Stop Camera
                </button>
              )}

              <label className="px-3 py-2 rounded-lg border border-slate-300 dark:border-neutral-700 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-800 cursor-pointer flex items-center gap-1.5 whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" /> Scan Image
                <input type="file" accept="image/*" className="hidden" onChange={handleImageFileScan} />
              </label>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-neutral-800 space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300">
                Handheld Scanner / Paste QR Payload or SKU
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={scanInputPayload}
                  onChange={(e) => setScanInputPayload(e.target.value)}
                  placeholder="SUC-QR://v1/product/... or SKU code"
                  className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => applyDetectedQrPayload(scanInputPayload, 'manual_payload')}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-neutral-700 text-xs font-semibold text-slate-800 dark:text-neutral-100 hover:bg-slate-50 dark:hover:bg-neutral-800 whitespace-nowrap"
                >
                  Resolve
                </button>
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {tags.slice(0, 4).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => applyDetectedQrPayload(t.qrPayload, 'manual_payload')}
                      className="text-[11px] font-mono px-2 py-1 rounded border border-slate-200 dark:border-neutral-700 text-slate-600 dark:text-neutral-300 hover:bg-slate-50 dark:hover:bg-neutral-800"
                    >
                      Quick Scan: {t.skuOrCode}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Movement & Status Submission Form */}
          <form
            onSubmit={handleLogQrMovement}
            className="lg:col-span-7 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-5 space-y-4"
          >
            <div className="border-b border-slate-100 dark:border-neutral-800 pb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Instant Inventory Movement & Status Update
              </h3>
              {matchedTag && (
                <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                  Locked: {matchedTag.skuOrCode}
                </span>
              )}
            </div>

            {matchedTag ? (
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-950 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-mono uppercase text-slate-500 dark:text-neutral-400">
                    {matchedTag.kind} · {matchedTag.skuOrCode}
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{matchedTag.title}</p>
                  <p className="text-xs text-slate-500 dark:text-neutral-400">
                    Current Location: {matchedTag.location} · Custodian: {matchedTag.custodian}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {matchedTag.quantityOnHand} units
                  </p>
                  <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded border ${getStatusTagClasses(matchedTag.status)}`}>
                    {matchedTag.status}
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-neutral-700 text-xs text-slate-500 dark:text-neutral-400">
                Scan a QR tag via camera, image upload, or click a &quot;Quick Scan&quot; tag on the left to bind an item.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Movement Action
                </label>
                <select
                  value={movementAction}
                  onChange={(e) => setMovementAction(e.target.value as QrMovementAction)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                >
                  {QR_MOVEMENT_ACTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              {(movementAction === 'stock_in' || movementAction === 'stock_out' || movementAction === 'audit_count') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                    {movementAction === 'audit_count' ? 'Verified Physical Count' : 'Quantity Delta'}
                  </label>
                  <input
                    type="number"
                    min={movementAction === 'audit_count' ? 0 : 1}
                    value={quantityInput}
                    onChange={(e) => setQuantityInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Updated Operational Status
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as AssetOperationalStatus)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                >
                  {ASSET_OPERATIONAL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Check-In Location / Site
                </label>
                <input
                  type="text"
                  value={scanLocation}
                  onChange={(e) => setScanLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Field Notes / Dispatch Remarks
                </label>
                <input
                  type="text"
                  value={scanNotes}
                  onChange={(e) => setScanNotes(e.target.value)}
                  placeholder="Vehicle handover verified, seal #4412 intact"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={!matchedTag || isSubmitting}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSubmitting ? 'animate-spin' : ''}`} />
                Commit Scan Movement & Sync Stock
              </button>
            </div>
          </form>

          {/* Movement Ledger Table */}
          <div className="lg:col-span-12 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                QR Scan & Stock Movement Audit Trail
              </h3>
              <span className="text-xs font-mono text-slate-500 dark:text-neutral-400">
                Real-time inventory sync
              </span>
            </div>
            {movements.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-500 dark:text-neutral-400">
                No QR scan movements recorded yet. Resolve a QR tag above to log your first movement.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-neutral-950 text-slate-500 dark:text-neutral-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-2.5">Timestamp</th>
                      <th className="px-4 py-2.5">SKU / Asset</th>
                      <th className="px-4 py-2.5">Action</th>
                      <th className="px-4 py-2.5 text-right">Delta</th>
                      <th className="px-4 py-2.5 text-right">New Qty</th>
                      <th className="px-4 py-2.5">Status Change</th>
                      <th className="px-4 py-2.5">Location & Executive</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-neutral-400">
                          {m.scannedAt.replace('T', ' ').slice(0, 16)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{m.title}</p>
                          <p className="text-[11px] font-mono text-slate-500">{m.skuOrCode}</p>
                        </td>
                        <td className="px-4 py-3 font-mono uppercase text-[11px] text-slate-700 dark:text-neutral-200">
                          {m.action.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                          {m.quantityDelta > 0 ? (
                            <span className="text-emerald-600 inline-flex items-center gap-0.5">
                              <ArrowDownLeft className="w-3 h-3" /> +{m.quantityDelta}
                            </span>
                          ) : m.quantityDelta < 0 ? (
                            <span className="text-rose-600 inline-flex items-center gap-0.5">
                              <ArrowUpRight className="w-3 h-3" /> {m.quantityDelta}
                            </span>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {m.newQuantity}
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-neutral-200">
                          {m.previousStatus === m.newStatus
                            ? m.newStatus
                            : `${m.previousStatus} → ${m.newStatus}`}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-neutral-300">
                          <p>{m.location}</p>
                          <p className="text-[11px] text-slate-400">{m.scannedBy}</p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
