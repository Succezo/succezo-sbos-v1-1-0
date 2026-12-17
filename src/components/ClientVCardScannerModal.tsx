import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardPaste,
  RefreshCw,
  ScanLine,
  Upload,
  UserPlus,
  VideoOff,
  X,
} from 'lucide-react';
import jsQR from 'jsqr';
import { CustomerProfile360, SalesPipelineStage } from '../types';
import { authorizedFetch } from '../utils/apiClient';
import {
  buildCustomerLeadFromScannedVCard,
  parseClientVCardQrPayload,
  ParsedClientVCardContact,
} from '../utils/staffVCardEngine';

interface ClientVCardScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCustomers: CustomerProfile360[];
  industryPackId?: string;
  assignedStaff?: string;
  accentColor?: string;
  contrastTextColor?: string;
  onImportCustomerLead: (customer: CustomerProfile360) => void;
  onNavigateToCrm?: () => void;
}

const SAMPLE_CLIENT_VCARD = [
  'BEGIN:VCARD',
  'VERSION:3.0',
  'FN:Rohan Deshmukh',
  'N:Deshmukh;Rohan;;;',
  'ORG:Deccan Precision Alloys Pvt Ltd;Procurement',
  'TITLE:VP Supply Chain',
  'TEL;TYPE=WORK,VOICE:+919822045678',
  'EMAIL;TYPE=WORK,INTERNET:rohan.deshmukh@deccanalloys.in',
  'ADR;TYPE=WORK:;;Plot 44, Bhosari MIDC;Pune;Maharashtra;411026;India',
  'URL:https://deccanalloys.in',
  'NOTE:Interested in annual manufacturing supply retainer.',
  'END:VCARD',
].join('\n');

export const ClientVCardScannerModal: React.FC<ClientVCardScannerModalProps> = ({
  isOpen,
  onClose,
  existingCustomers,
  industryPackId,
  assignedStaff = 'Workspace Staff',
  accentColor = '#d97706',
  contrastTextColor = '#ffffff',
  onImportCustomerLead,
  onNavigateToCrm,
}) => {
  const [scanTab, setScanTab] = useState<'camera' | 'upload' | 'paste'>('camera');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [rawInputText, setRawInputText] = useState('');
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const [parsedContact, setParsedContact] = useState<ParsedClientVCardContact | null>(null);
  const [duplicateCustomer, setDuplicateCustomer] = useState<CustomerProfile360 | null>(null);
  const [pipelineStage, setPipelineStage] = useState<SalesPipelineStage>('lead');
  const [estimatedDealValue, setEstimatedDealValue] = useState<string>('150000');
  const [importedLead, setImportedLead] = useState<CustomerProfile360 | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setImportedLead(null);
      setDecodeError(null);
      setCameraError(null);
    }
  }, [isOpen, stopCamera]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const applyDecodedPayload = useCallback(
    (payloadText: string): boolean => {
      const parsed = parseClientVCardQrPayload(payloadText);
      if (!parsed) {
        setDecodeError(
          'QR code / payload did not contain a valid vCard (BEGIN:VCARD), MECARD, or Succezo share link.'
        );
        return false;
      }

      setDecodeError(null);
      setImportedLead(null);
      setParsedContact(parsed);

      const { duplicateMatch } = buildCustomerLeadFromScannedVCard({
        parsed,
        industryPackId,
        assignedStaff,
        existingCustomers,
      });
      setDuplicateCustomer(duplicateMatch);
      return true;
    },
    [assignedStaff, existingCustomers, industryPackId]
  );

  const decodeImageSourceWithFallback = useCallback(
    async (
      source: CanvasImageSource,
      width: number,
      height: number
    ): Promise<string | null> => {
      if (width <= 0 || height <= 0) return null;

      // Fast-path native BarcodeDetector when available
      if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        try {
          const DetectorCtor = (
            window as unknown as {
              BarcodeDetector: new (opts: { formats: string[] }) => {
                detect: (src: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
              };
            }
          ).BarcodeDetector;
          const detector = new DetectorCtor({ formats: ['qr_code'] });
          const results = await detector.detect(source);
          const raw = results?.[0]?.rawValue;
          if (raw) return raw;
        } catch {
          // Fall back cleanly to jsQR canvas pixel decode
        }
      }

      if (!offscreenCanvasRef.current) {
        offscreenCanvasRef.current = document.createElement('canvas');
      }
      const canvas = offscreenCanvasRef.current;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;

      ctx.drawImage(source, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });
      return qrResult?.data || null;
    },
    []
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setDecodeError(null);
    stopCamera();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Live camera access is unavailable in this browser context. Switch to Upload QR Image or Paste vCard.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      scanTimerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

        const raw = await decodeImageSourceWithFallback(
          video,
          video.videoWidth,
          video.videoHeight
        );
        if (raw) {
          setRawInputText(raw);
          if (applyDecodedPayload(raw)) {
            stopCamera();
          }
        }
      }, 320);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera could not be started (${err.message}). Use Upload QR Image or Paste vCard.`
          : 'Camera permission was declined. Use Upload QR Image or Paste vCard.'
      );
    }
  }, [applyDecodedPayload, decodeImageSourceWithFallback, stopCamera]);

  const handleUploadQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDecodeError(null);
    try {
      const objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Could not read selected image file.'));
        image.src = objectUrl;
      });
      URL.revokeObjectURL(objectUrl);

      const raw = await decodeImageSourceWithFallback(img, img.naturalWidth, img.naturalHeight);
      if (!raw) {
        setDecodeError(
          'No QR code was detected in the uploaded image. Ensure crisp contrast and retry.'
        );
        return;
      }
      setRawInputText(raw);
      applyDecodedPayload(raw);
    } catch (err) {
      setDecodeError(err instanceof Error ? err.message : 'Unable to decode QR image.');
    }
  };

  const handleImportLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedContact || !parsedContact.fullName.trim()) return;
    setIsImporting(true);

    const { leadCustomer } = buildCustomerLeadFromScannedVCard({
      parsed: parsedContact,
      industryPackId,
      assignedStaff,
      stage: pipelineStage,
      estimatedDealValue: Number(estimatedDealValue) || 150000,
      existingCustomers,
    });

    onImportCustomerLead(leadCustomer);
    try {
      await authorizedFetch('/api/crm/customers/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer: leadCustomer }),
      });
    } catch {
      // Non-blocking background persistence sync; state already updated in workspace
    } finally {
      setIsImporting(false);
    }
    setImportedLead(leadCustomer);
  };

  const handleResetScanner = () => {
    setParsedContact(null);
    setDuplicateCustomer(null);
    setImportedLead(null);
    setRawInputText('');
    setDecodeError(null);
  };

  if (!isOpen) return null;

  return (
    <div
      data-testid="client-vcard-scanner-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ScanLine className="w-5 h-5 shrink-0" style={{ color: accentColor }} />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-neutral-950 dark:text-white truncate">
                Client vCard QR Scanner &amp; Instant Lead Importer
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                Scan a client&apos;s digital or printed vCard QR code to pre-fill and import them into your CRM pipeline.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close Client vCard Scanner"
            className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Capture Source */}
          <div className="lg:col-span-5 space-y-4">
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-mono">
              <button
                type="button"
                data-testid="scanner-mode-camera"
                onClick={() => setScanTab('camera')}
                className={`py-1.5 px-2 rounded-md flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                  scanTab === 'camera'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <Camera className="w-3.5 h-3.5 shrink-0" />
                <span>Camera</span>
              </button>
              <button
                type="button"
                data-testid="scanner-mode-upload"
                onClick={() => {
                  stopCamera();
                  setScanTab('upload');
                }}
                className={`py-1.5 px-2 rounded-md flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                  scanTab === 'upload'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>QR Image</span>
              </button>
              <button
                type="button"
                data-testid="scanner-mode-paste"
                onClick={() => {
                  stopCamera();
                  setScanTab('paste');
                }}
                className={`py-1.5 px-2 rounded-md flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                  scanTab === 'paste'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span>Paste</span>
              </button>
            </div>

            {scanTab === 'camera' && (
              <div className="space-y-3">
                <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden border border-neutral-300 dark:border-neutral-800 bg-neutral-950 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                  />
                  {!cameraActive && (
                    <div className="p-5 text-center space-y-2 text-neutral-300">
                      <Camera className="w-8 h-8 mx-auto opacity-70" />
                      <div className="text-xs font-mono">
                        Point camera at client&apos;s vCard QR code
                      </div>
                    </div>
                  )}
                  {cameraActive && (
                    <div
                      className="pointer-events-none absolute inset-6 rounded-xl border-2 border-dashed opacity-75"
                      style={{ borderColor: accentColor }}
                    />
                  )}
                </div>

                {cameraError && (
                  <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-[11px] text-amber-900 dark:text-amber-200">
                    {cameraError}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  {!cameraActive ? (
                    <button
                      type="button"
                      data-testid="start-vcard-camera-btn"
                      onClick={() => void startCamera()}
                      style={{ backgroundColor: accentColor, color: contrastTextColor }}
                      className="flex-1 py-2 px-3 rounded-lg text-xs font-mono font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Start Camera Scan</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="flex-1 py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono font-semibold text-neutral-900 dark:text-neutral-100 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <VideoOff className="w-3.5 h-3.5" />
                      <span>Stop Camera</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {scanTab === 'upload' && (
              <div className="p-5 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900/50 text-center space-y-3">
                <Upload className="w-7 h-7 mx-auto text-neutral-500" />
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                    Upload QR Code Image (PNG / JPG / WebP)
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    Decoded locally in your browser with jsQR &amp; BarcodeDetector.
                  </div>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  data-testid="upload-vcard-qr-image-input"
                  onChange={(e) => void handleUploadQrImage(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{ backgroundColor: accentColor, color: contrastTextColor }}
                  className="px-4 py-2 rounded-lg text-xs font-mono font-bold cursor-pointer"
                >
                  Select QR Image
                </button>
              </div>
            )}

            {scanTab === 'paste' && (
              <div className="space-y-3">
                <textarea
                  rows={7}
                  data-testid="paste-vcard-payload-textarea"
                  value={rawInputText}
                  onChange={(e) => setRawInputText(e.target.value)}
                  placeholder="Paste scanned BEGIN:VCARD ... END:VCARD, MECARD:..., or ?vcard=... share URL"
                  className="w-full p-3 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-neutral-100"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="parse-pasted-vcard-btn"
                    onClick={() => applyDecodedPayload(rawInputText)}
                    style={{ backgroundColor: accentColor, color: contrastTextColor }}
                    className="flex-1 py-2 px-3 rounded-lg text-xs font-mono font-bold cursor-pointer whitespace-nowrap"
                  >
                    Parse &amp; Pre-Fill Lead
                  </button>
                  <button
                    type="button"
                    data-testid="load-sample-client-vcard-btn"
                    onClick={() => {
                      setRawInputText(SAMPLE_CLIENT_VCARD);
                      applyDecodedPayload(SAMPLE_CLIENT_VCARD);
                    }}
                    className="py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap"
                  >
                    Load Sample Card
                  </button>
                </div>
              </div>
            )}

            {decodeError && (
              <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200">
                {decodeError}
              </div>
            )}
          </div>

          {/* Right Column: Pre-Filled Customer Lead Form */}
          <div className="lg:col-span-7">
            {importedLead ? (
              <div
                data-testid="scanned-vcard-import-success"
                className="p-6 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                      Customer Lead Imported to CRM Pipeline
                    </h3>
                    <p className="text-xs text-emerald-900 dark:text-emerald-200">
                      <strong>{importedLead.name}</strong> ({importedLead.company}) has been added under stage{' '}
                      <span className="font-mono uppercase">{importedLead.stage}</span> with source{' '}
                      <span className="font-mono">{importedLead.acquisitionSource}</span>.
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
                  <div>Email: {importedLead.email}</div>
                  <div>Phone: {importedLead.phone}</div>
                  <div>Deal Value: Rs. {(importedLead.dealValue || 0).toLocaleString('en-IN')}</div>
                  <div>Lead Score: {importedLead.leadScore}/100</div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {onNavigateToCrm && (
                    <button
                      type="button"
                      data-testid="goto-crm-after-scan-btn"
                      onClick={() => {
                        stopCamera();
                        onClose();
                        onNavigateToCrm();
                      }}
                      style={{ backgroundColor: accentColor, color: contrastTextColor }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-mono font-bold cursor-pointer"
                    >
                      <span>Open CRM Pipeline</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetScanner}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Scan Another Client</span>
                  </button>
                </div>
              </div>
            ) : parsedContact ? (
              <form
                data-testid="scanned-vcard-lead-form"
                onSubmit={handleImportLead}
                className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                      Pre-Filled Customer Lead Details
                    </h3>
                    <div className="text-[11px] font-mono text-neutral-500">
                      Detected format: {parsedContact.sourceFormat.toUpperCase()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetScanner}
                    className="text-[11px] font-mono text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                {duplicateCustomer && (
                  <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 flex items-start gap-2 text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="text-[11px]">
                      Similar CRM record exists: <strong>{duplicateCustomer.name}</strong> ({duplicateCustomer.email} · {duplicateCustomer.phone}). Importing will create a distinct lead entry.
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      data-testid="scanned-lead-input-name"
                      value={parsedContact.fullName}
                      onChange={(e) =>
                        setParsedContact({ ...parsedContact, fullName: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                      Company / Account
                    </label>
                    <input
                      type="text"
                      data-testid="scanned-lead-input-company"
                      value={parsedContact.company}
                      onChange={(e) =>
                        setParsedContact({ ...parsedContact, company: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      data-testid="scanned-lead-input-phone"
                      value={parsedContact.phone}
                      onChange={(e) =>
                        setParsedContact({ ...parsedContact, phone: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      data-testid="scanned-lead-input-email"
                      value={parsedContact.email}
                      onChange={(e) =>
                        setParsedContact({ ...parsedContact, email: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                      Designation
                    </label>
                    <input
                      type="text"
                      value={parsedContact.designation}
                      onChange={(e) =>
                        setParsedContact({ ...parsedContact, designation: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                      Pipeline Stage
                    </label>
                    <select
                      value={pipelineStage}
                      onChange={(e) => setPipelineStage(e.target.value as SalesPipelineStage)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                    >
                      <option value="lead">New Lead</option>
                      <option value="discovery">Discovery</option>
                      <option value="proposal">Proposal</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                      Est. Deal (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={estimatedDealValue}
                      onChange={(e) => setEstimatedDealValue(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                      Address
                    </label>
                    <input
                      type="text"
                      value={parsedContact.address}
                      onChange={(e) =>
                        setParsedContact({ ...parsedContact, address: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                      Website URL
                    </label>
                    <input
                      type="text"
                      value={parsedContact.websiteUrl}
                      onChange={(e) =>
                        setParsedContact({ ...parsedContact, websiteUrl: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    value={parsedContact.notes}
                    onChange={(e) =>
                      setParsedContact({ ...parsedContact, notes: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 font-mono cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="import-scanned-vcard-lead-btn"
                    disabled={isImporting}
                    style={{ backgroundColor: accentColor, color: contrastTextColor }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-mono font-bold cursor-pointer disabled:opacity-60"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{isImporting ? 'Importing...' : 'Import as New Lead'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="h-full min-h-[280px] p-6 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 flex flex-col items-center justify-center text-center space-y-2.5">
                <ScanLine className="w-8 h-8 text-neutral-400" />
                <div className="text-sm font-semibold text-neutral-900 dark:text-white">
                  Awaiting Client vCard QR Scan
                </div>
                <p className="text-xs text-neutral-500 max-w-sm">
                  Start the live camera, upload a client QR badge image, or paste a scanned vCard payload to review and import pre-filled lead contact details.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
