import React, { useMemo, useState } from 'react';
import {
  Milk,
  Sprout,
  ThermometerSnowflake,
  Plus,
  CheckCircle2,
  Receipt,
} from 'lucide-react';
import { VerticalOperationalRecord, WorkspaceDataMode } from '../../types';
import { computeDairyMilkPayout } from '../../utils/enterpriseOpsEngine';
import { useVerticalDomainRecords } from './verticalRecordsClient';

interface AgroDairyColdChainModuleProps {
  tenantId: string;
  dataMode?: WorkspaceDataMode;
  accentColor?: string;
  onPostToLedger?: (summary: { title: string; amountINR: number; partyName: string }) => void;
}

const AGRO_DAIRY_SAMPLES: Array<Omit<VerticalOperationalRecord, 'tenantId' | 'createdAt' | 'updatedAt'>> = [
  {
    id: 'vrt-dry-101',
    domain: 'agro_dairy',
    subType: 'dairy_collection',
    referenceCode: 'MLK-AM-041',
    title: 'Morning Pour · 42.5L Buffalo Milk · Fat 6.8% / SNF 8.9%',
    partyName: 'Ramesh Gowda (Member #F-104)',
    status: 'approved_payout',
    amountINR: 2198.1,
    taxRatePercent: 0,
    metadata: { shift: 'AM', liters: 42.5, fatPercent: 6.8, snfPercent: 8.9, ratePerLiter: 51.72 },
  },
  {
    id: 'vrt-frm-201',
    domain: 'agro_dairy',
    subType: 'farming_crop',
    referenceCode: 'PLT-W04',
    title: 'Plot 4 · Alphonso Mango & Drip Nutrient Cycle (4.2 Acres)',
    partyName: 'Ratnagiri FPO Cluster',
    status: 'growing_monitored',
    amountINR: 38500,
    taxRatePercent: 0,
    metadata: { acres: 4.2, crop: 'Alphonso Mango', inputBatch: 'DAP-2026-09', expectedHarvestKg: 6400 },
  },
  {
    id: 'vrt-cld-301',
    domain: 'agro_dairy',
    subType: 'cold_storage_fmcg',
    referenceCode: 'CHM-02-FMCG',
    title: 'Chiller Chamber #2 · Cultured Butter & Yogurt Crates (480 Units)',
    partyName: 'Western Zone FMCG Depot',
    status: 'optimal_4c',
    amountINR: 64200,
    taxRatePercent: 12,
    metadata: { tempC: 3.8, humidityPct: 68, beatRoute: 'Mumbai North Beat 03' },
  },
];

export const AgroDairyColdChainModule: React.FC<AgroDairyColdChainModuleProps> = ({
  tenantId,
  dataMode = 'demo_sandbox',
  accentColor = '#d97706',
  onPostToLedger,
}) => {
  const [subView, setSubView] = useState<'dairy_collection' | 'farming_crop' | 'cold_storage_fmcg'>('dairy_collection');
  const [notice, setNotice] = useState<string | null>(null);

  // Live Dairy Pour Calculator State
  const [farmerName, setFarmerName] = useState('');
  const [shift, setShift] = useState<'AM' | 'PM'>('AM');
  const [liters, setLiters] = useState('25');
  const [fatPct, setFatPct] = useState('6.4');
  const [snfPct, setSnfPct] = useState('8.7');

  // Crop / FMCG Cold-Chain State
  const [plotTitle, setPlotTitle] = useState('');
  const [plotParty, setPlotParty] = useState('');
  const [plotAmount, setPlotAmount] = useState('14500');

  const { records, loading, saving, createRecord, updateRecord } = useVerticalDomainRecords({
    tenantId,
    domain: 'agro_dairy',
    dataMode,
    starterSamples: AGRO_DAIRY_SAMPLES,
  });

  const liveMilkCalc = useMemo(
    () =>
      computeDairyMilkPayout({
        liters: Number(liters || 0),
        fatPercent: Number(fatPct || 0),
        snfPercent: Number(snfPct || 0),
      }),
    [fatPct, liters, snfPct]
  );

  const visibleRecords = useMemo(
    () => records.filter((r) => r.subType === subView),
    [records, subView]
  );

  const handleLogMilkSlip = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createRecord({
      subType: 'dairy_collection',
      referenceCode: `MLK-${shift}-${Date.now().toString().slice(-3)}`,
      title: `${shift} Pour · ${Number(liters)}L · Fat ${Number(fatPct)}% / SNF ${Number(snfPct)}% (${liveMilkCalc.grade})`,
      partyName: farmerName.trim() || 'Society Pourer',
      status: 'approved_payout',
      amountINR: liveMilkCalc.totalPayoutINR,
      taxRatePercent: 0,
      metadata: {
        shift,
        liters: Number(liters),
        fatPercent: Number(fatPct),
        snfPercent: Number(snfPct),
        ratePerLiter: liveMilkCalc.ratePerLiterINR,
      },
    });
    if (res) {
      setFarmerName('');
      setNotice(
        `Milk Slip ${res.record.referenceCode} logged at ₹${liveMilkCalc.ratePerLiterINR}/L (Payable ₹${liveMilkCalc.totalPayoutINR.toLocaleString('en-IN')}).`
      );
    }
  };

  const handleLogAgroOrCold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plotTitle.trim()) return;
    const res = await createRecord({
      subType: subView,
      title: plotTitle.trim(),
      partyName: plotParty.trim() || 'FPO / Depot Cluster',
      status: subView === 'farming_crop' ? 'growing_monitored' : 'optimal_4c',
      amountINR: Number(plotAmount || 0),
      taxRatePercent: subView === 'cold_storage_fmcg' ? 12 : 0,
    });
    if (res) {
      setPlotTitle('');
      setPlotParty('');
      setNotice(`Saved ${res.record.referenceCode} (${res.record.title}).`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
            Dairy Co-op Fat/SNF Collection, Farming Plots &amp; FMCG Cold-Chain
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Automated AM/PM Fat% &amp; SNF% farmer payout slips, crop input cost tracking, and refrigerated beat dispatches.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setSubView('dairy_collection')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'dairy_collection'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Milk className="w-3.5 h-3.5" />
            <span>Dairy Fat/SNF Collection</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('farming_crop')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'farming_crop'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Sprout className="w-3.5 h-3.5" />
            <span>Farming &amp; FPO Crops</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('cold_storage_fmcg')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'cold_storage_fmcg'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <ThermometerSnowflake className="w-3.5 h-3.5" />
            <span>FMCG Cold-Chain</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-mono underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {subView === 'dairy_collection' ? (
        <form
          onSubmit={handleLogMilkSlip}
          className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs"
        >
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
            <div className="col-span-2">
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                Farmer / Member Name
              </label>
              <input
                type="text"
                value={farmerName}
                onChange={(e) => setFarmerName(e.target.value)}
                placeholder="e.g. Mahesh Patel (#F-208)"
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Shift</label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value as 'AM' | 'PM')}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono"
              >
                <option value="AM">Morning (AM)</option>
                <option value="PM">Evening (PM)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Liters</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={liters}
                onChange={(e) => setLiters(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Fat %</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={fatPct}
                onChange={(e) => setFatPct(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">SNF %</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={snfPct}
                onChange={(e) => setSnfPct(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800 font-mono tabular-nums">
            <div className="flex flex-wrap gap-6 text-xs">
              <span>
                Computed Rate: <strong className="text-neutral-950 dark:text-white">₹{liveMilkCalc.ratePerLiterINR}/L</strong>
              </span>
              <span>
                Grade: <strong className="text-emerald-700 dark:text-emerald-400">{liveMilkCalc.grade}</strong>
              </span>
              <span>
                Net Farmer Payout: <strong className="text-amber-700 dark:text-amber-400">₹{liveMilkCalc.totalPayoutINR.toLocaleString('en-IN')}</strong>
              </span>
            </div>
            <button
              type="submit"
              disabled={saving}
              style={{ backgroundColor: accentColor }}
              className="px-4 py-2 rounded-md text-neutral-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Collection Slip</span>
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleLogAgroOrCold}
          className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
        >
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
              {subView === 'farming_crop' ? 'Plot / Crop Input Log *' : 'Chiller Chamber / FMCG Batch *'}
            </label>
            <input
              type="text"
              required
              value={plotTitle}
              onChange={(e) => setPlotTitle(e.target.value)}
              placeholder={subView === 'farming_crop' ? 'e.g. Plot 8 · Turmeric Rhizome Seed Issue' : 'e.g. Chamber #1 · 200L Paneer Batch 3.5°C'}
              className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Cluster / Depot</label>
            <input
              type="text"
              value={plotParty}
              onChange={(e) => setPlotParty(e.target.value)}
              placeholder="FPO / Warehouse"
              className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Value (₹)</label>
              <input
                type="number"
                min="0"
                value={plotAmount}
                onChange={(e) => setPlotAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              style={{ backgroundColor: accentColor }}
              className="px-3.5 py-2 rounded-md text-neutral-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </div>
        </form>
      )}

      {/* Records Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
        {loading ? (
          <div className="p-6 text-xs font-mono text-neutral-500">Loading agro &amp; dairy records...</div>
        ) : (
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-900/80 border-b border-neutral-200 dark:border-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
                <th className="py-2.5 px-3">Ref Code</th>
                <th className="py-2.5 px-3">Batch / Collection Summary</th>
                <th className="py-2.5 px-3">Farmer / Depot</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-900">
              {visibleRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40">
                  <td className="py-2.5 px-3 font-mono font-semibold text-neutral-900 dark:text-neutral-100">{rec.referenceCode}</td>
                  <td className="py-2.5 px-3 text-neutral-800 dark:text-neutral-200">{rec.title}</td>
                  <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400">{rec.partyName}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {rec.status.replace(/_/g, ' ').toUpperCase()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                    ₹{Number(rec.amountINR || 0).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        void updateRecord(rec.id, { status: 'settled_ledger' });
                        onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
                        setNotice(`Settled ${rec.referenceCode} (₹${rec.amountINR.toLocaleString('en-IN')}) into ledger.`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" />
                      <span>Settle</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
