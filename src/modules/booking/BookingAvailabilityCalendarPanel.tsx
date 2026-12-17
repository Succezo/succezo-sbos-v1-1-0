import React, { useEffect, useState } from 'react';
import { Calendar, Clock, Plus, Search, ShieldCheck, Sliders, Trash2, Users } from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import {
  BookingAvailabilityResultDto,
  BookingOverviewSnapshot,
  BookingResourceType,
} from './bookingTypes';

interface Props {
  snapshot: BookingOverviewSnapshot;
  onRefresh: () => Promise<void>;
  onQuickReserveSlot: (slot: {
    date: string;
    time: string;
    branchId: string;
    serviceId: string;
    resourceId?: string;
    partySize: number;
  }) => void;
  onNotice: (msg: string) => void;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const BookingAvailabilityCalendarPanel: React.FC<Props> = ({
  snapshot,
  onRefresh,
  onQuickReserveSlot,
  onNotice,
}) => {
  const tomorrowDefault = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  // Availability Search State
  const [searchDate, setSearchDate] = useState(snapshot.availabilityPreview?.date || tomorrowDefault);
  const [branchId, setBranchId] = useState(snapshot.branches[0]?.id || 'mumbai-bkc');
  const [serviceId, setServiceId] = useState(snapshot.services[0]?.id || '');
  const [resourceType, setResourceType] = useState<BookingResourceType | 'all'>('all');
  const [partySize, setPartySize] = useState(1);
  const [searching, setSearching] = useState(false);
  const [availability, setAvailability] = useState<BookingAvailabilityResultDto | null>(
    snapshot.availabilityPreview
  );

  // Add Resource Form
  const [resName, setResName] = useState('');
  const [resType, setResType] = useState<BookingResourceType>('staff');
  const [resRole, setResRole] = useState('');
  const [resCapacity, setResCapacity] = useState(1);
  const [resSkills, setResSkills] = useState('strategy, demo');
  const [resShiftStart, setResShiftStart] = useState('09:30');
  const [resShiftEnd, setResShiftEnd] = useState('18:30');

  // Add Service Form
  const [svcTitle, setSvcTitle] = useState('');
  const [svcCategory, setSvcCategory] = useState('Advisory');
  const [svcDuration, setSvcDuration] = useState(60);
  const [svcFee, setSvcFee] = useState(2500);
  const [svcDepositPct, setSvcDepositPct] = useState(25);
  const [svcReqType, setSvcReqType] = useState<BookingResourceType>('staff');
  const [svcReqSkills, setSvcReqSkills] = useState('strategy');

  // Opening Hours & Blackouts
  const [workingDays, setWorkingDays] = useState<number[]>(snapshot.schedule.workingDays);
  const [openTime, setOpenTime] = useState(snapshot.schedule.openTime);
  const [closeTime, setCloseTime] = useState(snapshot.schedule.closeTime);
  const [slotInterval, setSlotInterval] = useState(snapshot.schedule.slotIntervalMinutes);
  const [bufferMin, setBufferMin] = useState(snapshot.schedule.bufferMinutes);
  const [blackoutDate, setBlackoutDate] = useState('');
  const [blackoutReason, setBlackoutReason] = useState('');

  // Policy State (Overbooking Protection & Hold TTL)
  const [allowOverbooking, setAllowOverbooking] = useState(snapshot.policy.allowOverbooking);
  const [maxOverbookingPercent, setMaxOverbookingPercent] = useState(
    snapshot.policy.maxOverbookingPercent
  );
  const [defaultHoldTtlMinutes, setDefaultHoldTtlMinutes] = useState(
    snapshot.policy.defaultHoldTtlMinutes
  );
  const [cancellationWindowHours, setCancellationWindowHours] = useState(
    snapshot.policy.cancellationWindowHours
  );
  const [autoFillWaitlistOnCancel, setAutoFillWaitlistOnCancel] = useState(
    snapshot.policy.autoFillWaitlistOnCancel
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setWorkingDays(snapshot.schedule.workingDays);
    setOpenTime(snapshot.schedule.openTime);
    setCloseTime(snapshot.schedule.closeTime);
    setSlotInterval(snapshot.schedule.slotIntervalMinutes);
    setBufferMin(snapshot.schedule.bufferMinutes);
    setAllowOverbooking(snapshot.policy.allowOverbooking);
    setMaxOverbookingPercent(snapshot.policy.maxOverbookingPercent);
    setDefaultHoldTtlMinutes(snapshot.policy.defaultHoldTtlMinutes);
    setCancellationWindowHours(snapshot.policy.cancellationWindowHours);
    setAutoFillWaitlistOnCancel(snapshot.policy.autoFillWaitlistOnCancel);
  }, [snapshot.schedule, snapshot.policy]);

  const runSearch = async () => {
    setSearching(true);
    try {
      const qs = new URLSearchParams({
        date: searchDate,
        branchId,
        serviceId,
        resourceType,
        partySize: String(partySize),
      });
      const res = await authorizedFetch(`/api/services/booking/availability/search?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Availability search failed.');
      setAvailability(json);
      onNotice(
        json.isClosedOrBlackout
          ? `Closed on ${searchDate}: ${json.closedReason}`
          : `Found ${json.availableSlots}/${json.totalSlots} available slots (${json.overallOccupancyPercent}% occupancy).`
      );
    } catch (err: any) {
      onNotice(err?.message || 'Unable to query availability.');
    } finally {
      setSearching(false);
    }
  };

  const handleQuickHold = async (time: string, resourceId?: string) => {
    setBusy(true);
    try {
      const res = await authorizedFetch('/api/services/booking/reservations/holds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId,
          serviceId,
          resourceId,
          appointmentDate: searchDate,
          appointmentTime: time,
          partySize,
          customerName: 'Hold Preview Guest',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to create hold.');
      await onRefresh();
      await runSearch();
      onNotice(`Temporary hold ${json.hold.holdToken} locked ${time} (${json.hold.resourceName}) for ${defaultHoldTtlMinutes} min.`);
    } catch (err: any) {
      onNotice(err?.message || 'Failed to hold slot.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resName.trim()) return;
    setBusy(true);
    try {
      const res = await authorizedFetch('/api/services/booking/availability/resources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: resName.trim(),
          type: resType,
          roleOrLabel: resRole.trim() || `${resType} resource`,
          branchIds: [branchId],
          skills: resSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          capacity: Number(resCapacity) || 1,
          shiftStart: resShiftStart,
          shiftEnd: resShiftEnd,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add resource.');
      setResName('');
      setResRole('');
      onNotice(`Added ${json.resource.type} resource "${json.resource.name}" (capacity ${json.resource.capacity}).`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Could not create resource.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcTitle.trim()) return;
    setBusy(true);
    try {
      const res = await authorizedFetch('/api/services/booking/availability/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: svcTitle.trim(),
          category: svcCategory.trim() || 'General',
          durationMinutes: Number(svcDuration) || 60,
          feeINR: Number(svcFee) || 0,
          depositPercent: Number(svcDepositPct) || 0,
          requiredResourceTypes: [svcReqType],
          requiredSkills: svcReqSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          maxPartySize: svcReqType === 'staff' ? 1 : 12,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create service.');
      setSvcTitle('');
      onNotice(`Added bookable service "${json.service.title}" requiring [${json.service.requiredSkills.join(', ')}].`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Could not create service.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOpeningHours = async (extra?: {
    addBlackout?: { date: string; reason: string };
    removeBlackoutDate?: string;
  }) => {
    setBusy(true);
    try {
      const res = await authorizedFetch('/api/services/booking/availability/opening-hours', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workingDays,
          openTime,
          closeTime,
          slotIntervalMinutes: Number(slotInterval),
          bufferMinutes: Number(bufferMin),
          ...(extra || {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update opening hours.');
      setBlackoutDate('');
      setBlackoutReason('');
      onNotice('Saved opening hours, buffers, and blackout calendar across workspace & public widget.');
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Could not update schedule.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePolicy = async () => {
    setBusy(true);
    try {
      const res = await authorizedFetch('/api/services/booking/availability/policy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          allowOverbooking,
          maxOverbookingPercent: allowOverbooking ? Number(maxOverbookingPercent) : 0,
          defaultHoldTtlMinutes: Number(defaultHoldTtlMinutes),
          cancellationWindowHours: Number(cancellationWindowHours),
          autoFillWaitlistOnCancel,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save booking policy.');
      onNotice('Updated overbooking protection, temporary hold TTL, and waitlist auto-fill policies.');
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Could not save policy.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Live Availability Search & Demand-Aware Slot Suggestions */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Availability Search &amp; Demand-Aware Slot Suggestions
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Constraint-based matching across branches, staff skills, rooms, tables, classes, live capacity, holds, and external calendar blocks.
            </p>
          </div>
          <button
            type="button"
            data-testid="booking-search-submit"
            disabled={searching}
            onClick={() => void runSearch()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF6B1A] hover:bg-[#e85d10] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5" />
            {searching ? 'Searching...' : 'Search Availability'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-slate-400 font-medium">Date</span>
            <input
              type="date"
              data-testid="booking-search-date"
              value={searchDate}
              onChange={(e) => setSearchDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-slate-400 font-medium">Branch / Location</span>
            <select
              data-testid="booking-search-branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {snapshot.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.city})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-slate-400 font-medium">Service / Class / Space</span>
            <select
              data-testid="booking-search-service"
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {snapshot.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.durationMinutes}m)
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-slate-400 font-medium">Resource Type</span>
            <select
              value={resourceType}
              onChange={(e) => setResourceType(e.target.value as BookingResourceType | 'all')}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Compatible Resources</option>
              <option value="staff">Staff Specialists</option>
              <option value="room">Rooms &amp; Suites</option>
              <option value="table">Dining Tables</option>
              <option value="class">Group Classes</option>
              <option value="equipment">Equipment</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-slate-400 font-medium">Party / Seats</span>
            <input
              type="number"
              min={1}
              max={50}
              value={partySize}
              onChange={(e) => setPartySize(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums"
            />
          </label>
        </div>

        {/* Demand-Aware Suggestions Strip */}
        {availability && !availability.isClosedOrBlackout && availability.demandSuggestions.length > 0 && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Top Demand-Aware Recommended Slots · {availability.date} · {availability.availableSlots}/{availability.totalSlots} open ({availability.overallOccupancyPercent}% utilization)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {availability.demandSuggestions.map((sug) => (
                <div
                  key={sug.time}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      <span>
                        {sug.time}–{sug.endTime}
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Fit {sug.suggestedScore}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                      {sug.recommendedResourceName} · {sug.demandTier.replace('_', ' ')}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {sug.reason}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleQuickHold(sug.time)}
                      className="flex-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      Hold ({defaultHoldTtlMinutes}m)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickReserveSlot({
                          date: availability.date,
                          time: sug.time,
                          branchId,
                          serviceId,
                          partySize,
                        })
                      }
                      className="flex-1 px-2.5 py-1.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Book Slot
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Full Day Slot Availability Grid */}
        {availability && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            {availability.isClosedOrBlackout ? (
              <div className="text-xs text-amber-700 dark:text-amber-400 py-3">
                {availability.closedReason}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table data-testid="booking-slot-table" className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">Window</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">Demand Tier</th>
                      <th className="py-2 pr-3 font-medium text-right">Remaining Capacity</th>
                      <th className="py-2 pr-3 font-medium">Matched Resources</th>
                      <th className="py-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {availability.slots.slice(0, 12).map((slot) => (
                      <tr key={slot.time} data-testid={`booking-slot-row-${slot.time}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 pr-3 font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                          {slot.time} – {slot.endTime}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={
                              slot.available
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : 'text-rose-700 dark:text-rose-400 font-medium'
                            }
                          >
                            {slot.available ? 'Open' : 'Unavailable'}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                          {slot.demandTier.replace('_', ' ')} ·{' '}
                          <span className="font-mono tabular-nums">{slot.utilizationPercent}%</span>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {slot.remainingCapacity} / {slot.effectiveCeiling}
                        </td>
                        <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                          {slot.available
                            ? slot.matchedResources
                                .slice(0, 2)
                                .map((r) => `${r.resourceName} (${r.compatibilityScore})`)
                                .join(' · ')
                            : slot.blockedReason}
                        </td>
                        <td className="py-2 text-right">
                          {slot.available ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                data-testid="booking-slot-hold-btn"
                                disabled={busy}
                                onClick={() =>
                                  void handleQuickHold(slot.time, slot.matchedResources[0]?.resourceId)
                                }
                                className="text-xs text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                              >
                                Hold
                              </button>
                              <button
                                type="button"
                                data-testid="booking-slot-reserve-btn"
                                onClick={() =>
                                  onQuickReserveSlot({
                                    date: availability.date,
                                    time: slot.time,
                                    branchId,
                                    serviceId,
                                    resourceId: slot.matchedResources[0]?.resourceId,
                                    partySize,
                                  })
                                }
                                className="text-xs font-semibold text-[#FF6B1A] hover:underline cursor-pointer"
                              >
                                Reserve
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400">Full / Blocked</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Resource Roster & Service Skill Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#FF6B1A]" />
                <span>Resource Calendars, Skills &amp; Capacity ({snapshot.resources.length})</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Staff, rooms, tables, classes &amp; equipment with shift windows, breaks, and skill tags.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto text-xs">
            {snapshot.resources.map((r) => (
              <div key={r.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{r.name}</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {r.type} · {r.roleOrLabel} · Capacity{' '}
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                      {r.capacity}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Shift {r.shiftStart}–{r.shiftEnd}
                    {r.breakStart ? ` · Break ${r.breakStart}–${r.breakEnd}` : ''} · Skills:{' '}
                    {r.skills.join(', ') || 'general'}
                  </div>
                </div>
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                  {r.active ? 'Active' : 'Paused'}
                </span>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddResource} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
            <div className="font-semibold text-slate-700 dark:text-slate-300">Add Resource to Calendar</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Resource Name (e.g. Dr. Ananya / Room B)"
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                required
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <select
                value={resType}
                onChange={(e) => setResType(e.target.value as BookingResourceType)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="staff">Staff</option>
                <option value="room">Room</option>
                <option value="table">Table</option>
                <option value="class">Class</option>
                <option value="equipment">Equipment</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={1}
                placeholder="Capacity"
                value={resCapacity}
                onChange={(e) => setResCapacity(Number(e.target.value) || 1)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tabular-nums"
              />
              <input
                type="time"
                value={resShiftStart}
                onChange={(e) => setResShiftStart(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
              />
              <input
                type="time"
                value={resShiftEnd}
                onChange={(e) => setResShiftEnd(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Skills (comma-separated, e.g. strategy, gst_compliance)"
                value={resSkills}
                onChange={(e) => setResSkills(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </form>
        </section>

        {/* Bookable Services & Compatibility Rules */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#FF6B1A]" />
              <span>Service Compatibility &amp; Deposit Rules ({snapshot.services.length})</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Services enforce required resource types, mandatory staff skills, and upfront deposit percentages.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto text-xs">
            {snapshot.services.map((s) => (
              <div key={s.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{s.title}</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {s.category} · <span className="font-mono tabular-nums">{s.durationMinutes}m</span> · ₹
                    <span className="font-mono tabular-nums">{s.feeINR.toLocaleString('en-IN')}</span> · Deposit{' '}
                    <span className="font-mono tabular-nums">{s.depositPercent}%</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    Requires: [{s.requiredResourceTypes.join(', ')}] · Skills: [{s.requiredSkills.join(', ') || 'any'}]
                  </div>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddService} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
            <div className="font-semibold text-slate-700 dark:text-slate-300">Add Service with Skill Constraints</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Service Title"
                value={svcTitle}
                onChange={(e) => setSvcTitle(e.target.value)}
                required
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                placeholder="Category"
                value={svcCategory}
                onChange={(e) => setSvcCategory(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="grid grid-cols-4 gap-2">
              <input
                type="number"
                min={15}
                value={svcDuration}
                onChange={(e) => setSvcDuration(Number(e.target.value) || 60)}
                placeholder="Min"
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
              />
              <input
                type="number"
                min={0}
                value={svcFee}
                onChange={(e) => setSvcFee(Number(e.target.value) || 0)}
                placeholder="Fee INR"
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={svcDepositPct}
                onChange={(e) => setSvcDepositPct(Number(e.target.value) || 0)}
                placeholder="Dep %"
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
              />
              <select
                value={svcReqType}
                onChange={(e) => setSvcReqType(e.target.value as BookingResourceType)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="staff">Staff</option>
                <option value="room">Room</option>
                <option value="table">Table</option>
                <option value="class">Class</option>
                <option value="equipment">Equipment</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Required skills (comma-separated)"
                value={svcReqSkills}
                onChange={(e) => setSvcReqSkills(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* 3. Opening Hours, Blackout Dates & Overbooking Protection Policy */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#FF6B1A]" />
              <span>Opening Hours &amp; Blackout Dates</span>
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveOpeningHours()}
              className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              Save Hours
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {DAY_LABELS.map((lbl, idx) => {
              const active = workingDays.includes(idx);
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() =>
                    setWorkingDays(
                      active ? workingDays.filter((d) => d !== idx) : [...workingDays, idx].sort()
                    )
                  }
                  className={`px-3 py-1.5 rounded-md font-mono font-semibold cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'border border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="space-y-1">
              <span className="text-slate-500">Open</span>
              <input
                type="time"
                value={openTime}
                onChange={(e) => setOpenTime(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Close</span>
              <input
                type="time"
                value={closeTime}
                onChange={(e) => setCloseTime(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Interval (m)</span>
              <input
                type="number"
                min={15}
                max={120}
                value={slotInterval}
                onChange={(e) => setSlotInterval(Number(e.target.value) || 30)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Buffer (m)</span>
              <input
                type="number"
                min={0}
                max={120}
                value={bufferMin}
                onChange={(e) => setBufferMin(Number(e.target.value) || 0)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Blackout &amp; Holiday Closures ({snapshot.schedule.blackoutDates.length})
            </div>
            <div className="flex gap-2">
              <input
                type="date"
                value={blackoutDate}
                onChange={(e) => setBlackoutDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <input
                type="text"
                placeholder="Closure reason"
                value={blackoutReason}
                onChange={(e) => setBlackoutReason(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={busy || !blackoutDate}
                onClick={() =>
                  void handleSaveOpeningHours({
                    addBlackout: { date: blackoutDate, reason: blackoutReason || 'Holiday Closure' },
                  })
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                Block Date
              </button>
            </div>
            <div className="space-y-1">
              {snapshot.schedule.blackoutDates.map((b) => (
                <div
                  key={b.date}
                  className="flex items-center justify-between py-1 text-slate-600 dark:text-slate-300"
                >
                  <span>
                    <strong className="font-mono tabular-nums">{b.date}</strong> · {b.reason}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSaveOpeningHours({ removeBlackoutDate: b.date })}
                    className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Unblock
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FF6B1A]" />
              <span>Overbooking Protection &amp; Engine Policies</span>
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSavePolicy()}
              className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              Save Policy
            </button>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Strict Overbooking Protection
                </div>
                <div className="text-slate-500">
                  {allowOverbooking
                    ? `Controlled overbooking allowed up to +${maxOverbookingPercent}% above nominal capacity`
                    : 'Hard capacity ceiling active — excess requests rejected with HTTP 409 CAPACITY_OVERBOOKED'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={allowOverbooking}
                onChange={(e) => setAllowOverbooking(e.target.checked)}
                className="accent-[#FF6B1A]"
              />
            </label>

            {allowOverbooking && (
              <label className="block space-y-1">
                <span className="text-slate-600 dark:text-slate-400">Max Overbooking Buffer (%)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={maxOverbookingPercent}
                  onChange={(e) => setMaxOverbookingPercent(Number(e.target.value) || 0)}
                  className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                />
              </label>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400">Temporary Hold TTL (min)</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={defaultHoldTtlMinutes}
                  onChange={(e) => setDefaultHoldTtlMinutes(Number(e.target.value) || 10)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400">Free Cancellation Window (hrs)</span>
                <input
                  type="number"
                  min={0}
                  max={168}
                  value={cancellationWindowHours}
                  onChange={(e) => setCancellationWindowHours(Number(e.target.value) || 12)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                />
              </label>
            </div>

            <label className="flex items-center justify-between gap-3 py-1.5 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Automatic Waitlist Auto-Fill on Cancellation
                </div>
                <div className="text-slate-500">
                  Automatically promotes the highest-priority compatible waitlist customer when a slot opens up.
                </div>
              </div>
              <input
                type="checkbox"
                checked={autoFillWaitlistOnCancel}
                onChange={(e) => setAutoFillWaitlistOnCancel(e.target.checked)}
                className="accent-[#FF6B1A]"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
};
