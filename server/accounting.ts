import type { JournalLine, OrderItem } from '../src/types';

export interface JournalValidationResult {
  valid: boolean;
  totalDebit: number;
  totalCredit: number;
  error?: string;
}

/**
 * Validates strict double-entry accounting invariants:
 * - At least 2 lines
 * - Each line has non-negative finite debit/credit, not both positive on the same line, at least one > 0
 * - Total Debits === Total Credits (rounded to 2 decimals / paise)
 */
export function validateDoubleEntryLines(lines: JournalLine[]): JournalValidationResult {
  if (!Array.isArray(lines) || lines.length < 2) {
    return {
      valid: false,
      totalDebit: 0,
      totalCredit: 0,
      error: 'A double-entry journal requires at least 2 balanced lines.',
    };
  }

  let debitPaise = 0;
  let creditPaise = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.accountId || !line.accountName) {
      return {
        valid: false,
        totalDebit: 0,
        totalCredit: 0,
        error: `Line ${i + 1} is missing an account reference.`,
      };
    }
    const d = Number(line.debit || 0);
    const c = Number(line.credit || 0);
    if (!Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0) {
      return {
        valid: false,
        totalDebit: 0,
        totalCredit: 0,
        error: `Line ${i + 1} contains negative or non-finite values.`,
      };
    }
    if (d > 0 && c > 0) {
      return {
        valid: false,
        totalDebit: 0,
        totalCredit: 0,
        error: `Line ${i + 1} cannot have both debit and credit populated.`,
      };
    }
    if (d === 0 && c === 0) {
      return {
        valid: false,
        totalDebit: 0,
        totalCredit: 0,
        error: `Line ${i + 1} must have a positive debit or credit amount.`,
      };
    }

    debitPaise += Math.round(d * 100);
    creditPaise += Math.round(c * 100);
  }

  const totalDebit = Number((debitPaise / 100).toFixed(2));
  const totalCredit = Number((creditPaise / 100).toFixed(2));

  if (debitPaise <= 0) {
    return {
      valid: false,
      totalDebit,
      totalCredit,
      error: 'Journal total must be strictly greater than zero.',
    };
  }

  if (debitPaise !== creditPaise) {
    return {
      valid: false,
      totalDebit,
      totalCredit,
      error: `Unbalanced entry: Debits (${totalDebit.toFixed(2)}) != Credits (${totalCredit.toFixed(2)}).`,
    };
  }

  return {
    valid: true,
    totalDebit,
    totalCredit,
  };
}

export function recomputeOrderTotalFromItems(items: OrderItem['items']): number {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Order must contain at least one line item.');
  }
  let total = 0;
  for (const item of items) {
    const qty = Number(item.quantity);
    const price = Number(item.price);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 1000) {
      throw new Error(`Invalid quantity for item ${item.title || item.productId}.`);
    }
    if (!Number.isFinite(price) || price < 0) {
      throw new Error(`Invalid unit price for item ${item.title || item.productId}.`);
    }
    total += price * qty;
  }
  return Math.round(total * 100) / 100;
}

export interface CatalogPriceEntry {
  id: string;
  sku: string;
  title: string;
  unitPriceINR: number;
  gstRatePercent: number;
}

export function recomputeAuthoritativeCatalogCheckout(
  requestedItems: Array<{ productId: string; quantity: number }>,
  lookupCatalog: (productId: string) => CatalogPriceEntry | null
): {
  subtotalINR: number;
  gstINR: number;
  totalINR: number;
  verifiedItems: Array<{
    productId: string;
    sku: string;
    title: string;
    quantity: number;
    unitPriceINR: number;
    gstRatePercent: number;
    lineSubtotalINR: number;
  }>;
} {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw new Error('Checkout requires at least one line item.');
  }

  let subtotalPaise = 0;
  let gstPaise = 0;
  const verifiedItems: Array<{
    productId: string;
    sku: string;
    title: string;
    quantity: number;
    unitPriceINR: number;
    gstRatePercent: number;
    lineSubtotalINR: number;
  }> = [];

  for (const reqItem of requestedItems) {
    const qty = Number(reqItem?.quantity);
    if (!reqItem?.productId || !Number.isInteger(qty) || qty <= 0 || qty > 100) {
      throw new Error(`Invalid item quantity for ${reqItem?.productId || 'unknown SKU'}.`);
    }
    const catalog = lookupCatalog(reqItem.productId);
    if (!catalog) {
      throw new Error(`Unknown or inactive catalogue product: ${reqItem.productId}`);
    }
    const linePaise = Math.round(catalog.unitPriceINR * 100) * qty;
    const lineGstPaise = Math.round((linePaise * catalog.gstRatePercent) / 100);
    subtotalPaise += linePaise;
    gstPaise += lineGstPaise;
    verifiedItems.push({
      productId: catalog.id,
      sku: catalog.sku,
      title: catalog.title,
      quantity: qty,
      unitPriceINR: catalog.unitPriceINR,
      gstRatePercent: catalog.gstRatePercent,
      lineSubtotalINR: Number((linePaise / 100).toFixed(2)),
    });
  }

  return {
    subtotalINR: Number((subtotalPaise / 100).toFixed(2)),
    gstINR: Number((gstPaise / 100).toFixed(2)),
    totalINR: Number(((subtotalPaise + gstPaise) / 100).toFixed(2)),
    verifiedItems,
  };
}

/**
 * Recomputes cart totals cleanly for mixed carts (catalog SKUs + custom items):
 * Any line item matching the server catalog ALWAYS enforces authoritative server
 * unitPriceINR and gstRatePercent, ignoring client-supplied prices.
 */
export function recomputeMixedCartCheckout(
  requestedItems: Array<{
    productId?: string;
    sku?: string;
    title?: string;
    quantity: number;
    price?: number;
    unitPriceINR?: number;
    gstRatePercent?: number;
  }>,
  lookupCatalog: (productIdOrSku: string) => CatalogPriceEntry | null
): {
  subtotalINR: number;
  gstINR: number;
  totalINR: number;
  authoritativeCatalogItemCount: number;
  allCatalogVerified: boolean;
  verifiedItems: Array<{
    productId: string;
    sku: string;
    title: string;
    quantity: number;
    unitPriceINR: number;
    gstRatePercent: number;
    lineSubtotalINR: number;
    catalogVerified: boolean;
  }>;
} {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw new Error('Checkout requires at least one line item.');
  }
  if (requestedItems.length > 100) {
    throw new Error('Checkout cart cannot exceed 100 distinct line items per order.');
  }

  let subtotalPaise = 0;
  let gstPaise = 0;
  let authoritativeCatalogItemCount = 0;

  const verifiedItems: Array<{
    productId: string;
    sku: string;
    title: string;
    quantity: number;
    unitPriceINR: number;
    gstRatePercent: number;
    lineSubtotalINR: number;
    catalogVerified: boolean;
  }> = [];

  for (const reqItem of requestedItems) {
    const qty = Number(reqItem?.quantity);
    const lookupKey = String(reqItem?.productId || reqItem?.sku || '').trim();
    if (!Number.isInteger(qty) || qty <= 0 || qty > 1000) {
      throw new Error(`Invalid quantity for item ${reqItem?.title || lookupKey || 'unknown'}.`);
    }

    const catalog = lookupKey ? lookupCatalog(lookupKey) : null;
    if (catalog) {
      authoritativeCatalogItemCount += 1;
      const linePaise = Math.round(catalog.unitPriceINR * 100) * qty;
      const lineGstPaise = Math.round((linePaise * catalog.gstRatePercent) / 100);
      subtotalPaise += linePaise;
      gstPaise += lineGstPaise;
      verifiedItems.push({
        productId: catalog.id,
        sku: catalog.sku,
        title: catalog.title,
        quantity: qty,
        unitPriceINR: catalog.unitPriceINR,
        gstRatePercent: catalog.gstRatePercent,
        lineSubtotalINR: Number((linePaise / 100).toFixed(2)),
        catalogVerified: true,
      });
    } else {
      const customPrice = Number(reqItem?.price ?? reqItem?.unitPriceINR);
      if (!Number.isFinite(customPrice) || customPrice < 0) {
        throw new Error(`Invalid unit price for item ${reqItem?.title || lookupKey || 'custom item'}.`);
      }
      const rawGstRate = reqItem?.gstRatePercent !== undefined ? Number(reqItem.gstRatePercent) : 18;
      if (!Number.isFinite(rawGstRate) || rawGstRate < 0 || rawGstRate > 28) {
        throw new Error(`Invalid GST rate for item ${reqItem?.title || lookupKey || 'custom item'}.`);
      }
      const gstRate = Number(rawGstRate.toFixed(2));
      const linePaise = Math.round(customPrice * 100) * qty;
      const lineGstPaise = Math.round((linePaise * gstRate) / 100);
      subtotalPaise += linePaise;
      gstPaise += lineGstPaise;
      verifiedItems.push({
        productId: lookupKey || `custom-${verifiedItems.length + 1}`,
        sku: String(reqItem?.sku || lookupKey || 'CUSTOM').slice(0, 60),
        title: String(reqItem?.title || lookupKey || 'Custom Service Item').slice(0, 150),
        quantity: qty,
        unitPriceINR: Number(customPrice.toFixed(2)),
        gstRatePercent: gstRate,
        lineSubtotalINR: Number((linePaise / 100).toFixed(2)),
        catalogVerified: false,
      });
    }
  }

  return {
    subtotalINR: Number((subtotalPaise / 100).toFixed(2)),
    gstINR: Number((gstPaise / 100).toFixed(2)),
    totalINR: Number(((subtotalPaise + gstPaise) / 100).toFixed(2)),
    authoritativeCatalogItemCount,
    allCatalogVerified: authoritativeCatalogItemCount === verifiedItems.length,
    verifiedItems,
  };
}

