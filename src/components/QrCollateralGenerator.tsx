import React, { useMemo, useRef, useState } from 'react';
import {
  QrCode,
  Download,
  Copy,
  Check,
  Printer,
  Package,
  MessageSquare,
  Link2,
  ImagePlus,
  ExternalLink,
} from 'lucide-react';
import { ProductItem } from '../types';
import {
  BarcodeQrCustomizationConfig,
  buildPublicProductShareUrl,
  deriveEan13FromSku,
  loadBarcodeQrDefaults,
  PublicProductSharePayload,
  QrEyeStyle,
  QrModuleStyle,
  saveBarcodeQrDefaults,
} from '../utils/barcodeQrEngine';
import {
  exportContainerSvgAsFile,
  StylizedBarcodeQrRenderer,
} from './StylizedBarcodeQrRenderer';
import { PublicProductPreviewModal } from './PublicProductPreviewModal';

interface QrCollateralGeneratorProps {
  products: ProductItem[];
  brandName: string;
  accentColor?: string;
}

type CollateralTargetType = 'product' | 'inquiry' | 'custom';
type CollateralFinish = 'obsidian_gold' | 'ivory_charcoal' | 'slate_minimal';

const INQUIRY_PRESETS = [
  'Private Salon Viewing & Briefing',
  'Bespoke Commission Consultation',
  'Enterprise Sovereign Cluster Deployment',
  'Archival Provenance Verification',
];

export const QrCollateralGenerator: React.FC<QrCollateralGeneratorProps> = ({
  products,
  brandName,
  accentColor = '#d4af37',
}) => {
  const [targetType, setTargetType] = useState<CollateralTargetType>('product');
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const [inquiryTopic, setInquiryTopic] = useState<string>(INQUIRY_PRESETS[0]);
  const [customUrl, setCustomUrl] = useState<string>('');
  const [finish, setFinish] = useState<CollateralFinish>('obsidian_gold');
  const [eccLevel, setEccLevel] = useState<'M' | 'Q' | 'H'>('H');
  const [qrSizePx, setQrSizePx] = useState<number>(200);
  const [cardHeading, setCardHeading] = useState<string>('PRIVATE ACQUISITION DOSSIER');
  const [cardSubline, setCardSubline] = useState<string>('Scan with Camera for Verified Specification & Allocation');
  const [customDefaults, setCustomDefaults] = useState<BarcodeQrCustomizationConfig>(() =>
    loadBarcodeQrDefaults('default-workspace', accentColor, brandName)
  );
  const [previewPayload, setPreviewPayload] = useState<PublicProductSharePayload | null>(null);
  const [copied, setCopied] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const svgContainerRef = useRef<HTMLDivElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId]
  );

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://app.succezo.internal';

  const resolvedUrl = useMemo(() => {
    if (targetType === 'product' && selectedProduct) {
      return buildPublicProductShareUrl({
        origin,
        product: selectedProduct,
        businessName: brandName,
        brandAccentHex: accentColor,
        customization: customDefaults,
      });
    }
    if (targetType === 'inquiry') {
      return `${origin}/?interest=${encodeURIComponent(inquiryTopic)}#contact`;
    }
    const trimmed = customUrl.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('/')) return `${origin}${trimmed}`;
    return `${origin}/#contact`;
  }, [targetType, selectedProduct, inquiryTopic, customUrl, origin, brandName, accentColor, customDefaults]);

  const resolvedAssetTitle = useMemo(() => {
    if (targetType === 'product' && selectedProduct) return selectedProduct.title;
    if (targetType === 'inquiry') return inquiryTopic;
    return brandName;
  }, [targetType, selectedProduct, inquiryTopic, brandName]);

  const resolvedSerialRef = useMemo(() => {
    if (targetType === 'product' && selectedProduct) return selectedProduct.sku;
    if (targetType === 'inquiry') return 'CONCIERGE-DESK-DIRECT';
    return 'CUSTOM-COLLATERAL';
  }, [targetType, selectedProduct]);

  const handleCopyUrl = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(resolvedUrl);
        setCopied(true);
        setExportNotice('Target link copied to clipboard.');
        setTimeout(() => {
          setCopied(false);
          setExportNotice(null);
        }, 2500);
      }
    } catch {
      setExportNotice('Clipboard write unavailable in this browser context.');
    }
  };

  const handleDownloadSvg = () => {
    if (!svgContainerRef.current) return;
    void exportContainerSvgAsFile({
      containerEl: svgContainerRef.current,
      format: 'svg',
      filenameBase: `qr-collateral-${resolvedSerialRef.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`,
      bgColorHex: customDefaults.bgColorHex,
    });
    setExportNotice('Vector SVG collateral seal downloaded.');
    setTimeout(() => setExportNotice(null), 3000);
  };

  const handleDownloadPng = async () => {
    if (!svgContainerRef.current) return;
    const ok = await exportContainerSvgAsFile({
      containerEl: svgContainerRef.current,
      format: 'png',
      filenameBase: `qr-collateral-hd-${resolvedSerialRef.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`,
      bgColorHex: customDefaults.bgColorHex,
    });
    setExportNotice(ok ? 'High-resolution PNG print asset downloaded.' : 'Unable to render PNG QR image.');
    setTimeout(() => setExportNotice(null), 3000);
  };

  const handlePrintCollateral = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || file.size > 600 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const next = { ...customDefaults, logoDataUrl: reader.result };
        setCustomDefaults(next);
        saveBarcodeQrDefaults('default-workspace', next);
      }
    };
    reader.readAsDataURL(file);
  };

  const cardThemeClasses =
    finish === 'obsidian_gold'
      ? 'bg-neutral-950 text-neutral-100 border-amber-500/60'
      : finish === 'ivory_charcoal'
      ? 'bg-stone-50 text-neutral-900 border-neutral-400'
      : 'bg-slate-900 text-slate-100 border-slate-600';

  return (
    <div className="space-y-6">
      <div className="pb-3 border-b border-neutral-200 dark:border-neutral-800">
        <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
          <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>QR Collateral Generator Studio</span>
        </h3>
        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
          Generate print-ready vector SVG and high-resolution PNG QR codes linked to specific catalog pieces or confidential inquiry pages.
        </p>
      </div>

      {exportNotice && (
        <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
          {exportNotice}
        </div>
      )}

      {/* Target Destination Selector */}
      <div className="grid grid-cols-3 gap-2 text-xs font-mono">
        <button
          type="button"
          onClick={() => setTargetType('product')}
          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border transition-colors cursor-pointer ${
            targetType === 'product'
              ? 'bg-amber-500 dark:bg-amber-400 text-neutral-950 font-bold border-amber-500'
              : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-800'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>Product Card</span>
        </button>
        <button
          type="button"
          onClick={() => setTargetType('inquiry')}
          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border transition-colors cursor-pointer ${
            targetType === 'inquiry'
              ? 'bg-amber-500 dark:bg-amber-400 text-neutral-950 font-bold border-amber-500'
              : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-800'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Inquiry Page</span>
        </button>
        <button
          type="button"
          onClick={() => setTargetType('custom')}
          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border transition-colors cursor-pointer ${
            targetType === 'custom'
              ? 'bg-amber-500 dark:bg-amber-400 text-neutral-950 font-bold border-amber-500'
              : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-800'
          }`}
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>Custom URL</span>
        </button>
      </div>

      {/* Dynamic Target Inputs */}
      <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs">
        {targetType === 'product' && (
          <div>
            <label className="block text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 mb-1">
              Select Storefront Piece
            </label>
            <select
              value={selectedProduct?.id || ''}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.sku})
                </option>
              ))}
            </select>
          </div>
        )}

        {targetType === 'inquiry' && (
          <div>
            <label className="block text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 mb-1">
              Inquiry Consultation Preset
            </label>
            <select
              value={inquiryTopic}
              onChange={(e) => setInquiryTopic(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
            >
              {INQUIRY_PRESETS.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
          </div>
        )}

        {targetType === 'custom' && (
          <div>
            <label className="block text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 mb-1">
              Destination Path or HTTPS URL
            </label>
            <input
              type="text"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="/#storefront or https://example.com/private-salon"
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 mb-1">
              Collateral Eyebrow
            </label>
            <input
              type="text"
              value={cardHeading}
              onChange={(e) => setCardHeading(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 mb-1">
              Cardstock Finish
            </label>
            <select
              value={finish}
              onChange={(e) => setFinish(e.target.value as CollateralFinish)}
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
            >
              <option value="obsidian_gold">Obsidian &amp; Gold Foil</option>
              <option value="ivory_charcoal">Ivory Cotton &amp; Charcoal</option>
              <option value="slate_minimal">Minimal Sovereign Slate</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 mb-1">
              Collateral Subline
            </label>
            <input
              type="text"
              value={cardSubline}
              onChange={(e) => setCardSubline(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 mb-1">
                ECC Level
              </label>
              <select
                value={eccLevel}
                onChange={(e) => setEccLevel(e.target.value as 'M' | 'Q' | 'H')}
                className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white font-mono"
              >
                <option value="M">M (15%)</option>
                <option value="Q">Q (25%)</option>
                <option value="H">H (30% High)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 mb-1">
                Preview px
              </label>
              <input
                type="number"
                min={140}
                max={260}
                step={20}
                value={qrSizePx}
                onChange={(e) => setQrSizePx(Math.min(260, Math.max(140, Number(e.target.value) || 200)))}
                className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white font-mono tabular-nums"
              />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <div>
            <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
              QR Module Style
            </label>
            <select
              value={customDefaults.moduleStyle}
              onChange={(e) => {
                const next = { ...customDefaults, moduleStyle: e.target.value as QrModuleStyle };
                setCustomDefaults(next);
                saveBarcodeQrDefaults('default-workspace', next);
              }}
              className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
            >
              <option value="square">Square</option>
              <option value="rounded">Rounded</option>
              <option value="dots">Circular Dots</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
              Finder Eyes &amp; Color
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={customDefaults.eyeStyle}
                onChange={(e) => {
                  const next = { ...customDefaults, eyeStyle: e.target.value as QrEyeStyle };
                  setCustomDefaults(next);
                  saveBarcodeQrDefaults('default-workspace', next);
                }}
                className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
              >
                <option value="square">Square</option>
                <option value="rounded">Rounded</option>
                <option value="pill">Pill</option>
              </select>
              <input
                type="color"
                value={customDefaults.fgColorHex}
                onChange={(e) => {
                  const next = { ...customDefaults, fgColorHex: e.target.value };
                  setCustomDefaults(next);
                  saveBarcodeQrDefaults('default-workspace', next);
                }}
                className="w-8 h-8 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                title="Foreground QR Color"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
              Center Logo Image
            </label>
            <div className="flex items-center gap-1.5">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" style={{ color: accentColor }} />
                <span>Upload Logo</span>
              </button>
              {customDefaults.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...customDefaults, logoDataUrl: '' };
                    setCustomDefaults(next);
                    saveBarcodeQrDefaults('default-workspace', next);
                  }}
                  className="px-2 py-1.5 text-rose-600 dark:text-rose-400 text-[11px] font-mono cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Luxury Print Collateral Preview Card */}
      <div
        id="qr-collateral-print-card"
        className={`p-6 rounded-2xl border-2 text-center space-y-4 shadow-xl transition-colors ${cardThemeClasses}`}
      >
        <div className="space-y-1">
          <div
            className="text-[10px] font-mono uppercase tracking-[0.25em] font-semibold"
            style={{ color: accentColor }}
          >
            {brandName} · {cardHeading}
          </div>
          <h4 className="text-base font-serif font-semibold">{resolvedAssetTitle}</h4>
          <p className="text-[11px] opacity-75">{cardSubline}</p>
        </div>

        <div className="flex justify-center">
          <div ref={svgContainerRef}>
            <StylizedBarcodeQrRenderer
              payloadValue={resolvedUrl}
              linearValue={resolvedSerialRef}
              sizePx={qrSizePx}
              config={{
                ...customDefaults,
                symbology: targetType === 'product' ? 'combo_qr_barcode' : 'qr',
                frameStyle: 'none',
                eccLevel,
              }}
            />
          </div>
        </div>

        <div className="text-[10px] font-mono opacity-80 space-y-1">
          <div className="uppercase tracking-widest">REF: {resolvedSerialRef}</div>
          <div className="truncate max-w-full px-2 opacity-75">{resolvedUrl}</div>
        </div>
      </div>

      {/* Export & Print Controls */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
        <button
          type="button"
          onClick={handleDownloadPng}
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 text-neutral-950 font-bold cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>HD PNG</span>
        </button>
        <button
          type="button"
          onClick={handleDownloadSvg}
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Vector SVG</span>
        </button>
        <button
          type="button"
          onClick={handleCopyUrl}
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 cursor-pointer transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy Link'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (selectedProduct) {
              setPreviewPayload({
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
                brandAccentHex: accentColor,
                logoDataUrl: customDefaults.logoDataUrl,
                fgColorHex: customDefaults.fgColorHex,
                bgColorHex: customDefaults.bgColorHex,
                moduleStyle: customDefaults.moduleStyle,
                eyeStyle: customDefaults.eyeStyle,
                attributes: selectedProduct.attributes,
              });
            }
          }}
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 cursor-pointer transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Rich Preview</span>
        </button>
        <button
          type="button"
          onClick={handlePrintCollateral}
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-neutral-900 dark:bg-neutral-800 hover:bg-neutral-800 text-white border border-neutral-700 cursor-pointer transition-colors"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Card</span>
        </button>
      </div>

      <PublicProductPreviewModal
        payload={previewPayload}
        onClose={() => setPreviewPayload(null)}
      />
    </div>
  );
};
