import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Factory,
  RefreshCw,
  SlidersHorizontal,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CustomerProfile360,
  FinancialStatementsSnapshot,
  JournalEntry,
  OrderItem,
  ProjectTaskItem,
  TenantBusinessProfile,
} from '../types';
import { useI18n } from '../i18n';
import { useTheme } from '../utils/themeManager';
import { authorizedFetch } from '../utils/apiClient';
import { useIndustryBranding } from '../utils/industryBrandingPresets';
import {
  AnalyticsDashboardPresetRange,
  AnalyticsTrendPoint,
  buildAnalyticsDashboardTimeSeries,
  LiveVerticalRecordInput,
  StockMovementInput,
} from '../utils/sectorModuleCustomization';

interface AnalyticsDashboardTabProps {
  tenantProfile: TenantBusinessProfile;
  orders: OrderItem[];
  customers: CustomerProfile360[];
  entries: JournalEntry[];
  financialSnapshot: FinancialStatementsSnapshot;
  accentColor?: string;
  onNavigateTab?: (tab: string) => void;
}

function getIsoDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86_400_000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

interface AnalyticsTooltipPayloadItem {
  dataKey?: string;
  value?: number;
  payload?: AnalyticsTrendPoint;
}

const AnalyticsLineTooltip: React.FC<{
  active?: boolean;
  payload?: AnalyticsTooltipPayloadItem[];
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null;
  const pt = payload[0].payload;
  return (
    <div className="px-3 py-2.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-sm text-xs space-y-1.5 min-w-[210px]">
      <div className="flex items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-1">
        <span className="font-mono font-semibold text-neutral-950 dark:text-white">{pt.label}</span>
        <span className="text-[10px] font-mono text-neutral-500">{pt.dateIso}</span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
        <span className="text-emerald-700 dark:text-emerald-400">Production Efficiency</span>
        <span className="font-bold text-neutral-950 dark:text-white">
          {pt.productionEfficiencyPct.toFixed(1)}%
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
        <span className="text-blue-700 dark:text-blue-400">Membership Growth</span>
        <span className="font-bold text-neutral-950 dark:text-white">
          +{pt.membershipGrowthPct.toFixed(1)}%
        </span>
      </div>
      <div className="pt-1 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums text-neutral-500">
        <span>Lots/Tasks: {pt.completedWorkOrders}</span>
        <span>Members+: {pt.newMemberships}</span>
      </div>
    </div>
  );
};

export const AnalyticsDashboardTab: React.FC<AnalyticsDashboardTabProps> = ({
  tenantProfile,
  orders,
  customers,
  entries,
  financialSnapshot,
  accentColor = '#d97706',
  onNavigateTab,
}) => {
  const { locale } = useI18n();
  const { isDark } = useTheme();
  const branding = useIndustryBranding(tenantProfile, accentColor, locale);
  const SectorIcon = branding.icon;
  const effectiveAccent = branding.accentColor;

  const [presetRange, setPresetRange] = useState<AnalyticsDashboardPresetRange>('90d');
  const [startDate, setStartDate] = useState<string>(() => getIsoDaysAgo(90));
  const [endDate, setEndDate] = useState<string>(() => getIsoDaysAgo(0));

  const [showProductionLine, setShowProductionLine] = useState(true);
  const [showMembershipLine, setShowMembershipLine] = useState(true);
  const [showBenchmarks, setShowBenchmarks] = useState(false);

  const [verticalRecords, setVerticalRecords] = useState<LiveVerticalRecordInput[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovementInput[]>([]);
  const [tasks, setTasks] = useState<ProjectTaskItem[]>(() => {
    try {
      const saved =
        localStorage.getItem('succezo_tasks_v1') || localStorage.getItem('sest_tasks_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore storage error
    }
    return [];
  });
  const [syncing, setSyncing] = useState(false);

  const fetchLiveTelemetry = useCallback(async () => {
    setSyncing(true);
    try {
      const [recRes, taskRes, mvRes] = await Promise.allSettled([
        authorizedFetch('/api/verticals/records', {
          headers: { 'x-tenant-id': tenantProfile.tenantId },
        }),
        authorizedFetch('/api/tasks', {
          headers: { 'x-tenant-id': tenantProfile.tenantId },
        }),
        authorizedFetch('/api/inventory/movements', {
          headers: { 'x-tenant-id': tenantProfile.tenantId },
        }),
      ]);

      if (recRes.status === 'fulfilled' && recRes.value.ok) {
        const json = await recRes.value.json();
        if (Array.isArray(json?.records)) {
          setVerticalRecords(json.records);
        }
      }
      if (taskRes.status === 'fulfilled' && taskRes.value.ok) {
        const json = await taskRes.value.json();
        if (Array.isArray(json?.tasks)) {
          setTasks(json.tasks);
        }
      }
      if (mvRes.status === 'fulfilled' && mvRes.value.ok) {
        const json = await mvRes.value.json();
        if (Array.isArray(json?.movements)) {
          setStockMovements(json.movements);
        }
      }
    } catch {
      // Retain locally loaded state
    } finally {
      setSyncing(false);
    }
  }, [tenantProfile.tenantId]);

  useEffect(() => {
    void fetchLiveTelemetry();
  }, [fetchLiveTelemetry]);

  const handleSelectPreset = (nextPreset: AnalyticsDashboardPresetRange) => {
    setPresetRange(nextPreset);
    if (nextPreset !== 'custom') {
      const days = nextPreset === '30d' ? 30 : nextPreset === '180d' ? 180 : 90;
      setEndDate(getIsoDaysAgo(0));
      setStartDate(getIsoDaysAgo(days));
    }
  };

  const activePackId = tenantProfile.industryPack || 'solo_consultant';

  const dataset = useMemo(
    () =>
      buildAnalyticsDashboardTimeSeries({
        industryPackId: activePackId,
        presetRange,
        startDate,
        endDate,
        orders,
        customers,
        tasks,
        entries,
        verticalRecords,
        stockMovements,
      }),
    [
      activePackId,
      presetRange,
      startDate,
      endDate,
      orders,
      customers,
      tasks,
      entries,
      verticalRecords,
      stockMovements,
    ]
  );

  const gridStroke = isDark ? '#262626' : '#e5e5e5';
  const axisStroke = isDark ? '#525252' : '#a3a3a3';
  const tickFill = isDark ? '#a3a3a3' : '#525252';
  const productionColor = isDark ? '#34d399' : '#059669';
  const membershipColor = isDark ? '#60a5fa' : '#2563eb';

  const efficiencySpreadPp = Number(
    (dataset.currentProductionEfficiencyPct - dataset.currentMembershipGrowthPct).toFixed(1)
  );

  return (
    <div data-testid="analytics-dashboard-tab" className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <SectorIcon className="w-5 h-5 shrink-0" style={{ color: effectiveAccent }} />
            <h2 className="text-lg font-bold text-neutral-950 dark:text-neutral-100">
              Analytics Dashboard
            </h2>
            <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
              · {dataset.shortLabel}
            </span>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Comparative time-series tracking of Production Efficiency and Membership Growth for {tenantProfile.businessName} ({dataset.granularityLabel} buckets).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => void fetchLiveTelemetry()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 font-medium cursor-pointer hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing Telemetry...' : 'Refresh Telemetry'}</span>
          </button>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('cockpit')}
              style={{ backgroundColor: effectiveAccent, color: branding.contrastTextOnAccent }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Founder Cockpit</span>
            </button>
          )}
        </div>
      </div>

      {/* Date Range & Metric Controls */}
      <section
        data-testid="analytics-date-range-controls"
        className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-mono uppercase text-neutral-500 mr-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>Date Range</span>
          </div>

          <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-0.5 text-xs font-mono">
            {(
              [
                { id: '30d', label: '30D' },
                { id: '90d', label: '90D' },
                { id: '180d', label: '180D' },
                { id: 'custom', label: 'Custom' },
              ] as Array<{ id: AnalyticsDashboardPresetRange; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`analytics-preset-${opt.id}`}
                onClick={() => handleSelectPreset(opt.id)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  presetRange === opt.id
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <label className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400">
              <span>From</span>
              <input
                type="date"
                data-testid="analytics-start-date"
                value={startDate}
                onChange={(e) => {
                  setPresetRange('custom');
                  setStartDate(e.target.value);
                }}
                className="px-2 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-950 dark:text-neutral-100 text-xs font-mono tabular-nums"
              />
            </label>
            <label className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400">
              <span>To</span>
              <input
                type="date"
                data-testid="analytics-end-date"
                value={endDate}
                onChange={(e) => {
                  setPresetRange('custom');
                  setEndDate(e.target.value);
                }}
                className="px-2 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-950 dark:text-neutral-100 text-xs font-mono tabular-nums"
              />
            </label>
          </div>
        </div>

        {/* Series Toggles */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1 text-[11px] font-mono uppercase text-neutral-500 mr-1">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Series</span>
          </div>
          <button
            type="button"
            data-testid="toggle-production-efficiency-line"
            onClick={() => setShowProductionLine((v) => (v && !showMembershipLine ? true : !v))}
            className={`px-2.5 py-1 rounded-md border font-mono text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              showProductionLine
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                : 'border-neutral-300 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            <span>Production Efficiency</span>
          </button>
          <button
            type="button"
            data-testid="toggle-membership-growth-line"
            onClick={() => setShowMembershipLine((v) => (v && !showProductionLine ? true : !v))}
            className={`px-2.5 py-1 rounded-md border font-mono text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              showMembershipLine
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300'
                : 'border-neutral-300 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400" />
            <span>Membership Growth</span>
          </button>
          <button
            type="button"
            data-testid="toggle-benchmark-lines"
            onClick={() => setShowBenchmarks((v) => !v)}
            className={`px-2.5 py-1 rounded-md border font-mono text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
              showBenchmarks
                ? 'border-neutral-900 dark:border-white bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                : 'border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
            }`}
          >
            Benchmarks
          </button>
        </div>
      </section>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[10px] font-mono uppercase text-neutral-500 flex items-center justify-between">
            <span>Production Efficiency</span>
            <Factory className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {dataset.currentProductionEfficiencyPct.toFixed(1)}%
            </span>
            <span
              className={`inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums font-semibold ${
                dataset.periodEfficiencyDeltaPct >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {dataset.periodEfficiencyDeltaPct >= 0 ? (
                <ArrowUpRight className="w-3 h-3" />
              ) : (
                <ArrowDownRight className="w-3 h-3" />
              )}
              {dataset.periodEfficiencyDeltaPct >= 0 ? '+' : ''}
              {dataset.periodEfficiencyDeltaPct.toFixed(1)}pp
            </span>
          </div>
          <div className="text-[11px] font-mono text-neutral-500">
            Period Avg: {dataset.avgProductionEfficiencyPct.toFixed(1)}% · Target {dataset.benchmarkEfficiencyPct}%
          </div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[10px] font-mono uppercase text-neutral-500 flex items-center justify-between">
            <span>Membership Growth</span>
            <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
              +{dataset.currentMembershipGrowthPct.toFixed(1)}%
            </span>
            <span
              className={`inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums font-semibold ${
                dataset.periodMembershipDeltaPct >= 0
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {dataset.periodMembershipDeltaPct >= 0 ? (
                <ArrowUpRight className="w-3 h-3" />
              ) : (
                <ArrowDownRight className="w-3 h-3" />
              )}
              {dataset.periodMembershipDeltaPct >= 0 ? '+' : ''}
              {dataset.periodMembershipDeltaPct.toFixed(1)}pp
            </span>
          </div>
          <div className="text-[11px] font-mono text-neutral-500">
            Period Avg: +{dataset.avgMembershipGrowthPct.toFixed(1)}% · Target +{dataset.benchmarkMembershipPct}%
          </div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[10px] font-mono uppercase text-neutral-500">
            Efficiency / Growth Spread
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white">
            {efficiencySpreadPp.toFixed(1)} pp
          </div>
          <div className="text-[11px] font-mono text-neutral-500">
            {dataset.totalTrackedWorkOrders} work orders &amp; tasks evaluated
          </div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[10px] font-mono uppercase text-neutral-500">
            Selected Window
          </div>
          <div className="text-sm font-bold font-mono tabular-nums text-neutral-950 dark:text-white pt-1">
            {dataset.startDate} → {dataset.endDate}
          </div>
          <div className="text-[11px] font-mono text-neutral-500 pt-0.5">
            {dataset.series.length} {dataset.granularityLabel} points · ₹{Math.round(financialSnapshot.incomeTotal || 0).toLocaleString('en-IN')} rev
          </div>
        </div>
      </div>

      {/* Main Recharts Comparative Line Graph */}
      <section
        data-testid="analytics-recharts-line-chart"
        className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div>
            <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
              Production Efficiency vs Membership Growth ({dataset.startDate} to {dataset.endDate})
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Percentage comparison across {dataset.series.length} {dataset.granularityLabel.toLowerCase()} intervals combining floor/work-order completion and recurring member growth.
            </p>
          </div>
          <div className="text-[11px] font-mono text-neutral-500 whitespace-nowrap shrink-0">
            Active Pack: {dataset.packName}
          </div>
        </div>

        <div className="h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={dataset.series}
              margin={{ top: 12, right: 18, left: -4, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="label"
                stroke={axisStroke}
                tick={{ fill: tickFill, fontSize: 11 }}
              />
              <YAxis
                stroke={axisStroke}
                tick={{ fill: tickFill, fontSize: 11 }}
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
                width={52}
              />
              <Tooltip content={<AnalyticsLineTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />

              {showProductionLine && (
                <Line
                  type="monotone"
                  dataKey="productionEfficiencyPct"
                  name="Production Efficiency (%)"
                  stroke={productionColor}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, strokeWidth: 1.5 }}
                  activeDot={{ r: 6 }}
                />
              )}

              {showMembershipLine && (
                <Line
                  type="monotone"
                  dataKey="membershipGrowthPct"
                  name="Membership Growth (%)"
                  stroke={membershipColor}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, strokeWidth: 1.5 }}
                  activeDot={{ r: 6 }}
                />
              )}

              {showBenchmarks && showProductionLine && (
                <Line
                  type="monotone"
                  dataKey="benchmarkEfficiencyPct"
                  name="Target Efficiency (%)"
                  stroke={productionColor}
                  strokeOpacity={0.45}
                  strokeDasharray="5 5"
                  strokeWidth={1.5}
                  dot={false}
                />
              )}

              {showBenchmarks && showMembershipLine && (
                <Line
                  type="monotone"
                  dataKey="benchmarkMembershipPct"
                  name="Target Membership Growth (%)"
                  stroke={membershipColor}
                  strokeOpacity={0.45}
                  strokeDasharray="5 5"
                  strokeWidth={1.5}
                  dot={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Period Breakdown Data Table */}
      <section
        data-testid="analytics-period-breakdown-table"
        className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
          <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
            Interval Metrics Breakdown
          </h3>
          <span className="text-[11px] font-mono text-neutral-500">
            {dataset.series.length} intervals · {dataset.totalTrackedOrders} orders · {dataset.totalTrackedMembers} profiles
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-mono uppercase text-neutral-500">
                <th className="py-2 pr-3">Interval</th>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3 text-right">Production Efficiency</th>
                <th className="py-2 px-3 text-right">Membership Growth</th>
                <th className="py-2 px-3 text-right">Orders</th>
                <th className="py-2 px-3 text-right">Lots / Tasks Done</th>
                <th className="py-2 pl-3 text-right">New Memberships</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900 font-mono tabular-nums">
              {dataset.series.map((row) => (
                <tr key={row.dateIso} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40">
                  <td className="py-2 pr-3 font-semibold text-neutral-950 dark:text-white">
                    {row.label}
                  </td>
                  <td className="py-2 px-3 text-neutral-500">{row.dateIso}</td>
                  <td className="py-2 px-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                    {row.productionEfficiencyPct.toFixed(1)}%
                  </td>
                  <td className="py-2 px-3 text-right font-semibold text-blue-700 dark:text-blue-400">
                    +{row.membershipGrowthPct.toFixed(1)}%
                  </td>
                  <td className="py-2 px-3 text-right text-neutral-700 dark:text-neutral-300">
                    {row.ordersCount}
                  </td>
                  <td className="py-2 px-3 text-right text-neutral-700 dark:text-neutral-300">
                    {row.completedWorkOrders}
                  </td>
                  <td className="py-2 pl-3 text-right text-neutral-700 dark:text-neutral-300">
                    {row.newMemberships}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
