import React, { useEffect, useMemo, useState } from 'react';
import {
  HardHat,
  Building2,
  ClipboardList,
  Plus,
  CheckCircle2,
  Receipt,
  Trash2,
  Search,
} from 'lucide-react';
import { VerticalOperationalRecord, WorkspaceDataMode } from '../../types';
import { useVerticalDomainRecords } from './verticalRecordsClient';
import {
  consumePendingQuickActionForTab,
  QuickActionShortcut,
} from '../../utils/sectorModuleCustomization';

interface RealEstateConstructionBoqModuleProps {
  tenantId: string;
  dataMode?: WorkspaceDataMode;
  accentColor?: string;
  onPostToLedger?: (summary: { title: string; amountINR: number; partyName: string }) => void;
}

const CONSTRUCTION_BOQ_SAMPLES: Array<Omit<VerticalOperationalRecord, 'tenantId' | 'createdAt' | 'updatedAt'>> = [
  {
    id: 'vrt-boq-101',
    domain: 'real_estate_boq',
    subType: 'contractor_ra',
    referenceCode: 'RA-BILL-04',
    title: 'Tower B · 4th Floor Slab RCC & Rebar Fixing Measurement',
    partyName: 'Shakti Civil Contractors LLP',
    status: 'engineer_certified',
    amountINR: 1280000,
    taxRatePercent: 18,
    metadata: {
      siteName: 'Greenview Residency Phase II',
      retentionPct: 5,
      tds194CPct: 2,
      netPayableINR: 1190400,
      retentionHeldINR: 64000,
    },
  },
  {
    id: 'vrt-boq-201',
    domain: 'real_estate_boq',
    subType: 'boq_budget',
    referenceCode: 'BOQ-MAT-09',
    title: 'Fe550D TMT Steel Bars (42 MT) & OPC 53 Grade Cement',
    partyName: 'Site Store · Plot Sector 14',
    status: 'approved_indent',
    amountINR: 2840000,
    taxRatePercent: 18,
    metadata: {
      sanctionedQty: '45 MT',
      issuedQty: '42 MT',
      variancePct: -6.7,
      costHead: 'Structural Steel & Concrete',
    },
  },
  {
    id: 'vrt-boq-301',
    domain: 'real_estate_boq',
    subType: 'rera_allotment',
    referenceCode: 'UNIT-B-704',
    title: '3BHK Corner Residence · Plinth to 7th Slab Demand Note',
    partyName: 'Meenakshi & Vivek Kulkarni',
    status: 'demand_issued',
    amountINR: 1850000,
    taxRatePercent: 5,
    metadata: {
      reraRegNo: 'PRM/KA/RERA/1251/446',
      carpetSqFt: 1480,
      stagePct: 65,
      balanceDemandsLeft: 3,
    },
  },
];

export const RealEstateConstructionBoqModule: React.FC<RealEstateConstructionBoqModuleProps> = ({
  tenantId,
  dataMode = 'demo_sandbox',
  accentColor = '#b45309',
  onPostToLedger,
}) => {
  const [subView, setSubView] = useState<'contractor_ra' | 'boq_budget' | 'rera_allotment'>('contractor_ra');
  const [searchQuery, setSearchQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const [formRef, setFormRef] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formParty, setFormParty] = useState('');
  const [formGrossValue, setFormGrossValue] = useState('850000');
  const [formRetentionPct, setFormRetentionPct] = useState('5');
  const [formTdsPct, setFormTdsPct] = useState('2');

  useEffect(() => {
    const applyShortcut = (sc: QuickActionShortcut) => {
      if (sc.targetTab !== 'real_estate_boq') return;
      if (sc.subViewHint === 'contractor_ra' || sc.subViewHint === 'boq_budget' || sc.subViewHint === 'rera_allotment') {
        setSubView(sc.subViewHint);
      }
      if (sc.defaultRefPrefix) {
        setFormRef(`${sc.defaultRefPrefix}${Math.floor(10 + Math.random() * 89)}`);
      }
      if (sc.defaultTitleHint) {
        setFormTitle(sc.defaultTitleHint);
      }
      setNotice(`Quick Action primed: ${sc.label}. Complete figures and save.`);
    };

    const pending = consumePendingQuickActionForTab('real_estate_boq');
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
    domain: 'real_estate_boq',
    dataMode,
    starterSamples: CONSTRUCTION_BOQ_SAMPLES,
  });

  const raMath = useMemo(() => {
    const gross = Math.max(0, Number(formGrossValue || 0));
    const retRate = subView === 'contractor_ra' ? Math.max(0, Number(formRetentionPct || 0)) : 0;
    const tdsRate = subView === 'contractor_ra' ? Math.max(0, Number(formTdsPct || 0)) : 0;
    const retentionINR = Number(((gross * retRate) / 100).toFixed(2));
    const tdsINR = Number(((gross * tdsRate) / 100).toFixed(2));
    const netPayableINR = Number((gross - retentionINR - tdsINR).toFixed(2));
    return { gross, retentionINR, tdsINR, netPayableINR };
  }, [formGrossValue, formRetentionPct, formTdsPct, subView]);

  const visibleRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (rec.subType !== subView) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.referenceCode.toLowerCase().includes(q) ||
        rec.partyName.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, subView]);

  const summaryKpis = useMemo(() => {
    const totalCertified = records
      .filter((r) => r.subType === 'contractor_ra')
      .reduce((s, r) => s + Number(r.amountINR || 0), 0);
    const totalRetentionHeld = records
      .filter((r) => r.subType === 'contractor_ra')
      .reduce((s, r) => s + Number(r.metadata?.retentionHeldINR || 0), 0);
    const totalReraDemand = records
      .filter((r) => r.subType === 'rera_allotment')
      .reduce((s, r) => s + Number(r.amountINR || 0), 0);
    const totalBoqBudget = records
      .filter((r) => r.subType === 'boq_budget')
      .reduce((s, r) => s + Number(r.amountINR || 0), 0);
    return { totalCertified, totalRetentionHeld, totalReraDemand, totalBoqBudget };
  }, [records]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const defaultStatus =
      subView === 'contractor_ra' ? 'measured' : subView === 'boq_budget' ? 'approved_indent' : 'demand_issued';
    const taxRate = subView === 'rera_allotment' ? 5 : 18;
    const res = await createRecord({
      subType: subView,
      referenceCode: formRef.trim() || undefined,
      title: formTitle.trim(),
      partyName: formParty.trim() || (subView === 'rera_allotment' ? 'Allottee Homebuyer' : 'Site Subcontractor'),
      status: defaultStatus,
      amountINR: raMath.gross,
      taxRatePercent: taxRate,
      metadata: {
        retentionPct: Number(formRetentionPct || 0),
        tds194CPct: Number(formTdsPct || 0),
        retentionHeldINR: raMath.retentionINR,
        tdsDeductedINR: raMath.tdsINR,
        netPayableINR: raMath.netPayableINR,
      },
    });
    if (res) {
      setFormTitle('');
      setFormParty('');
      setFormRef('');
      setNotice(
        `Recorded ${res.record.referenceCode} (₹${raMath.gross.toLocaleString('en-IN')}${
          subView === 'contractor_ra' ? ` · Net Payable ₹${raMath.netPayableINR.toLocaleString('en-IN')}` : ''
        }).`
      );
    }
  };

  const handleProgressStatus = async (rec: VerticalOperationalRecord) => {
    let nextStatus = 'settled';
    if (rec.subType === 'contractor_ra') {
      nextStatus =
        rec.status === 'measured'
          ? 'engineer_certified'
          : rec.status === 'engineer_certified'
          ? 'retention_held'
          : 'settled';
    } else if (rec.subType === 'boq_budget') {
      nextStatus = rec.status === 'approved_indent' ? 'site_received' : 'settled';
    } else {
      nextStatus = rec.status === 'demand_issued' ? 'part_collected' : 'settled';
    }
    await updateRecord(rec.id, { status: nextStatus });
    if (nextStatus === 'settled') {
      onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
    }
    setNotice(`Updated ${rec.referenceCode} to "${nextStatus.replace(/_/g, ' ')}".`);
  };

  const handleCertifyAndPost = async (rec: VerticalOperationalRecord) => {
    const netAmt = Number(rec.metadata?.netPayableINR || rec.amountINR);
    await createRecord({
      subType: rec.subType,
      referenceCode: `${rec.referenceCode}-CERT`,
      title: `Certified Settlement: ${rec.title}`,
      partyName: rec.partyName,
      status: 'settled',
      amountINR: netAmt,
      taxRatePercent: rec.taxRatePercent ?? 18,
      postInvoice: true,
      metadata: { ...rec.metadata, originalRef: rec.referenceCode },
    });
    onPostToLedger?.({ title: rec.title, amountINR: netAmt, partyName: rec.partyName });
    setNotice(`Posted ₹${netAmt.toLocaleString('en-IN')} (${rec.referenceCode}) to GST & Project GL.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
            Real Estate, Construction &amp; Contractor BOQ
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Contractor RA bills with 5% retention &amp; Sec 194C TDS, site BOQ variance indents, and RERA demand ledgers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shrink-0">
          {[
            { id: 'contractor_ra', label: 'Contractor RA Bills', icon: HardHat },
            { id: 'boq_budget', label: 'BOQ Site Indents', icon: ClipboardList },
            { id: 'rera_allotment', label: 'RERA Unit Ledger', icon: Building2 },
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

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">RA Certified Gross</div>
          <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            ₹{summaryKpis.totalCertified.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">Retention Held</div>
          <div className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
            ₹{summaryKpis.totalRetentionHeld.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">BOQ Material Spend</div>
          <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            ₹{summaryKpis.totalBoqBudget.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">RERA Demands</div>
          <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            ₹{summaryKpis.totalReraDemand.toLocaleString('en-IN')}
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

      {/* Creation Form with Retention + 194C Live Calculator */}
      <form
        onSubmit={handleAdd}
        className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            {subView === 'contractor_ra'
              ? 'Certify New Subcontractor RA Bill'
              : subView === 'boq_budget'
              ? 'Log BOQ Site Material Indent'
              : 'Issue RERA Unit Booking / Milestone Demand'}
          </span>
          {subView === 'contractor_ra' && (
            <span className="font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
              Retention: <strong>₹{raMath.retentionINR.toLocaleString('en-IN')}</strong> · TDS 194C:{' '}
              <strong>₹{raMath.tdsINR.toLocaleString('en-IN')}</strong> · Net Payable:{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">₹{raMath.netPayableINR.toLocaleString('en-IN')}</strong>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
          <input
            type="text"
            value={formRef}
            onChange={(e) => setFormRef(e.target.value)}
            placeholder={subView === 'rera_allotment' ? 'Unit# (T2-904)' : subView === 'boq_budget' ? 'BOQ# (BOQ-14)' : 'RA# (RA-05)'}
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
          />
          <input
            type="text"
            required
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Milestone / BOQ Item / Apartment Demand Description"
            className="md:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
          <input
            type="text"
            value={formParty}
            onChange={(e) => setFormParty(e.target.value)}
            placeholder={subView === 'rera_allotment' ? 'Homebuyer Name' : 'Contractor / Site Name'}
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
          <input
            type="number"
            min={0}
            value={formGrossValue}
            onChange={(e) => setFormGrossValue(e.target.value)}
            placeholder="Gross INR"
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono tabular-nums"
          />
          <button
            type="submit"
            disabled={saving}
            style={{ backgroundColor: accentColor }}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold hover:brightness-110 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Add Entry'}</span>
          </button>
        </div>

        {subView === 'contractor_ra' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
              <span className="text-neutral-500">Retention Holdback %</span>
              <input
                type="number"
                min={0}
                max={20}
                step="0.5"
                value={formRetentionPct}
                onChange={(e) => setFormRetentionPct(e.target.value)}
                className="w-20 text-right font-mono tabular-nums bg-transparent focus:outline-none"
              />
            </label>
            <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
              <span className="text-neutral-500">Sec 194C TDS %</span>
              <input
                type="number"
                min={0}
                max={10}
                step="0.5"
                value={formTdsPct}
                onChange={(e) => setFormTdsPct(e.target.value)}
                className="w-20 text-right font-mono tabular-nums bg-transparent focus:outline-none"
              />
            </label>
          </div>
        )}
      </form>

      {/* Search Bar */}
      <div className="relative w-full sm:w-80">
        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter site, RA bill, contractor, or RERA unit..."
          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
        />
      </div>

      {/* Records */}
      {loading ? (
        <div className="p-6 text-xs font-mono text-neutral-500">Loading BOQ &amp; site records...</div>
      ) : visibleRecords.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
          No entries yet for this construction ledger view. Use the form above to log your first entry.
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

              {rec.subType === 'contractor_ra' && (
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                  <span>Retention: ₹{Number(rec.metadata?.retentionHeldINR || 0).toLocaleString('en-IN')}</span>
                  <span>Net Payable: ₹{Number(rec.metadata?.netPayableINR || rec.amountINR).toLocaleString('en-IN')}</span>
                </div>
              )}

              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleProgressStatus(rec)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Advance Milestone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCertifyAndPost(rec)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Certify &amp; Post GL</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void removeRecord(rec.id)}
                  className="p-1.5 rounded-md text-neutral-500 hover:text-rose-600 cursor-pointer"
                  aria-label="Delete construction record"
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
