import React, { useMemo, useState } from 'react';
import { Check, Copy, Package, ShoppingCart, Sparkles, X } from 'lucide-react';
import { ProductItem } from '../types';
import {
  buildDefaultBarcodeQrConfig,
  deriveEan13FromSku,
  PublicProductSharePayload,
} from '../utils/barcodeQrEngine';
import { useCurrency } from '../utils/currencyFormatter';
import { StylizedBarcodeQrRenderer } from './StylizedBarcodeQrRenderer';

interface PublicProductPreviewModalProps {
  payload: PublicProductSharePayload | null;
  onClose: () => void;
  onAddToCart?: (product: ProductItem) => void;
  onRequestAllocation?: (product: ProductItem) => void;
}

export const PublicProductPreviewModal: React.FC<PublicProductPreviewModalProps> = ({
  payload,
  onClose,
  onAddToCart,
  onRequestAllocation,
}) => {
  const { formatPrice } = useCurrency();
  const [copiedUrl, setCopiedUrl] = useState(false);

  const previewConfig = useMemo(() => {
    const base = buildDefaultBarcodeQrConfig(
      payload?.brandAccentHex || '#d97706',
      payload?.businessName || 'Succezo Business'
    );
    return {
      ...base,
      symbology: 'combo_qr_barcode' as const,
      fgColorHex: payload?.fgColorHex || base.fgColorHex,
      bgColorHex: payload?.bgColorHex || base.bgColorHex,
      accentHex: payload?.brandAccentHex || base.accentHex,
      moduleStyle: payload?.moduleStyle || base.moduleStyle,
      eyeStyle: payload?.eyeStyle || base.eyeStyle,
      logoDataUrl: payload?.logoDataUrl || '',
      frameTitle: `${(payload?.businessName || 'Succezo').toUpperCase()} · VERIFIED PRODUCT PASS`,
      frameSubtitle: payload?.sku || '',
      barcodeHeightPx: 48,
    };
  }, [payload]);

  if (!payload) return null;

  const syntheticProduct: ProductItem = {
    id: payload.productId,
    title: payload.title,
    subtitle: payload.subtitle,
    price: payload.price,
    formattedPrice: formatPrice(payload.price),
    category: (payload.category as ProductItem['category']) || 'enterprise_suite',
    modality: 'catalog',
    stock: payload.stock,
    sku: payload.sku,
    attributes: payload.attributes || {},
    description: payload.description,
    leadTime: payload.stock > 0 ? 'In Stock · Dispatch Ready' : 'Pre-order Allocation',
    imageType: 'chronometer',
  };

  const shareUrl =
    typeof window !== 'undefined' ? window.location.href : `https://app.succezo.internal/?sku=${payload.sku}`;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2200);
      }
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      data-testid="public-product-preview-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full" style={{ backgroundColor: payload.brandAccentHex }} />

        <div className="p-5 sm:p-6 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div className="min-w-0">
              <div
                className="text-[11px] font-mono uppercase tracking-[0.18em] font-semibold truncate"
                style={{ color: payload.brandAccentHex }}
              >
                {payload.businessName} · Official Product Identity
              </div>
              <h3 className="text-xl font-bold text-neutral-950 dark:text-white mt-1">
                {payload.title}
              </h3>
              {payload.subtitle && (
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                  {payload.subtitle}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close product identity preview"
              className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body Two-Column */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-7 space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500">Catalog Price</span>
                  <span
                    className="text-lg font-bold font-mono tabular-nums"
                    style={{ color: payload.brandAccentHex }}
                  >
                    {formatPrice(payload.price)}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-neutral-500">SKU / Code 128</span>
                  <span className="text-neutral-900 dark:text-neutral-100 font-semibold">
                    {payload.sku}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-neutral-500">EAN-13 Retail GTIN</span>
                  <span className="text-neutral-900 dark:text-neutral-100 tabular-nums">
                    {payload.ean13 || deriveEan13FromSku(payload.sku)}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-neutral-500">Availability</span>
                  <span
                    className={
                      payload.stock > 0
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-amber-600 font-semibold'
                    }
                  >
                    {payload.stock > 0 ? `${payload.stock} units in stock` : 'Made to Order'}
                  </span>
                </div>
              </div>

              {payload.description && (
                <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                  {payload.description}
                </p>
              )}

              {payload.attributes && Object.keys(payload.attributes).length > 0 && (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg px-3">
                  {Object.entries(payload.attributes)
                    .slice(0, 4)
                    .map(([k, v]) => (
                      <div key={k} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-neutral-500">{k}</span>
                        <span className="text-neutral-900 dark:text-neutral-200 font-medium text-right">
                          {v}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="md:col-span-5 flex flex-col items-center">
              <StylizedBarcodeQrRenderer
                payloadValue={shareUrl}
                linearValue={payload.sku}
                config={previewConfig}
                sizePx={148}
                testId="public-product-qr-preview"
              />
            </div>
          </div>

          {/* Actions Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800 text-xs">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 font-mono cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? 'Copied Preview Link' : 'Copy Share Link'}</span>
            </button>

            <div className="flex items-center gap-2">
              {onRequestAllocation && (
                <button
                  type="button"
                  onClick={() => {
                    onRequestAllocation(syntheticProduct);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" style={{ color: payload.brandAccentHex }} />
                  <span>Request Quote</span>
                </button>
              )}
              {onAddToCart && (
                <button
                  type="button"
                  data-testid="public-product-add-to-cart-btn"
                  onClick={() => {
                    onAddToCart(syntheticProduct);
                    onClose();
                  }}
                  style={{ backgroundColor: payload.brandAccentHex, color: '#ffffff' }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Add to Cart</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
