import React, { useEffect, useMemo, useState } from 'react';
import {
  Factory,
  Layers,
  Wrench,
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

interface ManufacturingBomModuleProps {
  tenantId: string;
  dataMode?: WorkspaceDataMode;
  accentColor?: string;
  onPostToLedger?: (summary: { title: string; amountINR: number; partyName: string }) => void;
}

const MANUFACTURING_SAMPLES: Array<Omit<VerticalOperationalRecord, 'tenantId' | 'createdAt' | 'updatedAt'>> = [
  {
    id: 'vrt-mfg-101',
    domain: 'manufacturing_bom',
    subType: 'bom_recipes',
    referenceCode: 'BOM-PUMP-4HP',
    title: '4HP Submersible Pump Assembly · Copper Winding + SS Impeller',
    partyName: 'Standard Plant Recipe v2.4',
    status: 'active_recipe',
    amountINR: 8450,
    taxRatePercent: 18,
    metadata: {
      rawCostINR: 6900,
      conversionINR: 1550,
      expectedYieldPct: 98.2,
      scrapRatePct: 1.8,
      componentsCount: 9,
    },
  },
  {
    id: 'vrt-mfg-201',
    domain: 'manufacturing_bom',
    subType: 'work_orders',
    referenceCode: 'WO-2026-418',
    title: 'Batch 50 Units · Smart Inverter Cabinet Powder Coat',
    partyName: 'Assembly Bay 02 (Shift A)',
    status: 'in_production',
    amountINR: 142500,
    taxRatePercent: 18,
    metadata: {
      plannedQty: 50,
      producedQty: 42,
      scrapQty: 1,
      rawCostINR: 118000,
      supervisor: 'R. Kulkarni',
    },
  },
  {
    id: 'vrt-mfg-202',
    domain: 'manufacturing_bom',
    subType: 'work_orders',
    referenceCode: 'WO-2026-412',
    title: 'Batch 120 Units · Corrugated Export Master Cartons',
    partyName: 'Packaging Press Line 01',
    status: 'qc_passed',
    amountINR: 48600,
    taxRatePercent: 18,
    metadata: {
      plannedQty: 120,
      producedQty: 119,
      scrapQty: 1,
      rawCostINR: 36400,
      supervisor: 'S. Deshmukh',
    },
  },
  {
    id: 'vrt-mfg-301',
    domain: 'manufacturing_bom',
    subType: 'job_work',
    referenceCode: 'JW-ITC04-88',
    title: 'CNC Precision Turning & Heat Treatment Job-Work',
    partyName: 'Bharat CNC Jobbers Pvt Ltd',
    status: 'raw_dispatched',
    amountINR: 34200,
    taxRatePercent: 12,
    metadata: {
      challanNo: 'ITC04-8821',
      sentWeightKg: 420,
      returnedWeightKg: 0,
      processLossLimitPct: 2.5,
    },
  },
];

export const ManufacturingBomModule: React.FC<ManufacturingBomModuleProps> = ({
  tenantId,
  dataMode = 'demo_sandbox',
  accentColor = '#334155',
  onPostToLedger,
}) => {
  const [subView, setSubView] = useState<'work_orders' | 'bom_recipes' | 'job_work'>('work_orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [notice, setNotice] = useState<string | null>(null);

  const [formRef, setFormRef] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formParty, setFormParty] = useState('');
  const [formPlannedQty, setFormPlannedQty] = useState('50');
  const [formRawCost, setFormRawCost] = useState('45000');
  const [formOverhead, setFormOverhead] = useState('8500');
  const [formScrapPct, setFormScrapPct] = useState('2.0');

  useEffect(() => {
    const applyShortcut = (sc: QuickActionShortcut) => {
      if (sc.targetTab !== 'manufacturing_bom') return;
      if (sc.subViewHint === 'work_orders' || sc.subViewHint === 'bom_recipes' || sc.subViewHint === 'job_work') {
        setSubView(sc.subViewHint);
      }
      if (sc.defaultRefPrefix) {
        setFormRef(`${sc.defaultRefPrefix}${Math.floor(100 + Math.random() * 900)}`);
      }
      if (sc.defaultTitleHint) {
        setFormTitle(sc.defaultTitleHint);
      }
      setNotice(`Quick Action primed: ${sc.label}. Complete details and save.`);
    };

    const pending = consumePendingQuickActionForTab('manufacturing_bom');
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
    domain: 'manufacturing_bom',
    dataMode,
    starterSamples: MANUFACTURING_SAMPLES,
  });

  const computedTotalCost = useMemo(() => {
    const raw = Math.max(0, Number(formRawCost || 0));
    const conv = Math.max(0, Number(formOverhead || 0));
    const scrap = Math.max(0, Number(formScrapPct || 0));
    return Number(((raw + conv) * (1 + scrap / 100)).toFixed(2));
  }, [formOverhead, formRawCost, formScrapPct]);

  const computedUnitCost = useMemo(() => {
    const qty = Math.max(1, Number(formPlannedQty || 1));
    return Number((computedTotalCost / qty).toFixed(2));
  }, [computedTotalCost, formPlannedQty]);

  const visibleRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (rec.subType !== subView) return false;
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.referenceCode.toLowerCase().includes(q) ||
        rec.partyName.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, statusFilter, subView]);

  const kpiStats = useMemo(() => {
    const allWork = records.filter((r) => r.subType === 'work_orders');
    const totalPlanned = allWork.reduce((s, r) => s + Number(r.metadata?.plannedQty || 0), 0);
    const totalProduced = allWork.reduce((s, r) => s + Number(r.metadata?.producedQty || 0), 0);
    const yieldPct = totalPlanned > 0 ? Number(((totalProduced / totalPlanned) * 100).toFixed(1)) : 98.4;
    const wipValuation = records
      .filter((r) => r.status !== 'settled' && r.status !== 'dispatched')
      .reduce((s, r) => s + Number(r.amountINR || 0), 0);
    return {
      activeOrders: allWork.length,
      yieldPct,
      wipValuation,
      bomCount: records.filter((r) => r.subType === 'bom_recipes').length,
    };
  }, [records]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const initialStatus =
      subView === 'bom_recipes' ? 'active_recipe' : subView === 'job_work' ? 'raw_dispatched' : 'planned';
    const qty = Math.max(1, Number(formPlannedQty || 1));
    const res = await createRecord({
      subType: subView,
      referenceCode: formRef.trim() || undefined,
      title: formTitle.trim(),
      partyName:
        formParty.trim() ||
        (subView === 'job_work' ? 'Outsourced Job-Worker' : subView === 'bom_recipes' ? 'Standard BoM Spec' : 'Shop-Floor Bay 01'),
      status: initialStatus,
      amountINR: computedTotalCost,
      taxRatePercent: subView === 'job_work' ? 12 : 18,
      metadata: {
        plannedQty: qty,
        producedQty: subView === 'work_orders' ? 0 : qty,
        scrapQty: 0,
        rawCostINR: Number(formRawCost || 0),
        conversionINR: Number(formOverhead || 0),
        scrapRatePct: Number(formScrapPct || 0),
        unitCostINR: computedUnitCost,
      },
    });
    if (res) {
      setFormTitle('');
      setFormParty('');
      setFormRef('');
      setNotice(`Saved ${res.record.referenceCode} (${res.record.title}) at ₹${computedUnitCost.toLocaleString('en-IN')}/unit.`);
    }
  };

  const handleAdvanceStage = async (rec: VerticalOperationalRecord) => {
    let nextStatus = 'dispatched';
    const nextMeta = { ...(rec.metadata || {}) };
    if (rec.subType === 'work_orders') {
      if (rec.status === 'planned') {
        nextStatus = 'in_production';
      } else if (rec.status === 'in_production') {
        nextStatus = 'qc_passed';
        const planned = Number(nextMeta.plannedQty || 10);
        nextMeta.producedQty = Math.max(Number(nextMeta.producedQty || 0), planned - 1);
      } else {
        nextStatus = 'dispatched';
      }
    } else if (rec.subType === 'job_work') {
      nextStatus = rec.status === 'raw_dispatched' ? 'returned_qc' : 'settled';
    } else {
      nextStatus = rec.status === 'active_recipe' ? 'locked_production' : 'active_recipe';
    }

    await updateRecord(rec.id, { status: nextStatus, metadata: nextMeta });
    if (nextStatus === 'dispatched' || nextStatus === 'settled') {
      onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
    }
    setNotice(`Progressed ${rec.referenceCode} -> ${nextStatus.replace(/_/g, ' ')}.`);
  };

  const handlePostDispatchGst = async (rec: VerticalOperationalRecord) => {
    const res = await createRecord({
      subType: rec.subType,
      referenceCode: `${rec.referenceCode}-CHLN`,
      title: `Finished Dispatch & COGS Settlement: ${rec.title}`,
      partyName: rec.partyName,
      status: 'dispatched',
      amountINR: rec.amountINR,
      taxRatePercent: rec.taxRatePercent ?? 18,
      postInvoice: true,
      metadata: { ...rec.metadata, settledFromId: rec.id },
    });
    onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
    if (res) {
      setNotice(`Dispatched ${rec.referenceCode} and posted ₹${rec.amountINR.toLocaleString('en-IN')} to GST & COGS Ledger.`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
            Manufacturing BoM &amp; Shop-Floor Production
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Bill of Materials recipe costing, batch work orders, scrap yield variance, and ITC-04 job-work challans.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shrink-0">
          {[
            { id: 'work_orders', label: 'Work Orders', icon: Factory },
            { id: 'bom_recipes', label: 'BoM Recipes', icon: Layers },
            { id: 'job_work', label: 'Job-Work (ITC-04)', icon: Wrench },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSubView(tab.id as typeof subView);
                  setStatusFilter('all');
                }}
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">Work Orders</div>
          <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            {kpiStats.activeOrders}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">Shop-Floor Yield</div>
          <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {kpiStats.yieldPct}%
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">WIP / Batch Value</div>
          <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            ₹{kpiStats.wipValuation.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">Saved BoMs</div>
          <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            {kpiStats.bomCount}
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

      {/* Interactive BoM & Production Cost Calculator + Entry Form */}
      <form
        onSubmit={handleCreate}
        className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            {subView === 'bom_recipes'
              ? 'Define Finished SKU BoM & Costing'
              : subView === 'job_work'
              ? 'Issue ITC-04 Job-Work Challan'
              : 'Launch Production Work Order'}
          </span>
          <span className="text-xs font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
            Total Cost: <strong className="text-emerald-700 dark:text-emerald-400">₹{computedTotalCost.toLocaleString('en-IN')}</strong> · Unit Cost: <strong>₹{computedUnitCost.toLocaleString('en-IN')}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
          <input
            type="text"
            value={formRef}
            onChange={(e) => setFormRef(e.target.value)}
            placeholder={subView === 'bom_recipes' ? 'BOM Code (BOM-201)' : subView === 'job_work' ? 'Challan# (JW-90)' : 'Work Order# (WO-420)'}
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
          />
          <input
            type="text"
            required
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Finished SKU / Assembly & Component Summary"
            className="md:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
          <input
            type="text"
            value={formParty}
            onChange={(e) => setFormParty(e.target.value)}
            placeholder={subView === 'job_work' ? 'Subcontractor Vendor' : 'Assembly Bay / Supervisor'}
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
          <input
            type="number"
            min={1}
            value={formPlannedQty}
            onChange={(e) => setFormPlannedQty(e.target.value)}
            placeholder="Batch Qty"
            title="Planned Batch Units"
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono tabular-nums"
          />
          <button
            type="submit"
            disabled={saving}
            style={{ backgroundColor: accentColor }}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold hover:brightness-110 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Create Order'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500">Raw Material INR</span>
            <input
              type="number"
              min={0}
              value={formRawCost}
              onChange={(e) => setFormRawCost(e.target.value)}
              className="w-24 text-right font-mono tabular-nums bg-transparent focus:outline-none"
            />
          </label>
          <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500">Labor &amp; Overhead INR</span>
            <input
              type="number"
              min={0}
              value={formOverhead}
              onChange={(e) => setFormOverhead(e.target.value)}
              className="w-24 text-right font-mono tabular-nums bg-transparent focus:outline-none"
            />
          </label>
          <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500">Scrap Allowance %</span>
            <input
              type="number"
              min={0}
              step="0.5"
              value={formScrapPct}
              onChange={(e) => setFormScrapPct(e.target.value)}
              className="w-20 text-right font-mono tabular-nums bg-transparent focus:outline-none"
            />
          </label>
        </div>
      </form>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order code, assembly, or vendor..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
        >
          <option value="all">All Statuses</option>
          <option value="planned">Planned</option>
          <option value="in_production">In Production</option>
          <option value="qc_passed">QC Passed</option>
          <option value="dispatched">Dispatched</option>
          <option value="raw_dispatched">Raw Dispatched</option>
          <option value="active_recipe">Active Recipe</option>
        </select>
      </div>

      {/* Records List */}
      {loading ? (
        <div className="p-6 text-xs font-mono text-neutral-500">Loading shop-floor production records...</div>
      ) : visibleRecords.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 space-y-2">
          <p>No manufacturing records match the current filter in this workspace mode.</p>
          {statusFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className="px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 font-mono cursor-pointer"
            >
              Show All Records
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleRecords.map((rec) => {
            const planned = Number(rec.metadata?.plannedQty || 0);
            const produced = Number(rec.metadata?.producedQty || 0);
            const scrap = Number(rec.metadata?.scrapQty || 0);
            return (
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

                {planned > 0 && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                    <span>Planned: {planned}</span>
                    <span>Produced: {produced}</span>
                    <span>Scrap: {scrap}</span>
                    <span>Raw: ₹{Number(rec.metadata?.rawCostINR || 0).toLocaleString('en-IN')}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAdvanceStage(rec)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Advance Stage</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePostDispatchGst(rec)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Post COGS &amp; GST</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeRecord(rec.id)}
                    className="p-1.5 rounded-md text-neutral-500 hover:text-rose-600 cursor-pointer"
                    aria-label="Delete manufacturing record"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
