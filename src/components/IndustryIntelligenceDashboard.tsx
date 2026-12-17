import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Check, Download, SlidersHorizontal } from 'lucide-react';
import {
  INDUSTRY_CLUSTER_LABELS,
  INDUSTRY_PACKS,
  IndustryClusterId,
  IndustryPackId,
  VERTICAL_CATALOG_LIST,
} from '../data/industryPacks';
import {
  CustomerProfile360,
  FinancialStatementsSnapshot,
  JournalEntry,
  OrderItem,
  ProductItem,
  TenantBusinessProfile,
} from '../types';
import {
  buildIndustryIntelligenceReport,
  IntelligenceTimeframe,
} from '../utils/industryIntelligenceEngine';
import { resolveIndustryBrandingPreset } from '../utils/industryBrandingPresets';
import { exportToCsv } from '../utils/dataPortability';
import { useTheme } from '../utils/themeManager';

export interface IndustryIntelligenceDashboardProps {
  tenantProfile: TenantBusinessProfile;
  products: ProductItem[];
  orders: OrderItem[];
  customers: CustomerProfile360[];
  financialSnapshot: FinancialStatementsSnapshot;
  entries: JournalEntry[];
  onApplyIndustryPack: (packId: IndustryPackId) => Promise<void> | void;
  onNavigateTab: (tab: string) => void;
}

const TIMEFRAMES: IntelligenceTimeframe[] = ['7D', '30D', '90D', '1Y'];

const CLUSTERS: IndustryClusterId[] = [
  'retail_trade',
  'food_agro',
  'health_wellness',
  'mobility_infra',
  'hospitality_edu_services',
];

export const IndustryIntelligenceDashboard: React.FC<IndustryIntelligenceDashboardProps> = ({
  tenantProfile,
  products,
  orders,
  customers,
  financialSnapshot,
  entries,
  onApplyIndustryPack,
  onNavigateTab,
}) => {
  const { isDark } = useTheme();
  const activeWorkspacePackId: IndustryPackId = tenantProfile.industryPack || 'solo_consultant';
  const [previewPackId, setPreviewPackId] = useState<IndustryPackId>(activeWorkspacePackId);
  const [timeframe, setTimeframe] = useState<IntelligenceTimeframe>('30D');
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  const report = useMemo(
    () =>
      buildIndustryIntelligenceReport({
        packId: previewPackId,
        timeframe,
        products,
        orders,
        customers,
        financialSnapshot,
        entries,
      }),
    [previewPackId, timeframe, products, orders, customers, financialSnapshot, entries]
  );

  const branding = report.branding;
  const SectorIcon = branding.icon;
  const isWorkspaceSynced = previewPackId === activeWorkspacePackId;

  const gridStroke = isDark ? '#262626' : '#e5e5e5';
  const axisStroke = isDark ? '#525252' : '#a3a3a3';
  const tickFill = isDark ? '#a3a3a3' : '#525252';
  const tooltipStyle: React.CSSProperties = {
    backgroundColor: isDark ? '#0a0a0a' : '#ffffff',
    border: isDark ? '1px solid #262626' : '1px solid #e5e5e5',
    borderRadius: '8px',
    fontSize: '12px',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    color: isDark ? '#f5f5f5' : '#0a0a0a',
  };

  const handleApplySectorToWorkspace = async () => {
    await onApplyIndustryPack(previewPackId);
    setAppliedNotice(
      `Applied "${branding.sectorTitle}" branding preset (${branding.shortLabel}) to Business OS.`
    );
    setTimeout(() => setAppliedNotice(null), 4000);
  };

  const handleExportCsv = () => {
    exportToCsv(
      `industry-intelligence-${previewPackId}-${timeframe.toLowerCase()}.csv`,
      [
        { key: 'sector', header: 'Sector' },
        { key: 'timeframe', header: 'Timeframe' },
        { key: 'period', header: 'Period' },
        { key: 'primary', header: report.primarySeriesLabel },
        { key: 'secondary', header: report.secondarySeriesLabel },
        { key: 'benchmark', header: report.benchmarkLabel },
      ],
      report.trendSeries.map((pt) => ({
        sector: branding.sectorTitle,
        timeframe,
        period: pt.period,
        primary: pt.primary,
        secondary: pt.secondary,
        benchmark: pt.benchmark,
      }))
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Command Header */}
      <div
        className={`p-5 sm:p-6 rounded-xl border ${branding.borderAccentClass} ${branding.surfaceTintClass}`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div
              className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0 text-white"
              style={{ backgroundColor: branding.primaryAccentHex }}
            >
              <SectorIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-neutral-500 dark:text-neutral-400">
                <span className={branding.accentTextClass}>{branding.shortLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{INDUSTRY_CLUSTER_LABELS[branding.cluster]}</span>
                <span aria-hidden="true">·</span>
                <span>{isWorkspaceSynced ? 'Active Workspace Sector' : 'Previewing Sector Preset'}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-neutral-950 dark:text-white tracking-tight text-balance">
                {report.sectorHeadline}
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-300 max-w-3xl">
                {report.sectorSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab(report.recommendedTargetTab)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: branding.primaryAccentHex }}
            >
              <span>{report.recommendedActionLabel}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Interactive Sector & Timeframe Bar */}
        <div className="mt-5 pt-4 border-t border-neutral-200/80 dark:border-neutral-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="industry-intelligence-sector-select"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-500" />
              <span>Sector Telemetry:</span>
            </label>
            <select
              id="industry-intelligence-sector-select"
              value={previewPackId}
              onChange={(e) => setPreviewPackId(e.target.value as IndustryPackId)}
              className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-900 dark:text-neutral-100 focus:outline-none cursor-pointer"
            >
              {CLUSTERS.map((clusterId) => (
                <optgroup key={clusterId} label={INDUSTRY_CLUSTER_LABELS[clusterId]}>
                  {VERTICAL_CATALOG_LIST.filter((p) => p.cluster === clusterId).map((pack) => (
                    <option key={pack.id} value={pack.id}>
                      {pack.name}
                      {pack.id === activeWorkspacePackId ? ' (Active)' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            {!isWorkspaceSynced ? (
              <button
                type="button"
                onClick={handleApplySectorToWorkspace}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-900 dark:border-amber-400 bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply Sector to OS</span>
              </button>
            ) : (
              <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                Workspace Preset Synced
              </span>
            )}
          </div>

          <div
            role="group"
            aria-label="Timeframe Selector"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-200/70 dark:bg-neutral-900 border border-neutral-300/70 dark:border-neutral-800 self-start md:self-auto"
          >
            {TIMEFRAMES.map((tf) => {
              const active = timeframe === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {tf}
                </button>
              );
            })}
          </div>
        </div>

        {appliedNotice && (
          <div className="mt-3 text-xs font-mono text-emerald-700 dark:text-emerald-300">
            {appliedNotice}
          </div>
        )}
      </div>

      {/* 4-Column Sector KPI Strip (Tabular Numerals, Flat Single-Elevation) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {report.kpis.map((kpi) => (
          <div
            key={kpi.id}
            className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-col justify-between gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 truncate">
                {kpi.label}
              </span>
              <span
                className={`text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 ${
                  kpi.deltaTone === 'positive'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : kpi.deltaTone === 'warning'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {kpi.deltaLabel}
              </span>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white tracking-tight">
              {kpi.value}
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              {kpi.detail}
            </div>
          </div>
        ))}
      </div>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Primary Sector Chart (8 cols) */}
        <div className="lg:col-span-8 p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
                {report.primaryChartTitle}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {report.primaryChartSubtitle}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono text-neutral-500 dark:text-neutral-400 shrink-0">
              <span>{report.primarySeriesUnit}</span>
              <span aria-hidden="true">/</span>
              <span>{timeframe} Window</span>
            </div>
          </div>

          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {report.primaryChartType === 'bar' ? (
                <BarChart data={report.trendSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="period" stroke={axisStroke} tick={{ fill: tickFill, fontSize: 12 }} />
                  <YAxis stroke={axisStroke} tick={{ fill: tickFill, fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="primary"
                    name={report.primarySeriesLabel}
                    fill={branding.primaryAccentHex}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="secondary"
                    name={report.secondarySeriesLabel}
                    fill={branding.secondaryAccentHex}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              ) : report.primaryChartType === 'line' ? (
                <LineChart data={report.trendSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="period" stroke={axisStroke} tick={{ fill: tickFill, fontSize: 12 }} />
                  <YAxis stroke={axisStroke} tick={{ fill: tickFill, fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="primary"
                    name={report.primarySeriesLabel}
                    stroke={branding.primaryAccentHex}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="benchmark"
                    name={report.benchmarkLabel}
                    stroke={branding.tertiaryAccentHex}
                    strokeDasharray="4 4"
                    strokeWidth={1.75}
                    dot={false}
                  />
                </LineChart>
              ) : (
                <AreaChart data={report.trendSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="period" stroke={axisStroke} tick={{ fill: tickFill, fontSize: 12 }} />
                  <YAxis stroke={axisStroke} tick={{ fill: tickFill, fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="primary"
                    name={report.primarySeriesLabel}
                    stroke={branding.primaryAccentHex}
                    fill={branding.primaryAccentHex}
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="secondary"
                    name={report.secondarySeriesLabel}
                    stroke={branding.secondaryAccentHex}
                    fill={branding.secondaryAccentHex}
                    fillOpacity={0.08}
                    strokeWidth={2}
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Secondary Sector Breakdown Chart (4 cols) */}
        <div className="lg:col-span-4 p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
              {report.breakdownChartTitle}
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {report.breakdownChartSubtitle}
            </p>
          </div>

          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={report.breakdownSeries}
                layout="vertical"
                margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                <XAxis type="number" stroke={axisStroke} tick={{ fill: tickFill, fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="segment"
                  width={104}
                  stroke={axisStroke}
                  tick={{ fill: tickFill, fontSize: 11 }}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar
                  dataKey="actual"
                  name="Actual"
                  fill={branding.primaryAccentHex}
                  radius={[0, 4, 4, 0]}
                />
                <Bar
                  dataKey="target"
                  name="Target"
                  fill={isDark ? '#404040' : '#d4d4d4'}
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Sector Operational Queue & Benchmark Table */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Sector Operational Checkpoints & Thresholds
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {branding.recommendedHeroNote}
            </p>
          </div>
          <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
            {INDUSTRY_PACKS[previewPackId].sampleLabelPrefix} · Tax Slab{' '}
            {INDUSTRY_PACKS[previewPackId].defaultTaxCategory.replace('GST_', '')}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                <th className="py-2.5 px-5">Code</th>
                <th className="py-2.5 px-4">Operational Stream</th>
                <th className="py-2.5 px-4">Metric</th>
                <th className="py-2.5 px-4 text-right">Current Reading</th>
                <th className="py-2.5 px-4 text-right">Benchmark</th>
                <th className="py-2.5 px-5 text-right">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
              {report.operationalRows.map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-colors"
                >
                  <td className="py-3 px-5 font-mono text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                    {row.code}
                  </td>
                  <td className="py-3 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                    {row.subject}
                  </td>
                  <td className="py-3 px-4 text-neutral-600 dark:text-neutral-400">
                    {row.metricLabel}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-neutral-950 dark:text-white whitespace-nowrap">
                    {row.metricValue}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                    {row.targetLabel}
                  </td>
                  <td
                    className={`py-3 px-5 text-right font-mono whitespace-nowrap ${
                      row.status === 'Nominal'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : row.status === 'Watch'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {row.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Preset Switcher Strip across Signature Sectors */}
      <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
            Quick Sector Switcher — Test Dynamic Icons, Branding Presets &amp; Telemetry
          </div>
          <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
            35 Supported Sectors
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              'retail_pos',
              'fmcg_distribution',
              'education_institution',
              'pharma_medical',
              'dairy_cooperative',
              'hotel_hospitality',
              'restaurant_cloud_kitchen',
              'automobile_garage',
              'logistics_fleet',
              'solar_ev_energy',
            ] as IndustryPackId[]
          ).map((quickId) => {
            const qPreset = resolveIndustryBrandingPreset(quickId);
            const QIcon = qPreset.icon;
            const selected = previewPackId === quickId;
            return (
              <button
                key={quickId}
                type="button"
                onClick={() => setPreviewPackId(quickId)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selected
                    ? 'border-neutral-900 dark:border-white bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                <QIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{qPreset.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
