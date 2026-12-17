import crypto from 'crypto';
import { persistence } from './persistence';
import { validateDoubleEntryLines } from './accounting';
import {
  clampFiniteNumber,
  isValidEmail,
  isValidIndianGst,
  sanitizeTrimmedString,
} from '../src/utils/fieldValidation';
import type { JournalLine } from '../src/types';

export interface PosSaleLineInput {
  productId: string;
  title?: string;
  quantity: number;
  unitPriceINR?: number;
  gstRatePercent?: number;
}

export function buildBalancedInvoiceJournalLines(params: {
  invoiceNumber: string;
  subtotalINR: number;
  gstAmountINR: number;
  totalINR: number;
  isPaidImmediate: boolean;
  paymentMethod: string;
}): JournalLine[] {
  const debitAccount = params.isPaidImmediate
    ? {
        accountId: params.paymentMethod === 'cash' ? 'acc-1000' : 'acc-1010',
        accountCode: params.paymentMethod === 'cash' ? '1000' : '1010',
        accountName: params.paymentMethod === 'cash' ? 'Cash-in-Hand Drawer' : 'Business Current Bank & UPI',
      }
    : {
        accountId: 'acc-1100',
        accountCode: '1100',
        accountName: 'Accounts Receivable (Debtors)',
      };

  const lines: JournalLine[] = [
    {
      id: `jl-dr-${Date.now().toString(36)}`,
      accountId: debitAccount.accountId,
      accountCode: debitAccount.accountCode,
      accountName: debitAccount.accountName,
      accountType: 'asset',
      debit: Number(params.totalINR.toFixed(2)),
      credit: 0,
      memo: `Invoice ${params.invoiceNumber} settlement`,
    },
    {
      id: `jl-rev-${Date.now().toString(36)}`,
      accountId: 'acc-4000',
      accountCode: '4000',
      accountName: 'Operating Sales & Service Revenue',
      accountType: 'income',
      debit: 0,
      credit: Number(params.subtotalINR.toFixed(2)),
      memo: `Revenue recognition ${params.invoiceNumber}`,
    },
  ];

  if (params.gstAmountINR > 0) {
    lines.push({
      id: `jl-gst-${Date.now().toString(36)}`,
      accountId: 'acc-2200',
      accountCode: '2200',
      accountName: 'GST Output Tax Payable',
      accountType: 'liability',
      debit: 0,
      credit: Number(params.gstAmountINR.toFixed(2)),
      memo: `GST Output on ${params.invoiceNumber}`,
    });
  }

  const check = validateDoubleEntryLines(lines);
  if (!check.valid) {
    throw new Error(check.error || 'Invoice journal failed balance check.');
  }
  return lines;
}

export function buildPaymentAllocationJournalLines(params: {
  invoiceNumber: string;
  amountINR: number;
  method: string;
}): JournalLine[] {
  const isCash = params.method.toLowerCase().includes('cash');
  const lines: JournalLine[] = [
    {
      id: `jl-pay-dr-${Date.now().toString(36)}`,
      accountId: isCash ? 'acc-1000' : 'acc-1010',
      accountCode: isCash ? '1000' : '1010',
      accountName: isCash ? 'Cash-in-Hand' : 'Business Current Bank Account',
      accountType: 'asset',
      debit: Number(params.amountINR.toFixed(2)),
      credit: 0,
      memo: `Payment received (${params.method}) for ${params.invoiceNumber}`,
    },
    {
      id: `jl-pay-cr-${Date.now().toString(36)}`,
      accountId: 'acc-1100',
      accountCode: '1100',
      accountName: 'Accounts Receivable (Debtors)',
      accountType: 'asset',
      debit: 0,
      credit: Number(params.amountINR.toFixed(2)),
      memo: `AR clearance for ${params.invoiceNumber}`,
    },
  ];
  const check = validateDoubleEntryLines(lines);
  if (!check.valid) {
    throw new Error(check.error || 'Payment allocation journal unbalanced.');
  }
  return lines;
}

export function executePosSaleSettlement(params: {
  tenantId: string;
  actorUid: string;
  shiftId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  paymentMethod: 'cash' | 'upi' | 'card' | 'wire' | 'split';
  interState?: boolean;
  discountPercent?: number;
  notes?: string;
  items: PosSaleLineInput[];
}) {
  return persistence.transaction(() => {
    if (!Array.isArray(params.items) || params.items.length === 0) {
      throw new Error('At least one line item is required for POS checkout.');
    }
    if (params.items.length > 100) {
      throw new Error('POS checkout cannot exceed 100 line items.');
    }
  
    const customerName = sanitizeTrimmedString(params.customerName, 120) || 'Walk-in Patron';
    const customerEmail = sanitizeTrimmedString(params.customerEmail, 150);
    if (customerEmail && !isValidEmail(customerEmail)) {
      throw new Error('Invalid customer email format.');
    }
    const customerPhone = sanitizeTrimmedString(params.customerPhone, 32);
  
    if (
      params.discountPercent !== undefined &&
      (!Number.isFinite(Number(params.discountPercent)) ||
        Number(params.discountPercent) < 0 ||
        Number(params.discountPercent) > 50)
    ) {
      throw new Error('POS discount percent must be a finite number between 0 and 50.');
    }
    const discountPct = clampFiniteNumber(params.discountPercent ?? 0, 0, 50, 0);
  
    let subtotalPaise = 0;
    let gstPaise = 0;
    const processedItems: Array<{
      productId: string;
      sku: string;
      title: string;
      quantity: number;
      unitPriceINR: number;
      gstRatePercent: number;
      lineSubtotalINR: number;
    }> = [];
  
    for (const rawItem of params.items) {
      const qty = Number(rawItem.quantity);
      if (!rawItem.productId || !Number.isInteger(qty) || qty <= 0 || qty > 10000) {
        throw new Error(`Invalid integer quantity for item ${rawItem.productId || 'unknown'}.`);
      }
  
      const catalog = persistence.resolveCatalogItem(rawItem.productId, params.tenantId);
      const unitPrice = catalog ? catalog.unitPriceINR : Number(rawItem.unitPriceINR ?? 0);
      const rawGstRate = catalog ? catalog.gstRatePercent : Number(rawItem.gstRatePercent ?? 18);
      if (!Number.isFinite(rawGstRate) || rawGstRate < 0 || rawGstRate > 28) {
        throw new Error(`Invalid GST rate for item ${rawItem.productId}. Must be 0-28%.`);
      }
      const gstRate = clampFiniteNumber(rawGstRate, 0, 28, 18);
      const title = catalog
        ? catalog.title
        : sanitizeTrimmedString(rawItem.title, 150, String(rawItem.productId).slice(0, 60));
      const sku = catalog ? catalog.sku : sanitizeTrimmedString(rawItem.productId, 60);
  
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new Error(`Invalid price for ${title}.`);
      }
  
      const rawLinePaise = Math.round(unitPrice * 100) * qty;
      const netLinePaise = Math.round(rawLinePaise * (1 - discountPct / 100));
      const lineGstPaise = Math.round((netLinePaise * gstRate) / 100);
      subtotalPaise += netLinePaise;
      gstPaise += lineGstPaise;
  
      processedItems.push({
        productId: catalog ? catalog.id : rawItem.productId,
        sku,
        title,
        quantity: qty,
        unitPriceINR: Number((unitPrice * (1 - discountPct / 100)).toFixed(2)),
        gstRatePercent: gstRate,
        lineSubtotalINR: Number((netLinePaise / 100).toFixed(2)),
      });
    }
  
    const posOrderNumber = `POS-${Date.now().toString().slice(-6)}`;
    const stockMovements: any[] = [];
  
    // Deduct stock atomically for catalog-tracked items
    for (const line of processedItems) {
      const cat = persistence.resolveCatalogItem(line.productId, params.tenantId);
      if (cat) {
        const stockRes = persistence.adjustCatalogStock({
          tenantId: params.tenantId,
          itemIdOrSku: cat.id,
          deltaQuantity: -line.quantity,
          movementType: 'pos_sale',
          sourceRefId: posOrderNumber,
          actorUid: params.actorUid,
          notes: `POS sale to ${params.customerName}`,
        });
        if (!stockRes.ok) {
          throw new Error(stockRes.error || `Stock reservation failed for ${line.title}`);
        }
        if (stockRes.movement) stockMovements.push(stockRes.movement);
      }
    }
  
    const subtotalINR = Number((subtotalPaise / 100).toFixed(2));
    const gstAmountINR = Number((gstPaise / 100).toFixed(2));
    const totalINR = Number(((subtotalPaise + gstPaise) / 100).toFixed(2));
  
    const invoiceNumber = `INV-POS-${Date.now().toString().slice(-6)}`;
    const journalLines = buildBalancedInvoiceJournalLines({
      invoiceNumber,
      subtotalINR,
      gstAmountINR,
      totalINR,
      isPaidImmediate: true,
      paymentMethod: params.paymentMethod,
    });
  
    const journalEntry = persistence.upsertInTenant('journals', {
      id: `je-pos-${Date.now().toString(36)}`,
      tenantId: params.tenantId,
      entryNumber: `JE-${Date.now().toString().slice(-6)}`,
      entryDate: new Date().toISOString().split('T')[0],
      description: `POS Sale ${posOrderNumber} — ${params.customerName}`,
      referenceType: 'invoice',
      referenceId: invoiceNumber,
      referenceNumber: invoiceNumber,
      status: 'posted',
      lines: journalLines,
      totalDebit: totalINR,
      totalCredit: totalINR,
      gstAmountINR,
      createdBy: params.actorUid,
    });
  
    const invoice = persistence.upsertInTenant('invoices', {
      id: `inv-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: params.tenantId,
      invoiceNumber,
      sourceOrderNumber: posOrderNumber,
      clientName: customerName,
      clientPhone: customerPhone,
      clientEmail: customerEmail,
      issueDate: new Date().toISOString().split('T')[0],
      dueDate: new Date().toISOString().split('T')[0],
      interState: Boolean(params.interState),
      cgstINR: params.interState ? 0 : Number((gstAmountINR / 2).toFixed(2)),
      sgstINR: params.interState ? 0 : Number((gstAmountINR / 2).toFixed(2)),
      igstINR: params.interState ? gstAmountINR : 0,
      subtotalINR,
      gstAmountINR,
      totalINR,
      paidAmountINR: totalINR,
      balanceDueINR: 0,
      status: 'paid',
      paymentMethod: params.paymentMethod,
      items: processedItems,
      journalEntryId: journalEntry.id,
      notes: params.notes || '',
    });
  
    // Update active shift totals if shiftId supplied
    if (params.shiftId) {
      const shift = persistence.getInTenant('posShifts', params.tenantId, params.shiftId);
      if (shift && shift.status === 'open') {
        const cashDelta = params.paymentMethod === 'cash' ? totalINR : 0;
        const digitalDelta = params.paymentMethod !== 'cash' ? totalINR : 0;
        persistence.upsertInTenant('posShifts', {
          ...shift,
          salesCount: Number(shift.salesCount || 0) + 1,
          totalSalesINR: Number((Number(shift.totalSalesINR || 0) + totalINR).toFixed(2)),
          cashSalesINR: Number((Number(shift.cashSalesINR || 0) + cashDelta).toFixed(2)),
          digitalSalesINR: Number((Number(shift.digitalSalesINR || 0) + digitalDelta).toFixed(2)),
        });
      }
    }
  
    return {
      posOrderNumber,
      invoice,
      journalEntry,
      stockMovements,
      subtotalINR,
      gstAmountINR,
      totalINR,
    };
  });
}

export function issuePersistentInvoice(params: {
  tenantId: string;
  actorUid: string;
  invoiceNumber?: string;
  clientName: string;
  clientEmail?: string;
  clientGstin?: string;
  clientStateCode?: string;
  sellerStateCode?: string;
  issueDate?: string;
  dueDate?: string;
  notes?: string;
  items: Array<{
    description: string;
    hsnSac?: string;
    quantity: number;
    unitPriceINR: number;
    taxRatePercent?: number;
  }>;
}) {
  return persistence.transaction(() => {
    const cleanClientName = sanitizeTrimmedString(params.clientName, 120);
    if (!cleanClientName) throw new Error('Client name is required.');
    const cleanClientEmail = sanitizeTrimmedString(params.clientEmail, 150);
    if (cleanClientEmail && !isValidEmail(cleanClientEmail)) {
      throw new Error('Client email format is invalid.');
    }
    const cleanClientGstin = sanitizeTrimmedString(params.clientGstin, 15).toUpperCase();
    if (cleanClientGstin && !isValidIndianGst(cleanClientGstin)) {
      throw new Error('Client GSTIN must match 15-character Indian GST format.');
    }
    if (!Array.isArray(params.items) || params.items.length === 0) {
      throw new Error('Invoice requires at least one line item.');
    }
    if (params.items.length > 100) {
      throw new Error('Invoice cannot exceed 100 line items.');
    }
  
    const interState =
      Boolean(params.sellerStateCode && params.clientStateCode && params.sellerStateCode !== params.clientStateCode);
  
    let subtotalPaise = 0;
    let gstPaise = 0;
    const normalizedItems = params.items.map((item, idx) => {
      const rawQty = Number(item.quantity);
      if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 10000) {
        throw new Error(`Invalid integer quantity on invoice line ${idx + 1}.`);
      }
      const rawUnitPrice = Number(item.unitPriceINR);
      if (!Number.isFinite(rawUnitPrice) || rawUnitPrice < 0) {
        throw new Error(`Invalid unit price on invoice line ${idx + 1}.`);
      }
      const rawTaxRate = Number(item.taxRatePercent ?? 18);
      if (!Number.isFinite(rawTaxRate) || rawTaxRate < 0 || rawTaxRate > 28) {
        throw new Error(`Invalid tax rate on invoice line ${idx + 1}. Must be 0-28%.`);
      }
      const qty = rawQty;
      const unitPrice = Number(rawUnitPrice.toFixed(2));
      const taxRate = clampFiniteNumber(rawTaxRate, 0, 28, 18);
      const lineSubPaise = Math.round(unitPrice * 100) * qty;
      const lineTaxPaise = Math.round((lineSubPaise * taxRate) / 100);
      subtotalPaise += lineSubPaise;
      gstPaise += lineTaxPaise;
      return {
        id: `line-${idx + 1}`,
        description: sanitizeTrimmedString(item.description, 200, 'Service / Product Item'),
        hsnSac: sanitizeTrimmedString(item.hsnSac, 16, '998314'),
        quantity: qty,
        unitPriceINR: unitPrice,
        taxRatePercent: taxRate,
        lineSubtotalINR: Number((lineSubPaise / 100).toFixed(2)),
        lineTaxINR: Number((lineTaxPaise / 100).toFixed(2)),
      };
    });
  
    const subtotalINR = Number((subtotalPaise / 100).toFixed(2));
    const gstAmountINR = Number((gstPaise / 100).toFixed(2));
    const totalINR = Number(((subtotalPaise + gstPaise) / 100).toFixed(2));
    const invNo = params.invoiceNumber || `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
  
    const journalLines = buildBalancedInvoiceJournalLines({
      invoiceNumber: invNo,
      subtotalINR,
      gstAmountINR,
      totalINR,
      isPaidImmediate: false,
      paymentMethod: 'receivable',
    });
  
    const journalEntry = persistence.upsertInTenant('journals', {
      id: `je-inv-${Date.now().toString(36)}`,
      tenantId: params.tenantId,
      entryNumber: `JE-${Date.now().toString().slice(-6)}`,
      entryDate: params.issueDate || new Date().toISOString().split('T')[0],
      description: `Tax Invoice ${invNo} — ${params.clientName}`,
      referenceType: 'invoice',
      referenceId: invNo,
      referenceNumber: invNo,
      status: 'posted',
      lines: journalLines,
      totalDebit: totalINR,
      totalCredit: totalINR,
      gstAmountINR,
      createdBy: params.actorUid,
    });
  
    const invoice = persistence.upsertInTenant('invoices', {
      id: `inv-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: params.tenantId,
      invoiceNumber: invNo,
      clientName: cleanClientName,
      clientEmail: cleanClientEmail,
      clientGstin: cleanClientGstin,
      clientStateCode: sanitizeTrimmedString(params.clientStateCode, 10),
      sellerStateCode: sanitizeTrimmedString(params.sellerStateCode, 10),
      interState,
      cgstINR: interState ? 0 : Number((gstAmountINR / 2).toFixed(2)),
      sgstINR: interState ? 0 : Number((gstAmountINR / 2).toFixed(2)),
      igstINR: interState ? gstAmountINR : 0,
      issueDate: params.issueDate || new Date().toISOString().split('T')[0],
      dueDate: params.dueDate || new Date(Date.now() + 15 * 86400_000).toISOString().split('T')[0],
      subtotalINR,
      gstAmountINR,
      totalINR,
      paidAmountINR: 0,
      balanceDueINR: totalINR,
      status: 'issued',
      items: normalizedItems,
      journalEntryId: journalEntry.id,
      notes: params.notes || '',
    });
  
    return { invoice, journalEntry };
  });
}

export function allocateInvoicePayment(params: {
  tenantId: string;
  invoiceId: string;
  amountINR: number;
  method: string;
  referenceNumber?: string;
  actorUid: string;
}) {
  return persistence.transaction(() => {
    const invoice = persistence.getInTenant('invoices', params.tenantId, params.invoiceId);
    if (!invoice) {
      throw new Error(`Invoice ${params.invoiceId} not found.`);
    }
    const amount = Number(params.amountINR);
    const currentDue = Number(invoice.balanceDueINR ?? invoice.totalINR ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Payment allocation amount must be greater than zero.');
    }
    if (amount > currentDue + 0.01) {
      throw new Error(`Allocation ₹${amount} exceeds outstanding balance ₹${currentDue}.`);
    }
  
    const newPaid = Number((Number(invoice.paidAmountINR || 0) + amount).toFixed(2));
    const newDue = Math.max(0, Number((Number(invoice.totalINR || 0) - newPaid).toFixed(2)));
    const nextStatus = newDue <= 0.01 ? 'paid' : 'partial';
  
    const journalLines = buildPaymentAllocationJournalLines({
      invoiceNumber: String(invoice.invoiceNumber),
      amountINR: amount,
      method: params.method,
    });
  
    const journalEntry = persistence.upsertInTenant('journals', {
      id: `je-pmt-${Date.now().toString(36)}`,
      tenantId: params.tenantId,
      entryNumber: `JE-${Date.now().toString().slice(-6)}`,
      entryDate: new Date().toISOString().split('T')[0],
      description: `Payment (${params.method}) against ${invoice.invoiceNumber}`,
      referenceType: 'invoice',
      referenceId: invoice.id,
      referenceNumber: String(invoice.invoiceNumber),
      status: 'posted',
      lines: journalLines,
      totalDebit: amount,
      totalCredit: amount,
      createdBy: params.actorUid,
    });
  
    const payment = persistence.upsertInTenant('invoicePayments', {
      id: `pmt-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: params.tenantId,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      amountINR: amount,
      method: params.method,
      referenceNumber: params.referenceNumber || `UTR-${Date.now().toString().slice(-6)}`,
      journalEntryId: journalEntry.id,
      recordedBy: params.actorUid,
      paidAt: new Date().toISOString(),
    });
  
    const updatedInvoice = persistence.upsertInTenant('invoices', {
      ...invoice,
      paidAmountINR: newPaid,
      balanceDueINR: newDue,
      status: nextStatus,
    });
  
    return { invoice: updatedInvoice, payment, journalEntry };
  });
}

export function issueInvoiceCreditNote(params: {
  tenantId: string;
  invoiceId: string;
  amountINR?: number;
  reason?: string;
  actorUid: string;
}) {
  return persistence.transaction(() => {
    const inv = persistence.getInTenant('invoices', params.tenantId, params.invoiceId);
    if (!inv) {
      throw new Error(`Invoice ${params.invoiceId} not found.`);
    }
    const currentDue = Number(inv.balanceDueINR ?? inv.totalINR ?? 0);
    if (currentDue <= 0) {
      throw new Error(`Invoice ${inv.invoiceNumber} has no remaining receivable balance to credit.`);
    }
  
    const requested = params.amountINR !== undefined ? Number(params.amountINR) : currentDue;
    if (!Number.isFinite(requested) || requested <= 0) {
      throw new Error('Credit note amount must be strictly greater than zero.');
    }
    const creditAmount = Math.min(currentDue, Number(requested.toFixed(2)));
    const totalInv = Math.max(creditAmount, Number(inv.totalINR || creditAmount));
    const gstTotal = Math.max(0, Number(inv.gstAmountINR || 0));
    const gstCreditINR =
      gstTotal > 0 ? Number(((creditAmount * gstTotal) / totalInv).toFixed(2)) : 0;
    const subtotalCreditINR = Number((creditAmount - gstCreditINR).toFixed(2));
  
    const lines: JournalLine[] = [
      ...(subtotalCreditINR > 0
        ? [
            {
              id: `jl-cn-rev-${Date.now().toString(36)}`,
              accountId: 'acc-4000',
              accountCode: '4000',
              accountName: 'Operating Sales & Service Revenue',
              accountType: 'income' as const,
              debit: subtotalCreditINR,
              credit: 0,
              memo: `Credit note revenue reversal for ${inv.invoiceNumber}`,
            },
          ]
        : []),
      ...(gstCreditINR > 0
        ? [
            {
              id: `jl-cn-gst-${Date.now().toString(36)}`,
              accountId: 'acc-2200',
              accountCode: '2200',
              accountName: 'GST Output Tax Payable',
              accountType: 'liability' as const,
              debit: gstCreditINR,
              credit: 0,
              memo: `Credit note GST reversal for ${inv.invoiceNumber}`,
            },
          ]
        : []),
      {
        id: `jl-cn-ar-${Date.now().toString(36)}`,
        accountId: 'acc-1100',
        accountCode: '1100',
        accountName: 'Accounts Receivable (Debtors)',
        accountType: 'asset',
        debit: 0,
        credit: creditAmount,
        memo: `AR credit note adjustment for ${inv.invoiceNumber}`,
      },
    ];
  
    const check = validateDoubleEntryLines(lines);
    if (!check.valid) {
      throw new Error(check.error || 'Credit note journal failed balance check.');
    }
  
    const journalEntry = persistence.upsertInTenant('journals', {
      id: `je-cn-${Date.now().toString(36)}`,
      tenantId: params.tenantId,
      entryNumber: `JE-${Date.now().toString().slice(-6)}`,
      entryDate: new Date().toISOString().split('T')[0],
      description: `Credit Note against ${inv.invoiceNumber} — ${params.reason || 'Billing adjustment'}`,
      referenceType: 'reversal',
      referenceId: inv.id,
      referenceNumber: String(inv.invoiceNumber),
      status: 'posted',
      lines,
      totalDebit: creditAmount,
      totalCredit: creditAmount,
      gstAmountINR: gstCreditINR,
      createdBy: params.actorUid,
    });
  
    const nextDue = Math.max(0, Number((currentDue - creditAmount).toFixed(2)));
    const updatedInvoice = persistence.upsertInTenant('invoices', {
      ...inv,
      creditNoteIssuedINR: Number((Number(inv.creditNoteIssuedINR || 0) + creditAmount).toFixed(2)),
      balanceDueINR: nextDue,
      status: nextDue <= 0.01 ? 'credit_settled' : inv.status,
      creditNoteReason: String(params.reason || 'Billing adjustment / credit memo'),
      creditNoteJournalEntryId: journalEntry.id,
    });
  
    return {
      invoice: updatedInvoice,
      journalEntry,
      creditAmountINR: creditAmount,
      subtotalCreditINR,
      gstCreditINR,
    };
  });
}

export function receivePurchaseOrderGoods(params: {
  tenantId: string;
  poId: string;
  grnReference?: string;
  actorUid: string;
  receivedQuantities?: Record<string, number>;
}) {
  return persistence.transaction(() => {
    const po = persistence.getInTenant('purchaseOrders', params.tenantId, params.poId);
    if (!po) {
      throw new Error(`Purchase Order ${params.poId} not found.`);
    }
    if (po.status === 'received') {
      throw new Error(`Purchase Order ${po.poNumber} has already been fully received.`);
    }
    if (po.status === 'cancelled') {
      throw new Error(`Purchase Order ${po.poNumber} is cancelled and cannot receive goods.`);
    }
  
    const items: Array<{
      sku: string;
      title: string;
      quantity: number;
      unitCostINR: number;
      receivedQuantity?: number;
    }> = Array.isArray(po.items) ? po.items : [];
  
    const receiptReference = params.grnReference?.trim() || 'GRN-' + crypto.randomUUID();
    const receiptReferences = Array.isArray(po.receiptReferences) ? po.receiptReferences as string[] : [];
    if (receiptReferences.includes(receiptReference)) throw new Error('This goods receipt reference was already recorded.');
    if (params.receivedQuantities && Object.keys(params.receivedQuantities).some((sku) => !items.some((item) => item.sku === sku))) {
      throw new Error('Receipt contains a SKU absent from the purchase order.');
    }
    const receivedItems = items.map((item) => ({ ...item }));
    const movements: any[] = [];
    let totalGoodsValue = 0;
  
    for (const item of receivedItems) {
      const requestedOverride = params.receivedQuantities?.[item.sku];
      const remaining = Number(item.quantity) - Number(item.receivedQuantity || 0);
      const qty = params.receivedQuantities ? Number(requestedOverride || 0) : remaining;
      if (!Number.isInteger(qty) || qty < 0 || qty > remaining) throw new Error('Receipt quantity exceeds the remaining order quantity or is invalid.');
      if (qty === 0) continue;
      item.receivedQuantity = Number(item.receivedQuantity || 0) + qty;
  
      const unitCost = Math.max(0, Number(item.unitCostINR || 0));
      totalGoodsValue += qty * unitCost;
      const adj = persistence.adjustCatalogStock({
        tenantId: params.tenantId,
        itemIdOrSku: item.sku,
        deltaQuantity: qty,
        movementType: 'purchase_receipt',
        sourceRefId: String(po.poNumber || po.id),
        actorUid: params.actorUid,
        unitCostINR: unitCost,
        titleFallback: item.title,
        unitPriceINRFallback: Math.round(unitCost * 1.25),
        notes: `GRN receipt from ${po.supplierName}`,
      });
      if (!adj.ok) throw new Error(adj.error || `Failed to increment stock for ${item.sku}`);
      if (adj.movement) movements.push(adj.movement);
    }
  
    if (movements.length === 0) throw new Error('Receive at least one unit.');
    const subtotalINR = Number(totalGoodsValue.toFixed(2));
    const gstInputINR = Number((subtotalINR * 0.18).toFixed(2));
    const totalPayableINR = Number((subtotalINR + gstInputINR).toFixed(2));
  
    const lines: JournalLine[] = [
      {
        id: `jl-grn-inv-${Date.now().toString(36)}`,
        accountId: 'acc-1200',
        accountCode: '1200',
        accountName: 'Inventory / Stock Asset',
        accountType: 'asset',
        debit: subtotalINR,
        credit: 0,
        memo: `GRN ${params.grnReference || po.poNumber}`,
      },
      ...(gstInputINR > 0
        ? [
            {
              id: `jl-grn-gst-${Date.now().toString(36)}`,
              accountId: 'acc-1300',
              accountCode: '1300',
              accountName: 'GST Input Tax Credit Receivable',
              accountType: 'asset' as const,
              debit: gstInputINR,
              credit: 0,
              memo: `Input tax credit on ${po.poNumber}`,
            },
          ]
        : []),
      {
        id: `jl-grn-ap-${Date.now().toString(36)}`,
        accountId: 'acc-2000',
        accountCode: '2000',
        accountName: 'Accounts Payable (Vendors)',
        accountType: 'liability',
        debit: 0,
        credit: totalPayableINR,
        memo: `Payable to ${po.supplierName}`,
      },
    ];
    const check = validateDoubleEntryLines(lines);
    if (!check.valid) {
      throw new Error(check.error || 'GRN journal failed balance check.');
    }
  
    const journalEntry = persistence.upsertInTenant('journals', {
      id: 'je-grn-' + crypto.randomUUID(),
      tenantId: params.tenantId,
      entryNumber: `JE-${Date.now().toString().slice(-6)}`,
      entryDate: new Date().toISOString().split('T')[0],
      description: `Goods Receipt ${params.grnReference || po.poNumber} — ${po.supplierName}`,
      referenceType: 'expense',
      referenceId: po.id,
      referenceNumber: String(po.poNumber),
      status: 'posted',
      lines,
      totalDebit: totalPayableINR,
      totalCredit: totalPayableINR,
      gstAmountINR: gstInputINR,
      createdBy: params.actorUid,
    });
  
    const updatedPo = persistence.upsertInTenant('purchaseOrders', {
      ...po,
      status: receivedItems.every((item) => item.receivedQuantity === item.quantity) ? 'received' : 'partially_received',
      items: receivedItems,
      receiptReferences: [...receiptReferences, receiptReference],
      grnReference: receiptReference,
      receivedAt: new Date().toISOString(),
      receivedBy: params.actorUid,
      journalEntryId: journalEntry.id,
      totalPayableINR,
    });
  
    return { purchaseOrder: updatedPo, movements, journalEntry };
  });
}

export function cancelPurchaseOrder(params: {
  tenantId: string;
  poId: string;
  reason?: string;
  actorUid: string;
}) {
  return persistence.transaction(() => {
    const po = persistence.getInTenant('purchaseOrders', params.tenantId, params.poId);
    if (!po) {
      throw new Error(`Purchase Order ${params.poId} not found.`);
    }
    if (po.status === 'received') {
      throw new Error(`Purchase Order ${po.poNumber} has already been received and cannot be cancelled.`);
    }
    if (po.status === 'cancelled') {
      return { purchaseOrder: po };
    }
  
    const updatedPo = persistence.upsertInTenant('purchaseOrders', {
      ...po,
      status: 'cancelled',
      cancelledAt: new Date().toISOString(),
      cancelledBy: params.actorUid,
      cancelReason: String(params.reason || 'Cancelled by operations team'),
    });
    return { purchaseOrder: updatedPo };
  });
}

// ---------------------------------------------------------------------------
// Extended ERP: Vendor Bill 3-Way Match + TDS, Sales Pipeline & Damage/RMA
// ---------------------------------------------------------------------------

export function recordAndMatchVendorBill(params: {
  tenantId: string;
  actorUid: string;
  poId: string;
  billNumber: string;
  billDate?: string;
  dueDate?: string;
  tdsSection?: 'None' | '194C (1%)' | '194C (2%)' | '194J (10%)' | '194H (5%)';
  approveVarianceOverride?: boolean;
  billItems: Array<{ sku: string; title?: string; quantity: number; unitCostINR: number }>;
}) {
  return persistence.transaction(() => {
    const po = persistence.getInTenant('purchaseOrders', params.tenantId, params.poId);
    if (!po) throw new Error(`Purchase Order ${params.poId} not found.`);
    if (po.status === 'cancelled') throw new Error(`Purchase Order ${po.poNumber} is cancelled.`);
  
    const poItems: Array<{ sku: string; title: string; quantity: number; unitCostINR: number; receivedQuantity?: number }> = Array.isArray(po.items)
      ? po.items
      : [];
  
    // Reconcile PO vs GRN vs Vendor Bill inline using the shared pure matcher
    const comparisons: Array<{
      sku: string;
      title: string;
      poQty: number;
      grnQty: number;
      billQty: number;
      poUnitCostINR: number;
      billUnitCostINR: number;
      qtyVariance: number;
      priceVarianceINR: number;
      lineStatus: 'matched' | 'qty_variance' | 'price_variance';
    }> = [];
    let totalVariance = 0;
    let hasQtyVar = false;
    let hasPriceVar = false;
    let subtotalINR = 0;
  
    for (const bItem of params.billItems) {
      const poLine = poItems.find((p) => p.sku === bItem.sku);
      const poQty = Number(poLine?.quantity || 0);
      const grnQty = Number(poLine?.receivedQuantity ?? (po.status === 'received' ? poQty : 0));
      const billQty = Math.max(1, Number(bItem.quantity || 1));
      const poCost = Number(poLine?.unitCostINR || 0);
      const billCost = Math.max(0, Number(bItem.unitCostINR || 0));
      subtotalINR += billQty * billCost;
  
      const qtyVariance = billQty - grnQty;
      const priceVarianceINR = Number(((billCost - poCost) * billQty).toFixed(2));
      totalVariance += priceVarianceINR + qtyVariance * poCost;
  
      let lineStatus: 'matched' | 'qty_variance' | 'price_variance' = 'matched';
      if (qtyVariance !== 0 || billQty > poQty) {
        lineStatus = 'qty_variance';
        hasQtyVar = true;
      } else if (Math.abs(priceVarianceINR) > 1) {
        lineStatus = 'price_variance';
        hasPriceVar = true;
      }
      comparisons.push({
        sku: bItem.sku,
        title: bItem.title || poLine?.title || bItem.sku,
        poQty,
        grnQty,
        billQty,
        poUnitCostINR: poCost,
        billUnitCostINR: billCost,
        qtyVariance,
        priceVarianceINR,
        lineStatus,
      });
    }
  
    subtotalINR = Number(subtotalINR.toFixed(2));
    const gstInputINR = Number((subtotalINR * 0.18).toFixed(2));
    const totalBillINR = Number((subtotalINR + gstInputINR).toFixed(2));
  
    const tdsSection = params.tdsSection || 'None';
    const tdsPct =
      tdsSection === '194C (1%)'
        ? 0.01
        : tdsSection === '194C (2%)'
          ? 0.02
          : tdsSection === '194J (10%)'
            ? 0.1
            : tdsSection === '194H (5%)'
              ? 0.05
              : 0;
    const tdsAmountINR = Number((subtotalINR * tdsPct).toFixed(2));
    const netPayableINR = Number((totalBillINR - tdsAmountINR).toFixed(2));
  
    const rawMatchStatus = hasQtyVar ? 'qty_variance' : hasPriceVar ? 'price_variance' : 'matched';
    const matchStatus =
      rawMatchStatus !== 'matched' && params.approveVarianceOverride ? 'approved_override' : rawMatchStatus;
  
    const billLines: JournalLine[] = [
      {
        id: `jl-vb-exp-${Date.now().toString(36)}`,
        accountId: 'acc-2000',
        accountCode: '2000',
        accountName: 'Accounts Payable (Vendors)',
        accountType: 'liability',
        debit: netPayableINR > 0 && tdsAmountINR > 0 ? tdsAmountINR : 0,
        credit: 0,
        memo: tdsAmountINR > 0 ? `TDS ${tdsSection} carved out on ${params.billNumber}` : 'Vendor bill matched',
      },
    ];
  
    // Post TDS carve-out journal if TDS applies
    let journalEntry: any = null;
    if (tdsAmountINR > 0) {
      const tdsLines: JournalLine[] = [
        {
          id: `jl-tds-dr-${Date.now().toString(36)}`,
          accountId: 'acc-2000',
          accountCode: '2000',
          accountName: 'Accounts Payable (Vendors)',
          accountType: 'liability',
          debit: tdsAmountINR,
          credit: 0,
          memo: `TDS ${tdsSection} deduction on ${params.billNumber}`,
        },
        {
          id: `jl-tds-cr-${Date.now().toString(36)}`,
          accountId: 'acc-2210',
          accountCode: '2210',
          accountName: 'TDS Statutory Payable',
          accountType: 'liability',
          debit: 0,
          credit: tdsAmountINR,
          memo: `TDS ${tdsSection} payable to Govt`,
        },
      ];
      const check = validateDoubleEntryLines(tdsLines);
      if (!check.valid) throw new Error(check.error || 'TDS journal failed balance check.');
      journalEntry = persistence.upsertInTenant('journals', {
        id: `je-tds-${Date.now().toString(36)}`,
        tenantId: params.tenantId,
        entryNumber: `JE-${Date.now().toString().slice(-6)}`,
        entryDate: params.billDate || new Date().toISOString().split('T')[0],
        description: `Vendor Bill ${params.billNumber} TDS ${tdsSection} — ${po.supplierName}`,
        referenceType: 'expense',
        referenceId: params.billNumber,
        referenceNumber: params.billNumber,
        status: 'posted',
        lines: tdsLines,
        totalDebit: tdsAmountINR,
        totalCredit: tdsAmountINR,
        createdBy: params.actorUid,
      });
    } else {
      void billLines;
    }
  
    const vendorBill = persistence.upsertInTenant('vendorBills', {
      id: `vbill-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: params.tenantId,
      billNumber: String(params.billNumber || `VB-${Date.now().toString().slice(-5)}`),
      supplierId: String(po.supplierId),
      supplierName: String(po.supplierName),
      poId: po.id,
      poNumber: String(po.poNumber),
      grnReference: po.grnReference ? String(po.grnReference) : undefined,
      billDate: params.billDate || new Date().toISOString().split('T')[0],
      dueDate: params.dueDate || new Date(Date.now() + 30 * 86400_000).toISOString().split('T')[0],
      subtotalINR,
      gstInputINR,
      tdsSection,
      tdsAmountINR,
      totalBillINR,
      netPayableINR,
      paidAmountINR: 0,
      balancePayableINR: netPayableINR,
      matchStatus,
      varianceINR: Number(totalVariance.toFixed(2)),
      comparisons,
      status: 'open',
      journalEntryId: journalEntry?.id,
    });
  
    return { vendorBill, journalEntry };
  });
}

export function executeDamageOrReturnOperation(params: {
  tenantId: string;
  actorUid: string;
  returnType: 'sales_return_rma' | 'purchase_return_rtv' | 'warehouse_damage';
  sku: string;
  title?: string;
  quantity: number;
  unitCostINR: number;
  gstRatePercent?: number;
  disposition: 'restock' | 'quarantine' | 'scrap' | 'vendor_return';
  referenceDocNumber?: string;
  sourceOrderId?: string;
  sourceOrderNumber?: string;
  linkedJournalEntryId?: string;
  linkedJournalEntryNumber?: string;
  partyName: string;
  reason: string;
}) {
  return persistence.transaction(() => {
    const qty = Math.max(1, Math.floor(Number(params.quantity || 1)));
    const unitCost = Math.max(0, Number(params.unitCostINR || 0));
    const gstRate = Math.max(0, Math.min(28, Number(params.gstRatePercent ?? 18)));
    const subtotalINR = Number((qty * unitCost).toFixed(2));
    const gstReversalINR = Number(((subtotalINR * gstRate) / 100).toFixed(2));
    const totalValueINR = Number((subtotalINR + gstReversalINR).toFixed(2));
    const suffix = Date.now().toString().slice(-5);
    const noteNumber =
      params.returnType === 'sales_return_rma'
        ? `RMA-CN-${suffix}`
        : params.returnType === 'purchase_return_rtv'
          ? `RTV-DN-${suffix}`
          : `DMG-WO-${suffix}`;
    const creditNoteNumber = params.returnType === 'sales_return_rma' ? `CN-${new Date().getFullYear()}-${suffix}` : undefined;
  
    // 1. Atomic Stock or Quarantine Update
    let stockResult: any = null;
    let quarantineResult: any = null;
    if (params.returnType === 'sales_return_rma') {
      if (params.disposition === 'restock') {
        stockResult = persistence.adjustCatalogStock({
          tenantId: params.tenantId,
          itemIdOrSku: params.sku,
          deltaQuantity: qty,
          movementType: 'credit_return',
          sourceRefId: noteNumber,
          actorUid: params.actorUid,
          unitCostINR: unitCost,
          titleFallback: params.title || params.sku,
          unitPriceINRFallback: unitCost,
          notes: `Customer RMA restocked: ${params.reason}`,
        });
        if (!stockResult.ok) throw new Error(stockResult.error);
      } else {
        quarantineResult = persistence.adjustQuarantineStock({
          tenantId: params.tenantId,
          itemIdOrSku: params.sku,
          deltaQuarantine: qty,
          sourceRefId: noteNumber,
          actorUid: params.actorUid,
          titleFallback: params.title || params.sku,
          unitPriceINRFallback: unitCost,
        });
        if (!quarantineResult.ok) throw new Error(quarantineResult.error);
      }
    } else {
      // Purchase return to vendor OR warehouse damage deducts sellable stock
      stockResult = persistence.adjustCatalogStock({
        tenantId: params.tenantId,
        itemIdOrSku: params.sku,
        deltaQuantity: -qty,
        movementType: params.returnType === 'purchase_return_rtv' ? 'purchase_return' : 'damage_writeoff',
        sourceRefId: noteNumber,
        actorUid: params.actorUid,
        unitCostINR: unitCost,
        notes: `${params.returnType} (${params.disposition}): ${params.reason}`,
      });
      if (!stockResult.ok) throw new Error(stockResult.error);
  
      if (params.disposition === 'quarantine') {
        quarantineResult = persistence.adjustQuarantineStock({
          tenantId: params.tenantId,
          itemIdOrSku: params.sku,
          deltaQuarantine: qty,
          sourceRefId: noteNumber,
          actorUid: params.actorUid,
          titleFallback: params.title || params.sku,
        });
      }
    }
  
    // 2. Construct Balanced Double-Entry GL Journal (Debit === Credit)
    let lines: JournalLine[] = [];
    if (params.returnType === 'sales_return_rma') {
      lines = [
        {
          id: `jl-rma-rev-${Date.now().toString(36)}`,
          accountId: 'acc-4000',
          accountCode: '4000',
          accountName: 'Operating Sales & Service Revenue',
          accountType: 'income',
          debit: subtotalINR,
          credit: 0,
          memo: `Sales Return RMA ${noteNumber} (${params.partyName})`,
        },
        ...(gstReversalINR > 0
          ? [
              {
                id: `jl-rma-gst-${Date.now().toString(36)}`,
                accountId: 'acc-2200',
                accountCode: '2200',
                accountName: 'GST Output Tax Payable',
                accountType: 'liability' as const,
                debit: gstReversalINR,
                credit: 0,
                memo: `Output GST reversal on ${noteNumber}`,
              },
            ]
          : []),
        {
          id: `jl-rma-ar-${Date.now().toString(36)}`,
          accountId: 'acc-1100',
          accountCode: '1100',
          accountName: 'Accounts Receivable (Debtors)',
          accountType: 'asset',
          debit: 0,
          credit: totalValueINR,
          memo: `Credit Note / RMA settlement for ${params.partyName}`,
        },
      ];
    } else if (params.returnType === 'purchase_return_rtv') {
      lines = [
        {
          id: `jl-rtv-ap-${Date.now().toString(36)}`,
          accountId: 'acc-2000',
          accountCode: '2000',
          accountName: 'Accounts Payable (Vendors)',
          accountType: 'liability',
          debit: totalValueINR,
          credit: 0,
          memo: `Purchase Return Debit Note ${noteNumber} to ${params.partyName}`,
        },
        {
          id: `jl-rtv-inv-${Date.now().toString(36)}`,
          accountId: 'acc-1200',
          accountCode: '1200',
          accountName: 'Inventory / Stock Asset',
          accountType: 'asset',
          debit: 0,
          credit: subtotalINR,
          memo: `Inventory returned to ${params.partyName}`,
        },
        ...(gstReversalINR > 0
          ? [
              {
                id: `jl-rtv-itc-${Date.now().toString(36)}`,
                accountId: 'acc-1300',
                accountCode: '1300',
                accountName: 'GST Input Tax Credit Receivable',
                accountType: 'asset' as const,
                debit: 0,
                credit: gstReversalINR,
                memo: `ITC reversal on purchase return ${noteNumber}`,
              },
            ]
          : []),
      ];
    } else {
      // Warehouse damage / shrinkage write-off with Section 17(5) blocked ITC reversal
      lines = [
        {
          id: `jl-dmg-exp-${Date.now().toString(36)}`,
          accountId: 'acc-5300',
          accountCode: '5300',
          accountName: 'Damaged Inventory & Shrinkage Loss',
          accountType: 'expense',
          debit: totalValueINR,
          credit: 0,
          memo: `Damage write-off ${noteNumber}: ${params.reason}`,
        },
        {
          id: `jl-dmg-inv-${Date.now().toString(36)}`,
          accountId: 'acc-1200',
          accountCode: '1200',
          accountName: 'Inventory / Stock Asset',
          accountType: 'asset',
          debit: 0,
          credit: subtotalINR,
          memo: `Stock asset written off (${params.sku})`,
        },
        ...(gstReversalINR > 0
          ? [
              {
                id: `jl-dmg-itc-${Date.now().toString(36)}`,
                accountId: 'acc-1300',
                accountCode: '1300',
                accountName: 'GST Input Tax Credit Receivable',
                accountType: 'asset' as const,
                debit: 0,
                credit: gstReversalINR,
                memo: `Sec 17(5) damaged goods ITC reversal`,
              },
            ]
          : []),
      ];
    }
  
    const check = validateDoubleEntryLines(lines);
    if (!check.valid) throw new Error(check.error || 'Damage/Return journal failed double-entry balance.');
  
    const journalEntry = persistence.upsertInTenant('journals', {
      id: `je-rma-${Date.now().toString(36)}`,
      tenantId: params.tenantId,
      entryNumber: `JE-${Date.now().toString().slice(-6)}`,
      entryDate: new Date().toISOString().split('T')[0],
      description: `${creditNoteNumber || noteNumber}${params.sourceOrderNumber ? ` (Order ${params.sourceOrderNumber})` : ''} — ${params.partyName}`,
      referenceType: params.returnType === 'sales_return_rma' ? 'reversal' : 'expense',
      referenceId: params.linkedJournalEntryId || params.sourceOrderId || noteNumber,
      referenceNumber: creditNoteNumber || params.sourceOrderNumber || noteNumber,
      status: 'posted',
      lines,
      totalDebit: totalValueINR,
      totalCredit: totalValueINR,
      gstAmountINR: gstReversalINR,
      createdBy: params.actorUid,
    });
  
    const record = persistence.upsertInTenant('damageReturns', {
      id: `dr-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: params.tenantId,
      noteNumber,
      creditNoteNumber,
      returnType: params.returnType,
      sku: params.sku,
      title: params.title || stockResult?.item?.title || params.sku,
      quantity: qty,
      unitCostINR: unitCost,
      gstRatePercent: gstRate,
      subtotalINR,
      gstReversalINR,
      totalValueINR,
      disposition: params.disposition,
      referenceDocNumber: params.referenceDocNumber || params.sourceOrderNumber || '',
      sourceOrderId: params.sourceOrderId,
      sourceOrderNumber: params.sourceOrderNumber,
      linkedJournalEntryId: params.linkedJournalEntryId,
      linkedJournalEntryNumber: params.linkedJournalEntryNumber,
      partyName: params.partyName,
      reason: params.reason,
      journalEntryId: journalEntry.id,
      stockAfterAdjustment: stockResult?.item?.stock,
    });
  
    return { record, journalEntry, stockResult, quarantineResult };
  });
}


