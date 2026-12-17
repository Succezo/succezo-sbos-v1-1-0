import type { ProductItem } from '../types';
import type { ProductVariantItem } from '../data/inventoryPosData';

export type BarcodeQrSymbology = 'qr' | 'code128' | 'ean13' | 'combo_qr_barcode';
export type QrModuleStyle = 'square' | 'rounded' | 'dots';
export type QrEyeStyle = 'square' | 'rounded' | 'pill';
export type QrLogoShape = 'square' | 'rounded' | 'circle';
export type BarcodeQrFrameStyle = 'none' | 'badge_card' | 'shelf_tag' | 'receipt_strip';

export interface BarcodeQrCustomizationConfig {
  symbology: BarcodeQrSymbology;
  fgColorHex: string;
  bgColorHex: string;
  accentHex: string;
  moduleStyle: QrModuleStyle;
  eyeStyle: QrEyeStyle;
  eccLevel: 'M' | 'Q' | 'H';
  logoDataUrl?: string;
  logoScalePct: number; // 12..32
  logoBorderPaddingPx: number; // 2..10
  logoShape: QrLogoShape;
  frameStyle: BarcodeQrFrameStyle;
  frameTitle: string;
  frameSubtitle: string;
  barcodeHeightPx: number; // 40..120
  showHumanReadableText: boolean;
}

export function buildDefaultBarcodeQrConfig(
  accentHex: string = '#d97706',
  brandName: string = 'Succezo Business'
): BarcodeQrCustomizationConfig {
  return {
    symbology: 'combo_qr_barcode',
    fgColorHex: '#0f172a',
    bgColorHex: '#ffffff',
    accentHex: /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : '#d97706',
    moduleStyle: 'rounded',
    eyeStyle: 'rounded',
    eccLevel: 'H',
    logoDataUrl: '',
    logoScalePct: 22,
    logoBorderPaddingPx: 4,
    logoShape: 'rounded',
    frameStyle: 'shelf_tag',
    frameTitle: `${brandName.toUpperCase()} · VERIFIED TAG`,
    frameSubtitle: 'Scan QR or Barcode for instant SKU & product identity',
    barcodeHeightPx: 64,
    showHumanReadableText: true,
  };
}

function getBarcodeQrDefaultsKey(tenantId: string): string {
  return `succezo_barcode_qr_defaults_v1_${tenantId || 'default-workspace'}`;
}

export function loadBarcodeQrDefaults(
  tenantId: string,
  accentHex: string = '#d97706',
  brandName: string = 'Succezo Business'
): BarcodeQrCustomizationConfig {
  const base = buildDefaultBarcodeQrConfig(accentHex, brandName);
  if (typeof localStorage === 'undefined') return base;
  try {
    const raw = localStorage.getItem(getBarcodeQrDefaultsKey(tenantId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BarcodeQrCustomizationConfig>;
      return {
        ...base,
        ...parsed,
        logoScalePct: Math.min(32, Math.max(12, Number(parsed.logoScalePct ?? base.logoScalePct))),
        logoBorderPaddingPx: Math.min(
          10,
          Math.max(0, Number(parsed.logoBorderPaddingPx ?? base.logoBorderPaddingPx))
        ),
        barcodeHeightPx: Math.min(
          120,
          Math.max(40, Number(parsed.barcodeHeightPx ?? base.barcodeHeightPx))
        ),
      };
    }
  } catch {
    // Ignore storage read issues
  }
  return base;
}

export function saveBarcodeQrDefaults(
  tenantId: string,
  config: BarcodeQrCustomizationConfig
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getBarcodeQrDefaultsKey(tenantId), JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

// -----------------------------------------------------------------------------
// Deterministic Code 128B Barcode Encoder
// Each value represents 6 alternating bar/space widths (sum = 11 modules)
// -----------------------------------------------------------------------------
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

export interface LinearBarcodeEncoding {
  valid: boolean;
  symbology: 'code128' | 'ean13';
  normalizedValue: string;
  /** Bitstream string ('1' = bar, '0' = space), each char = 1 X-dimension module */
  modules: string;
  error?: string;
}

export function encodeCode128Bars(rawInput: string): LinearBarcodeEncoding {
  const clean = String(rawInput || '').trim().slice(0, 48);
  if (!clean) {
    return {
      valid: false,
      symbology: 'code128',
      normalizedValue: '',
      modules: '',
      error: 'Payload cannot be empty for Code 128 encoding.',
    };
  }

  const values: number[] = [104]; // Start Code B
  let checksum = 104;

  for (let i = 0; i < clean.length; i += 1) {
    const charCode = clean.charCodeAt(i);
    const codeVal = charCode >= 32 && charCode <= 127 ? charCode - 32 : 13; // fallback '-'
    values.push(codeVal);
    checksum += codeVal * (i + 1);
  }

  values.push(checksum % 103);
  values.push(106); // Stop pattern

  let bitstream = '';
  for (const v of values) {
    const widths = CODE128_PATTERNS[v] || CODE128_PATTERNS[0];
    for (let idx = 0; idx < widths.length; idx += 1) {
      const len = Number(widths[idx]);
      const bit = idx % 2 === 0 ? '1' : '0';
      bitstream += bit.repeat(len);
    }
  }

  return {
    valid: true,
    symbology: 'code128',
    normalizedValue: clean,
    modules: bitstream,
  };
}

// -----------------------------------------------------------------------------
// EAN-13 Barcode Encoder with Automatic Modulo-10 Check Digit
// -----------------------------------------------------------------------------
const EAN_L_CODES = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
];
const EAN_G_CODES = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111',
];
const EAN_R_CODES = [
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100',
];
const EAN_FIRST_DIGIT_PARITY = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
];

export function computeEan13CheckDigit(twelveDigits: string): string {
  const digits = String(twelveDigits || '').replace(/\D/g, '').padStart(12, '0').slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const n = Number(digits[i]);
    sum += i % 2 === 0 ? n : n * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return String(check);
}

export function deriveEan13FromSku(skuOrCode: string): string {
  const numericOnly = String(skuOrCode || '').replace(/\D/g, '');
  if (numericOnly.length === 13) {
    const expectedCheck = computeEan13CheckDigit(numericOnly.slice(0, 12));
    return `${numericOnly.slice(0, 12)}${expectedCheck}`;
  }
  if (numericOnly.length === 12) {
    return `${numericOnly}${computeEan13CheckDigit(numericOnly)}`;
  }

  let hash = 890103; // Indian GS1 prefix 890
  const raw = String(skuOrCode || 'SKU-001');
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) % 1000000000;
  }
  const body12 = `890${String(hash).padStart(9, '0').slice(0, 9)}`;
  return `${body12}${computeEan13CheckDigit(body12)}`;
}

export function encodeEan13Bars(rawInput: string): LinearBarcodeEncoding {
  const digitsOnly = String(rawInput || '').replace(/\D/g, '');
  const ean13 =
    digitsOnly.length === 12 || digitsOnly.length === 13
      ? `${digitsOnly.slice(0, 12)}${computeEan13CheckDigit(digitsOnly.slice(0, 12))}`
      : deriveEan13FromSku(rawInput);

  if (digitsOnly.length === 13 && digitsOnly[12] !== ean13[12]) {
    // Auto-corrected check digit
  }

  const firstDigit = Number(ean13[0]);
  const parityPattern = EAN_FIRST_DIGIT_PARITY[firstDigit] || EAN_FIRST_DIGIT_PARITY[0];

  let modules = '101'; // Left guard
  for (let i = 1; i <= 6; i += 1) {
    const d = Number(ean13[i]);
    modules += parityPattern[i - 1] === 'G' ? EAN_G_CODES[d] : EAN_L_CODES[d];
  }
  modules += '01010'; // Center guard
  for (let i = 7; i <= 12; i += 1) {
    const d = Number(ean13[i]);
    modules += EAN_R_CODES[d];
  }
  modules += '101'; // Right guard

  return {
    valid: true,
    symbology: 'ean13',
    normalizedValue: ean13,
    modules,
  };
}

// -----------------------------------------------------------------------------
// Shareable Branded Product Preview Token & URL Resolver
// -----------------------------------------------------------------------------
export interface PublicProductSharePayload {
  v: 1;
  productId: string;
  sku: string;
  ean13: string;
  title: string;
  subtitle: string;
  description: string;
  price: number;
  stock: number;
  category: string;
  businessName: string;
  brandAccentHex: string;
  logoDataUrl?: string;
  fgColorHex?: string;
  bgColorHex?: string;
  moduleStyle?: QrModuleStyle;
  eyeStyle?: QrEyeStyle;
  attributes?: Record<string, string>;
}

function encodeBase64UrlUtf8(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'utf-8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  }
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64UrlUtf8(token: string): string {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(padded, 'base64').toString('utf-8');
  }
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function buildPublicProductShareToken(payload: PublicProductSharePayload): string {
  // Strip oversized inline binary logo before URL serialization so links stay crisp
  const slimPayload: PublicProductSharePayload = {
    ...payload,
    logoDataUrl:
      payload.logoDataUrl && payload.logoDataUrl.length < 1800 ? payload.logoDataUrl : undefined,
  };
  return encodeBase64UrlUtf8(JSON.stringify(slimPayload));
}

export function decodePublicProductShareToken(
  token?: string | null
): PublicProductSharePayload | null {
  if (!token || typeof token !== 'string' || !token.trim()) return null;
  try {
    const raw = JSON.parse(decodeBase64UrlUtf8(token.trim())) as Partial<PublicProductSharePayload>;
    if (!raw || !raw.title) return null;
    return {
      v: 1,
      productId: String(raw.productId || 'prod-shared'),
      sku: String(raw.sku || 'SKU-SHARED'),
      ean13: String(raw.ean13 || deriveEan13FromSku(String(raw.sku || raw.productId || 'SKU'))),
      title: String(raw.title),
      subtitle: String(raw.subtitle || ''),
      description: String(raw.description || ''),
      price: Number(raw.price || 0),
      stock: Number(raw.stock ?? 10),
      category: String(raw.category || 'catalog'),
      businessName: String(raw.businessName || 'Succezo Business'),
      brandAccentHex: /^#[0-9a-fA-F]{6}$/.test(String(raw.brandAccentHex || ''))
        ? String(raw.brandAccentHex)
        : '#d97706',
      logoDataUrl: raw.logoDataUrl,
      fgColorHex: raw.fgColorHex,
      bgColorHex: raw.bgColorHex,
      moduleStyle: raw.moduleStyle,
      eyeStyle: raw.eyeStyle,
      attributes: raw.attributes,
    };
  } catch {
    return null;
  }
}

export function buildPublicProductShareUrl(params: {
  origin: string;
  product: ProductItem;
  businessName: string;
  brandAccentHex: string;
  customization?: Partial<BarcodeQrCustomizationConfig>;
}): string {
  const cleanOrigin = String(params.origin || 'https://app.succezo.internal').replace(/\/+$/, '');
  const payload: PublicProductSharePayload = {
    v: 1,
    productId: params.product.id,
    sku: params.product.sku,
    ean13: deriveEan13FromSku(params.product.sku),
    title: params.product.title,
    subtitle: params.product.subtitle,
    description: params.product.description,
    price: params.product.price,
    stock: params.product.stock,
    category: params.product.category,
    businessName: params.businessName,
    brandAccentHex: params.brandAccentHex,
    fgColorHex: params.customization?.fgColorHex,
    bgColorHex: params.customization?.bgColorHex,
    moduleStyle: params.customization?.moduleStyle,
    eyeStyle: params.customization?.eyeStyle,
    attributes: params.product.attributes,
  };
  const token = buildPublicProductShareToken(payload);
  return `${cleanOrigin}/?product=${encodeURIComponent(params.product.id)}&sku=${encodeURIComponent(
    params.product.sku
  )}&ptoken=${encodeURIComponent(token)}#storefront`;
}

// -----------------------------------------------------------------------------
// Live Scan Payload Resolver (USB HID, Mobile Camera, Code128, EAN-13, QR)
// -----------------------------------------------------------------------------
export interface ScannedProductMatch {
  matched: boolean;
  rawPayload: string;
  extractedKey: string;
  detectedSymbology: 'qr' | 'code128' | 'ean13';
  product?: ProductItem;
  variant?: ProductVariantItem;
  sharedProductPayload?: PublicProductSharePayload | null;
}

export function resolveScannedBarcodeOrQrPayload(params: {
  rawPayload: string;
  products: ProductItem[];
  variants?: ProductVariantItem[];
}): ScannedProductMatch {
  const raw = String(params.rawPayload || '').trim();
  const variants = params.variants || [];
  if (!raw) {
    return {
      matched: false,
      rawPayload: '',
      extractedKey: '',
      detectedSymbology: 'code128',
    };
  }

  let extractedKey = raw;
  let detectedSymbology: 'qr' | 'code128' | 'ean13' = /^\d{12,13}$/.test(raw) ? 'ean13' : 'code128';
  let sharedProductPayload: PublicProductSharePayload | null = null;

  // 1. JSON payload from QR code
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as { sku?: string; id?: string; ean13?: string };
      extractedKey = String(parsed.sku || parsed.ean13 || parsed.id || raw).trim();
      detectedSymbology = 'qr';
    } catch {
      // keep raw
    }
  } else if (/^SUC-QR:\/\//i.test(raw)) {
    // 2. Succezo internal QR URI: SUC-QR://v1/product/SKU/id
    const segments = raw.replace(/^SUC-QR:\/\//i, '').split('/');
    extractedKey = segments[2] || segments[segments.length - 1] || raw;
    detectedSymbology = 'qr';
  } else if (/^https?:\/\//i.test(raw) || raw.includes('sku=') || raw.includes('product=')) {
    // 3. Shareable Storefront / Brand Product QR URL
    detectedSymbology = 'qr';
    try {
      const urlObj = new URL(
        raw.startsWith('http') ? raw : `https://local.invalid/?${raw.replace(/^[?]+/, '')}`
      );
      const ptoken = urlObj.searchParams.get('ptoken');
      if (ptoken) {
        sharedProductPayload = decodePublicProductShareToken(ptoken);
      }
      extractedKey =
        urlObj.searchParams.get('sku') ||
        urlObj.searchParams.get('product') ||
        sharedProductPayload?.sku ||
        raw;
    } catch {
      // keep raw
    }
  }

  const keyLower = extractedKey.toLowerCase();

  // Match variants by SKU or derived EAN-13
  const matchedVariant = variants.find(
    (v) =>
      v.sku.toLowerCase() === keyLower ||
      v.id.toLowerCase() === keyLower ||
      deriveEan13FromSku(v.sku) === extractedKey
  );

  // Match products by SKU, ID, or derived EAN-13
  const matchedProduct =
    params.products.find(
      (p) =>
        p.sku.toLowerCase() === keyLower ||
        p.id.toLowerCase() === keyLower ||
        deriveEan13FromSku(p.sku) === extractedKey
    ) ||
    (matchedVariant
      ? params.products.find((p) => p.id === matchedVariant.productId)
      : undefined);

  return {
    matched: Boolean(matchedProduct || matchedVariant || sharedProductPayload),
    rawPayload: raw,
    extractedKey,
    detectedSymbology,
    product: matchedProduct,
    variant: matchedVariant,
    sharedProductPayload,
  };
}

// -----------------------------------------------------------------------------
// USB / Bluetooth HID Keyboard-Wedge Scanner Timing Buffer
// -----------------------------------------------------------------------------
export interface HidScannerBufferState {
  buffer: string;
  lastKeyTimeMs: number;
}

export function createHidScannerBufferState(): HidScannerBufferState {
  return { buffer: '', lastKeyTimeMs: 0 };
}

export function processHidKeystrokeBuffer(
  state: HidScannerBufferState,
  key: string,
  timestampMs: number,
  maxInterKeyGapMs: number = 65
): { nextState: HidScannerBufferState; completedScan: string | null } {
  const withinBurstyGap =
    state.lastKeyTimeMs === 0 || timestampMs - state.lastKeyTimeMs <= maxInterKeyGapMs;
  const activeBuffer = withinBurstyGap ? state.buffer : '';

  if (key === 'Enter' || key === 'Tab') {
    const trimmed = activeBuffer.trim();
    return {
      nextState: { buffer: '', lastKeyTimeMs: 0 },
      completedScan: trimmed.length >= 4 ? trimmed : null,
    };
  }

  if (key.length === 1) {
    return {
      nextState: {
        buffer: `${activeBuffer}${key}`,
        lastKeyTimeMs: timestampMs,
      },
      completedScan: null,
    };
  }

  return { nextState: state, completedScan: null };
}

// -----------------------------------------------------------------------------
// Quick Adjust Inventory & Bin Location Domain Helpers
// -----------------------------------------------------------------------------
export type QuickAdjustActionType = 'stock_adjust' | 'log_damage' | 'change_bin';

export interface QuickAdjustStockComputation {
  valid: boolean;
  delta: number;
  previousStock: number;
  nextStock: number;
  movementType: string;
  normalizedBinCode?: string;
  error?: string;
}

export function resolveVariantBinCode(
  variant: Pick<ProductVariantItem, 'id' | 'sku' | 'binLocation' | 'binByLocation'> | undefined,
  locationId: string
): string {
  if (!variant) return 'BIN-UNASSIGNED';
  const locBin = variant.binByLocation?.[locationId];
  if (locBin && locBin.trim()) return locBin.trim().toUpperCase();
  if (variant.binLocation && variant.binLocation.trim()) {
    return variant.binLocation.trim().toUpperCase();
  }
  return 'BIN-A1-01';
}

export function applyQuickAdjustBinReassignment(
  variants: ProductVariantItem[],
  variantId: string,
  locationId: string,
  newBinCode: string
): ProductVariantItem[] {
  const normalizedBin = String(newBinCode || '').trim().toUpperCase();
  if (!normalizedBin) return variants;
  return variants.map((v) => {
    if (v.id !== variantId) return v;
    return {
      ...v,
      binLocation: normalizedBin,
      binByLocation: {
        ...(v.binByLocation || {}),
        [locationId]: normalizedBin,
      },
    };
  });
}

export function validateAndComputeQuickAdjustDelta(params: {
  currentStock: number;
  actionType: QuickAdjustActionType;
  stockDelta?: number;
  damageQty?: number;
  newBinCode?: string;
}): QuickAdjustStockComputation {
  const previousStock = Math.max(0, Math.round(Number(params.currentStock) || 0));

  if (params.actionType === 'stock_adjust') {
    const rawDelta = Math.round(Number(params.stockDelta) || 0);
    if (!Number.isFinite(rawDelta) || rawDelta === 0) {
      return {
        valid: false,
        delta: 0,
        previousStock,
        nextStock: previousStock,
        movementType: 'manual_in',
        error: 'Enter a non-zero stock delta (+ or -) to adjust inventory.',
      };
    }
    const nextStock = Math.max(0, previousStock + rawDelta);
    const effectiveDelta = nextStock - previousStock;
    return {
      valid: true,
      delta: effectiveDelta,
      previousStock,
      nextStock,
      movementType: rawDelta >= 0 ? 'manual_in' : 'manual_out',
    };
  }

  if (params.actionType === 'log_damage') {
    const qty = Math.round(Number(params.damageQty) || 0);
    if (!Number.isFinite(qty) || qty < 1) {
      return {
        valid: false,
        delta: 0,
        previousStock,
        nextStock: previousStock,
        movementType: 'damage_writeoff',
        error: 'Damaged unit count must be at least 1.',
      };
    }
    const nextStock = Math.max(0, previousStock - qty);
    const effectiveDelta = nextStock - previousStock;
    return {
      valid: true,
      delta: effectiveDelta,
      previousStock,
      nextStock,
      movementType: 'damage_writeoff',
    };
  }

  const cleanBin = String(params.newBinCode || '').trim().toUpperCase();
  if (!cleanBin || cleanBin.length < 2) {
    return {
      valid: false,
      delta: 0,
      previousStock,
      nextStock: previousStock,
      movementType: 'bin_relocation',
      error: 'Enter a valid warehouse bin code (e.g., VAULT-A1-04).',
    };
  }
  return {
    valid: true,
    delta: 0,
    previousStock,
    nextStock: previousStock,
    movementType: 'bin_relocation',
    normalizedBinCode: cleanBin,
  };
}

function getVariantBinStorageKey(tenantId: string): string {
  return `succezo_variant_bins_v1_${tenantId || 'default-workspace'}`;
}

export function loadVariantBinMap(
  tenantId: string
): Record<string, { binLocation?: string; binByLocation?: Record<string, string> }> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(getVariantBinStorageKey(tenantId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveVariantBinMap(tenantId: string, variants: ProductVariantItem[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const map: Record<string, { binLocation?: string; binByLocation?: Record<string, string> }> = {};
    for (const v of variants) {
      map[v.id] = {
        binLocation: v.binLocation,
        binByLocation: v.binByLocation,
      };
    }
    localStorage.setItem(getVariantBinStorageKey(tenantId), JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

