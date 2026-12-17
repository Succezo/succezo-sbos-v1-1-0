import React, { useMemo, useState } from 'react';
import {
  Pill,
  Stethoscope,
  Microscope,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Receipt,
} from 'lucide-react';
import { VerticalOperationalRecord, WorkspaceDataMode } from '../../types';
import { classifyPharmaBatchExpiry } from '../../utils/enterpriseOpsEngine';
import { useVerticalDomainRecords } from './verticalRecordsClient';

interface HealthcarePharmaModuleProps {
  tenantId: string;
  dataMode?: WorkspaceDataMode;
  accentColor?: string;
  onPostToLedger?: (summary: { title: string; amountINR: number; partyName: string }) => void;
}

const PHARMA_HEALTH_SAMPLES: Array<Omit<VerticalOperationalRecord, 'tenantId' | 'createdAt' | 'updatedAt'>> = [
  {
    id: 'vrt-phm-101',
    domain: 'pharma_health',
    subType: 'pharma_batch',
    referenceCode: 'BCH-AUG24',
    title: 'Amoxicillin 500mg + Clavulanate (Schedule H1)',
    partyName: 'Cipla Stockist Depot',
    status: 'expired_blocked',
    amountINR: 4800,
    taxRatePercent: 12,
    metadata: { batchNo: 'CIP-8821', expiryDate: '2026-09-30', schedule: 'H1', qtyStrips: 40, rack: 'A-14' },
  },
  {
    id: 'vrt-phm-102',
    domain: 'pharma_health',
    subType: 'pharma_batch',
    referenceCode: 'BCH-2708',
    title: 'Insulin Glargine 100 IU Pen (2°C–8°C Cold Chain)',
    partyName: 'Sanofi C&F Distributor',
    status: 'active_fefo',
    amountINR: 24500,
    taxRatePercent: 12,
    metadata: { batchNo: 'SNF-4410', expiryDate: '2027-08-31', schedule: 'RX Cold', qtyStrips: 25, rack: 'FRIDGE-02' },
  },
  {
    id: 'vrt-opd-201',
    domain: 'pharma_health',
    subType: 'clinic_opd',
    referenceCode: 'OPD-402',
    title: 'Cardiology Consult · Dr. Meera Nair · Rx Issued',
    partyName: 'Suresh Kulkarni (UHID-8841)',
    status: 'in_consultation',
    amountINR: 900,
    taxRatePercent: 0,
    metadata: { token: 14, bp: '128/82', rxMedicines: 'Atorvastatin 10mg HS', followUpDays: 14 },
  },
  {
    id: 'vrt-lab-301',
    domain: 'pharma_health',
    subType: 'diagnostic_optical',
    referenceCode: 'LAB-9104',
    title: 'HbA1c + Lipid Profile Panel / Progressive Lens Order',
    partyName: 'Kavitha Rajan',
    status: 'sample_processing',
    amountINR: 1850,
    taxRatePercent: 0,
    metadata: { specimenId: 'SMP-772', turnaround: 'Same Day 6 PM', rxNote: 'R -1.25 / L -1.50' },
  },
];

export const HealthcarePharmaModule: React.FC<HealthcarePharmaModuleProps> = ({
  tenantId,
  dataMode = 'demo_sandbox',
  accentColor = '#d97706',
  onPostToLedger,
}) => {
  const [subView, setSubView] = useState<'pharma_batch' | 'clinic_opd' | 'diagnostic_optical'>('pharma_batch');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formParty, setFormParty] = useState('');
  const [formBatchOrRef, setFormBatchOrRef] = useState('');
  const [formExpiryDate, setFormExpiryDate] = useState('2027-06-30');
  const [formAmount, setFormAmount] = useState('1200');

  const { records, loading, saving, createRecord, updateRecord } = useVerticalDomainRecords({
    tenantId,
    domain: 'pharma_health',
    dataMode,
    starterSamples: PHARMA_HEALTH_SAMPLES,
  });

  const visibleRecords = useMemo(
    () => records.filter((r) => r.subType === subView),
    [records, subView]
  );

  const expiredBatches = useMemo(
    () =>
      records
        .filter((r) => r.subType === 'pharma_batch')
        .filter((r) => classifyPharmaBatchExpiry(String(r.metadata?.expiryDate || '')).dispenseBlocked),
    [records]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const expiryCheck =
      subView === 'pharma_batch' ? classifyPharmaBatchExpiry(formExpiryDate) : null;
    const status =
      subView === 'pharma_batch'
        ? expiryCheck?.dispenseBlocked
          ? 'expired_blocked'
          : 'active_fefo'
        : subView === 'clinic_opd'
        ? 'token_queued'
        : 'sample_collected';

    const res = await createRecord({
      subType: subView,
      referenceCode: formBatchOrRef.trim() || undefined,
      title: formTitle.trim(),
      partyName: formParty.trim() || 'Patient / Stockist',
      status,
      amountINR: Number(formAmount || 0),
      taxRatePercent: subView === 'pharma_batch' ? 12 : 0,
      metadata:
        subView === 'pharma_batch'
          ? { batchNo: formBatchOrRef.trim() || 'BCH-NEW', expiryDate: formExpiryDate, schedule: 'Schedule H' }
          : { loggedAt: new Date().toISOString().slice(0, 10) },
    });
    if (res) {
      setFormTitle('');
      setFormParty('');
      setFormBatchOrRef('');
      setNotice({
        type: expiryCheck?.dispenseBlocked ? 'err' : 'ok',
        text: expiryCheck?.dispenseBlocked
          ? `Batch ${res.record.referenceCode} is expired — added under FEFO Dispense Quarantine Lock.`
          : `Saved ${res.record.referenceCode} (${res.record.title}).`,
      });
    }
  };

  const handleDispenseOrBill = async (rec: VerticalOperationalRecord) => {
    if (rec.subType === 'pharma_batch') {
      const check = classifyPharmaBatchExpiry(String(rec.metadata?.expiryDate || ''));
      if (check.dispenseBlocked) {
        setNotice({
          type: 'err',
          text: `FEFO SAFETY BLOCK: ${rec.title} (${rec.referenceCode}) expired ${Math.abs(check.daysToExpiry)} days ago. Generate a Vendor Return Credit Note instead.`,
        });
        return;
      }
    }
    await createRecord({
      subType: rec.subType,
      referenceCode: `${rec.referenceCode}-BILL`,
      title: rec.title,
      partyName: rec.partyName,
      status: 'billed',
      amountINR: rec.amountINR,
      taxRatePercent: rec.taxRatePercent ?? 0,
      postInvoice: true,
    });
    await updateRecord(rec.id, { status: 'completed' });
    onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
    setNotice({
      type: 'ok',
      text: `Verified & billed ${rec.referenceCode} (₹${rec.amountINR.toLocaleString('en-IN')}).`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
            Pharma FEFO Expiry, Healthcare OPD Clinics &amp; Optical / Diagnostic Lab
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Blocks expired medicine dispenses automatically, tracks Schedule H batches, manages OPD consultations, and logs lab/optical jobs.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setSubView('pharma_batch')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'pharma_batch'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Pill className="w-3.5 h-3.5" />
            <span>Pharma Batch &amp; FEFO</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('clinic_opd')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'clinic_opd'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Healthcare OPD &amp; Rx</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('diagnostic_optical')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'diagnostic_optical'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Microscope className="w-3.5 h-3.5" />
            <span>Diagnostics &amp; Optical Lab</span>
          </button>
        </div>
      </div>

      {/* FEFO Alert Strip */}
      {expiredBatches.length > 0 && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
            <span>
              FEFO Dispense Guard: <strong>{expiredBatches.length} expired batch(es)</strong> quarantined from counter billing.
            </span>
          </div>
          <span className="font-mono text-[11px] font-semibold">Zero Expired Billing Enforced</span>
        </div>
      )}

      {notice && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'err'
              ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'err' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-mono underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Entry Form */}
      <form
        onSubmit={handleAdd}
        className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end text-xs"
      >
        <div>
          <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
            {subView === 'pharma_batch' ? 'Batch # *' : 'Token / Specimen #'}
          </label>
          <input
            type="text"
            value={formBatchOrRef}
            onChange={(e) => setFormBatchOrRef(e.target.value)}
            placeholder={subView === 'pharma_batch' ? 'BCH-902' : 'OPD-505'}
            className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
            {subView === 'pharma_batch' ? 'Drug / Salt Name *' : subView === 'clinic_opd' ? 'Doctor / Diagnosis / Rx *' : 'Test Panel / Eyewear Power *'}
          </label>
          <input
            type="text"
            required
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder={subView === 'pharma_batch' ? 'Azithromycin 500mg' : 'General Consult + Rx'}
            className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
          />
        </div>
        <div>
          <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
            {subView === 'pharma_batch' ? 'Expiry Date' : 'Patient Name'}
          </label>
          {subView === 'pharma_batch' ? (
            <input
              type="date"
              value={formExpiryDate}
              onChange={(e) => setFormExpiryDate(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono"
            />
          ) : (
            <input
              type="text"
              value={formParty}
              onChange={(e) => setFormParty(e.target.value)}
              placeholder="Patient Full Name"
              className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
            />
          )}
        </div>
        <div>
          <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
            {subView === 'pharma_batch' ? 'Supplier' : 'Fee (₹)'}
          </label>
          {subView === 'pharma_batch' ? (
            <input
              type="text"
              value={formParty}
              onChange={(e) => setFormParty(e.target.value)}
              placeholder="C&F Depot"
              className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
            />
          ) : (
            <input
              type="number"
              min="0"
              value={formAmount}
              onChange={(e) => setFormAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono tabular-nums"
            />
          )}
        </div>
        <div className="flex gap-2">
          {subView === 'pharma_batch' && (
            <div className="flex-1">
              <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">MRP (₹)</label>
              <input
                type="number"
                min="0"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono tabular-nums"
              />
            </div>
          )}
          <button
            type="submit"
            disabled={saving}
            style={{ backgroundColor: accentColor }}
            className="w-full sm:w-auto px-3.5 py-2 rounded-md text-neutral-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log</span>
          </button>
        </div>
      </form>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
        {loading ? (
          <div className="p-6 text-xs font-mono text-neutral-500">Loading healthcare &amp; pharma records...</div>
        ) : (
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-900/80 border-b border-neutral-200 dark:border-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
                <th className="py-2.5 px-3">Ref / Batch</th>
                <th className="py-2.5 px-3">Item / Consultation</th>
                <th className="py-2.5 px-3">Patient / Stockist</th>
                <th className="py-2.5 px-3">FEFO / Clinical State</th>
                <th className="py-2.5 px-3 text-right">Value (₹)</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-900">
              {visibleRecords.map((rec) => {
                const fefo =
                  rec.subType === 'pharma_batch' && rec.metadata?.expiryDate
                    ? classifyPharmaBatchExpiry(String(rec.metadata.expiryDate))
                    : null;
                return (
                  <tr key={rec.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40">
                    <td className="py-2.5 px-3 font-mono font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                      {rec.referenceCode}
                    </td>
                    <td className="py-2.5 px-3 text-neutral-800 dark:text-neutral-200">{rec.title}</td>
                    <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400">{rec.partyName}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] tabular-nums">
                      {fefo ? (
                        <span
                          className={
                            fefo.dispenseBlocked
                              ? 'text-rose-700 dark:text-rose-400 font-bold'
                              : fefo.status === 'critical_30d'
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                          }
                        >
                          Exp {String(rec.metadata?.expiryDate)} · {fefo.dispenseBlocked ? 'BLOCKED' : `${fefo.daysToExpiry}d left`}
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          {rec.status.replace(/_/g, ' ').toUpperCase()}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                      ₹{Number(rec.amountINR || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDispenseOrBill(rec)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Receipt className="w-3 h-3" />
                        <span>{rec.subType === 'pharma_batch' ? 'FEFO Dispense' : 'Bill Patient'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
