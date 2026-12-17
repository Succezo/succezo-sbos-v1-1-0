import React, { useEffect, useMemo, useState } from 'react';
import {
  RotateCcw,
  PackageX,
  FileText,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  Printer,
  Link2,
} from 'lucide-react';
import {
  DamageDisposition,
  DamageReturnRecord,
  DamageReturnType,
  JournalEntry,
  JournalLine,
  LedgerAccount,
  OrderItem,
  ProductItem,
} from '../types';
import { authorizedFetch } from '../utils/apiClient';
import { roundINR, validateBalancedLines } from '../utils/accountingEngine';
import { DataPortabilityBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson } from '../utils/dataPortability';

export interface ReturnsDamagesModuleProps {
  tenantId: string;
  brandName: string;
  currentUserEmail?: string;
  products: ProductItem[];
  orders: OrderItem[];
  journalEntries: JournalEntry[];
  accounts: LedgerAccount[];
  onUpdateProducts: (updated: ProductItem[]) => void;
  onSaveJournalEntry: (entry: JournalEntry) => Promise<void> | void;
  onNavigateToFinance?: () => void;
  accentColor?: string;
}

export interface ComputedReturnStockAndLedgerResult {
  record: DamageReturnRecord;
  journalEntry: JournalEntry;
  updatedProducts: ProductItem[];
  stockDelta: number;
}

/**
 * Pure deterministic calculator producing the Damage/RMA record, Credit/Debit Note number,
 * updated catalog stock array, and balanced double-entry JournalEntry linked to an optional
 * existing order & ledger voucher.
 */
export function buildReturnOrDamageJournalAndStockDelta(params: {
  tenantId: string;
  actorEmail: string;
  returnType: DamageReturnType;
  disposition: DamageDisposition;
  product?: ProductItem;
  sku: string;
  title: string;
  quantity: number;
  unitCostINR: number;
  gstRatePercent: number;
  partyName: string;
  reason: string;
  sourceOrderId?: string;
  sourceOrderNumber?: string;
  linkedJournalEntryId?: string;
  linkedJournalEntryNumber?: string;
  products: ProductItem[];
  accounts: LedgerAccount[];
}): ComputedReturnStockAndLedgerResult {
  const qty = Math.max(1, Math.floor(Number(params.quantity || 1)));
  const unitCost = Math.max(0, Number(params.unitCostINR || 0));
  const gstRate = Math.max(0, Math.min(28, Number(params.gstRatePercent ?? 18)));
  const subtotalINR = roundINR(qty * unitCost);
  const gstReversalINR = roundINR((subtotalINR * gstRate) / 100);
  const totalValueINR = roundINR(subtotalINR + gstReversalINR);

  const suffix = Date.now().toString().slice(-5);
  const year = new Date().getFullYear();
  const noteNumber =
    params.returnType === 'sales_return_rma'
      ? `RMA-CN-${suffix}`
      : params.returnType === 'purchase_return_rtv'
        ? `RTV-DN-${suffix}`
        : `DMG-WO-${suffix}`;
  const creditNoteNumber =
    params.returnType === 'sales_return_rma' ? `CN-${year}-${suffix}` : undefined;

  // Determine sellable stock delta
  let stockDelta = 0;
  if (params.returnType === 'sales_return_rma') {
    stockDelta = params.disposition === 'restock' ? qty : 0;
  } else {
    stockDelta = -qty;
  }

  let stockAfterAdjustment: number | undefined;
  const updatedProducts = params.products.map((p) => {
    const matches =
      (params.product && p.id === params.product.id) ||
      p.sku.toLowerCase() === params.sku.toLowerCase();
    if (!matches) return p;
    const nextStock = Math.max(0, Number(p.stock || 0) + stockDelta);
    stockAfterAdjustment = nextStock;
    return { ...p, stock: nextStock };
  });

  const findAcc = (code: string, fallbackType: LedgerAccount['type'], fallbackName: string): LedgerAccount => {
    return (
      params.accounts.find((a) => a.code === code) ||
      params.accounts.find((a) => a.type === fallbackType) || {
        id: `acc-${params.tenantId}-${code}`,
        tenantId: params.tenantId,
        code,
        name: fallbackName,
        type: fallbackType,
        normalBalance: fallbackType === 'asset' || fallbackType === 'expense' ? 'debit' : 'credit',
        openingBalanceINR: 0,
        isSystem: true,
      }
    );
  };

  let lines: JournalLine[] = [];
  if (params.returnType === 'sales_return_rma') {
    const revAcc = findAcc('4000', 'income', 'Operating Sales & Service Revenue');
    const gstOutAcc = findAcc('2100', 'liability', 'Output GST Payable');
    const arAcc = findAcc('1100', 'asset', 'Accounts Receivable');
    lines = [
      ...(subtotalINR > 0
        ? [
            {
              id: `jl-rma-rev-${Date.now().toString(36)}`,
              accountId: revAcc.id,
              accountCode: revAcc.code,
              accountName: revAcc.name,
              accountType: revAcc.type,
              debit: subtotalINR,
              credit: 0,
              memo: `Credit Note ${creditNoteNumber || noteNumber} (${params.partyName})`,
            },
          ]
        : []),
      ...(gstReversalINR > 0
        ? [
            {
              id: `jl-rma-gst-${Date.now().toString(36)}`,
              accountId: gstOutAcc.id,
              accountCode: gstOutAcc.code,
              accountName: gstOutAcc.name,
              accountType: gstOutAcc.type,
              debit: gstReversalINR,
              credit: 0,
              memo: `Output GST reversal (${creditNoteNumber || noteNumber})`,
            },
          ]
        : []),
      {
        id: `jl-rma-ar-${Date.now().toString(36)}`,
        accountId: arAcc.id,
        accountCode: arAcc.code,
        accountName: arAcc.name,
        accountType: arAcc.type,
        debit: 0,
        credit: totalValueINR,
        memo: `AR credit settlement ${params.sourceOrderNumber ? `Order ${params.sourceOrderNumber}` : ''}`.trim(),
      },
    ];
  } else if (params.returnType === 'purchase_return_rtv') {
    const apAcc = findAcc('2000', 'liability', 'Accounts Payable');
    const invAcc = findAcc('1200', 'asset', 'Inventory / Input GST Credit');
    const itcAcc = findAcc('1200', 'asset', 'Input GST Credit (ITC)');
    lines = [
      {
        id: `jl-rtv-ap-${Date.now().toString(36)}`,
        accountId: apAcc.id,
        accountCode: apAcc.code,
        accountName: apAcc.name,
        accountType: apAcc.type,
        debit: totalValueINR,
        credit: 0,
        memo: `Purchase Return Debit Note ${noteNumber} (${params.partyName})`,
      },
      ...(subtotalINR > 0
        ? [
            {
              id: `jl-rtv-inv-${Date.now().toString(36)}`,
              accountId: invAcc.id,
              accountCode: invAcc.code,
              accountName: invAcc.name,
              accountType: invAcc.type,
              debit: 0,
              credit: subtotalINR,
              memo: `Returned stock ${params.sku} x ${qty}`,
            },
          ]
        : []),
      ...(gstReversalINR > 0
        ? [
            {
              id: `jl-rtv-itc-${Date.now().toString(36)}`,
              accountId: itcAcc.id,
              accountCode: itcAcc.code,
              accountName: itcAcc.name,
              accountType: itcAcc.type,
              debit: 0,
              credit: gstReversalINR,
              memo: `ITC reversal on vendor return ${noteNumber}`,
            },
          ]
        : []),
    ];
  } else {
    const expAcc = findAcc('5300', 'expense', 'Damaged Inventory & Shrinkage Loss');
    const invAcc = findAcc('1200', 'asset', 'Inventory / Stock Asset');
    lines = [
      {
        id: `jl-dmg-exp-${Date.now().toString(36)}`,
        accountId: expAcc.id,
        accountCode: expAcc.code,
        accountName: expAcc.name,
        accountType: expAcc.type,
        debit: totalValueINR,
        credit: 0,
        memo: `Damage write-off ${noteNumber}: ${params.reason}`,
      },
      ...(subtotalINR > 0
        ? [
            {
              id: `jl-dmg-inv-${Date.now().toString(36)}`,
              accountId: invAcc.id,
              accountCode: invAcc.code,
              accountName: invAcc.name,
              accountType: invAcc.type,
              debit: 0,
              credit: subtotalINR,
              memo: `Stock written off (${params.sku} x ${qty})`,
            },
          ]
        : []),
      ...(gstReversalINR > 0
        ? [
            {
              id: `jl-dmg-itc-${Date.now().toString(36)}`,
              accountId: invAcc.id,
              accountCode: invAcc.code,
              accountName: invAcc.name,
              accountType: invAcc.type,
              debit: 0,
              credit: gstReversalINR,
              memo: `Sec 17(5) blocked ITC reversal (${noteNumber})`,
            },
          ]
        : []),
    ];
  }

  const check = validateBalancedLines(lines);
  if (!check.valid) {
    throw new Error(check.error || 'Return / Damage journal entry failed double-entry balance validation.');
  }

  const nowIso = new Date().toISOString();
  const journalEntry: JournalEntry = {
    id: `je-rma-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    tenantId: params.tenantId,
    entryNumber: `JE-${creditNoteNumber || noteNumber}`,
    entryDate: nowIso.slice(0, 10),
    description: `${creditNoteNumber || noteNumber}${params.sourceOrderNumber ? ` · Order ${params.sourceOrderNumber}` : ''}${params.linkedJournalEntryNumber ? ` · Ref ${params.linkedJournalEntryNumber}` : ''} — ${params.partyName}`,
    referenceType: params.returnType === 'sales_return_rma' ? 'reversal' : 'expense',
    referenceId: params.linkedJournalEntryId || params.sourceOrderId || noteNumber,
    referenceNumber: creditNoteNumber || noteNumber,
    status: 'posted',
    lines,
    totalDebit: totalValueINR,
    totalCredit: totalValueINR,
    gstAmountINR: gstReversalINR,
    createdBy: params.actorEmail,
    createdAt: nowIso,
  };

  const record: DamageReturnRecord = {
    id: `dr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    tenantId: params.tenantId,
    noteNumber,
    creditNoteNumber,
    returnType: params.returnType,
    sku: params.sku,
    title: params.title,
    quantity: qty,
    unitCostINR: unitCost,
    gstRatePercent: gstRate,
    subtotalINR,
    gstReversalINR,
    totalValueINR,
    disposition: params.disposition,
    referenceDocNumber: params.sourceOrderNumber || creditNoteNumber || noteNumber,
    sourceOrderId: params.sourceOrderId,
    sourceOrderNumber: params.sourceOrderNumber,
    linkedJournalEntryId: params.linkedJournalEntryId,
    linkedJournalEntryNumber: params.linkedJournalEntryNumber,
    partyName: params.partyName,
    reason: params.reason,
    journalEntryId: journalEntry.id,
    stockAfterAdjustment,
    createdAt: nowIso,
  };

  return { record, journalEntry, updatedProducts, stockDelta };
}

const formatINR = (amount: number): string =>
  `Rs. ${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const ReturnsDamagesModule: React.FC<ReturnsDamagesModuleProps> = ({
  tenantId,
  brandName,
  currentUserEmail = 'founder@succezo.internal',
  products,
  orders,
  journalEntries,
  accounts,
  onUpdateProducts,
  onSaveJournalEntry,
  onNavigateToFinance,
  accentColor = '#d97706',
}) => {
  const storageKey = `succezo_returns_damages_${tenantId}_v1`;
  const [records, setRecords] = useState<DamageReturnRecord[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) return JSON.parse(raw) as DamageReturnRecord[];
    } catch {}
    return [];
  });

  const [sourceMode, setSourceMode] = useState<'from_order' | 'warehouse_sku'>(
    orders.length > 0 ? 'from_order' : 'warehouse_sku'
  );
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id || '');
  const [selectedOrderItemIdx, setSelectedOrderItemIdx] = useState<number>(0);
  const [linkedJournalEntryId, setLinkedJournalEntryId] = useState<string>('');
  const [returnType, setReturnType] = useState<DamageReturnType>('sales_return_rma');
  const [disposition, setDisposition] = useState<DamageDisposition>('restock');
  const [selectedSku, setSelectedSku] = useState<string>(products[0]?.sku || '');
  const [quantity, setQuantity] = useState<number>(1);
  const [unitCostINR, setUnitCostINR] = useState<number>(products[0]?.price || 0);
  const [gstRatePercent, setGstRatePercent] = useState<number>(18);
  const [partyName, setPartyName] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [inspectedRecord, setInspectedRecord] = useState<DamageReturnRecord | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
    } catch {}
  }, [records, storageKey]);

  useEffect(() => {
    let active = true;
    authorizedFetch('/api/erp/damage-returns', {
      headers: { 'x-tenant-id': tenantId },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.records) || data.records.length === 0) return;
        setRecords((prev) => {
          const seen = new Set(data.records.map((r: DamageReturnRecord) => r.id));
          return [...data.records, ...prev.filter((r) => !seen.has(r.id))];
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tenantId]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || orders[0] || null,
    [orders, selectedOrderId]
  );

  // Sync item fields cleanly when picking an Order + Line Item
  useEffect(() => {
    if (sourceMode !== 'from_order' || !selectedOrder) return;
    const item = selectedOrder.items[selectedOrderItemIdx] || selectedOrder.items[0];
    if (!item) return;
    const matchedProd =
      products.find((p) => p.id === item.productId || p.title === item.title) || products[0];
    setSelectedSku(matchedProd?.sku || item.productId);
    setUnitCostINR(item.price || matchedProd?.price || 0);
    setQuantity(Math.max(1, Math.min(item.quantity, quantity || 1)));
    setPartyName(selectedOrder.clientName);

    // Auto-suggest matching existing GL entry referencing the order number or client
    const autoMatchJe = journalEntries.find(
      (je) =>
        je.referenceNumber?.includes(selectedOrder.orderNumber) ||
        je.description.includes(selectedOrder.orderNumber) ||
        je.description.toLowerCase().includes(selectedOrder.clientName.toLowerCase())
    );
    if (autoMatchJe) {
      setLinkedJournalEntryId(autoMatchJe.id);
    }
  }, [sourceMode, selectedOrder, selectedOrderItemIdx]);

  const activeProduct = useMemo(
    () => products.find((p) => p.sku === selectedSku),
    [products, selectedSku]
  );

  const selectedLinkedJe = useMemo(
    () => journalEntries.find((je) => je.id === linkedJournalEntryId) || null,
    [journalEntries, linkedJournalEntryId]
  );

  const previewMath = useMemo(() => {
    const qty = Math.max(1, Math.floor(Number(quantity || 1)));
    const subtotalINR = roundINR(qty * Number(unitCostINR || 0));
    const gstReversalINR = roundINR((subtotalINR * Number(gstRatePercent || 0)) / 100);
    const totalValueINR = roundINR(subtotalINR + gstReversalINR);
    const delta =
      returnType === 'sales_return_rma'
        ? disposition === 'restock'
          ? qty
          : 0
        : -qty;
    return { qty, subtotalINR, gstReversalINR, totalValueINR, stockDelta: delta };
  }, [quantity, unitCostINR, gstRatePercent, returnType, disposition]);

  const totalsSummary = useMemo(() => {
    let totalCreditValueINR = 0;
    let totalGstAdjINR = 0;
    let totalUnitsRestocked = 0;
    let totalUnitsDamagedOrQuarantined = 0;
    for (const r of records) {
      totalCreditValueINR += Number(r.totalValueINR || 0);
      totalGstAdjINR += Number(r.gstReversalINR || 0);
      if (r.returnType === 'sales_return_rma' && r.disposition === 'restock') {
        totalUnitsRestocked += Number(r.quantity || 0);
      } else {
        totalUnitsDamagedOrQuarantined += Number(r.quantity || 0);
      }
    }
    return {
      count: records.length,
      creditNotesCount: records.filter((r) => Boolean(r.creditNoteNumber) || r.returnType === 'sales_return_rma').length,
      totalCreditValueINR: roundINR(totalCreditValueINR),
      totalGstAdjINR: roundINR(totalGstAdjINR),
      totalUnitsRestocked,
      totalUnitsDamagedOrQuarantined,
    };
  }, [records]);

  const handleSubmitReturnOrDamage = async (e: React.FormEvent) => {
    e.preventDefault();
    const orderLine =
      sourceMode === 'from_order' && selectedOrder
        ? selectedOrder.items[selectedOrderItemIdx] || selectedOrder.items[0]
        : null;
    const skuToUse = (activeProduct?.sku || selectedSku || orderLine?.productId || '').trim();
    if (!skuToUse) {
      setNotice({ type: 'err', text: 'Select a valid product SKU or order item before posting.' });
      return;
    }

    const itemTitle = orderLine?.title || activeProduct?.title || skuToUse;
    const effectiveParty =
      partyName.trim() ||
      (sourceMode === 'from_order' && selectedOrder ? selectedOrder.clientName : 'Internal Warehouse');

    setSubmitting(true);
    setNotice(null);
    try {
      const computed = buildReturnOrDamageJournalAndStockDelta({
        tenantId,
        actorEmail: currentUserEmail,
        returnType,
        disposition,
        product: activeProduct,
        sku: skuToUse,
        title: itemTitle,
        quantity,
        unitCostINR,
        gstRatePercent,
        partyName: effectiveParty,
        reason: reason.trim() || 'Item returned / damaged inspection',
        sourceOrderId: sourceMode === 'from_order' ? selectedOrder?.id : undefined,
        sourceOrderNumber: sourceMode === 'from_order' ? selectedOrder?.orderNumber : undefined,
        linkedJournalEntryId: selectedLinkedJe?.id,
        linkedJournalEntryNumber: selectedLinkedJe?.entryNumber,
        products,
        accounts,
      });

      let finalRecord = computed.record;
      let finalJournal = computed.journalEntry;

      // Sync to backend atomic ERP endpoint when online & authenticated
      try {
        const res = await authorizedFetch('/api/erp/damage-returns', {
          method: 'POST',
          headers: { 'x-tenant-id': tenantId },
          body: JSON.stringify({
            returnType,
            sku: skuToUse,
            title: itemTitle,
            quantity: computed.record.quantity,
            unitCostINR,
            gstRatePercent,
            disposition,
            referenceDocNumber: computed.record.referenceDocNumber,
            sourceOrderId: computed.record.sourceOrderId,
            sourceOrderNumber: computed.record.sourceOrderNumber,
            linkedJournalEntryId: computed.record.linkedJournalEntryId,
            linkedJournalEntryNumber: computed.record.linkedJournalEntryNumber,
            partyName: effectiveParty,
            reason: computed.record.reason,
          }),
        });
        if (res.ok) {
          const srv = await res.json();
          if (srv.record) finalRecord = srv.record as DamageReturnRecord;
          if (srv.journalEntry) finalJournal = srv.journalEntry as JournalEntry;
        }
      } catch {
        // Offline-resilient local atomic computation still updates client GL & stock immediately
      }

      onUpdateProducts(computed.updatedProducts);
      await onSaveJournalEntry(finalJournal);
      setRecords((prev) => [finalRecord, ...prev.filter((r) => r.id !== finalRecord.id)]);
      setInspectedRecord(finalRecord);
      setReason('');
      setNotice({
        type: 'ok',
        text: `Logged ${finalRecord.creditNoteNumber || finalRecord.noteNumber} · Stock ${
          computed.stockDelta > 0
            ? `+${computed.stockDelta} restocked`
            : computed.stockDelta < 0
              ? `${computed.stockDelta} written off`
              : `quarantined (${finalRecord.quantity})`
        } · Posted GL ${finalJournal.entryNumber} (${formatINR(finalRecord.totalValueINR)}).`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to log return or damage entry.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
            <PackageX className="w-5 h-5" style={{ color: accentColor }} />
            <span>Returns &amp; Damages Management</span>
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Select items from previous orders, link existing ledger vouchers, automate sellable/quarantine stock adjustments, and generate GST Credit Notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {onNavigateToFinance && (
            <button
              type="button"
              onClick={onNavigateToFinance}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-mono text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Open Accounting Ledger</span>
            </button>
          )}
          <DataPortabilityBar
            label="Returns & Damages"
            count={records.length}
            onExportCsv={() =>
              exportToCsv('succezo-returns-damages', records, [
                { key: 'noteNumber', label: 'Note #' },
                { key: 'creditNoteNumber', label: 'Credit Note #' },
                { key: 'sourceOrderNumber', label: 'Order #' },
                { key: 'linkedJournalEntryNumber', label: 'Linked JE #' },
                { key: 'sku', label: 'SKU' },
                { key: 'quantity', label: 'Qty' },
                { key: 'disposition', label: 'Disposition' },
                { key: 'subtotalINR', label: 'Subtotal INR' },
                { key: 'gstReversalINR', label: 'GST Adj INR' },
                { key: 'totalValueINR', label: 'Total INR' },
              ])
            }
            onExportJson={() => exportToJson('succezo-returns-damages', records)}
            compact
          />
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[11px] text-neutral-500">Logged Returns &amp; Damages</div>
          <div className="text-2xl font-bold text-neutral-950 dark:text-white">{totalsSummary.count}</div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
            {totalsSummary.creditNotesCount} Credit Notes Issued
          </div>
        </div>
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[11px] text-neutral-500">Credit &amp; Write-Off Value</div>
          <div className="text-2xl font-bold text-neutral-950 dark:text-white">
            {formatINR(totalsSummary.totalCreditValueINR)}
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
            GST Adj: {formatINR(totalsSummary.totalGstAdjINR)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[11px] text-neutral-500">Restocked to Sellable</div>
          <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            +{totalsSummary.totalUnitsRestocked} Units
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">Catalog inventory synced</div>
        </div>
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[11px] text-neutral-500">Quarantined / Written Off</div>
          <div className="text-2xl font-bold text-amber-700 dark:text-amber-400">
            {totalsSummary.totalUnitsDamagedOrQuarantined} Units
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">Isolated from sellable stock</div>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-mono text-[11px] underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Form & Credit Note Voucher Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmitReturnOrDamage}
          className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <h3 className="font-bold text-sm text-neutral-950 dark:text-white flex items-center gap-2">
              <RotateCcw className="w-4 h-4" style={{ color: accentColor }} />
              <span>Log Return / Damage &amp; Auto Credit Note</span>
            </h3>

            {/* Source Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setSourceMode('from_order')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sourceMode === 'from_order'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                From Previous Order ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('warehouse_sku')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sourceMode === 'warehouse_sku'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Direct Warehouse SKU
              </button>
            </div>
          </div>

          {sourceMode === 'from_order' && (
            <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
              {orders.length === 0 ? (
                <p className="text-neutral-500 font-mono">
                  No previous customer orders available yet. Switch to Direct Warehouse SKU or place a storefront/POS order first.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                        Select Previous Order
                      </label>
                      <select
                        value={selectedOrder?.id || ''}
                        onChange={(e) => {
                          setSelectedOrderId(e.target.value);
                          setSelectedOrderItemIdx(0);
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono"
                      >
                        {orders.map((ord) => (
                          <option key={ord.id} value={ord.id}>
                            {ord.orderNumber} · {ord.clientName} ({ord.formattedTotal})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                        Select Item in Order
                      </label>
                      <select
                        value={selectedOrderItemIdx}
                        onChange={(e) => setSelectedOrderItemIdx(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono"
                      >
                        {(selectedOrder?.items || []).map((it, idx) => (
                          <option key={`${it.productId}-${idx}`} value={idx}>
                            {it.title} · Qty {it.quantity} ({it.formattedPrice})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Ledger Entry Link + Classification */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                <Link2 className="w-3 h-3" />
                <span>Link Existing Ledger Entry (Audit Trail)</span>
              </label>
              <select
                value={linkedJournalEntryId}
                onChange={(e) => setLinkedJournalEntryId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono"
              >
                <option value="">Standalone Return / Unlinked Entry</option>
                {journalEntries.map((je) => (
                  <option key={je.id} value={je.id}>
                    {je.entryNumber} ({je.entryDate}) · {je.description.slice(0, 38)} · Rs. {je.totalDebit.toLocaleString('en-IN')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                Return / Damage Workflow Type
              </label>
              <select
                value={returnType}
                onChange={(e) => {
                  const nextType = e.target.value as DamageReturnType;
                  setReturnType(nextType);
                  if (nextType === 'sales_return_rma') setDisposition('restock');
                  else if (nextType === 'purchase_return_rtv') setDisposition('vendor_return');
                  else setDisposition('scrap');
                }}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
              >
                <option value="sales_return_rma">Customer Sales Return RMA (Issue Credit Note)</option>
                <option value="purchase_return_rtv">Return to Vendor RTV (Issue Debit Note)</option>
                <option value="warehouse_damage">Warehouse Damage / Shrinkage Write-Off (Sec 17(5))</option>
              </select>
            </div>
          </div>

          {/* Product SKU, Qty, Unit Value, GST, Disposition */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                Catalog SKU (Current Stock: {activeProduct?.stock ?? '—'})
              </label>
              <select
                value={selectedSku}
                onChange={(e) => {
                  setSelectedSku(e.target.value);
                  const found = products.find((p) => p.sku === e.target.value);
                  if (found) setUnitCostINR(found.price);
                }}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono text-neutral-900 dark:text-neutral-100"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.sku}>
                    {p.sku} · {p.title} (Stock: {p.stock})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                Qty Returned
              </label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value || 1)))}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums text-neutral-900 dark:text-neutral-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                Stock Disposition
              </label>
              <select
                value={disposition}
                onChange={(e) => setDisposition(e.target.value as DamageDisposition)}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
              >
                <option value="restock">Restock (+Qty Sellable)</option>
                <option value="quarantine">Quarantine Inspection</option>
                <option value="scrap">Scrap Write-Off</option>
                <option value="vendor_return">Return to Vendor</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                Unit Value (INR)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={unitCostINR}
                onChange={(e) => setUnitCostINR(Math.max(0, Number(e.target.value || 0)))}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums text-neutral-900 dark:text-neutral-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                GST Slab (%)
              </label>
              <select
                value={gstRatePercent}
                onChange={(e) => setGstRatePercent(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums text-neutral-900 dark:text-neutral-100"
              >
                <option value={0}>0% Exempt</option>
                <option value={5}>5% GST</option>
                <option value={12}>12% GST</option>
                <option value={18}>18% GST</option>
                <option value={28}>28% GST</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                Counterparty / Warehouse
              </label>
              <input
                type="text"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="Customer / Vendor / Hub"
                className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
              Damage / Return Inspection Reason *
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Transit bezel scratch, customer size exchange, defective batch seal"
              className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
            />
          </div>

          {/* Live Automated Stock & GL Preview */}
          <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-mono tabular-nums text-[11px]">
            <div className="space-y-0.5 text-neutral-700 dark:text-neutral-300">
              <div>
                Stock Effect:{' '}
                <strong className="text-neutral-950 dark:text-white">
                  {previewMath.stockDelta > 0
                    ? `+${previewMath.stockDelta} sellable units`
                    : previewMath.stockDelta < 0
                      ? `${previewMath.stockDelta} sellable units`
                      : `${previewMath.qty} units -> Quarantine`}
                </strong>
              </div>
              <div>
                GL Posting: Taxable {formatINR(previewMath.subtotalINR)} + GST {formatINR(previewMath.gstReversalINR)} ={' '}
                <strong className="text-neutral-950 dark:text-white">{formatINR(previewMath.totalValueINR)}</strong>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              style={{ backgroundColor: accentColor }}
              className="px-4 py-2.5 rounded-lg text-xs font-semibold text-neutral-950 hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {submitting
                ? 'Posting Adjustment...'
                : returnType === 'sales_return_rma'
                  ? 'Log Return, Adjust Stock & Issue Credit Note'
                  : 'Log Return/Damage & Post GL Entry'}
            </button>
          </div>
        </form>

        {/* Right Column: Printable Credit Note Voucher Preview */}
        <div className="lg:col-span-5 p-5 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                  GST Credit / Adjustment Note
                </div>
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white mt-0.5">
                  {inspectedRecord
                    ? inspectedRecord.creditNoteNumber || inspectedRecord.noteNumber
                    : 'Draft Credit Note Preview'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Voucher</span>
              </button>
            </div>

            {inspectedRecord ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="p-2.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                    <div className="text-neutral-500">Issuer</div>
                    <div className="font-semibold text-neutral-900 dark:text-white font-sans truncate">
                      {brandName}
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                    <div className="text-neutral-500">Party</div>
                    <div className="font-semibold text-neutral-900 dark:text-white font-sans truncate">
                      {inspectedRecord.partyName}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 font-mono text-[11px] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Item &amp; SKU</span>
                    <span className="text-neutral-950 dark:text-white font-semibold text-right">
                      {inspectedRecord.sku} × {inspectedRecord.quantity}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Source Order</span>
                    <span className="text-neutral-900 dark:text-neutral-200">
                      {inspectedRecord.sourceOrderNumber || 'Warehouse Direct'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Linked Original JE</span>
                    <span className="text-neutral-900 dark:text-neutral-200">
                      {inspectedRecord.linkedJournalEntryNumber || 'Standalone'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Disposition</span>
                    <span className="uppercase text-amber-700 dark:text-amber-400 font-semibold">
                      {inspectedRecord.disposition}
                    </span>
                  </div>
                  <div className="border-t border-neutral-200 dark:border-neutral-800 pt-2 flex justify-between">
                    <span className="text-neutral-500">Taxable Value</span>
                    <span>{formatINR(inspectedRecord.subtotalINR)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">GST Reversal ({inspectedRecord.gstRatePercent}%)</span>
                    <span>{formatINR(inspectedRecord.gstReversalINR)}</span>
                  </div>
                  <div className="border-t border-neutral-200 dark:border-neutral-800 pt-2 flex justify-between text-xs font-bold text-neutral-950 dark:text-white">
                    <span>Total Credit / Adjustment</span>
                    <span>{formatINR(inspectedRecord.totalValueINR)}</span>
                  </div>
                </div>

                <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  Reason: {inspectedRecord.reason}
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 text-center space-y-2 text-xs text-neutral-500">
                <FileText className="w-6 h-6 mx-auto text-neutral-400" />
                <p>
                  Submit a return or select any logged row below to inspect its formatted GST Credit Note &amp; linked ledger voucher.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Logged Returns & Damages Table */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <h3 className="text-xs font-mono uppercase tracking-wider font-bold text-neutral-800 dark:text-neutral-200">
            Returns, Damages &amp; Credit Notes Register ({records.length})
          </h3>
        </div>
        {records.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-neutral-500">
            No returns or damages logged yet. Select an order item above to generate your first Credit Note &amp; stock adjustment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse font-mono tabular-nums">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-500 bg-neutral-50 dark:bg-neutral-900/50">
                  <th className="py-2.5 px-4">Credit / Note #</th>
                  <th className="py-2.5 px-4">Order &amp; Ledger Link</th>
                  <th className="py-2.5 px-4">Item / SKU</th>
                  <th className="py-2.5 px-4">Disposition</th>
                  <th className="py-2.5 px-4 text-right">Total Adj.</th>
                  <th className="py-2.5 px-4 text-right">Voucher</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-900">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40">
                    <td className="py-3 px-4">
                      <div className="font-bold text-neutral-950 dark:text-white">
                        {rec.creditNoteNumber || rec.noteNumber}
                      </div>
                      <div className="text-[10px] text-neutral-500">{rec.returnType}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-neutral-900 dark:text-neutral-200">
                        {rec.sourceOrderNumber || 'Direct Warehouse'}
                      </div>
                      <div className="text-[10px] text-neutral-500">
                        Ref JE: {rec.linkedJournalEntryNumber || 'Standalone'} · {rec.partyName}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-neutral-900 dark:text-neutral-100 font-sans font-medium">
                        {rec.title}
                      </div>
                      <div className="text-[10px] text-neutral-500">
                        {rec.sku} × {rec.quantity}
                      </div>
                    </td>
                    <td className="py-3 px-4 uppercase text-[11px] text-amber-700 dark:text-amber-400 font-semibold">
                      {rec.disposition}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="font-bold text-neutral-950 dark:text-white">
                        {formatINR(rec.totalValueINR)}
                      </div>
                      <div className="text-[10px] text-neutral-500">
                        GST {formatINR(rec.gstReversalINR)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectedRecord(rec)}
                        className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-[11px] text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Inspect Credit Note
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
