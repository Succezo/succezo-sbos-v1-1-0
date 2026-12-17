import React, { useEffect, useState } from 'react';
import {
  FileCheck,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  RotateCcw,
  Truck,
  ClipboardCheck,
  Scale,
  RefreshCw,
} from 'lucide-react';
import {
  ArApAgingSnapshot,
  DamageDisposition,
  DamageReturnRecord,
  DamageReturnType,
  DeliveryChallanRecord,
  ProductItem,
  SalesOrderRecord,
  SalesQuoteRecord,
  TaxComplianceSummary,
  VendorBillRecord,
} from '../types';
import { authorizedFetch } from '../utils/apiClient';
import { DataPortabilityBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson } from '../utils/dataPortability';

const formatINR = (val: number) => `₹${(Number(val) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// ---------------------------------------------------------------------------
// 1. Finance AR/AP Aging Cohorts + GSTR-1/GSTR-3B Net ITC + TDS Register
// ---------------------------------------------------------------------------
export const FinanceAgingTaxPanel: React.FC<{ tenantId: string; accentColor?: string }> = ({
  tenantId,
  accentColor = '#d97706',
}) => {
  const [aging, setAging] = useState<ArApAgingSnapshot | null>(null);
  const [tax, setTax] = useState<TaxComplianceSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const res = await authorizedFetch('/api/finance/aging-tax-summary', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (res.ok) {
        const d = await res.json();
        setAging(d.aging || null);
        setTax(d.tax || null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, [tenantId]);

  const cohorts: Array<{ key: keyof ArApAgingSnapshot['receivables']; label: string }> = [
    { key: 'current', label: 'Current' },
    { key: 'days_1_30', label: '1–30 Days' },
    { key: 'days_31_60', label: '31–60 Days' },
    { key: 'days_61_90', label: '61–90 Days' },
    { key: 'days_90_plus', label: '90+ Days' },
  ];

  return (
    <div className="space-y-5 text-xs">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="font-bold text-sm flex items-center gap-2">
            <Scale className="w-4 h-4" style={{ color: accentColor }} />
            <span>AR / AP Aging Cohorts, GSTR-1 / 3B Net ITC &amp; TDS Register</span>
          </h4>
          <p className="text-neutral-600 dark:text-neutral-400">
            Computed from issued invoices, 3-way matched vendor bills, received POs, and damage/RMA ITC reversals.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchSummary}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Live Cohorts</span>
        </button>
      </div>

      {aging && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex justify-between items-center font-bold">
              <span>Accounts Receivable Aging ({aging.receivables.count} open)</span>
              <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatINR(aging.receivables.total)}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {cohorts.map((c) => (
                <div
                  key={c.key}
                  className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800"
                >
                  <div className="text-[10px] font-mono text-neutral-500">{c.label}</div>
                  <div className="font-mono font-bold tabular-nums mt-1">{formatINR(aging.receivables[c.key])}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex justify-between items-center font-bold">
              <span>Accounts Payable Aging ({aging.payables.count} open)</span>
              <span className="font-mono tabular-nums text-rose-700 dark:text-rose-400">
                {formatINR(aging.payables.total)}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {cohorts.map((c) => (
                <div
                  key={c.key}
                  className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800"
                >
                  <div className="text-[10px] font-mono text-neutral-500">{c.label}</div>
                  <div className="font-mono font-bold tabular-nums mt-1">{formatINR(aging.payables[c.key])}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tax && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2.5">
            <div className="font-bold text-sm">GSTR-1 Outward &amp; GSTR-3B Net ITC Reconciliation</div>
            <div className="space-y-1.5 font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">GSTR-1 Taxable Outward Supplies</span>
                <span>{formatINR(tax.gstr1OutwardTaxableINR)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">Output GST (CGST + SGST + IGST)</span>
                <span>{formatINR(tax.gstr1TotalOutputGstINR)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">Eligible Input Tax Credit (Bills/POs)</span>
                <span className="text-emerald-700 dark:text-emerald-400">+ {formatINR(tax.gstr3bEligibleItcINR)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">Sec 17(5) Damage &amp; RTV ITC Reversals</span>
                <span className="text-rose-600">- {formatINR(tax.gstr3bItcReversalINR)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-neutral-200 dark:border-neutral-800 font-bold text-sm">
                <span>Net GST Liability Payable (3B)</span>
                <span>{formatINR(tax.netGstPayableINR)}</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2.5">
            <div className="flex justify-between items-center font-bold text-sm">
              <span>TDS Statutory Withholding Register</span>
              <span className="font-mono tabular-nums">{formatINR(tax.tdsPayableTotalINR)}</span>
            </div>
            {tax.tdsBySection.length === 0 ? (
              <div className="text-neutral-500 py-4">
                No vendor bills with TDS deductions recorded yet. Record a Vendor Bill under Procurement 3-Way Match.
              </div>
            ) : (
              <div className="space-y-1.5 font-mono tabular-nums">
                {tax.tdsBySection.map((row) => (
                  <div
                    key={row.section}
                    className="p-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex justify-between"
                  >
                    <span>
                      Section {row.section} ({row.count} bill{row.count > 1 ? 's' : ''})
                    </span>
                    <span className="font-bold">{formatINR(row.amountINR)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 2. Sales Pipeline: Quotes -> Sales Orders -> Delivery Challans -> Invoice
// ---------------------------------------------------------------------------
export const SalesPipelinePanel: React.FC<{
  tenantId: string;
  accentColor?: string;
  onInvoiceCreated?: () => void;
}> = ({ tenantId, accentColor = '#d97706', onInvoiceCreated }) => {
  const [quotes, setQuotes] = useState<SalesQuoteRecord[]>([]);
  const [orders, setOrders] = useState<SalesOrderRecord[]>([]);
  const [challans, setChallans] = useState<DeliveryChallanRecord[]>([]);
  const [clientName, setClientName] = useState('');
  const [sku, setSku] = useState('SKU-OPS-001');
  const [itemTitle, setItemTitle] = useState('Enterprise Operations Package');
  const [qty, setQty] = useState(2);
  const [unitPriceINR, setUnitPriceINR] = useState(15000);
  const [notice, setNotice] = useState<string | null>(null);

  const loadPipeline = async () => {
    try {
      const res = await authorizedFetch('/api/sales/pipeline', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (!res.ok) return;
      const d = await res.json();
      setQuotes(d.quotes || []);
      setOrders(d.orders || []);
      setChallans(d.challans || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadPipeline();
  }, [tenantId]);

  const handleCreateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    const res = await authorizedFetch('/api/sales/quotes', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        clientName: clientName.trim(),
        items: [{ sku, title: itemTitle, quantity: qty, unitPriceINR, gstRatePercent: 18 }],
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setClientName('');
      await loadPipeline();
      setNotice(`Issued Sales Quote ${d.quote?.quoteNumber} (${formatINR(d.quote?.totalINR)}).`);
    }
  };

  return (
    <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h4 className="font-bold text-sm flex items-center gap-2">
            <Truck className="w-4 h-4" style={{ color: accentColor }} />
            <span>Sales Pipeline: Quote → Sales Order → Delivery Challan → Tax Invoice</span>
          </h4>
        </div>
        <div className="font-mono text-[11px] tabular-nums text-neutral-500">
          {quotes.length} Quotes · {orders.length} Orders · {challans.length} Challans
        </div>
      </div>

      {notice && (
        <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      <form onSubmit={handleCreateQuote} className="grid grid-cols-1 md:grid-cols-6 gap-2">
        <input
          type="text"
          required
          value={clientName}
          onChange={(e) => setClientName(e.target.value)}
          placeholder="B2B Client Name *"
          className="md:col-span-2 px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
        />
        <input
          type="text"
          value={sku}
          onChange={(e) => setSku(e.target.value)}
          placeholder="SKU"
          className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
        />
        <input
          type="text"
          value={itemTitle}
          onChange={(e) => setItemTitle(e.target.value)}
          placeholder="Description"
          className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
        />
        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="number"
            min="1"
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
            className="px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
          />
          <input
            type="number"
            min="0"
            value={unitPriceINR}
            onChange={(e) => setUnitPriceINR(Number(e.target.value))}
            className="px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
          />
        </div>
        <button
          type="submit"
          style={{ backgroundColor: accentColor }}
          className="px-3 py-1.5 rounded-lg font-semibold text-neutral-950 cursor-pointer whitespace-nowrap shrink-0"
        >
          Create Sales Quote
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="space-y-2">
          <div className="font-mono text-[10px] uppercase font-bold text-neutral-500">1. Sales Quotations ({quotes.length})</div>
          {quotes.map((q) => (
            <div key={q.id} className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1.5">
              <div className="flex justify-between font-mono font-bold">
                <span>{q.quoteNumber}</span>
                <span className="tabular-nums">{formatINR(q.totalINR)}</span>
              </div>
              <div>{q.clientName}</div>
              {q.status !== 'converted' ? (
                <button
                  type="button"
                  onClick={async () => {
                    await authorizedFetch(`/api/sales/quotes/${q.id}/convert-order`, {
                      method: 'POST',
                      headers: { 'x-tenant-id': tenantId },
                    });
                    await loadPipeline();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-semibold cursor-pointer"
                >
                  <span>Convert to Sales Order</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              ) : (
                <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">CONVERTED TO SO</span>
              )}
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <div className="font-mono text-[10px] uppercase font-bold text-neutral-500">2. Confirmed Sales Orders ({orders.length})</div>
          {orders.map((o) => (
            <div key={o.id} className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1.5">
              <div className="flex justify-between font-mono font-bold">
                <span>{o.orderNumber}</span>
                <span className="tabular-nums">{formatINR(o.totalINR)}</span>
              </div>
              <div>{o.clientName}</div>
              <div className="flex flex-wrap gap-1.5">
                {o.status === 'confirmed' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await authorizedFetch(`/api/sales/orders/${o.id}/dispatch-challan`, {
                        method: 'POST',
                        headers: { 'x-tenant-id': tenantId },
                      });
                      await loadPipeline();
                    }}
                    className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] cursor-pointer"
                  >
                    Dispatch Challan
                  </button>
                )}
                {o.status !== 'invoiced' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await authorizedFetch(`/api/sales/orders/${o.id}/convert-invoice`, {
                        method: 'POST',
                        headers: { 'x-tenant-id': tenantId },
                      });
                      const d = await r.json().catch(() => ({}));
                      await loadPipeline();
                      if (onInvoiceCreated) onInvoiceCreated();
                      setNotice(`Converted ${o.orderNumber} into GST Invoice ${d.invoice?.invoiceNumber}.`);
                    }}
                    className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Bill Tax Invoice
                  </button>
                ) : (
                  <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                    INVOICED ({o.convertedInvoiceNumber})
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <div className="font-mono text-[10px] uppercase font-bold text-neutral-500">3. Delivery Challans ({challans.length})</div>
          {challans.map((dc) => (
            <div key={dc.id} className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1 font-mono text-[11px]">
              <div className="flex justify-between font-bold">
                <span>{dc.challanNumber}</span>
                <span>{dc.vehicleNumber}</span>
              </div>
              <div className="font-sans">{dc.clientName} · Ref {dc.orderNumber}</div>
              <div className="text-emerald-700 dark:text-emerald-400 uppercase text-[10px]">{dc.status}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 3. Procurement 3-Way Match (PO -> GRN -> Vendor Bill) & TDS Verification
// ---------------------------------------------------------------------------
export const ProcurementThreeWayMatchPanel: React.FC<{
  tenantId: string;
  purchaseOrders: Array<{
    id: string;
    poNumber: string;
    supplierName: string;
    status: string;
    items: Array<{ sku: string; title: string; quantity: number; unitCostINR: number }>;
  }>;
  accentColor?: string;
}> = ({ tenantId, purchaseOrders, accentColor = '#d97706' }) => {
  const [vendorBills, setVendorBills] = useState<VendorBillRecord[]>([]);
  const [selectedPoId, setSelectedPoId] = useState(purchaseOrders[0]?.id || '');
  const [billNumber, setBillNumber] = useState(`VB-${Date.now().toString().slice(-4)}`);
  const [billQty, setBillQty] = useState<number>(1);
  const [billUnitCost, setBillUnitCost] = useState<number>(0);
  const [tdsSection, setTdsSection] = useState<VendorBillRecord['tdsSection']>('194C (2%)');
  const [approveOverride, setApproveOverride] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedPo = purchaseOrders.find((p) => p.id === selectedPoId) || purchaseOrders[0];

  useEffect(() => {
    if (selectedPo?.items?.[0]) {
      setBillQty(selectedPo.items[0].quantity);
      setBillUnitCost(selectedPo.items[0].unitCostINR);
    }
  }, [selectedPo?.id]);

  const loadBills = async () => {
    try {
      const res = await authorizedFetch('/api/procurement/vendor-bills', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (res.ok) {
        const d = await res.json();
        setVendorBills(d.vendorBills || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadBills();
  }, [tenantId]);

  const handleSubmitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPo) {
      setNotice({ type: 'err', text: 'Create a Purchase Order first before recording a Vendor Bill.' });
      return;
    }
    const line = selectedPo.items[0] || { sku: 'SKU-GEN', title: 'Vendor Supply', quantity: 1, unitCostINR: 0 };
    const res = await authorizedFetch('/api/procurement/vendor-bills', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        poId: selectedPo.id,
        billNumber: billNumber.trim(),
        tdsSection,
        approveVarianceOverride: approveOverride,
        billItems: [{ sku: line.sku, title: line.title, quantity: billQty, unitCostINR: billUnitCost }],
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok && d.vendorBill) {
      await loadBills();
      setBillNumber(`VB-${Math.floor(1000 + Math.random() * 8999)}`);
      setNotice({
        type: d.vendorBill.matchStatus === 'matched' ? 'ok' : 'err',
        text: `Vendor Bill ${d.vendorBill.billNumber} 3-Way Match: ${d.vendorBill.matchStatus.toUpperCase()} · Net Payable ${formatINR(d.vendorBill.netPayableINR)} (TDS ${formatINR(d.vendorBill.tdsAmountINR)}).`,
      });
    } else {
      setNotice({ type: 'err', text: d.error || 'Unable to verify vendor bill.' });
    }
  };

  return (
    <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h4 className="font-bold text-sm flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4" style={{ color: accentColor }} />
            <span>Procurement 3-Way Matching (PO ↔ GRN ↔ Vendor Bill + TDS)</span>
          </h4>
          <p className="text-neutral-600 dark:text-neutral-400">
            Detects quantity or price variances before releasing Accounts Payable &amp; deducts Sec 194C/194J TDS automatically.
          </p>
        </div>
        <DataPortabilityBar
          label="Vendor Bills"
          count={vendorBills.length}
          onExportCsv={() =>
            exportToCsv('succezo-vendor-bills', vendorBills, [
              { key: 'billNumber', label: 'Bill #' },
              { key: 'poNumber', label: 'PO #' },
              { key: 'supplierName', label: 'Vendor' },
              { key: 'matchStatus', label: '3-Way Match' },
              { key: 'tdsSection', label: 'TDS Sec' },
              { key: 'tdsAmountINR', label: 'TDS INR' },
              { key: 'netPayableINR', label: 'Net Payable INR' },
            ])
          }
          onExportJson={() => exportToJson('succezo-vendor-bills', vendorBills)}
          compact
        />
      </div>

      {notice && (
        <div
          className={`p-2.5 rounded-lg border flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-300'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 text-amber-800 dark:text-amber-300'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmitBill} className="grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
        <div className="md:col-span-2">
          <label className="block font-mono text-[10px] text-neutral-500 mb-1">Source PO &amp; GRN</label>
          <select
            value={selectedPo?.id || ''}
            onChange={(e) => setSelectedPoId(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
          >
            {purchaseOrders.length === 0 ? (
              <option value="">No Purchase Orders Available</option>
            ) : (
              purchaseOrders.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.poNumber} · {p.supplierName} ({p.status})
                </option>
              ))
            )}
          </select>
        </div>
        <div>
          <label className="block font-mono text-[10px] text-neutral-500 mb-1">Vendor Bill #</label>
          <input
            type="text"
            required
            value={billNumber}
            onChange={(e) => setBillNumber(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
          />
        </div>
        <div>
          <label className="block font-mono text-[10px] text-neutral-500 mb-1">Billed Qty / Rate ₹</label>
          <div className="grid grid-cols-2 gap-1">
            <input
              type="number"
              min="1"
              value={billQty}
              onChange={(e) => setBillQty(Number(e.target.value))}
              className="px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
            />
            <input
              type="number"
              min="0"
              value={billUnitCost}
              onChange={(e) => setBillUnitCost(Number(e.target.value))}
              className="px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
            />
          </div>
        </div>
        <div>
          <label className="block font-mono text-[10px] text-neutral-500 mb-1">TDS Section</label>
          <select
            value={tdsSection}
            onChange={(e) => setTdsSection(e.target.value as any)}
            className="w-full px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
          >
            <option value="None">None (0%)</option>
            <option value="194C (1%)">194C (1%)</option>
            <option value="194C (2%)">194C (2%)</option>
            <option value="194J (10%)">194J (10%)</option>
            <option value="194H (5%)">194H (5%)</option>
          </select>
        </div>
        <button
          type="submit"
          style={{ backgroundColor: accentColor }}
          className="px-3 py-1.5 rounded-lg font-semibold text-neutral-950 cursor-pointer whitespace-nowrap shrink-0"
        >
          Verify 3-Way Match
        </button>
        <label className="md:col-span-6 flex items-center gap-2 font-mono text-[11px] cursor-pointer">
          <input
            type="checkbox"
            checked={approveOverride}
            onChange={(e) => setApproveOverride(e.target.checked)}
            className="accent-amber-500"
          />
          <span>Approve minor price/qty variance override if bill differs from PO</span>
        </label>
      </form>

      <div className="space-y-2">
        {vendorBills.map((vb) => (
          <div
            key={vb.id}
            className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"
          >
            <div>
              <strong>{vb.billNumber}</strong> · PO {vb.poNumber} · {vb.supplierName}
              <div className="text-[10px] text-neutral-500">
                Variance: {formatINR(vb.varianceINR)} · TDS ({vb.tdsSection}): {formatINR(vb.tdsAmountINR)}
              </div>
            </div>
            <div className="text-right">
              <div className="font-bold tabular-nums">{formatINR(vb.netPayableINR)}</div>
              <span
                className={`text-[10px] uppercase font-bold ${
                  vb.matchStatus === 'matched' || vb.matchStatus === 'approved_override'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600'
                }`}
              >
                {vb.matchStatus}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 4. Unified Damage, Scrap, Quarantine & Sales/Purchase RMA Returns
// ---------------------------------------------------------------------------
export const DamageReturnRmaPanel: React.FC<{
  tenantId: string;
  products: ProductItem[];
  onPostJournalEntry?: (entry: any) => Promise<void> | void;
  accentColor?: string;
}> = ({ tenantId, products, onPostJournalEntry, accentColor = '#d97706' }) => {
  const [records, setRecords] = useState<DamageReturnRecord[]>([]);
  const [returnType, setReturnType] = useState<DamageReturnType>('sales_return_rma');
  const [sku, setSku] = useState(products[0]?.sku || 'SKU-OPS-001');
  const [quantity, setQuantity] = useState(1);
  const [unitCostINR, setUnitCostINR] = useState(products[0]?.price || 15000);
  const [disposition, setDisposition] = useState<DamageDisposition>('quarantine');
  const [partyName, setPartyName] = useState('');
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadRecords = async () => {
    try {
      const res = await authorizedFetch('/api/erp/damage-returns', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (res.ok) {
        const d = await res.json();
        setRecords(d.records || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadRecords();
  }, [tenantId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const matchedProd = products.find((p) => p.sku === sku);
    const res = await authorizedFetch('/api/erp/damage-returns', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        returnType,
        sku,
        title: matchedProd?.title || sku,
        quantity,
        unitCostINR,
        gstRatePercent: 18,
        disposition,
        partyName: partyName.trim() || (returnType === 'warehouse_damage' ? 'Internal Warehouse' : 'Counterparty'),
        reason: reason.trim() || 'Damaged / Defective RMA',
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok && d.record) {
      if (d.journalEntry && onPostJournalEntry) {
        await onPostJournalEntry(d.journalEntry);
      }
      setPartyName('');
      setReason('');
      await loadRecords();
      setNotice({
        type: 'ok',
        text: `Posted ${d.record.noteNumber} (${d.record.disposition}) · Balanced GL Journal ${d.journalEntry?.entryNumber} posted (Total ${formatINR(d.record.totalValueINR)}).`,
      });
    } else {
      setNotice({ type: 'err', text: d.error || 'Unable to process damage / RMA return.' });
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h4 className="font-bold text-sm flex items-center gap-2">
            <RotateCcw className="w-4 h-4" style={{ color: accentColor }} />
            <span>Damage Write-Offs, Quarantine &amp; Sales/Purchase RMA Returns</span>
          </h4>
          <p className="text-neutral-600 dark:text-neutral-400">
            Atomically updates sellable/quarantine stock and posts balanced Credit Notes, Debit Notes &amp; Sec 17(5) ITC Reversals.
          </p>
        </div>
        <DataPortabilityBar
          label="Damage & RMA"
          count={records.length}
          onExportCsv={() =>
            exportToCsv('succezo-damage-returns', records, [
              { key: 'noteNumber', label: 'Note #' },
              { key: 'returnType', label: 'Type' },
              { key: 'sku', label: 'SKU' },
              { key: 'quantity', label: 'Qty' },
              { key: 'disposition', label: 'Disposition' },
              { key: 'totalValueINR', label: 'Total INR' },
            ])
          }
          onExportJson={() => exportToJson('succezo-damage-returns', records)}
          compact
        />
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg border flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 text-rose-800 dark:text-rose-300'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 grid grid-cols-1 md:grid-cols-6 gap-2.5"
      >
        <select
          value={returnType}
          onChange={(e) => setReturnType(e.target.value as DamageReturnType)}
          className="md:col-span-2 px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
        >
          <option value="sales_return_rma">Sales Return / Customer RMA (Credit Note)</option>
          <option value="purchase_return_rtv">Purchase Return to Vendor (Debit Note)</option>
          <option value="warehouse_damage">Warehouse Damage / Shrinkage Write-Off</option>
        </select>

        <select
          value={sku}
          onChange={(e) => {
            setSku(e.target.value);
            const found = products.find((p) => p.sku === e.target.value);
            if (found) setUnitCostINR(found.price);
          }}
          className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
        >
          {products.map((p) => (
            <option key={p.id} value={p.sku}>
              {p.sku} · {p.title}
            </option>
          ))}
        </select>

        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="number"
            min="1"
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            className="px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
          />
          <input
            type="number"
            min="0"
            value={unitCostINR}
            onChange={(e) => setUnitCostINR(Number(e.target.value))}
            className="px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
          />
        </div>

        <select
          value={disposition}
          onChange={(e) => setDisposition(e.target.value as DamageDisposition)}
          className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
        >
          <option value="quarantine">Quarantine Hold</option>
          <option value="restock">Restock to Sellable</option>
          <option value="scrap">Scrap / Write-Off</option>
          <option value="vendor_return">Return to Vendor</option>
        </select>

        <input
          type="text"
          value={partyName}
          onChange={(e) => setPartyName(e.target.value)}
          placeholder="Customer / Vendor / Hub"
          className="px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
        />

        <input
          type="text"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Damage / Defect Reason *"
          className="md:col-span-4 px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
        />
        <button
          type="submit"
          style={{ backgroundColor: accentColor }}
          className="md:col-span-2 px-4 py-1.5 rounded-lg font-semibold text-neutral-950 cursor-pointer whitespace-nowrap shrink-0"
        >
          Post RMA / Damage &amp; GL Journal
        </button>
      </form>

      <div className="space-y-2">
        {records.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 text-neutral-500">
            No damage write-offs or RMA returns recorded yet.
          </div>
        ) : (
          records.map((rec) => (
            <div
              key={rec.id}
              className="p-3 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"
            >
              <div>
                <strong>{rec.noteNumber}</strong> · {rec.returnType} · {rec.sku} × {rec.quantity} ({rec.disposition}) ·{' '}
                <span className="font-sans">{rec.partyName}</span>
                <div className="font-sans text-neutral-500">{rec.reason}</div>
              </div>
              <div className="text-right tabular-nums">
                <div className="font-bold">{formatINR(rec.totalValueINR)}</div>
                <div className="text-[10px] text-neutral-500">GST Adj: {formatINR(rec.gstReversalINR)}</div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
