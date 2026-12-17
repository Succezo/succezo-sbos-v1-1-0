import React, { useMemo, useState } from 'react';
import {
  Wrench,
  Cpu,
  ShieldCheck,
  Plus,
  CheckCircle2,
  Receipt,
} from 'lucide-react';
import { VerticalOperationalRecord, WorkspaceDataMode } from '../../types';
import { useVerticalDomainRecords } from './verticalRecordsClient';

interface AutoElectronicsServiceModuleProps {
  tenantId: string;
  dataMode?: WorkspaceDataMode;
  accentColor?: string;
  onPostToLedger?: (summary: { title: string; amountINR: number; partyName: string }) => void;
}

const AUTO_ELEC_SAMPLES: Array<Omit<VerticalOperationalRecord, 'tenantId' | 'createdAt' | 'updatedAt'>> = [
  {
    id: 'vrt-auto-101',
    domain: 'auto_electronics',
    subType: 'auto_job_card',
    referenceCode: 'JC-MH02-881',
    title: 'MH-02-EQ-4410 · 40,000km Service + Brake Pad OEM Kit',
    partyName: 'Siddharth Rao',
    status: 'in_repair_bay',
    amountINR: 8450,
    taxRatePercent: 28,
    metadata: { vin: 'MA3FDEB1S008192', odometerKm: 40120, bay: 'Bay #2', technician: 'Imran' },
  },
  {
    id: 'vrt-elec-201',
    domain: 'auto_electronics',
    subType: 'electronics_imei',
    referenceCode: 'IMEI-3590118824',
    title: 'Workstation Pro 16" + 3-Year Onsite Brand Warranty',
    partyName: 'Nova Design Studio',
    status: 'warranty_active',
    amountINR: 142000,
    taxRatePercent: 18,
    metadata: { serial: 'SN-NP16-88412', warrantyValidTill: '2029-11-15', rmaSwapCount: 0 },
  },
  {
    id: 'vrt-amc-301',
    domain: 'auto_electronics',
    subType: 'amc_solar_print',
    referenceCode: 'AMC-2026-19',
    title: '25kW Rooftop Solar & Commercial HVAC Preventive SLA',
    partyName: 'Indiranagar Tech Park',
    status: 'pm_scheduled',
    amountINR: 18000,
    taxRatePercent: 18,
    metadata: { slaHours: 4, nextVisitDate: '2026-12-01', frequency: 'Quarterly' },
  },
];

export const AutoElectronicsServiceModule: React.FC<AutoElectronicsServiceModuleProps> = ({
  tenantId,
  dataMode = 'demo_sandbox',
  accentColor = '#d97706',
  onPostToLedger,
}) => {
  const [subView, setSubView] = useState<'auto_job_card' | 'electronics_imei' | 'amc_solar_print'>('auto_job_card');
  const [notice, setNotice] = useState<string | null>(null);
  const [refInput, setRefInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [partyInput, setPartyInput] = useState('');
  const [amountInput, setAmountInput] = useState('4500');

  const { records, loading, saving, createRecord, updateRecord } = useVerticalDomainRecords({
    tenantId,
    domain: 'auto_electronics',
    dataMode,
    starterSamples: AUTO_ELEC_SAMPLES,
  });

  const visibleRecords = useMemo(
    () => records.filter((r) => r.subType === subView),
    [records, subView]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim()) return;
    const status =
      subView === 'auto_job_card'
        ? 'in_repair_bay'
        : subView === 'electronics_imei'
        ? 'warranty_active'
        : 'pm_scheduled';
    const res = await createRecord({
      subType: subView,
      referenceCode: refInput.trim() || undefined,
      title: titleInput.trim(),
      partyName: partyInput.trim() || 'Retail Client',
      status,
      amountINR: Number(amountInput || 0),
      taxRatePercent: subView === 'auto_job_card' ? 28 : 18,
    });
    if (res) {
      setRefInput('');
      setTitleInput('');
      setPartyInput('');
      setNotice(`Registered ${res.record.referenceCode} (${res.record.title}).`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
            Automobile VIN Garage, Electronics IMEI &amp; AMC / Solar Service
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Workshop bay job cards, serialized hardware warranty verification, and preventive AMC / Solar / Print job workflows.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setSubView('auto_job_card')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'auto_job_card'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Auto Garage Job Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('electronics_imei')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'electronics_imei'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Electronics IMEI &amp; RMA</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('amc_solar_print')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'amc_solar_print'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Product+Service, Solar &amp; Print</span>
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

      <form
        onSubmit={handleCreate}
        className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs"
      >
        <div>
          <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
            {subView === 'auto_job_card' ? 'Vehicle Reg / VIN' : subView === 'electronics_imei' ? 'IMEI / Serial #' : 'AMC / Job Ticket #'}
          </label>
          <input
            type="text"
            value={refInput}
            onChange={(e) => setRefInput(e.target.value)}
            placeholder={subView === 'auto_job_card' ? 'KA-01-MG-2026' : subView === 'electronics_imei' ? 'IMEI-890122' : 'AMC-510'}
            className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
            {subView === 'auto_job_card' ? 'Service Jobs & Spares *' : subView === 'electronics_imei' ? 'Hardware Model & Warranty *' : 'Contract / kW Solar / Print Scope *'}
          </label>
          <input
            type="text"
            required
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder={subView === 'auto_job_card' ? 'Clutch Overhaul + Engine Oil' : 'Model + 2yr Onsite Warranty'}
            className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
          />
        </div>
        <div>
          <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Customer / Account</label>
          <input
            type="text"
            value={partyInput}
            onChange={(e) => setPartyInput(e.target.value)}
            placeholder="Owner / Buyer Name"
            className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
          />
        </div>
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Estimate (₹)</label>
            <input
              type="number"
              min="0"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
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
            <span>Open</span>
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
        {loading ? (
          <div className="p-6 text-xs font-mono text-neutral-500">Loading serialized &amp; service records...</div>
        ) : (
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-900/80 border-b border-neutral-200 dark:border-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
                <th className="py-2.5 px-3">Serial / Job Card</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3">Owner / Account</th>
                <th className="py-2.5 px-3">Stage</th>
                <th className="py-2.5 px-3 text-right">Estimate (₹)</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-900">
              {visibleRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40">
                  <td className="py-2.5 px-3 font-mono font-semibold text-neutral-900 dark:text-neutral-100">{rec.referenceCode}</td>
                  <td className="py-2.5 px-3 text-neutral-800 dark:text-neutral-200">{rec.title}</td>
                  <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400">{rec.partyName}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                    {rec.status.replace(/_/g, ' ').toUpperCase()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                    ₹{Number(rec.amountINR || 0).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        void updateRecord(rec.id, { status: 'delivered_billed' });
                        onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
                        setNotice(`Closed & billed ${rec.referenceCode} (₹${rec.amountINR.toLocaleString('en-IN')}).`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" />
                      <span>Complete &amp; Bill</span>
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
