import React, { useMemo, useState } from 'react';
import {
  GraduationCap,
  Truck,
  Gem,
  Plus,
  CheckCircle2,
  Receipt,
} from 'lucide-react';
import { VerticalOperationalRecord, WorkspaceDataMode } from '../../types';
import { computeFleetTripMargin, computeJewelleryBullionQuote } from '../../utils/enterpriseOpsEngine';
import { useVerticalDomainRecords } from './verticalRecordsClient';

interface InstitutionLogisticsIndiaModuleProps {
  tenantId: string;
  dataMode?: WorkspaceDataMode;
  accentColor?: string;
  onPostToLedger?: (summary: { title: string; amountINR: number; partyName: string }) => void;
}

const INST_LOGISTICS_SAMPLES: Array<Omit<VerticalOperationalRecord, 'tenantId' | 'createdAt' | 'updatedAt'>> = [
  {
    id: 'vrt-edu-101',
    domain: 'institution_logistics',
    subType: 'education_student_fee',
    referenceCode: 'STU-2026-412',
    title: 'Class XII Science Batch A · Term 2 Tuition & Lab Installment',
    partyName: 'Ananya Krishnan (Parent: S. Krishnan)',
    status: 'fee_paid',
    amountINR: 28500,
    taxRatePercent: 0,
    metadata: { rollNo: '412', balanceDue: 0, scholarshipPct: 10 },
  },
  {
    id: 'vrt-flt-201',
    domain: 'institution_logistics',
    subType: 'fleet_lr_trip',
    referenceCode: 'LR-MUM-PUN-804',
    title: 'Bhiwandi -> Chakan Industrial Auto Parts (16MT Closed Container)',
    partyName: 'Bajaj Ancillary Logistics',
    status: 'in_transit_pod_pending',
    amountINR: 22000,
    taxRatePercent: 5,
    metadata: { truck: 'MH-04-JK-9921', distanceKm: 165, netMarginINR: 13800, marginPct: 62.7 },
  },
  {
    id: 'vrt-ind-301',
    domain: 'institution_logistics',
    subType: 'india_specialized',
    referenceCode: 'HUID-JWL-91A8B2',
    title: '22K Hallmarked Necklace Set (32.4g Net) · Surat Dye-Lot & RERA Ready Desk',
    partyName: 'Mehta Fine Showroom / Heritage Constructions',
    status: 'verified_quote',
    amountINR: 249840,
    taxRatePercent: 3,
    metadata: { category: 'Jewellery HUID / RERA BOQ / Textile Lot', huid: 'JWL91A8B2' },
  },
];

export const InstitutionLogisticsIndiaModule: React.FC<InstitutionLogisticsIndiaModuleProps> = ({
  tenantId,
  dataMode = 'demo_sandbox',
  accentColor = '#d97706',
  onPostToLedger,
}) => {
  const [subView, setSubView] = useState<'education_student_fee' | 'fleet_lr_trip' | 'india_specialized'>('education_student_fee');
  const [notice, setNotice] = useState<string | null>(null);

  // Education SIS form
  const [stuName, setStuName] = useState('');
  const [stuBatch, setStuBatch] = useState('');
  const [stuFee, setStuFee] = useState('18000');

  // Fleet LR / Trip calculator
  const [routeTitle, setRouteTitle] = useState('Mumbai -> Surat Textile Bales');
  const [shipper, setShipper] = useState('Patel Freight');
  const [freightRev, setFreightRev] = useState('26000');
  const [dieselCost, setDieselCost] = useState('7200');
  const [tollCost, setTollCost] = useState('1400');
  const [driverBhatta, setDriverBhatta] = useState('1500');
  const [distKm, setDistKm] = useState('285');

  // Jewellery HUID / Bullion + Construction RERA + Textile Desk calculator
  const [bullionGrams, setBullionGrams] = useState('22.5');
  const [purityKarat, setPurityKarat] = useState<24 | 22 | 18 | 14>(22);
  const [rate24k, setRate24k] = useState('7650');
  const [makingPerGram, setMakingPerGram] = useState('550');
  const [clientName, setClientName] = useState('Rajeshwari Jewels Buyer');

  const { records, loading, saving, createRecord, updateRecord } = useVerticalDomainRecords({
    tenantId,
    domain: 'institution_logistics',
    dataMode,
    starterSamples: INST_LOGISTICS_SAMPLES,
  });

  const fleetCalc = useMemo(
    () =>
      computeFleetTripMargin({
        freightRevenueINR: Number(freightRev || 0),
        dieselINR: Number(dieselCost || 0),
        tollFastagINR: Number(tollCost || 0),
        driverAllowanceINR: Number(driverBhatta || 0),
        distanceKm: Number(distKm || 1),
      }),
    [dieselCost, distKm, driverBhatta, freightRev, tollCost]
  );

  const bullionCalc = useMemo(
    () =>
      computeJewelleryBullionQuote({
        netWeightGrams: Number(bullionGrams || 0),
        purityKarat,
        ratePerGram24kINR: Number(rate24k || 0),
        makingChargePerGramINR: Number(makingPerGram || 0),
        wastagePercent: 2,
        gstRatePercent: 3,
      }),
    [bullionGrams, makingPerGram, purityKarat, rate24k]
  );

  const visibleRecords = useMemo(
    () => records.filter((r) => r.subType === subView),
    [records, subView]
  );

  const handleLogStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stuBatch.trim()) return;
    const res = await createRecord({
      subType: 'education_student_fee',
      referenceCode: `STU-${Date.now().toString().slice(-4)}`,
      title: stuBatch.trim(),
      partyName: stuName.trim() || 'Enrolled Student',
      status: 'installment_due',
      amountINR: Number(stuFee || 0),
      taxRatePercent: 0,
    });
    if (res) {
      setStuName('');
      setStuBatch('');
      setNotice(`Enrolled ${res.record.referenceCode} (₹${res.record.amountINR.toLocaleString('en-IN')} term fee).`);
    }
  };

  const handleLogFleetLr = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createRecord({
      subType: 'fleet_lr_trip',
      referenceCode: `LR-${Date.now().toString().slice(-5)}`,
      title: `${routeTitle.trim()} (${distKm} km · Net Margin ₹${fleetCalc.netMarginINR.toLocaleString('en-IN')})`,
      partyName: shipper.trim() || 'Corporate Shipper',
      status: 'dispatched_in_transit',
      amountINR: Number(freightRev || 0),
      taxRatePercent: 5,
      metadata: {
        distanceKm: Number(distKm),
        totalExpenseINR: fleetCalc.totalExpenseINR,
        netMarginINR: fleetCalc.netMarginINR,
        costPerKmINR: fleetCalc.costPerKmINR,
      },
    });
    if (res) {
      setNotice(`Issued Consignment ${res.record.referenceCode} (${fleetCalc.marginPercent}% net trip margin).`);
    }
  };

  const handleLogBullionQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createRecord({
      subType: 'india_specialized',
      referenceCode: `HUID-${Date.now().toString().slice(-6)}`,
      title: `${purityKarat}K Bullion & Craft Quote · ${bullionGrams}g Net (3% GST incl.)`,
      partyName: clientName.trim() || 'Showroom Patron',
      status: 'quoted_locked',
      amountINR: bullionCalc.totalPayableINR,
      taxRatePercent: 3,
      metadata: { ...bullionCalc, purityKarat },
    });
    if (res) {
      setNotice(`Saved Hallmarked Bullion Quote ${res.record.referenceCode} (₹${bullionCalc.totalPayableINR.toLocaleString('en-IN')}).`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
            Education Campus Fees, Fleet LR Logistics &amp; India Specialized Trades
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Student admissions &amp; fee installments, LR/Bilty trip cost-per-km calculators, and Jewellery HUID / RERA Construction / Textile / Mandi workflows.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setSubView('education_student_fee')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'education_student_fee'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Education Admissions &amp; Fees</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('fleet_lr_trip')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'fleet_lr_trip'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Fleet LR / Bilty &amp; Margin</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('india_specialized')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'india_specialized'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Gem className="w-3.5 h-3.5" />
            <span>HUID Bullion, RERA &amp; Textile</span>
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

      {subView === 'education_student_fee' && (
        <form
          onSubmit={handleLogStudent}
          className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
        >
          <div>
            <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Student Name</label>
            <input
              type="text"
              value={stuName}
              onChange={(e) => setStuName(e.target.value)}
              placeholder="e.g. Rohan Deshmukh"
              className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Course / Academic Batch *</label>
            <input
              type="text"
              required
              value={stuBatch}
              onChange={(e) => setStuBatch(e.target.value)}
              placeholder="e.g. JEE/NEET Integrated Cohort · Installment 2"
              className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Term Fee (₹)</label>
              <input
                type="number"
                min="0"
                value={stuFee}
                onChange={(e) => setStuFee(e.target.value)}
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
              <span>Enroll</span>
            </button>
          </div>
        </form>
      )}

      {subView === 'fleet_lr_trip' && (
        <form
          onSubmit={handleLogFleetLr}
          className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs"
        >
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
            <div className="col-span-2">
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Route &amp; Cargo</label>
              <input
                type="text"
                value={routeTitle}
                onChange={(e) => setRouteTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Freight (₹)</label>
              <input
                type="number"
                min="0"
                value={freightRev}
                onChange={(e) => setFreightRev(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Diesel (₹)</label>
              <input
                type="number"
                min="0"
                value={dieselCost}
                onChange={(e) => setDieselCost(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Toll + Bhatta (₹)</label>
              <input
                type="number"
                min="0"
                value={Number(tollCost) + Number(driverBhatta)}
                onChange={(e) => {
                  setTollCost(e.target.value);
                  setDriverBhatta('0');
                }}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Distance (km)</label>
              <input
                type="number"
                min="1"
                value={distKm}
                onChange={(e) => setDistKm(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800 font-mono tabular-nums">
            <div className="flex flex-wrap gap-6 text-xs">
              <span>
                Cost/Km: <strong>₹{fleetCalc.costPerKmINR}</strong>
              </span>
              <span>
                Net Trip Profit: <strong className="text-emerald-700 dark:text-emerald-400">₹{fleetCalc.netMarginINR.toLocaleString('en-IN')} ({fleetCalc.marginPercent}%)</strong>
              </span>
            </div>
            <button
              type="submit"
              disabled={saving}
              style={{ backgroundColor: accentColor }}
              className="px-4 py-2 rounded-md text-neutral-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Issue LR / Bilty</span>
            </button>
          </div>
        </form>
      )}

      {subView === 'india_specialized' && (
        <form
          onSubmit={handleLogBullionQuote}
          className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 space-y-4 text-xs"
        >
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Buyer Name</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Karat Purity</label>
              <select
                value={purityKarat}
                onChange={(e) => setPurityKarat(Number(e.target.value) as 24 | 22 | 18 | 14)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono"
              >
                <option value={24}>24K (999 Fine)</option>
                <option value={22}>22K (916 Hallmarked)</option>
                <option value={18}>18K (750 Diamond Set)</option>
                <option value={14}>14K (585 Everyday)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Net Weight (g)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={bullionGrams}
                onChange={(e) => setBullionGrams(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">24K Rate / g (₹)</label>
              <input
                type="number"
                min="0"
                value={rate24k}
                onChange={(e) => setRate24k(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Making / g (₹)</label>
              <input
                type="number"
                min="0"
                value={makingPerGram}
                onChange={(e) => setMakingPerGram(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800 font-mono tabular-nums">
            <div className="flex flex-wrap gap-5 text-xs">
              <span>Metal: <strong>₹{bullionCalc.metalValueINR.toLocaleString('en-IN')}</strong></span>
              <span>Making: <strong>₹{bullionCalc.makingChargesINR.toLocaleString('en-IN')}</strong></span>
              <span>3% Bullion GST: <strong>₹{bullionCalc.gstAmountINR.toLocaleString('en-IN')}</strong></span>
              <span>Total: <strong className="text-amber-700 dark:text-amber-400">₹{bullionCalc.totalPayableINR.toLocaleString('en-IN')}</strong></span>
            </div>
            <button
              type="submit"
              disabled={saving}
              style={{ backgroundColor: accentColor }}
              className="px-4 py-2 rounded-md text-neutral-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save HUID Quote</span>
            </button>
          </div>
        </form>
      )}

      {/* Records Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
        {loading ? (
          <div className="p-6 text-xs font-mono text-neutral-500">Loading institution &amp; fleet records...</div>
        ) : (
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-900/80 border-b border-neutral-200 dark:border-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
                <th className="py-2.5 px-3">Ref Code</th>
                <th className="py-2.5 px-3">Record Summary</th>
                <th className="py-2.5 px-3">Student / Shipper / Party</th>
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
                        void updateRecord(rec.id, { status: 'settled_receipt' });
                        onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
                        setNotice(`Posted receipt for ${rec.referenceCode} (₹${rec.amountINR.toLocaleString('en-IN')}).`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" />
                      <span>Post Receipt</span>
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
