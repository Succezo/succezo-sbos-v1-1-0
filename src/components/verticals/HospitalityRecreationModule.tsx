import React, { useMemo, useState } from 'react';
import {
  UtensilsCrossed,
  BedDouble,
  Dumbbell,
  Plus,
  CheckCircle2,
  Receipt,
  Trash2,
} from 'lucide-react';
import { VerticalOperationalRecord, WorkspaceDataMode } from '../../types';
import { useVerticalDomainRecords } from './verticalRecordsClient';

interface HospitalityRecreationModuleProps {
  tenantId: string;
  dataMode?: WorkspaceDataMode;
  accentColor?: string;
  onPostToLedger?: (summary: { title: string; amountINR: number; partyName: string }) => void;
}

const HOSPITALITY_SAMPLES: Array<Omit<VerticalOperationalRecord, 'tenantId' | 'createdAt' | 'updatedAt'>> = [
  {
    id: 'vrt-kot-101',
    domain: 'hospitality',
    subType: 'restaurant_kot',
    referenceCode: 'TBL-04 / KOT-88',
    title: 'Paneer Tikka Platter + 2x Butter Naan + Dal Makhani',
    partyName: 'Table 04 (4 Covers)',
    status: 'preparing',
    amountINR: 1480,
    taxRatePercent: 5,
    metadata: { zone: 'Indoor Dining', covers: 4, server: 'Rohan', gstRate: 5 },
  },
  {
    id: 'vrt-kot-102',
    domain: 'hospitality',
    subType: 'restaurant_kot',
    referenceCode: 'SWG-902',
    title: 'Cloud Kitchen Combo · Dum Biryani Family Pack',
    partyName: 'Online Parcel #902',
    status: 'served',
    amountINR: 940,
    taxRatePercent: 5,
    metadata: { zone: 'Cloud Kitchen Dispatch', covers: 1, server: 'Dispatch Bay', gstRate: 5 },
  },
  {
    id: 'vrt-rm-201',
    domain: 'hospitality',
    subType: 'hotel_room',
    referenceCode: 'ROOM-204',
    title: 'Executive King Suite · 3 Nights Stay Folio',
    partyName: 'Arvind Subramanian (Corporate)',
    status: 'occupied',
    amountINR: 18600,
    taxRatePercent: 12,
    metadata: { roomType: 'Executive Suite', nights: 3, housekeeping: 'Inspected', gstSlab: '12%' },
  },
  {
    id: 'vrt-rm-202',
    domain: 'hospitality',
    subType: 'hotel_room',
    referenceCode: 'ROOM-108',
    title: 'Deluxe Twin Room · 1 Night + Banquet Inquiry',
    partyName: 'Vacant Clean Ready',
    status: 'vacant_clean',
    amountINR: 4200,
    taxRatePercent: 12,
    metadata: { roomType: 'Deluxe Twin', nights: 1, housekeeping: 'Clean Ready', gstSlab: '12%' },
  },
  {
    id: 'vrt-gym-301',
    domain: 'hospitality',
    subType: 'gym_salon_pass',
    referenceCode: 'PASS-4410',
    title: 'Annual Strength & Conditioning Plan + 12 PT Sessions',
    partyName: 'Neha Deshpande',
    status: 'active',
    amountINR: 24000,
    taxRatePercent: 18,
    metadata: { coach: 'Coach Kabir', expiryDate: '2027-03-31', sessionsLeft: 10 },
  },
];

export const HospitalityRecreationModule: React.FC<HospitalityRecreationModuleProps> = ({
  tenantId,
  dataMode = 'demo_sandbox',
  accentColor = '#d97706',
  onPostToLedger,
}) => {
  const [subView, setSubView] = useState<'restaurant_kot' | 'hotel_room' | 'gym_salon_pass'>('restaurant_kot');
  const [notice, setNotice] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formParty, setFormParty] = useState('');
  const [formRef, setFormRef] = useState('');
  const [formAmount, setFormAmount] = useState('1250');

  const { records, loading, saving, createRecord, updateRecord, removeRecord } = useVerticalDomainRecords({
    tenantId,
    domain: 'hospitality',
    dataMode,
    starterSamples: HOSPITALITY_SAMPLES,
  });

  const visibleRecords = useMemo(
    () => records.filter((r) => r.subType === subView),
    [records, subView]
  );

  const totalRevenue = useMemo(
    () => visibleRecords.reduce((sum, r) => sum + Number(r.amountINR || 0), 0),
    [visibleRecords]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const defaultStatus =
      subView === 'restaurant_kot' ? 'preparing' : subView === 'hotel_room' ? 'occupied' : 'active';
    const taxRate = subView === 'restaurant_kot' ? 5 : subView === 'hotel_room' ? 12 : 18;
    const res = await createRecord({
      subType: subView,
      referenceCode: formRef.trim() || undefined,
      title: formTitle.trim(),
      partyName: formParty.trim() || 'Walk-In Guest',
      status: defaultStatus,
      amountINR: Number(formAmount || 0),
      taxRatePercent: taxRate,
    });
    if (res) {
      setFormTitle('');
      setFormParty('');
      setFormRef('');
      setNotice(`Added ${res.record.referenceCode} (${res.record.title}).`);
    }
  };

  const handleAdvanceStatus = async (rec: VerticalOperationalRecord) => {
    let nextStatus = 'settled';
    if (rec.subType === 'restaurant_kot') {
      nextStatus = rec.status === 'preparing' ? 'served' : 'settled';
    } else if (rec.subType === 'hotel_room') {
      nextStatus = rec.status === 'vacant_clean' ? 'occupied' : rec.status === 'occupied' ? 'housekeeping' : 'vacant_clean';
    } else {
      nextStatus = rec.status === 'active' ? 'check_in_logged' : 'active';
    }
    await updateRecord(rec.id, { status: nextStatus });
    if (nextStatus === 'settled') {
      onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
    }
    setNotice(`Updated ${rec.referenceCode} status to "${nextStatus.replace(/_/g, ' ')}".`);
  };

  const handleSettleGstBill = async (rec: VerticalOperationalRecord) => {
    const res = await createRecord({
      subType: rec.subType,
      referenceCode: `${rec.referenceCode}-INV`,
      title: `GST Settlement: ${rec.title}`,
      partyName: rec.partyName,
      status: 'settled',
      amountINR: rec.amountINR,
      taxRatePercent: rec.taxRatePercent ?? 5,
      postInvoice: true,
    });
    await updateRecord(rec.id, { status: 'settled' });
    onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
    setNotice(`GST Bill posted for ${rec.referenceCode} (₹${rec.amountINR.toLocaleString('en-IN')}).${res?.postedInvoice ? ' Ledger synced.' : ''}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
            Hospitality, Dining KOT, Hotels &amp; Fitness / Salon Desk
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Live table &amp; kitchen KOT queue (5% GST), hotel room occupancy rack (12%/18%), and gym or salon member passes.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => setSubView('restaurant_kot')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'restaurant_kot'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5" />
            <span>Restaurant &amp; KOT</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('hotel_room')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'hotel_room'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <BedDouble className="w-3.5 h-3.5" />
            <span>Hotel Rooms &amp; Banquets</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('gym_salon_pass')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'gym_salon_pass'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Dumbbell className="w-3.5 h-3.5" />
            <span>Gym &amp; Salon Passes</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] font-mono text-neutral-500">Active Queue Items</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            {visibleRecords.length}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] font-mono text-neutral-500">Folio / Ticket Volume</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] font-mono text-neutral-500">Default Tax Slab</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            {subView === 'restaurant_kot' ? '5% F&B GST' : subView === 'hotel_room' ? '12% Stay GST' : '18% SAC GST'}
          </div>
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

      {/* Quick Create Form */}
      <form
        onSubmit={handleAdd}
        className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs"
      >
        <div>
          <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
            {subView === 'restaurant_kot' ? 'Table / KOT Ref' : subView === 'hotel_room' ? 'Room / Hall #' : 'Member Pass ID'}
          </label>
          <input
            type="text"
            value={formRef}
            onChange={(e) => setFormRef(e.target.value)}
            placeholder={subView === 'restaurant_kot' ? 'TBL-07' : subView === 'hotel_room' ? 'ROOM-302' : 'GYM-901'}
            className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
            {subView === 'restaurant_kot' ? 'Order Items / Modifiers *' : subView === 'hotel_room' ? 'Stay / Package Summary *' : 'Membership / Salon Package *'}
          </label>
          <input
            type="text"
            required
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder={
              subView === 'restaurant_kot'
                ? 'e.g. 2x Masala Dosa + Filter Coffee'
                : subView === 'hotel_room'
                ? 'e.g. Superior Club Room · 2 Nights'
                : 'e.g. 6-Month Transformation + Diet Review'
            }
            className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
          />
        </div>
        <div>
          <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
            Guest / Member Name
          </label>
          <input
            type="text"
            value={formParty}
            onChange={(e) => setFormParty(e.target.value)}
            placeholder="Name / Covers"
            className="w-full px-3 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100"
          />
        </div>
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">Amount (₹)</label>
            <input
              type="number"
              min="0"
              value={formAmount}
              onChange={(e) => setFormAmount(e.target.value)}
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
            <span>Add</span>
          </button>
        </div>
      </form>

      {/* Operational Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
        {loading ? (
          <div className="p-6 text-xs font-mono text-neutral-500">Loading operational records...</div>
        ) : visibleRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-600 dark:text-neutral-400">
            No active items in this queue yet. Log your first entry above.
          </div>
        ) : (
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-900/80 border-b border-neutral-200 dark:border-neutral-800 font-mono text-neutral-600 dark:text-neutral-400">
                <th className="py-2.5 px-3">Ref</th>
                <th className="py-2.5 px-3">Item / Folio Summary</th>
                <th className="py-2.5 px-3">Guest / Party</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-900">
              {visibleRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40">
                  <td className="py-2.5 px-3 font-mono font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                    {rec.referenceCode}
                  </td>
                  <td className="py-2.5 px-3 text-neutral-800 dark:text-neutral-200">{rec.title}</td>
                  <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400">{rec.partyName}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px]">
                    <span
                      className={
                        rec.status === 'settled' || rec.status === 'vacant_clean' || rec.status === 'active'
                          ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                          : 'text-amber-700 dark:text-amber-400 font-semibold'
                      }
                    >
                      {rec.status.replace(/_/g, ' ').toUpperCase()}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-neutral-950 dark:text-white">
                    ₹{Number(rec.amountINR || 0).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleAdvanceStatus(rec)}
                        className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-[11px] font-mono whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Next State
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSettleGstBill(rec)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Receipt className="w-3 h-3" />
                        <span>Settle GST</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeRecord(rec.id)}
                        aria-label="Remove item"
                        className="p-1 text-neutral-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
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
