import React, { useState } from 'react';
import { CalendarSync, Check, Code2, Copy, Globe, Plus, ShieldAlert } from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { BookingOverviewSnapshot } from './bookingTypes';

interface Props {
  snapshot: BookingOverviewSnapshot;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}

export const BookingWidgetsSyncPanel: React.FC<Props> = ({
  snapshot,
  onRefresh,
  onNotice,
}) => {
  // Public Page Builder
  const [pageTitle, setPageTitle] = useState('');
  const [pageSlug, setPageSlug] = useState('');
  const [pagePreset, setPagePreset] = useState<'consulting' | 'clinic' | 'salon' | 'restaurant' | 'classes' | 'equipment'>('clinic');
  const [pageRequireDep, setPageRequireDep] = useState(true);

  // Embed Widget Config
  const [widgetSlug, setWidgetSlug] = useState(snapshot.embedWidget.pageSlug);
  const [widgetMode, setWidgetMode] = useState(snapshot.embedWidget.widgetMode);
  const [themeMode, setThemeMode] = useState(snapshot.embedWidget.themeMode);
  const [accentHex, setAccentHex] = useState(snapshot.embedWidget.accentHex);
  const [defaultBranchId, setDefaultBranchId] = useState(snapshot.embedWidget.defaultBranchId);
  const [defaultServiceId, setDefaultServiceId] = useState(snapshot.embedWidget.defaultServiceId);
  const [allowedDomains, setAllowedDomains] = useState(snapshot.embedWidget.allowedDomains.join(', '));
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // External Calendar Block Import
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [extProvider, setExtProvider] = useState<'google' | 'outlook' | 'ical'>('google');
  const [extResourceId, setExtResourceId] = useState(snapshot.resources[0]?.id || '');
  const [extTitle, setExtTitle] = useState('');
  const [extDate, setExtDate] = useState(tomorrow);
  const [extStart, setExtStart] = useState('10:00');
  const [extEnd, setExtEnd] = useState('11:00');
  const [busy, setBusy] = useState(false);

  const handleCopy = (text: string, key: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
    onNotice('Copied embed code to clipboard.');
  };

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageTitle.trim() || !pageSlug.trim()) return;
    setBusy(true);
    try {
      const res = await authorizedFetch('/api/services/booking/widgets/pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: pageTitle.trim(),
          slug: pageSlug.trim(),
          industryPreset: pagePreset,
          accentHex,
          branchIds: snapshot.branches.map((b) => b.id),
          serviceIds: snapshot.services.map((s) => s.id),
          requireDepositOnline: pageRequireDep,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Page save failed.');
      setPageTitle('');
      setPageSlug('');
      onNotice(`Published public booking page "/book/${json.page.slug}" (${json.page.industryPreset}).`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to create public booking page.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEmbedWidget = async () => {
    setBusy(true);
    try {
      const res = await authorizedFetch('/api/services/booking/widgets/embed', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageSlug: widgetSlug,
          widgetMode,
          themeMode,
          accentHex,
          defaultBranchId,
          defaultServiceId,
          allowedDomains: allowedDomains
            .split(',')
            .map((d) => d.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Widget update failed.');
      onNotice('Updated embeddable booking widget settings and regenerated snippets.');
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to update embed widget.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddExternalEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extTitle.trim()) return;
    setBusy(true);
    try {
      const res = await authorizedFetch('/api/services/booking/widgets/calendar-sync/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: extProvider,
          resourceId: extResourceId,
          title: extTitle.trim(),
          date: extDate,
          startTime: extStart,
          endTime: extEnd,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Calendar import failed.');
      setExtTitle('');
      onNotice(
        json.event.conflictingBookingId
          ? `Synced ${extProvider} event — detected overlap conflict with ${json.event.conflictingBookingSummary}!`
          : `Synced ${extProvider} busy block "${json.event.title}" onto resource calendar.`
      );
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Unable to import external event.');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveConflict = async (
    eventId: string,
    resolution: 'reschedule_booking' | 'reassign_resource' | 'override_external' | 'dismiss'
  ) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(
        `/api/services/booking/widgets/calendar-sync/conflicts/${eventId}/resolve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resolution }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Conflict resolution failed.');
      onNotice(`Resolved calendar conflict: ${json.event.resolvedNote}`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err?.message || 'Could not resolve conflict.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Public Booking Pages & Embeddable Widget Generator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#FF6B1A]" />
              <span>Public Booking Pages ({snapshot.publicPages.length})</span>
            </h3>
            <p className="text-slate-500 dark:text-slate-400">
              Publish dedicated self-service booking pages tailored to consulting, clinics, salons, restaurants, classes, or equipment.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {snapshot.publicPages.map((p) => (
              <div key={p.id} className="py-2.5 flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{p.title}</div>
                  <div className="text-slate-500 font-mono">
                    /book/{p.slug} · {p.industryPreset} · {p.published ? 'Published' : 'Draft'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWidgetSlug(p.slug)}
                  className="text-[#FF6B1A] font-semibold hover:underline cursor-pointer whitespace-nowrap"
                >
                  Use in Widget
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreatePage} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="font-semibold text-slate-700 dark:text-slate-300">Create Public Booking Page</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Page Title"
                value={pageTitle}
                onChange={(e) => setPageTitle(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                required
                placeholder="url-slug (e.g. dental-clinic)"
                value={pageSlug}
                onChange={(e) => setPageSlug(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={pagePreset}
                onChange={(e) => setPagePreset(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="consulting">Consulting &amp; Advisory</option>
                <option value="clinic">Medical / Dental Clinic</option>
                <option value="salon">Salon &amp; Wellness</option>
                <option value="restaurant">Restaurant &amp; Dining Tables</option>
                <option value="classes">Fitness &amp; Group Classes</option>
                <option value="equipment">Studio &amp; Equipment Rental</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pageRequireDep}
                  onChange={(e) => setPageRequireDep(e.target.checked)}
                  className="accent-[#FF6B1A]"
                />
                <span>Online Deposit</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Publish
              </button>
            </div>
          </form>
        </section>

        {/* Embeddable Booking Widget Studio */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Code2 className="w-4 h-4 text-[#FF6B1A]" />
              <span>Embeddable Booking Widgets</span>
            </h3>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveEmbedWidget()}
              className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              Update Snippets
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-slate-500">Embed Mode</span>
              <select
                value={widgetMode}
                onChange={(e) => setWidgetMode(e.target.value as any)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="inline">Inline Frame</option>
                <option value="popup">Popup Modal</option>
                <option value="floating_button">Floating Button</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Theme</span>
              <select
                value={themeMode}
                onChange={(e) => setThemeMode(e.target.value as any)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="auto">Auto</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Accent Hex</span>
              <input
                type="text"
                value={accentHex}
                onChange={(e) => setAccentHex(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={defaultBranchId}
              onChange={(e) => setDefaultBranchId(e.target.value)}
              className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {snapshot.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  Default Branch: {b.name}
                </option>
              ))}
            </select>
            <select
              value={defaultServiceId}
              onChange={(e) => setDefaultServiceId(e.target.value)}
              className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {snapshot.services.map((s) => (
                <option key={s.id} value={s.id}>
                  Default Service: {s.title}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={allowedDomains}
            onChange={(e) => setAllowedDomains(e.target.value)}
            placeholder="Allowed embed domains (comma-separated)"
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
          />

          <div className="space-y-2 pt-1">
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>Responsive iFrame Snippet</span>
                <button
                  type="button"
                  onClick={() => handleCopy(snapshot.embedSnippets.iframeSnippet, 'iframe')}
                  className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  {copiedKey === 'iframe' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === 'iframe' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] overflow-x-auto text-slate-800 dark:text-slate-200">
                {snapshot.embedSnippets.iframeSnippet}
              </pre>
            </div>
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>Drop-In JavaScript Widget Snippet</span>
                <button
                  type="button"
                  onClick={() => handleCopy(snapshot.embedSnippets.scriptSnippet, 'script')}
                  className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  {copiedKey === 'script' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  {copiedKey === 'script' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] overflow-x-auto text-slate-800 dark:text-slate-200">
                {snapshot.embedSnippets.scriptSnippet}
              </pre>
            </div>
          </div>
        </section>
      </div>

      {/* 2. Two-Way Calendar Synchronization & Conflict Resolution */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <CalendarSync className="w-4 h-4 text-[#FF6B1A]" />
            <span>Calendar Synchronization &amp; Conflict Resolution</span>
          </h3>
          <p className="text-slate-500 dark:text-slate-400">
            Ingests Google Calendar, Microsoft Outlook, and Apple iCal busy blocks, flags overlapping internal reservations, and resolves conflicts cleanly.
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {snapshot.externalCalendarEvents.map((ev) => (
            <div key={ev.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  {ev.resolutionStatus === 'unresolved' && ev.conflictingBookingId && (
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  )}
                  <span>
                    {ev.title} · {ev.provider.toUpperCase()}
                  </span>
                </div>
                <div className="text-slate-500 font-mono tabular-nums">
                  {ev.resourceName} · {ev.date} ({ev.startTime}–{ev.endTime}) · Status:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {ev.resolutionStatus.replace(/_/g, ' ')}
                  </strong>
                </div>
                {ev.conflictingBookingSummary && (
                  <div className="text-rose-700 dark:text-rose-400">
                    Overlaps internal reservation: {ev.conflictingBookingSummary}
                  </div>
                )}
                {ev.resolvedNote && (
                  <div className="text-emerald-700 dark:text-emerald-400">{ev.resolvedNote}</div>
                )}
              </div>

              {ev.resolutionStatus === 'unresolved' && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {ev.conflictingBookingId && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleResolveConflict(ev.id, 'reschedule_booking')}
                        className="px-2.5 py-1.5 rounded bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Auto-Shift Booking (+1h)
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleResolveConflict(ev.id, 'reassign_resource')}
                        className="px-2.5 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Reassign Resource
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResolveConflict(ev.id, 'override_external')}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    Override External
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResolveConflict(ev.id, 'dismiss')}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 cursor-pointer whitespace-nowrap"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAddExternalEvent} className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-6 gap-2">
          <select
            value={extProvider}
            onChange={(e) => setExtProvider(e.target.value as any)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="google">Google Calendar</option>
            <option value="outlook">Outlook 365</option>
            <option value="ical">Apple iCal</option>
          </select>
          <select
            value={extResourceId}
            onChange={(e) => setExtResourceId(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {snapshot.resources.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="External Busy Event Title"
            value={extTitle}
            onChange={(e) => setExtTitle(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <input
            type="date"
            value={extDate}
            onChange={(e) => setExtDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
          />
          <div className="flex gap-1">
            <input
              type="time"
              value={extStart}
              onChange={(e) => setExtStart(e.target.value)}
              className="w-1/2 px-1.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
            <input
              type="time"
              value={extEnd}
              onChange={(e) => setExtEnd(e.target.value)}
              className="w-1/2 px-1.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap"
          >
            Sync Busy Block
          </button>
        </form>
      </section>
    </div>
  );
};
