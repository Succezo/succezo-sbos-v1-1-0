import {
  AssetOperationalStatus,
  AssetQrItemKind,
  AssetQrTagRecord,
  ProductItem,
  QrMovementAction,
  QrScanMovementLog,
} from '../types';

export interface EncodedQrPayloadParams {
  kind: AssetQrItemKind;
  id: string;
  skuOrCode: string;
  tenantId: string;
}

export interface ParsedQrPayload {
  valid: boolean;
  kind?: AssetQrItemKind;
  id?: string;
  skuOrCode?: string;
  tenantId?: string;
  matchedBy?: 'suc_uri' | 'json' | 'direct_code';
  error?: string;
}

export const ASSET_OPERATIONAL_STATUSES: AssetOperationalStatus[] = [
  'In Stock',
  'Deployed',
  'In Transit',
  'Maintenance',
  'Damaged',
];

export const QR_MOVEMENT_ACTIONS: Array<{
  id: QrMovementAction;
  label: string;
  description: string;
}> = [
  { id: 'stock_in', label: 'Stock In (+)', description: 'Receive units into warehouse or branch bin' },
  { id: 'stock_out', label: 'Dispatch / Stock Out (-)', description: 'Issue units to customer, site, or vehicle' },
  { id: 'audit_count', label: 'Physical Audit Count (=)', description: 'Set verified physical count on floor' },
  { id: 'transfer', label: 'Location Transfer', description: 'Move asset/lot to a new branch or custodian' },
  { id: 'status_update', label: 'Asset Status Update', description: 'Update deployment, maintenance, or damage state' },
];

export function encodeAssetQrPayload(params: EncodedQrPayloadParams): string {
  const kind: AssetQrItemKind = params.kind === 'asset' ? 'asset' : 'product';
  const sku = encodeURIComponent(String(params.skuOrCode || '').trim());
  const id = encodeURIComponent(String(params.id || '').trim());
  const tenant = encodeURIComponent(String(params.tenantId || 'default-workspace').trim());
  return `SUC-QR://v1/${kind}/${sku}?id=${id}&t=${tenant}`;
}

export function parseAssetQrPayload(rawInput: string): ParsedQrPayload {
  const raw = String(rawInput || '').trim();
  if (!raw) {
    return { valid: false, error: 'QR payload is empty.' };
  }

  if (raw.startsWith('SUC-QR://')) {
    const match = raw.match(/^SUC-QR:\/\/v1\/(product|asset)\/([^?]+)(?:\?(.*))?$/i);
    if (!match) {
      return { valid: false, error: 'Malformed SUC-QR structured payload.' };
    }
    const kind = match[1].toLowerCase() === 'asset' ? 'asset' : 'product';
    let skuOrCode = '';
    try {
      skuOrCode = decodeURIComponent(match[2]).trim();
    } catch {
      skuOrCode = match[2].trim();
    }
    if (!skuOrCode) {
      return { valid: false, error: 'Missing SKU or asset code in QR URI.' };
    }
    const query = new URLSearchParams(match[3] || '');
    const id = query.get('id')?.trim() || undefined;
    const tenantId = query.get('t')?.trim() || undefined;
    return {
      valid: true,
      kind,
      id,
      skuOrCode,
      tenantId,
      matchedBy: 'suc_uri',
    };
  }

  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const skuOrCode = String(parsed.skuOrCode || parsed.sku || parsed.code || '').trim();
      if (!skuOrCode) {
        return { valid: false, error: 'JSON QR payload is missing skuOrCode.' };
      }
      const kind: AssetQrItemKind = parsed.kind === 'asset' ? 'asset' : 'product';
      return {
        valid: true,
        kind,
        id: typeof parsed.id === 'string' ? parsed.id.trim() : undefined,
        skuOrCode,
        tenantId: typeof parsed.tenantId === 'string' ? parsed.tenantId.trim() : undefined,
        matchedBy: 'json',
      };
    } catch {
      return { valid: false, error: 'Invalid JSON QR payload.' };
    }
  }

  if (/^https?:\/\/\S*$/i.test(raw)) {
    try {
      const url = new URL(raw);
      const sku = url.searchParams.get('sku') || url.searchParams.get('code') || url.searchParams.get('product');
      if (sku && sku.trim()) {
        return {
          valid: true,
          skuOrCode: sku.trim(),
          id: url.searchParams.get('id')?.trim() || undefined,
          matchedBy: 'direct_code',
        };
      }
      return { valid: false, error: 'URL QR does not specify a product or asset code.' };
    } catch {
      return { valid: false, error: 'Invalid URL QR payload.' };
    }
  }

  if (/^[A-Za-z0-9._:/-]{2,64}$/.test(raw)) {
    return {
      valid: true,
      skuOrCode: raw,
      matchedBy: 'direct_code',
    };
  }

  return { valid: false, error: 'Unrecognized QR payload format.' };
}

export function resolveTagFromQrPayload(
  tags: AssetQrTagRecord[],
  rawPayload: string
): { tag?: AssetQrTagRecord; parsed: ParsedQrPayload } {
  const parsed = parseAssetQrPayload(rawPayload);
  if (!parsed.valid) {
    return { parsed };
  }
  const needleCode = String(parsed.skuOrCode || '').toLowerCase();
  const needleId = String(parsed.id || '').toLowerCase();

  const tag = tags.find(
    (t) =>
      (needleId && (t.id.toLowerCase() === needleId || (t.productId && t.productId.toLowerCase() === needleId))) ||
      t.skuOrCode.toLowerCase() === needleCode ||
      t.qrPayload.trim() === rawPayload.trim()
  );
  return { tag, parsed };
}

export interface StockProductLike {
  id: string;
  sku: string;
  stock: number;
}

export interface ComputeQrMovementParams<TProd extends StockProductLike = ProductItem> {
  tag: AssetQrTagRecord;
  action: QrMovementAction;
  quantityInput?: number;
  nextStatus?: AssetOperationalStatus;
  location?: string;
  custodian?: string;
  actorName: string;
  sourceMethod: 'camera_qr' | 'image_qr' | 'manual_payload';
  notes?: string;
  products: TProd[];
}

export type ComputeQrMovementOutput<TProd extends StockProductLike = ProductItem> =
  | {
      ok: true;
      updatedTag: AssetQrTagRecord;
      movementLog: QrScanMovementLog;
      stockDelta: number;
      updatedProducts: TProd[];
    }
  | {
      ok: false;
      error: string;
    };

export function computeQrMovementResult<TProd extends StockProductLike = ProductItem>(
  params: ComputeQrMovementParams<TProd>
): ComputeQrMovementOutput<TProd> {
  const { tag, action, products } = params;
  const now = new Date().toISOString();
  const qtyVal = Math.max(0, Math.floor(Number(params.quantityInput ?? 0)));
  const prevQty = Math.max(0, Math.floor(Number(tag.quantityOnHand ?? 0)));

  let newQty = prevQty;
  let delta = 0;

  if (action === 'stock_in') {
    if (qtyVal <= 0) {
      return { ok: false, error: 'Stock In quantity must be at least 1.' };
    }
    delta = qtyVal;
    newQty = prevQty + qtyVal;
  } else if (action === 'stock_out') {
    if (qtyVal <= 0) {
      return { ok: false, error: 'Stock Out quantity must be at least 1.' };
    }
    if (qtyVal > prevQty) {
      return {
        ok: false,
        error: `Insufficient quantity on hand for ${tag.title} (${prevQty} available, requested ${qtyVal}).`,
      };
    }
    delta = -qtyVal;
    newQty = prevQty - qtyVal;
  } else if (action === 'audit_count') {
    if (!Number.isFinite(Number(params.quantityInput)) || Number(params.quantityInput) < 0) {
      return { ok: false, error: 'Audit count must be a non-negative integer.' };
    }
    newQty = Math.floor(Number(params.quantityInput));
    delta = newQty - prevQty;
  } else {
    delta = 0;
    newQty = prevQty;
  }

  const nextStatus: AssetOperationalStatus =
    params.nextStatus ||
    (action === 'stock_in' && tag.status === 'Damaged'
      ? 'In Stock'
      : tag.status);

  const nextLocation = String(params.location || tag.location || 'Main Warehouse').trim();
  const nextCustodian = String(params.custodian || tag.custodian || params.actorName).trim();

  const updatedTag: AssetQrTagRecord = {
    ...tag,
    quantityOnHand: newQty,
    status: nextStatus,
    location: nextLocation,
    custodian: nextCustodian,
    lastScannedAt: now,
    lastScannedBy: params.actorName,
    updatedAt: now,
  };

  const movementLog: QrScanMovementLog = {
    id: `qrmov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    tenantId: tag.tenantId,
    tagId: tag.id,
    skuOrCode: tag.skuOrCode,
    title: tag.title,
    kind: tag.kind,
    action,
    quantityDelta: delta,
    previousQuantity: prevQty,
    newQuantity: newQty,
    previousStatus: tag.status,
    newStatus: nextStatus,
    location: nextLocation,
    scannedBy: params.actorName,
    notes: String(params.notes || '').trim(),
    sourceMethod: params.sourceMethod,
    scannedAt: now,
  };

  const updatedProducts = products.map((p) => {
    const matchesProduct =
      (tag.productId && p.id === tag.productId) ||
      p.sku.toLowerCase() === tag.skuOrCode.toLowerCase();
    if (!matchesProduct || delta === 0) return p;
    return {
      ...p,
      stock: Math.max(0, p.stock + delta),
    };
  });

  return {
    ok: true,
    updatedTag,
    movementLog,
    stockDelta: delta,
    updatedProducts,
  };
}
