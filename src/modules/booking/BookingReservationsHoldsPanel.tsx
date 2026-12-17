import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CreditCard,
  Lock,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { BookingOverviewSnapshot, BookingReservationDto } from './bookingTypes';

interface Props {
  snapshot: BookingOverviewSnapshot;
  prefillSlot?: {
    date: string;
    time: string;
    branchId: string;
    serviceId: string;
    resourceId?: string;
    partySize: number;
  } | null;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}

export const BookingReservationsHoldsPanel: React.FC<Props> = ({
  snapshot,
  prefillSlot,
  onRefresh,
  onNotice,
}) => {
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  // Create Reservation / Recurring Series Form
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [branchId, setBranchId] = useState(snapshot.branches[0]?.id || 'mumbai-bkc');
  const [serviceId, setServiceId] = useState(snapshot.services[0]?.id || '');
  const [resourceId, setResourceId] = useState(''); // '' = Auto-Allocate
  const [appointmentDate, setAppointmentDate] = useState(tomorrow);
  const [appointmentTime, setAppointmentTime] = useState('10:00');
  const [partySize, setPartySize] = useState(1);
  const [payDepositNow, setPayDepositNow] = useState(true);
  const [simulateInterrupt, setSimulateInterrupt] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceFreq, setRecurrenceFreq] = useState<'daily' | 'weekly' | 'biweekly' | 'monthly'>('weekly');
  const [recurrenceCount, setRecurrenceCount] = useState(3);
  const [notes, setNotes] = useState('');

  // Inline Edit / Reschedule State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editPartySize, setEditPartySize] = useState(1);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(tomorrow);
  const [rescheduleTime, setRescheduleTime] = useState('15:00');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (prefillSlot) {
      setAppointmentDate(prefillSlot.date);
      setAppointmentTime(prefillSlot.time);
      setBranchId(prefillSlot.branchId);
      setServiceId(prefillSlot.serviceId);
      setResourceId(prefillSlot.resourceId || '');
      setPartySize(prefillSlot.partySize || 1);
    }
  }, [prefillSlot]);

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) return;
    setBusy(true);
    try {
      const idempotencyKey = `bk-ui-${Date.now()}`;
      const res = await authorizedFetch('/api/services/booking/reservations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
          branchId,
          serviceId,
          resourceId: resourceId || undefined,
          appointmentDate,
          appointmentTime,
          partySize: Number(partySize) || 1,
          payDepositNow,
          simulatePaymentInterruption: simulateInterrupt,
          notes: notes.trim(),
          ...(isRecurring
            ? { recurrence: { frequency: recurrenceFreq, occurrences: Number(recurrenceCount) || 3 } }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Booking creation blocked.');
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPhone('');
      setNotes('');
      const count = Array.isArray(json.bookings) ? json.bookings.length : 1;
      onNotice(
        count > 1
          ? `Created recurring series (${count} bookings, ${json.recurringSeriesId}).`
          : simulateInterrupt
            ? `Reservation ${json.booking.confirmationCode} held in payment recovery queue (${json.booking.paymentRecoveryToken}).`
            : `Confirmed reservation ${json.booking.confirmationCode} assigned to ${json.booking.resourceName}.`
      );
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to create booking.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveModify = async (booking: BookingReservationDto) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/booking/reservations/${booking.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedVersion: booking.version,
          partySize: Number(editPartySize) || booking.partySize,
          notes: editNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Modification rejected.');
      setEditingId(null);
      onNotice(`Modified ${json.booking.confirmationCode} (version ${json.booking.version}).`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to modify booking.');
    } finally {
      setBusy(false);
    }
  };

  const handleReschedule = async (bookingId: string) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/booking/reservations/${bookingId}/reschedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointmentDate: rescheduleDate,
          appointmentTime: rescheduleTime,
          reason: 'Operator reschedule request',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Reschedule blocked.');
      setRescheduleId(null);
      const afNote = json.waitlistAutoFill?.triggered
        ? ` Waitlist auto-fill promoted ${json.waitlistAutoFill.createdBooking.customerName}!`
        : '';
      onNotice(
        `Rescheduled ${json.booking.confirmationCode} to ${rescheduleDate} ${rescheduleTime}.${afNote}`
      );
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to reschedule booking.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (booking: BookingReservationDto) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/booking/reservations/${booking.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Cancelled via reservations console' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Cancellation failed.');
      const af = json.waitlistAutoFill?.triggered
        ? ` Waitlist auto-fill immediately promoted ${json.waitlistAutoFill.createdBooking.customerName} (${json.waitlistAutoFill.createdBooking.confirmationCode})!`
        : '';
      onNotice(`Cancelled ${booking.confirmationCode} (${json.depositOutcome.replace(/_/g, ' ')}).${af}`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to cancel booking.');
    } finally {
      setBusy(false);
    }
  };

  const handleDepositAction = async (
    booking: BookingReservationDto,
    action: 'collect' | 'recover' | 'refund' | 'simulate_interruption'
  ) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/booking/reservations/${booking.id}/deposit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          recoveryToken: booking.paymentRecoveryToken,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Deposit action failed.');
      onNotice(
        action === 'recover'
          ? `Recovered interrupted payment for ${booking.confirmationCode} — reservation confirmed.`
          : `Updated deposit state for ${booking.confirmationCode} to ${json.booking.depositStatus}.`
      );
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Deposit update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleConvertHold = async (holdToken: string) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/booking/reservations/holds/${holdToken}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payDepositNow: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Hold conversion failed.');
      onNotice(`Converted hold ${holdToken} into confirmed reservation ${json.booking.confirmationCode}.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Hold expired or unavailable.');
    } finally {
      setBusy(false);
    }
  };

  const handleReleaseHold = async (holdToken: string) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/booking/reservations/holds/${holdToken}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Release failed.');
      onNotice(`Released temporary hold ${holdToken}; capacity returned to pool.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to release hold.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Booking Creation & Recurring Series Workbench */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Create Reservation or Recurring Slot Series
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enforces atomic concurrency locking, skill compatibility validation, overbooking ceilings, and upfront deposits.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
              className="accent-[#FF6B1A]"
            />
            <Repeat className="w-3.5 h-3.5 text-[#FF6B1A]" />
            <span>Recurring Series</span>
          </label>
        </div>

        <form onSubmit={handleCreateReservation} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              data-testid="booking-customer-name"
              required
              placeholder="Customer Name *"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="email"
              data-testid="booking-customer-email"
              placeholder="Customer Email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              data-testid="booking-customer-phone"
              placeholder="Phone / WhatsApp"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {snapshot.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {snapshot.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} (₹{s.feeINR})
                </option>
              ))}
            </select>
            <select
              value={resourceId}
              onChange={(e) => setResourceId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="">Auto-Allocate Optimal Resource</option>
              {snapshot.resources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.type} · cap {r.capacity})
                </option>
              ))}
            </select>
            <input
              type="date"
              value={appointmentDate}
              onChange={(e) => setAppointmentDate(e.target.value)}
              required
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
            />
            <input
              type="time"
              value={appointmentTime}
              onChange={(e) => setAppointmentTime(e.target.value)}
              required
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
            />
            <input
              type="number"
              min={1}
              max={50}
              value={partySize}
              onChange={(e) => setPartySize(Math.max(1, Number(e.target.value) || 1))}
              placeholder="Party / Seats"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
            />
          </div>

          {isRecurring && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <label className="space-y-1">
                <span className="text-slate-500">Recurrence Cadence</span>
                <select
                  value={recurrenceFreq}
                  onChange={(e) => setRecurrenceFreq(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Biweekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Occurrences (1–12)</span>
                <input
                  type="number"
                  min={2}
                  max={12}
                  value={recurrenceCount}
                  onChange={(e) => setRecurrenceCount(Math.max(2, Math.min(12, Number(e.target.value) || 3)))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums"
                />
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={payDepositNow}
                  onChange={(e) => setPayDepositNow(e.target.checked)}
                  className="accent-[#FF6B1A]"
                />
                <span>Collect Deposit Immediately</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-amber-700 dark:text-amber-400">
                <input
                  type="checkbox"
                  checked={simulateInterrupt}
                  onChange={(e) => setSimulateInterrupt(e.target.checked)}
                  className="accent-amber-600"
                />
                <span>Simulate Interrupted Deposit Flow</span>
              </label>
            </div>
            <button
              type="submit"
              data-testid="booking-confirm-submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF6B1A] hover:bg-[#e85d10] text-white font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {isRecurring ? `Create ${recurrenceCount} Recurring Bookings` : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </section>

      {/* 2. Temporary Holds & Interrupted Payment Flow Recovery */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#FF6B1A]" />
            <span>Temporary Reservation Holds ({snapshot.holds.length})</span>
          </h3>
          <p className="text-slate-500 dark:text-slate-400">
            Locks capacity during checkout with automatic TTL expiration and concurrency protection.
          </p>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
            {snapshot.holds.map((h) => (
              <div key={h.id} data-testid="booking-hold-row" className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    {h.holdToken} · {h.appointmentDate} {h.appointmentTime}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {h.customerName} · {h.resourceName} · {h.partySize} seat(s) · Status: {h.status}
                  </div>
                </div>
                {h.status === 'active' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid="booking-hold-convert-btn"
                      disabled={busy}
                      onClick={() => void handleConvertHold(h.holdToken)}
                      className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Convert
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReleaseHold(h.holdToken)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap"
                    >
                      Release
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>Interrupted Payment Flow Recovery ({snapshot.interruptedPayments.length})</span>
          </h3>
          <p className="text-slate-500 dark:text-slate-400">
            Holds slots during grace windows after dropped 3DS/UPI sessions and resumes deposit capture via recovery token.
          </p>
          {snapshot.interruptedPayments.length === 0 ? (
            <div className="py-6 text-slate-500">All reservation deposits are currently settled or clear.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
              {snapshot.interruptedPayments.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {b.confirmationCode} · {b.customerName}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      Deposit ₹<span className="font-mono tabular-nums">{b.depositRequiredINR.toLocaleString('en-IN')}</span> · Token{' '}
                      <span className="font-mono">{b.paymentRecoveryToken || 'N/A'}</span>
                    </div>
                    {b.paymentInterruptedReason && (
                      <div className="text-amber-700 dark:text-amber-400 text-[11px]">
                        {b.paymentInterruptedReason}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDepositAction(b, 'recover')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Recover Deposit
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 3. Master Reservations Ledger (Modify, Reschedule, Cancel, Deposit) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Active &amp; Historical Reservations ({snapshot.bookings.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Modify details with version concurrency checks, reschedule slots, process cancellations (triggering waitlist auto-fill), and manage deposits.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">Code / Version</th>
                <th className="py-2 pr-3 font-medium">Customer &amp; Service</th>
                <th className="py-2 pr-3 font-medium">Slot &amp; Resource</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 pr-3 font-medium text-right">Deposit</th>
                <th className="py-2 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {snapshot.bookings.map((b) => (
                <React.Fragment key={b.id}>
                  <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      <div className="font-semibold">{b.confirmationCode}</div>
                      <div className="text-[11px] text-slate-500">
                        v{b.version}
                        {b.recurringSeriesId ? ` · #${b.recurringIndex}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{b.customerName}</div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {b.serviceTitle} · {b.partySize} seat(s)
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {b.appointmentDate} · {b.appointmentTime}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{b.resourceName}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`font-medium ${
                          b.status === 'confirmed' || b.status === 'completed' || b.status === 'checked_in'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : b.status === 'cancelled' || b.status === 'no_show'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {b.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                      <div className="text-slate-900 dark:text-slate-100">
                        ₹{b.depositPaidINR.toLocaleString('en-IN')} / ₹{b.depositRequiredINR.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-slate-500">{b.depositStatus}</div>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                      {b.status !== 'cancelled' && b.status !== 'no_show' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(editingId === b.id ? null : b.id);
                              setEditNotes(b.notes || '');
                              setEditPartySize(b.partySize);
                            }}
                            className="text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                          >
                            Modify
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleId(rescheduleId === b.id ? null : b.id);
                              setRescheduleDate(b.appointmentDate);
                              setRescheduleTime(b.appointmentTime);
                            }}
                            className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer inline-flex items-center gap-0.5"
                          >
                            <CalendarClock className="w-3 h-3" /> Reschedule
                          </button>
                          {b.depositStatus !== 'paid' && b.depositRequiredINR > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDepositAction(b, 'collect')}
                              className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer inline-flex items-center gap-0.5"
                            >
                              <CreditCard className="w-3 h-3" /> Collect
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleCancel(b)}
                            className="text-rose-700 dark:text-rose-400 hover:underline cursor-pointer inline-flex items-center gap-0.5"
                          >
                            <XCircle className="w-3 h-3" /> Cancel
                          </button>
                        </>
                      )}
                    </td>
                  </tr>

                  {editingId === b.id && (
                    <tr className="bg-slate-50 dark:bg-slate-950/70">
                      <td colSpan={6} className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            Modify (Concurrency v{b.version}):
                          </span>
                          <input
                            type="number"
                            min={1}
                            value={editPartySize}
                            onChange={(e) => setEditPartySize(Number(e.target.value) || 1)}
                            className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                          <input
                            type="text"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder="Updated notes"
                            className="flex-1 min-w-[200px] px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveModify(b)}
                            className="px-3 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer"
                          >
                            Save Changes
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}

                  {rescheduleId === b.id && (
                    <tr className="bg-slate-50 dark:bg-slate-950/70">
                      <td colSpan={6} className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            Move {b.confirmationCode} to alternate slot:
                          </span>
                          <input
                            type="date"
                            value={rescheduleDate}
                            onChange={(e) => setRescheduleDate(e.target.value)}
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                          <input
                            type="time"
                            value={rescheduleTime}
                            onChange={(e) => setRescheduleTime(e.target.value)}
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReschedule(b.id)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#FF6B1A] text-white font-semibold cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" /> Confirm Reschedule
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
