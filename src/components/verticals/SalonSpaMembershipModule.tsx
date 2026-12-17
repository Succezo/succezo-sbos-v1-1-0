import React, { useEffect, useMemo, useState } from 'react';
import {
  Scissors,
  Sparkles,
  Award,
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

interface SalonSpaMembershipModuleProps {
  tenantId: string;
  dataMode?: WorkspaceDataMode;
  accentColor?: string;
  onPostToLedger?: (summary: { title: string; amountINR: number; partyName: string }) => void;
}

const SALON_SPA_SAMPLES: Array<Omit<VerticalOperationalRecord, 'tenantId' | 'createdAt' | 'updatedAt'>> = [
  {
    id: 'vrt-spa-101',
    domain: 'salon_studio',
    subType: 'chair_schedule',
    referenceCode: 'CHAIR-02 · 11:30 AM',
    title: 'Balayage Color + Keratin Gloss Treatment + Moroccanoil Serum',
    partyName: 'Aishwarya Menon (Stylist: Riya)',
    status: 'seated',
    amountINR: 6450,
    taxRatePercent: 18,
    metadata: {
      stylistName: 'Riya Kapoor',
      chairNo: 'Chair 02',
      retailUpsellINR: 1650,
      commissionPct: 18,
      commissionEarnedINR: 1161,
    },
  },
  {
    id: 'vrt-spa-201',
    domain: 'salon_studio',
    subType: 'package_wallets',
    referenceCode: 'PKG-BRIDAL-19',
    title: '6-Session Signature Facial & Aromatherapy Wallet',
    partyName: 'Shruti Deshpande',
    status: 'active_wallet',
    amountINR: 18000,
    taxRatePercent: 18,
    metadata: {
      totalSessions: 6,
      usedSessions: 2,
      remainingSessions: 4,
      expiryDate: '2027-04-30',
    },
  },
  {
    id: 'vrt-spa-301',
    domain: 'salon_studio',
    subType: 'staff_commissions',
    referenceCode: 'COMM-NOV-01',
    title: 'Monthly Stylist Service + Serum Retail Commission Payout',
    partyName: 'Riya Kapoor (Senior Creative Director)',
    status: 'approved_payout',
    amountINR: 24800,
    taxRatePercent: 0,
    metadata: {
      servicesDelivered: 42,
      retailAttachPct: 31.5,
      tierRatePct: 18,
    },
  },
];

export const SalonSpaMembershipModule: React.FC<SalonSpaMembershipModuleProps> = ({
  tenantId,
  dataMode = 'demo_sandbox',
  accentColor = '#be123c',
  onPostToLedger,
}) => {
  const [subView, setSubView] = useState<'chair_schedule' | 'package_wallets' | 'staff_commissions'>('chair_schedule');
  const [notice, setNotice] = useState<string | null>(null);

  const [formRef, setFormRef] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formGuest, setFormGuest] = useState('');
  const [formStylist, setFormStylist] = useState('Riya Kapoor');
  const [formServiceAmt, setFormServiceAmt] = useState('2800');
  const [formRetailAmt, setFormRetailAmt] = useState('850');
  const [formCommPct, setFormCommPct] = useState('15');

  useEffect(() => {
    const applyShortcut = (sc: QuickActionShortcut) => {
      if (sc.targetTab !== 'salon_studio') return;
      if (sc.subViewHint === 'chair_schedule' || sc.subViewHint === 'package_wallets' || sc.subViewHint === 'staff_commissions') {
        setSubView(sc.subViewHint);
      }
      if (sc.defaultRefPrefix) {
        setFormRef(`${sc.defaultRefPrefix}${sc.subViewHint === 'chair_schedule' ? '02:30 PM' : Math.floor(10 + Math.random() * 89)}`);
      }
      if (sc.defaultTitleHint) {
        setFormTitle(sc.defaultTitleHint);
      }
      setNotice(`Quick Action primed: ${sc.label}. Enter guest & service details to confirm.`);
    };

    const pending = consumePendingQuickActionForTab('salon_studio');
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
    domain: 'salon_studio',
    dataMode,
    starterSamples: SALON_SPA_SAMPLES,
  });

  const checkoutMath = useMemo(() => {
    const svc = Math.max(0, Number(formServiceAmt || 0));
    const ret = Math.max(0, Number(formRetailAmt || 0));
    const total = Number((svc + ret).toFixed(2));
    const comm = Number(((total * Math.max(0, Number(formCommPct || 0))) / 100).toFixed(2));
    return { svc, ret, total, comm };
  }, [formCommPct, formRetailAmt, formServiceAmt]);

  const visibleRecords = useMemo(
    () => records.filter((r) => r.subType === subView),
    [records, subView]
  );

  const studioKpis = useMemo(() => {
    const chairBookings = records.filter((r) => r.subType === 'chair_schedule').length;
    const activeWallets = records.filter((r) => r.subType === 'package_wallets').length;
    const totalRevenue = records
      .filter((r) => r.subType !== 'staff_commissions')
      .reduce((s, r) => s + Number(r.amountINR || 0), 0);
    return { chairBookings, activeWallets, totalRevenue };
  }, [records]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const defaultStatus =
      subView === 'chair_schedule' ? 'booked' : subView === 'package_wallets' ? 'active_wallet' : 'approved_payout';
    const res = await createRecord({
      subType: subView,
      referenceCode: formRef.trim() || undefined,
      title: formTitle.trim(),
      partyName:
        subView === 'staff_commissions'
          ? formStylist.trim() || 'Lead Stylist'
          : `${formGuest.trim() || 'Walk-In Guest'} (Stylist: ${formStylist.trim() || 'Unassigned'})`,
      status: defaultStatus,
      amountINR: checkoutMath.total,
      taxRatePercent: subView === 'staff_commissions' ? 0 : 18,
      metadata: {
        stylistName: formStylist.trim(),
        retailUpsellINR: checkoutMath.ret,
        commissionPct: Number(formCommPct || 0),
        commissionEarnedINR: checkoutMath.comm,
        remainingSessions: subView === 'package_wallets' ? 6 : 0,
      },
    });
    if (res) {
      setFormTitle('');
      setFormGuest('');
      setFormRef('');
      setNotice(`Added ${res.record.referenceCode} (₹${checkoutMath.total.toLocaleString('en-IN')} · Staff Comm ₹${checkoutMath.comm.toLocaleString('en-IN')}).`);
    }
  };

  const handleProgress = async (rec: VerticalOperationalRecord) => {
    let nextStatus = 'settled';
    const nextMeta = { ...(rec.metadata || {}) };
    if (rec.subType === 'chair_schedule') {
      nextStatus = rec.status === 'booked' ? 'seated' : rec.status === 'seated' ? 'completed' : 'settled';
    } else if (rec.subType === 'package_wallets') {
      const remaining = Math.max(0, Number(nextMeta.remainingSessions ?? 1) - 1);
      nextMeta.remainingSessions = remaining;
      nextStatus = remaining === 0 ? 'completed_wallet' : 'session_redeemed';
    } else {
      nextStatus = 'settled';
    }
    await updateRecord(rec.id, { status: nextStatus, metadata: nextMeta });
    if (nextStatus === 'settled') {
      onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
    }
    setNotice(`Updated ${rec.referenceCode} -> ${nextStatus.replace(/_/g, ' ')}.`);
  };

  const handleSettleBill = async (rec: VerticalOperationalRecord) => {
    await createRecord({
      subType: rec.subType,
      referenceCode: `${rec.referenceCode}-BILL`,
      title: `Salon Checkout Bill: ${rec.title}`,
      partyName: rec.partyName,
      status: 'settled',
      amountINR: rec.amountINR,
      taxRatePercent: 18,
      postInvoice: true,
      metadata: { ...rec.metadata, originalId: rec.id },
    });
    onPostToLedger?.({ title: rec.title, amountINR: rec.amountINR, partyName: rec.partyName });
    setNotice(`Settled ₹${rec.amountINR.toLocaleString('en-IN')} (+18% GST) for ${rec.referenceCode}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
            Salon, Spa &amp; Studio Membership Desk
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Stylist chair scheduling, prepaid session packages, tiered staff commissions, and retail serum add-ons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shrink-0">
          {[
            { id: 'chair_schedule', label: 'Chair Schedule', icon: Scissors },
            { id: 'package_wallets', label: 'Package Wallets', icon: Sparkles },
            { id: 'staff_commissions', label: 'Stylist Commissions', icon: Award },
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

      {/* Studio KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">Active Chair Slots</div>
          <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            {studioKpis.chairBookings}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">Package Wallets</div>
          <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            {studioKpis.activeWallets}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">Studio Billing Pipeline</div>
          <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            ₹{studioKpis.totalRevenue.toLocaleString('en-IN')}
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

      {/* Chair Booking & Commission Calculator Form */}
      <form
        onSubmit={handleAdd}
        className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            {subView === 'chair_schedule'
              ? 'Book Chair & Assign Stylist'
              : subView === 'package_wallets'
              ? 'Issue Prepaid Package Wallet'
              : 'Record Stylist Commission Cycle'}
          </span>
          <span className="font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
            Ticket Total: <strong>₹{checkoutMath.total.toLocaleString('en-IN')}</strong> · Stylist Commission:{' '}
            <strong className="text-rose-700 dark:text-rose-400">₹{checkoutMath.comm.toLocaleString('en-IN')}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
          <input
            type="text"
            value={formRef}
            onChange={(e) => setFormRef(e.target.value)}
            placeholder={subView === 'chair_schedule' ? 'Chair / Time' : 'Ref Code'}
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
          />
          <input
            type="text"
            required
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            placeholder="Therapy / Haircut / Package Name"
            className="md:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
          <input
            type="text"
            value={formGuest}
            onChange={(e) => setFormGuest(e.target.value)}
            placeholder="Guest Name"
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
          <input
            type="text"
            value={formStylist}
            onChange={(e) => setFormStylist(e.target.value)}
            placeholder="Stylist / Therapist"
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
          <button
            type="submit"
            disabled={saving}
            style={{ backgroundColor: accentColor }}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold hover:brightness-110 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Ticket'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500">Service Value ₹</span>
            <input
              type="number"
              min={0}
              value={formServiceAmt}
              onChange={(e) => setFormServiceAmt(e.target.value)}
              className="w-24 text-right font-mono tabular-nums bg-transparent focus:outline-none"
            />
          </label>
          <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500">Retail Up-Sell ₹</span>
            <input
              type="number"
              min={0}
              value={formRetailAmt}
              onChange={(e) => setFormRetailAmt(e.target.value)}
              className="w-24 text-right font-mono tabular-nums bg-transparent focus:outline-none"
            />
          </label>
          <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500">Commission %</span>
            <input
              type="number"
              min={0}
              max={60}
              value={formCommPct}
              onChange={(e) => setFormCommPct(e.target.value)}
              className="w-16 text-right font-mono tabular-nums bg-transparent focus:outline-none"
            />
          </label>
        </div>
      </form>

      {/* Records List */}
      {loading ? (
        <div className="p-6 text-xs font-mono text-neutral-500">Loading studio schedule &amp; membership wallets...</div>
      ) : visibleRecords.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
          No active salon records in this view yet. Create a booking or membership wallet above.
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
                {rec.metadata?.remainingSessions !== undefined && Number(rec.metadata.remainingSessions) > 0 && (
                  <span>Remaining Sessions: {String(rec.metadata.remainingSessions)}</span>
                )}
                {rec.metadata?.commissionEarnedINR !== undefined && (
                  <span>Stylist Comm: ₹{Number(rec.metadata.commissionEarnedINR).toLocaleString('en-IN')}</span>
                )}
                {rec.metadata?.retailUpsellINR !== undefined && Number(rec.metadata.retailUpsellINR) > 0 && (
                  <span>Retail Add-On: ₹{Number(rec.metadata.retailUpsellINR).toLocaleString('en-IN')}</span>
                )}
              </div>

              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleProgress(rec)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{rec.subType === 'package_wallets' ? 'Redeem 1 Session' : 'Advance Status'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSettleBill(rec)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Settle &amp; Post GST</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void removeRecord(rec.id)}
                  className="p-1.5 rounded-md text-neutral-500 hover:text-rose-600 cursor-pointer"
                  aria-label="Delete studio record"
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
