import React, { useEffect, useMemo, useState } from 'react';
import {
  Gem,
  Scale,
  Coins,
  Plus,
  CheckCircle2,
  Receipt,
  Trash2,
} from 'lucide-react';
import { VerticalOperationalRecord, WorkspaceDataMode } from '../../types';
import { useVerticalDomainRecords } from './verticalRecordsClient';
import {
  consumePendingQuickActionForTab,
  QuickActionShortcut,
} from '../../utils/sectorModuleCustomization';

interface JewelleryBullionKarigarModuleProps {
  tenantId: string;
  dataMode?: WorkspaceDataMode;
  accentColor?: string;
  onPostToLedger?: (summary: { title: string; amountINR: number; partyName: string }) => void;
}

const JEWELLERY_SAMPLES: Array<Omit<VerticalOperationalRecord, 'tenantId' | 'createdAt' | 'updatedAt'>> = [
  {
    id: 'vrt-jwl-101',
    domain: 'jewellery_bullion',
    subType: 'huid_inventory',
    referenceCode: 'HUID-8K92M1',
    title: '22K Temple Antique Choker Necklace · BIS 916',
    partyName: 'Showroom Vault Tray A3',
    status: 'hallmarked_ready',
    amountINR: 318450,
    taxRatePercent: 3,
    metadata: {
      purity: '22K (91.6%)',
      grossWtGrams: 41.8,
      stoneWtGrams: 2.3,
      netWtGrams: 39.5,
      makingChargePct: 12,
      bullionRate24K: 7650,
    },
  },
  {
    id: 'vrt-jwl-201',
    domain: 'jewellery_bullion',
    subType: 'karigar_ledger',
    referenceCode: 'KRG-404',
    title: 'Custom Bridal Bangle Set · 24K Bullion Issue (38.00g)',
    partyName: 'Master Karigar · Harishankar & Sons',
    status: 'issued_to_karigar',
    amountINR: 290700,
    taxRatePercent: 3,
    metadata: {
      fineGoldIssuedGrams: 38.0,
      fineGoldReturnedGrams: 0,
      wastageAllowedPct: 2.2,
      makingRatePerGram: 450,
    },
  },
  {
    id: 'vrt-jwl-301',
    domain: 'jewellery_bullion',
    subType: 'bullion_scheme',
    referenceCode: 'GS-11M-082',
    title: '11-Month Swarna Samriddhi Advance Scheme (₹15,000/mo)',
    partyName: 'Smt. Anitha Padmanabhan',
    status: 'installment_active',
    amountINR: 120000,
    taxRatePercent: 3,
    metadata: {
      monthsPaid: 8,
      totalMonths: 11,
      lockedGoldGrams: 16.42,
    },
  },
];

const PURITY_FACTORS: Record<string, number> = {
  '24K': 0.999,
  '22K': 0.916,
  '18K': 0.75,
  '925 Silver': 0.925,
};

export const JewelleryBullionKarigarModule: React.FC<JewelleryBullionKarigarModuleProps> = ({
  tenantId,
  dataMode = 'demo_sandbox',
  accentColor = '#b45309',
  onPostToLedger,
}) => {
  const [subView, setSubView] = useState<'huid_inventory' | 'karigar_ledger' | 'bullion_scheme'>('huid_inventory');
  const [notice, setNotice] = useState<string | null>(null);

  const [formHuid, setFormHuid] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formParty, setFormParty] = useState('');
  const [formPurity, setFormPurity] = useState<'24K' | '22K' | '18K' | '925 Silver'>('22K');
  const [formGrossWt, setFormGrossWt] = useState('24.50');
  const [formStoneWt, setFormStoneWt] = useState('1.20');
  const [formRate24K, setFormRate24K] = useState('7650');
  const [formMakingPct, setFormMakingPct] = useState('11');

  useEffect(() => {
    const applyShortcut = (sc: QuickActionShortcut) => {
      if (sc.targetTab !== 'jewellery_bullion') return;
      if (sc.subViewHint === 'huid_inventory' || sc.subViewHint === 'karigar_ledger' || sc.subViewHint === 'bullion_scheme') {
        setSubView(sc.subViewHint);
      }
      if (sc.defaultRefPrefix) {
        setFormHuid(`${sc.defaultRefPrefix}${Math.floor(100 + Math.random() * 899)}`);
      }
      if (sc.defaultTitleHint) {
        setFormTitle(sc.defaultTitleHint);
      }
      setNotice(`Quick Action primed: ${sc.label}. Verify weights & purity to record.`);
    };

    const pending = consumePendingQuickActionForTab('jewellery_bullion');
    if (pending) applyShortcut(pending);

    const onEvent = (e: Event) => {
      const detail = (e as CustomEvent<QuickActionShortcut>).detail;
      if (detail) applyShortcut(detail);
    };
    window.addEventListener('succezo:quick-action', onEvent);
    return () => window.removeEventListener('succezo:quick-action', onEvent);
  }, []);

  const { records, loading, saving, createRecord, updateRecord, removeRecord } = useVerticalDomainRecords({
    tenantId,
    domain: 'jewellery_bullion',
    dataMode,
    starterSamples: JEWELLERY_SAMPLES,
  });

  const liveQuote = useMemo(() => {
    const gross = Math.max(0, Number(formGrossWt || 0));
    const stone = Math.min(gross, Math.max(0, Number(formStoneWt || 0)));
    const netWt = Number((gross - stone).toFixed(3));
    const purityFactor = PURITY_FACTORS[formPurity] ?? 0.916;
    const fineGoldWt = Number((netWt * purityFactor).toFixed(3));
    const rate24K = Math.max(0, Number(formRate24K || 0));
    const metalValue = Number((fineGoldWt * rate24K).toFixed(2));
    const makingCharges = Number(((metalValue * Math.max(0, Number(formMakingPct || 0))) / 100).toFixed(2));
    const taxableTotal = Number((metalValue + makingCharges).toFixed(2));
    const gst3Pct = Number((taxableTotal * 0.03).toFixed(2));
    const grandTotal = Number((taxableTotal + gst3Pct).toFixed(2));
    return { netWt, fineGoldWt, metalValue, makingCharges, taxableTotal, gst3Pct, grandTotal };
  }, [formGrossWt, formMakingPct, formPurity, formRate24K, formStoneWt]);

  const visibleRecords = useMemo(
    () => records.filter((r) => r.subType === subView),
    [records, subView]
  );

  const metrics = useMemo(() => {
    const huidCount = records.filter((r) => r.subType === 'huid_inventory').length;
    const karigarFineIssued = records
      .filter((r) => r.subType === 'karigar_ledger' && r.status !== 'settled')
      .reduce((s, r) => s + Number(r.metadata?.fineGoldIssuedGrams || 0), 0);
    const totalVaultValue = records.reduce((s, r) => s + Number(r.amountINR || 0), 0);
    return { huidCount, karigarFineIssued: Number(karigarFineIssued.toFixed(2)), totalVaultValue };
  }, [records]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const defaultStatus =
      subView === 'karigar_ledger'
        ? 'issued_to_karigar'
        : subView === 'bullion_scheme'
        ? 'installment_active'
        : 'hallmarked_ready';
    const res = await createRecord({
      subType: subView,
      referenceCode: formHuid.trim() || undefined,
      title: formTitle.trim(),
      partyName:
        formParty.trim() ||
        (subView === 'karigar_ledger' ? 'Master Karigar Desk' : subView === 'bullion_scheme' ? 'Scheme Member' : 'Showroom Counter'),
      status: defaultStatus,
      amountINR: liveQuote.taxableTotal,
      taxRatePercent: 3,
      metadata: {
        purity: formPurity,
        grossWtGrams: Number(formGrossWt || 0),
        stoneWtGrams: Number(formStoneWt || 0),
        netWtGrams: liveQuote.netWt,
        fineGoldIssuedGrams: liveQuote.fineGoldWt,
        bullionRate24K: Number(formRate24K || 0),
        makingChargePct: Number(formMakingPct || 0),
        gst3PctINR: liveQuote.gst3Pct,
      },
    });
    if (res) {
      setFormTitle('');
      setFormParty('');
      setFormHuid('');
      setNotice(`Added ${res.record.referenceCode} (${liveQuote.netWt}g Net / ${liveQuote.fineGoldWt}g Fine) with 3% GST valuation.`);
    }
  };

  const handleAdvance = async (rec: VerticalOperationalRecord) => {
    let nextStatus = 'settled';
    if (rec.subType === 'karigar_ledger') {
      nextStatus = rec.status === 'issued_to_karigar' ? 'ornament_returned' : 'settled';
    } else if (rec.subType === 'huid_inventory') {
      nextStatus = rec.status === 'hallmarked_ready' ? 'allocated_patron' : 'settled';
    } else {
      nextStatus = rec.status === 'installment_active' ? 'matured_redeemable' : 'settled';
    }
    await updateRecord(rec.id, { status: nextStatus });
    if (nextStatus === 'settled') {
      onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
    }
    setNotice(`Updated ${rec.referenceCode} -> ${nextStatus.replace(/_/g, ' ')}.`);
  };

  const handlePost3PctInvoice = async (rec: VerticalOperationalRecord) => {
    await createRecord({
      subType: rec.subType,
      referenceCode: `${rec.referenceCode}-GST3`,
      title: `3% GST Hallmarked Tax Bill: ${rec.title}`,
      partyName: rec.partyName,
      status: 'settled',
      amountINR: rec.amountINR,
      taxRatePercent: 3,
      postInvoice: true,
      metadata: { ...rec.metadata, settledRef: rec.referenceCode },
    });
    onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
    setNotice(`Issued 3% Bullion GST invoice (₹${rec.amountINR.toLocaleString('en-IN')}) for ${rec.referenceCode}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
            Jewellery Hallmarking, Bullion &amp; Karigar Ledger
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            BIS HUID registry, 24K/22K/18K fine weight conversion, karigar metal issue &amp; wastage, and 3% bullion GST billing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shrink-0">
          {[
            { id: 'huid_inventory', label: 'HUID Stock & Quotes', icon: Gem },
            { id: 'karigar_ledger', label: 'Karigar Metal Ledger', icon: Scale },
            { id: 'bullion_scheme', label: '11-Month Gold Schemes', icon: Coins },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id as typeof subView)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">HUID Tagged Pieces</div>
          <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            {metrics.huidCount}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">Gold with Karigars (Fine)</div>
          <div className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
            {metrics.karigarFineIssued} g
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">Portfolio Bullion Value</div>
          <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            ₹{metrics.totalVaultValue.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-mono underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Interactive Purity & Making Calculator Form */}
      <form
        onSubmit={handleAdd}
        className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            Live Caratage, Net Weight &amp; 3% Bullion GST Calculator
          </span>
          <span className="font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
            Net: <strong>{liveQuote.netWt}g</strong> · Fine 24K: <strong>{liveQuote.fineGoldWt}g</strong> · Taxable:{' '}
            <strong>₹{liveQuote.taxableTotal.toLocaleString('en-IN')}</strong> · +3% GST:{' '}
            <strong className="text-amber-700 dark:text-amber-400">₹{liveQuote.grandTotal.toLocaleString('en-IN')}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
          <input
            type="text"
            value={formHuid}
            onChange={(e) => setFormHuid(e.target.value)}
            placeholder={subView === 'huid_inventory' ? 'HUID Code' : 'Ledger Ref'}
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
          />
          <input
            type="text"
            required
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Ornament / Bullion Description (e.g. 22K Kundan Bangles)"
            className="md:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
          <input
            type="text"
            value={formParty}
            onChange={(e) => setFormParty(e.target.value)}
            placeholder={subView === 'karigar_ledger' ? 'Karigar Name' : 'Patron / Vault Tray'}
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
          <select
            value={formPurity}
            onChange={(e) => setFormPurity(e.target.value as typeof formPurity)}
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
          >
            <option value="22K">22K (91.6%)</option>
            <option value="24K">24K (99.9%)</option>
            <option value="18K">18K (75.0%)</option>
            <option value="925 Silver">925 Silver</option>
          </select>
          <button
            type="submit"
            disabled={saving}
            style={{ backgroundColor: accentColor }}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold hover:brightness-110 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Add Tag / Entry'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500">Gross Wt (g)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={formGrossWt}
              onChange={(e) => setFormGrossWt(e.target.value)}
              className="w-20 text-right font-mono tabular-nums bg-transparent focus:outline-none"
            />
          </label>
          <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500">Stone Wt (g)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={formStoneWt}
              onChange={(e) => setFormStoneWt(e.target.value)}
              className="w-20 text-right font-mono tabular-nums bg-transparent focus:outline-none"
            />
          </label>
          <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500">24K Rate ₹/g</span>
            <input
              type="number"
              min={0}
              value={formRate24K}
              onChange={(e) => setFormRate24K(e.target.value)}
              className="w-20 text-right font-mono tabular-nums bg-transparent focus:outline-none"
            />
          </label>
          <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500">Making %</span>
            <input
              type="number"
              min={0}
              step="0.5"
              value={formMakingPct}
              onChange={(e) => setFormMakingPct(e.target.value)}
              className="w-16 text-right font-mono tabular-nums bg-transparent focus:outline-none"
            />
          </label>
        </div>
      </form>

      {/* Records Grid */}
      {loading ? (
        <div className="p-6 text-xs font-mono text-neutral-500">Loading hallmarked jewellery &amp; bullion records...</div>
      ) : visibleRecords.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
          No records in this jewellery view yet. Add a piece, karigar metal issue, or gold scheme above.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleRecords.map((rec) => (
            <div
              key={rec.id}
              className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-neutral-500">
                    {rec.referenceCode} · <span className="uppercase">{rec.status.replace(/_/g, ' ')}</span>
                  </div>
                  <div className="text-sm font-bold text-neutral-950 dark:text-neutral-100 mt-0.5">{rec.title}</div>
                  <div className="text-xs text-neutral-600 dark:text-neutral-400">{rec.partyName}</div>
                </div>
                <div className="text-right font-mono tabular-nums text-sm font-bold text-neutral-950 dark:text-white shrink-0">
                  ₹{Number(rec.amountINR || 0).toLocaleString('en-IN')}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                {rec.metadata?.purity && <span>Purity: {String(rec.metadata.purity)}</span>}
                {rec.metadata?.netWtGrams !== undefined && <span>Net Wt: {String(rec.metadata.netWtGrams)}g</span>}
                {rec.metadata?.fineGoldIssuedGrams !== undefined && (
                  <span>Fine Gold: {String(rec.metadata.fineGoldIssuedGrams)}g</span>
                )}
              </div>

              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleAdvance(rec)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Advance Status</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePost3PctInvoice(rec)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Issue 3% GST Bill</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void removeRecord(rec.id)}
                  className="p-1.5 rounded-md text-neutral-500 hover:text-rose-600 cursor-pointer"
                  aria-label="Delete jewellery record"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
