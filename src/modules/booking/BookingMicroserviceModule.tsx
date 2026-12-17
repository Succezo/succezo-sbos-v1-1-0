import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  Globe,
  ListChecks,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';
import { AppointmentsBookingsModule } from '../../components/AppointmentsBookingsModule';
import { BookingOverviewSnapshot } from './bookingTypes';
import { BookingAvailabilityCalendarPanel } from './BookingAvailabilityCalendarPanel';
import { BookingReservationsHoldsPanel } from './BookingReservationsHoldsPanel';
import { BookingWaitlistCheckinPanel } from './BookingWaitlistCheckinPanel';
import { BookingWidgetsSyncPanel } from './BookingWidgetsSyncPanel';

type BookingTabId =
  | 'availability'
  | 'reservations'
  | 'waitlist_checkin'
  | 'widgets_sync'
  | 'classic_studio';

interface BookingMicroserviceModuleProps {
  tenantId?: string;
  accentColor?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const BookingMicroserviceModule: React.FC<BookingMicroserviceModuleProps> = ({
  tenantId = 'default-workspace',
  accentColor = '#FF6B1A',
  enabledSubmodules,
  onNavigateModule,
}) => {
  const [snapshot, setSnapshot] = useState<BookingOverviewSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<BookingTabId>('availability');
  const [notice, setNotice] = useState<string | null>(null);
  const [prefillSlot, setPrefillSlot] = useState<{
    date: string;
    time: string;
    branchId: string;
    serviceId: string;
    resourceId?: string;
    partySize: number;
  } | null>(null);

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch('/api/services/booking/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Booking engine.');
      setSnapshot(json);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Booking microservice.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot, tenantId]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 5500);
  };

  const tabs: Array<{
    id: BookingTabId;
    label: string;
    submoduleId?: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'availability', label: 'Availability & Calendars', submoduleId: 'booking.availability', icon: Calendar },
    { id: 'reservations', label: 'Reservations & Holds', submoduleId: 'booking.lifecycle', icon: CalendarClock },
    { id: 'waitlist_checkin', label: 'Waitlist, Check-In & Risk', submoduleId: 'booking.waitlist_checkin', icon: ListChecks },
    { id: 'widgets_sync', label: 'Public Pages, Widgets & Sync', submoduleId: 'booking.public_widgets', icon: Globe },
    { id: 'classic_studio', label: 'Sessions & Config Studio', icon: SlidersHorizontal },
  ];

  const visibleTabs = tabs.filter((t) => !t.submoduleId || isSubEnabled(t.submoduleId));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Module 05 · Universal Booking &amp; Resource Scheduling Engine · {tenantId}
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Booking, Availability &amp; Resource Scheduling
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
            Unified scheduling engine for staff appointments, rooms, tables, classes, and equipment — with constraint-based allocation, overbooking protection, temporary holds, waitlist auto-fill, payment recovery, and embeddable public booking pages.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onNavigateModule && (
            <button
              type="button"
              onClick={() => onNavigateModule('hospitality')}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Hospitality Handoff
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSnapshot()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Live KPI Strip */}
      {snapshot && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Bookings</div>
            <div
              data-testid="booking-kpi-active"
              className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1"
            >
              {snapshot.kpis.activeBookings}
            </div>
            <div className="text-[11px] text-slate-500">{snapshot.kpis.totalResources} resources</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Temp Holds</div>
            <div
              data-testid="booking-kpi-holds"
              className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1"
            >
              {snapshot.kpis.activeHolds}
            </div>
            <div className="text-[11px] text-slate-500">TTL {snapshot.policy.defaultHoldTtlMinutes}m</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Waitlist Queue</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {snapshot.kpis.waitlistCount}
            </div>
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
              Auto-fill {snapshot.policy.autoFillWaitlistOnCancel ? 'On' : 'Off'}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Deposits Collected</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              ₹{snapshot.kpis.depositsCollectedINR.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-amber-700 dark:text-amber-400">
              {snapshot.kpis.interruptedPaymentsCount} interrupted
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">High Cancel Risk</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-1">
              {snapshot.kpis.highRiskBookings}
            </div>
            <div className="text-[11px] text-slate-500">{snapshot.kpis.noShowCount} no-shows</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Calendar Conflicts</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {snapshot.kpis.unresolvedCalendarConflicts}
            </div>
            <div className="text-[11px] text-slate-500">Two-way sync</div>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {notice && (
        <div
          data-testid="booking-notice"
          className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
        >
          {notice}
        </div>
      )}

      {/* Submodule Navigation Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`booking-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      {error && (
        <div className="p-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading && !snapshot && (
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-500">
          Loading Booking &amp; Resource Scheduling workspace...
        </div>
      )}

      {activeTab === 'classic_studio' ? (
        <AppointmentsBookingsModule accentColor={accentColor} tenantId={tenantId} />
      ) : (
        snapshot && (
          <>
            {activeTab === 'availability' && (
              <BookingAvailabilityCalendarPanel
                snapshot={snapshot}
                onRefresh={loadSnapshot}
                onQuickReserveSlot={(slot) => {
                  setPrefillSlot(slot);
                  setActiveTab('reservations');
                  showNotice(`Pre-filled reservation form for ${slot.date} at ${slot.time}.`);
                }}
                onNotice={showNotice}
              />
            )}
            {activeTab === 'reservations' && (
              <BookingReservationsHoldsPanel
                snapshot={snapshot}
                prefillSlot={prefillSlot}
                onRefresh={loadSnapshot}
                onNotice={showNotice}
              />
            )}
            {activeTab === 'waitlist_checkin' && (
              <BookingWaitlistCheckinPanel
                snapshot={snapshot}
                onRefresh={loadSnapshot}
                onNotice={showNotice}
              />
            )}
            {activeTab === 'widgets_sync' && (
              <BookingWidgetsSyncPanel
                snapshot={snapshot}
                onRefresh={loadSnapshot}
                onNotice={showNotice}
              />
            )}
          </>
        )
      )}
    </div>
  );
};
