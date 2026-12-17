import React, { useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ListChecks,
  Plus,
  Send,
  UserCheck,
  UserX,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { BookingOverviewSnapshot, BookingReservationDto } from './bookingTypes';

interface Props {
  snapshot: BookingOverviewSnapshot;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}

export const BookingWaitlistCheckinPanel: React.FC<Props> = ({
  snapshot,
  onRefresh,
  onNotice,
}) => {
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  // Add Waitlist Form
  const [wlName, setWlName] = useState('');
  const [wlEmail, setWlEmail] = useState('');
  const [wlPhone, setWlPhone] = useState('');
  const [wlServiceId, setWlServiceId] = useState(snapshot.services[0]?.id || '');
  const [wlBranchId, setWlBranchId] = useState(snapshot.branches[0]?.id || 'mumbai-bkc');
  const [wlDate, setWlDate] = useState(tomorrow);
  const [wlFrom, setWlFrom] = useState('09:30');
  const [wlTo, setWlTo] = useState('17:30');
  const [wlParty, setWlParty] = useState(1);
  const [wlPriority, setWlPriority] = useState<'vip' | 'high' | 'normal'>('high');
  const [busy, setBusy] = useState(false);

  const handleAddWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wlName.trim()) return;
    setBusy(true);
    try {
      const res = await authorizedFetch('/api/services/booking/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: wlName.trim(),
          customerEmail: wlEmail.trim(),
          customerPhone: wlPhone.trim(),
          serviceId: wlServiceId,
          branchId: wlBranchId,
          preferredDate: wlDate,
          preferredTimeFrom: wlFrom,
          preferredTimeTo: wlTo,
          partySize: Number(wlParty) || 1,
          priority: wlPriority,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Waitlist add failed.');
      setWlName('');
      setWlEmail('');
      setWlPhone('');
      onNotice(`Added ${json.entry.customerName} (${json.entry.priority.toUpperCase()}) to waitlist for ${wlDate}.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to add waitlist entry.');
    } finally {
      setBusy(false);
    }
  };

  const handlePromoteWaitlist = async (waitlistId: string, timeFrom: string) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/booking/waitlist/${waitlistId}/promote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointmentTime: timeFrom }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Promotion failed.');
      onNotice(`Promoted ${json.entry.customerName} into confirmed booking ${json.booking.confirmationCode}.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'No open capacity for manual promotion right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckIn = async (booking: BookingReservationDto, markCompleted: boolean) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/booking/reservations/${booking.id}/check-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          markCompleted,
          arrivalNotes: markCompleted ? 'Session completed' : 'Checked in at front desk',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Check-in failed.');
      onNotice(
        markCompleted
          ? `Marked ${booking.confirmationCode} (${booking.customerName}) as completed.`
          : `Checked in ${booking.customerName} (${booking.confirmationCode}).`
      );
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to update attendance.');
    } finally {
      setBusy(false);
    }
  };

  const handleNoShow = async (booking: BookingReservationDto) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/booking/reservations/${booking.id}/no-show`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'No-show update failed.');
      onNotice(
        `Recorded no-show for ${booking.customerName} (${booking.confirmationCode}) · policy fee ₹${Number(json.penaltyINR || 0).toLocaleString('en-IN')}.`
      );
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to mark no-show.');
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchReminders = async (bookingId?: string, channel: 'email' | 'whatsapp' | 'sms' = 'whatsapp') => {
    setBusy(true);
    try {
      const res = await authorizedFetch('/api/services/booking/reminders/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookingId ? { bookingId, channel } : {}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Reminder dispatch failed.');
      onNotice(
        bookingId
          ? `Sent ${channel.toUpperCase()} reminder for booking.`
          : `Dispatched ${json.dispatchedCount} scheduled reminder(s).`
      );
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Reminder dispatch failed.');
    } finally {
      setBusy(false);
    }
  };

  const attendanceQueue = snapshot.bookings.filter((b) => b.status !== 'cancelled');
  const riskSorted = [...snapshot.bookings]
    .filter((b) => b.status !== 'cancelled' && b.status !== 'completed' && b.status !== 'no_show')
    .sort((a, b) => b.cancellationRisk.score - a.cancellationRisk.score);

  return (
    <div className="space-y-6">
      {/* 1. Check-In, Attendance & No-Show Desk */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#FF6B1A]" />
            <span>Check-In, Attendance &amp; No-Show Desk</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track guest arrival timestamps, mark sessions completed, or flag missed appointments with automatic deposit forfeiture and customer risk scoring.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">Booking</th>
                <th className="py-2 pr-3 font-medium">Customer</th>
                <th className="py-2 pr-3 font-medium">Date &amp; Resource</th>
                <th className="py-2 pr-3 font-medium">Attendance Status</th>
                <th className="py-2 font-medium text-right">Desk Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {attendanceQueue.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {b.confirmationCode}
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{b.customerName}</div>
                    <div className="text-slate-500">{b.serviceTitle}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {b.appointmentDate} · {b.appointmentTime}
                    </div>
                    <div className="text-slate-500">{b.resourceName}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`font-medium ${
                        b.status === 'checked_in' || b.status === 'completed'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : b.status === 'no_show'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {b.status.replace(/_/g, ' ')}
                    </span>
                    {b.checkedInAt && (
                      <div className="text-[11px] text-slate-500 font-mono">
                        Arrived {new Date(b.checkedInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                    {b.status !== 'completed' && b.status !== 'no_show' && (
                      <>
                        {b.status !== 'checked_in' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleCheckIn(b, false)}
                            className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold cursor-pointer"
                          >
                            Check In
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCheckIn(b, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Complete
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleNoShow(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 font-medium cursor-pointer"
                        >
                          <UserX className="w-3 h-3" /> No-Show
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Waitlist Management & Automatic Auto-Fill History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-[#FF6B1A]" />
              <span>Waitlist Queue &amp; Auto-Fill ({snapshot.waitlist.length})</span>
            </h3>
            <p className="text-slate-500 dark:text-slate-400">
              Cancelling or rescheduling a slot automatically promotes the top compatible waiting customer (VIP → High → Normal).
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
            {snapshot.waitlist.map((w) => (
              <div key={w.id} className="py-2.5 flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {w.customerName} · {w.priority.toUpperCase()} · {w.status.replace('_', ' ')}
                  </div>
                  <div className="text-slate-500">
                    {w.serviceTitle} · {w.partySize} seat(s) ·{' '}
                    <span className="font-mono tabular-nums">
                      {w.preferredDate} ({w.preferredTimeFrom}–{w.preferredTimeTo})
                    </span>
                  </div>
                </div>
                {w.status === 'waiting' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handlePromoteWaitlist(w.id, w.preferredTimeFrom)}
                    className="px-2.5 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Promote
                  </button>
                )}
              </div>
            ))}
          </div>

          {snapshot.autoFillLogs.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                Recent Automatic Waitlist Auto-Fills
              </div>
              {snapshot.autoFillLogs.slice(0, 4).map((log) => (
                <div key={log.id} className="text-[11px] text-slate-600 dark:text-slate-400">
                  Promoted <strong>{log.customerName}</strong> into {log.slotLabel}
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddWaitlist} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold text-slate-700 dark:text-slate-300">Add Customer to Waitlist</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Customer Name"
                value={wlName}
                onChange={(e) => setWlName(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="email"
                placeholder="Email"
                value={wlEmail}
                onChange={(e) => setWlEmail(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={wlServiceId}
                onChange={(e) => setWlServiceId(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {snapshot.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={wlDate}
                onChange={(e) => setWlDate(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <select
                value={wlPriority}
                onChange={(e) => setWlPriority(e.target.value as any)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="vip">VIP Priority</option>
                <option value="high">High Priority</option>
                <option value="normal">Normal</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={wlFrom}
                onChange={(e) => setWlFrom(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <span className="text-slate-400">to</span>
              <input
                type="time"
                value={wlTo}
                onChange={(e) => setWlTo(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <input
                type="number"
                min={1}
                value={wlParty}
                onChange={(e) => setWlParty(Number(e.target.value) || 1)}
                className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <button
                type="submit"
                disabled={busy}
                className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Enqueue
              </button>
            </div>
          </form>
        </section>

        {/* 3. Cancellation Risk Indicators & Reminder Queue */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>Cancellation Risk Indicators</span>
            </h3>
            <p className="text-slate-500 dark:text-slate-400">
              Explainable scoring combining deposit status, past no-shows, reschedule frequency, and lead time.
            </p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto">
              {riskSorted.map((b) => (
                <div key={b.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {b.customerName} · {b.confirmationCode} ·{' '}
                      <span
                        className={`font-mono tabular-nums ${
                          b.cancellationRisk.tier === 'high'
                            ? 'text-rose-700 dark:text-rose-400'
                            : b.cancellationRisk.tier === 'medium'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        Risk {b.cancellationRisk.score}/100 ({b.cancellationRisk.tier})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {b.cancellationRisk.factors.join(' · ')}
                    </div>
                    <div className="text-[11px] text-slate-700 dark:text-slate-300">
                      Action: {b.cancellationRisk.recommendedAction}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDispatchReminders(b.id, 'whatsapp')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3 h-3" /> Remind
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#FF6B1A]" />
                <span>Reminder Management ({snapshot.reminders.length})</span>
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDispatchReminders()}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap"
              >
                Dispatch Scheduled
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
              {snapshot.reminders.slice(0, 8).map((r) => (
                <div key={r.id} className="py-2 flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {r.customerName} · {r.channel.toUpperCase()} ({r.offsetHours}h prior) ·{' '}
                      <span
                        className={
                          r.status === 'sent'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {r.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">{r.messagePreview}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
