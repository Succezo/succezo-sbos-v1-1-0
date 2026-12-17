import React, { useMemo, useState } from 'react';
import {
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Activity, MapPin, QrCode, RefreshCw, Sparkles } from 'lucide-react';
import {
  buildVCardScanHeatmapData,
  StaffVCardProfile,
  VCardHeatmapCell,
  VCardScanEvent,
} from '../utils/staffVCardEngine';

interface VCardAnalyticsTabProps {
  cards: StaffVCardProfile[];
  events: VCardScanEvent[];
  accentColor: string;
  contrastTextOnAccent: string;
  onSimulateScan: (cardId: string, originCity: string, originRegion: string) => void;
  onRefreshEvents?: () => void;
}

const CITY_PRESETS: Array<{ city: string; region: string }> = [
  { city: 'Mumbai', region: 'MH, India' },
  { city: 'Bengaluru', region: 'KA, India' },
  { city: 'Delhi NCR', region: 'DL, India' },
  { city: 'Pune', region: 'MH, India' },
  { city: 'Dubai', region: 'UAE' },
  { city: 'London', region: 'UK' },
];

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SLOT_LABELS = ['Morning', 'Afternoon', 'Evening'];

const SOURCE_LABELS: Record<string, string> = {
  qr_scan: 'QR Scan',
  share_link_open: 'Share Link',
  vcf_download: 'VCF Save',
  qr_download: 'QR Export',
};

function resolveHeatmapCellFill(intensity: 0 | 1 | 2 | 3 | 4, accentHex: string): string {
  if (intensity === 0) return '#e5e7eb';
  if (intensity === 1) return '#fde68a';
  if (intensity === 2) return '#f59e0b';
  if (intensity === 3) return '#d97706';
  return accentHex || '#b45309';
}

interface HeatmapTileShapeProps {
  cx?: number;
  cy?: number;
  payload?: VCardHeatmapCell;
  fill?: string;
}

const HeatmapTileShape: React.FC<HeatmapTileShapeProps> = ({ cx = 0, cy = 0, payload, fill }) => {
  const width = 44;
  const height = 34;
  return (
    <g>
      <rect
        x={cx - width / 2}
        y={cy - height / 2}
        width={width}
        height={height}
        rx={6}
        ry={6}
        fill={fill || '#e5e7eb'}
        stroke="#ffffff"
        strokeOpacity={0.35}
        strokeWidth={1}
      />
      <text
        x={cx}
        y={cy + 4}
        textAnchor="middle"
        fontSize={11}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        fontWeight={700}
        fill={payload && payload.intensity >= 2 ? '#ffffff' : '#374151'}
      >
        {payload ? payload.count : 0}
      </text>
    </g>
  );
};

export const VCardAnalyticsTab: React.FC<VCardAnalyticsTabProps> = ({
  cards,
  events,
  accentColor,
  contrastTextOnAccent,
  onSimulateScan,
  onRefreshEvents,
}) => {
  const [filterCardId, setFilterCardId] = useState<string>('all');
  const [selectedCityIdx, setSelectedCityIdx] = useState<number>(0);

  const summary = useMemo(
    () => buildVCardScanHeatmapData(events, filterCardId),
    [events, filterCardId]
  );

  const scopedEvents = useMemo(
    () =>
      (filterCardId === 'all' ? events : events.filter((e) => e.cardId === filterCardId)).slice(
        0,
        12
      ),
    [events, filterCardId]
  );

  const targetCardForSimulation =
    filterCardId !== 'all' ? filterCardId : cards[0]?.id || 'vcard-default-1';

  const handleTriggerSimulatedScan = () => {
    const preset = CITY_PRESETS[selectedCityIdx] || CITY_PRESETS[0];
    onSimulateScan(targetCardForSimulation, preset.city, preset.region);
  };

  return (
    <div data-testid="vcard-analytics-tab" className="space-y-6">
      {/* Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label
              htmlFor="vcard-analytics-card-filter"
              className="block text-[10px] font-mono uppercase text-neutral-500 mb-1"
            >
              Staff Scope
            </label>
            <select
              id="vcard-analytics-card-filter"
              data-testid="vcard-analytics-card-filter"
              value={filterCardId}
              onChange={(e) => setFilterCardId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-950 dark:text-white"
            >
              <option value="all">All Staff Cards ({cards.length})</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.employeeCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="vcard-simulate-city-select"
              className="block text-[10px] font-mono uppercase text-neutral-500 mb-1"
            >
              Test Origin Location
            </label>
            <select
              id="vcard-simulate-city-select"
              value={selectedCityIdx}
              onChange={(e) => setSelectedCityIdx(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-950 dark:text-white"
            >
              {CITY_PRESETS.map((loc, idx) => (
                <option key={loc.city} value={idx}>
                  {loc.city} · {loc.region}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {onRefreshEvents && (
            <button
              type="button"
              onClick={onRefreshEvents}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-neutral-600 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sync Events</span>
            </button>
          )}

          <button
            type="button"
            data-testid="simulate-vcard-scan-btn"
            onClick={handleTriggerSimulatedScan}
            style={{ backgroundColor: accentColor, color: contrastTextOnAccent }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Record Test QR Scan</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] font-mono uppercase text-neutral-500">
            Total Tracked Events
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            {summary.totalEvents}
          </div>
          <div className="text-[11px] text-neutral-500 mt-0.5">
            Scans, link opens &amp; saves
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] font-mono uppercase text-neutral-500">
            Direct QR Scans
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            {summary.qrScansCount}
          </div>
          <div className="text-[11px] text-neutral-500 mt-0.5">
            Camera scans &amp; QR exports
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] font-mono uppercase text-neutral-500">
            Unique Origin Cities
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
            {summary.uniqueLocationsCount}
          </div>
          <div className="text-[11px] text-neutral-500 mt-0.5">
            Distinct geo-resolved hubs
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] font-mono uppercase text-neutral-500">
            Peak Activity Window
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1.5 truncate">
            {summary.peakSlotLabel}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Highest client engagement window
          </div>
        </div>
      </div>

      {/* Main Analytics Grid: Simplified Recharts Heatmap + Origin Location Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Recharts Heatmap Matrix */}
        <section
          data-testid="vcard-recharts-heatmap"
          className="xl:col-span-7 p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                <span>QR Scan Frequency Heatmap (Day × Time Slot)</span>
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Recharts 21-cell engagement matrix across weekly business windows.
              </p>
            </div>

            <div className="flex items-center gap-1.5 text-[10px] font-mono text-neutral-500">
              <span>Low</span>
              {([0, 1, 2, 3, 4] as const).map((level) => (
                <span
                  key={level}
                  className="w-3.5 h-3.5 rounded-sm border border-neutral-300 dark:border-neutral-700"
                  style={{ backgroundColor: resolveHeatmapCellFill(level, accentColor) }}
                  title={`Intensity ${level}`}
                />
              ))}
              <span>Peak</span>
            </div>
          </div>

          <div className="w-full h-60">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 14, right: 20, bottom: 10, left: 24 }}>
                <XAxis
                  type="number"
                  dataKey="x"
                  domain={[-0.5, 6.5]}
                  ticks={[0, 1, 2, 3, 4, 5, 6]}
                  tickFormatter={(v: number) => DAY_LABELS[v] || ''}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#737373', fontFamily: 'ui-monospace, monospace' }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  domain={[-0.5, 2.5]}
                  ticks={[0, 1, 2]}
                  tickFormatter={(v: number) => SLOT_LABELS[v] || ''}
                  axisLine={false}
                  tickLine={false}
                  width={76}
                  tick={{ fontSize: 11, fill: '#737373', fontFamily: 'ui-monospace, monospace' }}
                />
                <ZAxis type="number" dataKey="count" range={[400, 1200]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: '#a3a3a3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload[0]) return null;
                    const cell = payload[0].payload as VCardHeatmapCell;
                    return (
                      <div className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-lg text-xs">
                        <div className="font-bold text-neutral-950 dark:text-white font-mono">
                          {cell.day} · {cell.timeSlot}
                        </div>
                        <div className="text-neutral-600 dark:text-neutral-300 mt-0.5 font-mono tabular-nums">
                          {cell.count} scan event{cell.count === 1 ? '' : 's'}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          Top origin: {cell.topOriginCity}
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter data={summary.heatmapCells} shape={<HeatmapTileShape />}>
                  {summary.heatmapCells.map((cell) => (
                    <Cell
                      key={`${cell.day}-${cell.timeSlot}`}
                      fill={resolveHeatmapCellFill(cell.intensity, accentColor)}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Origin Location Distribution */}
        <section
          data-testid="vcard-origin-location-breakdown"
          className="xl:col-span-5 p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
              <span>Origin Location Breakdown</span>
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-neutral-500">
              {summary.locationBreakdown.length} cities
            </span>
          </div>

          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {summary.locationBreakdown.map((loc) => (
              <div key={`${loc.originCity}-${loc.originRegion}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                    {loc.originCity}{' '}
                    <span className="text-neutral-500 font-normal">({loc.originRegion})</span>
                  </div>
                  <div className="font-mono tabular-nums text-neutral-700 dark:text-neutral-300 shrink-0">
                    {loc.count} ({loc.sharePct}%)
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(8, loc.sharePct)}%`,
                      backgroundColor: accentColor,
                    }}
                  />
                </div>
              </div>
            ))}
            {summary.locationBreakdown.length === 0 && (
              <div className="py-8 text-center text-xs text-neutral-500">
                No scan origin locations recorded yet.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recent Scan & Share Event Ledger */}
      <section className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
          <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
            <span>Recent vCard Scan &amp; Share Event Stream</span>
          </h3>
          <span className="text-[11px] font-mono tabular-nums text-neutral-500">
            Latest {scopedEvents.length} events
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-mono uppercase text-neutral-500">
                <th className="py-2 pr-3">Staff Card</th>
                <th className="py-2 pr-3">Origin Location</th>
                <th className="py-2 pr-3">Event Type</th>
                <th className="py-2 pr-3">Window</th>
                <th className="py-2 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/60">
              {scopedEvents.map((ev) => (
                <tr key={ev.id} className="text-neutral-800 dark:text-neutral-200">
                  <td className="py-2 pr-3 font-medium">
                    {ev.staffName}{' '}
                    <span className="font-mono text-[10px] text-neutral-500">
                      ({ev.employeeCode})
                    </span>
                  </td>
                  <td className="py-2 pr-3">
                    {ev.originCity}, <span className="text-neutral-500">{ev.originRegion}</span>
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px]">
                    {SOURCE_LABELS[ev.eventSource] || ev.eventSource}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-neutral-500">
                    {ev.dayOfWeek} · {ev.timeSlot}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums text-[11px] text-neutral-500">
                    {new Date(ev.timestamp).toLocaleString()}
                  </td>
                </tr>
              ))}
              {scopedEvents.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-xs text-neutral-500">
                    No events logged for this staff card yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
