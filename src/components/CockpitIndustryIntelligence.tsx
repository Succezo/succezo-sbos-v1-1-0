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
import { ArrowUpRight, BarChart3 } from 'lucide-react';
import {
  CustomerProfile360,
  FinancialStatementsSnapshot,
  JournalEntry,
  OrderItem,
  ProductItem,
  TenantBusinessProfile,
} from '../types';
import { useI18n } from '../i18n';
import { getIndustryBrandingPresets } from '../utils/industryBrandingPresets';
import {
  buildIndustryIntelligenceReport,
  IntelligenceTimeframe,
} from '../utils/industryIntelligenceEngine';
import { useTheme } from '../utils/themeManager';

export interface CockpitIndustryIntelligenceProps {
  tenantProfile: TenantBusinessProfile;
  products?: ProductItem[];
  orders?: OrderItem[];
  customers?: CustomerProfile360[];
  financialSnapshot?: FinancialStatementsSnapshot;
  entries?: JournalEntry[];
  onNavigateTab: (tab: string) => void;
}

const TIMEFRAME_OPTIONS: IntelligenceTimeframe[] = ['7D', '30D', '90D', '1Y'];

export const CockpitIndustryIntelligence: React.FC<CockpitIndustryIntelligenceProps> = ({
  tenantProfile,
  products = [],
  orders = [],
  customers = [],
  financialSnapshot,
  entries = [],
  onNavigateTab,
}) => {
  const { locale } = useI18n();
  const { isDark } = useTheme();
  const [timeframe, setTimeframe] = useState<IntelligenceTimeframe>('30D');

  const activePackId = tenantProfile.industryPack || 'solo_consultant';

  const brandingBundle = useMemo(
    () => getIndustryBrandingPresets(activePackId, locale),
    [activePackId, locale]
  );

  const report = useMemo(
    () =>
      buildIndustryIntelligenceReport({
        packId: activePackId,
        timeframe,
        products,
        orders,
        customers,
        financialSnapshot,
        entries,
      }),
    [activePackId, timeframe, products, orders, customers, financialSnapshot, entries]
  );

  const SectorIcon = brandingBundle.iconography.primaryIcon;
  const { primary, secondary, tertiary } = brandingBundle.colorScheme;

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

  return (
    <section className="p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
            style={{
              backgroundColor: primary,
              color: brandingBundle.colorScheme.contrastTextOnAccent,
            }}
          >
            <SectorIcon className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                Industry Intelligence
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300">
                {brandingBundle.sectorTitle}
              </span>
              <span className="text-[10px] font-mono text-neutral-500">
                Party Term: {brandingBundle.terminologyOverrides.customerPlural}
              </span>
            </div>
            <h3 className="text-sm font-bold text-neutral-950 dark:text-white mt-0.5 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4" style={{ color: primary }} />
              <span>{report.primaryChartTitle}</span>
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {report.primaryChartSubtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-0.5">
            {TIMEFRAME_OPTIONS.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2 py-1 rounded text-[11px] font-mono font-semibold cursor-pointer ${
                  timeframe === tf
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('industry_intelligence')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap"
          >
            <span>Full Intelligence Suite</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Primary Conditional Sector Chart */}
        <div className="lg:col-span-8 h-64">
          <ResponsiveContainer width="100%" height="100%">
            {report.primaryChartType === 'bar' ? (
              <BarChart data={report.trendSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="period" stroke={axisStroke} tick={{ fill: tickFill, fontSize: 11 }} />
                <YAxis stroke={axisStroke} tick={{ fill: tickFill, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="primary" name={report.primarySeriesLabel} fill={primary} radius={[4, 4, 0, 0]} />
                <Bar dataKey="secondary" name={report.secondarySeriesLabel} fill={secondary} radius={[4, 4, 0, 0]} />
              </BarChart>
            ) : report.primaryChartType === 'line' ? (
              <LineChart data={report.trendSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="period" stroke={axisStroke} tick={{ fill: tickFill, fontSize: 11 }} />
                <YAxis stroke={axisStroke} tick={{ fill: tickFill, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="primary"
                  name={report.primarySeriesLabel}
                  stroke={primary}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="benchmark"
                  name={report.benchmarkLabel}
                  stroke={tertiary}
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            ) : (
              <AreaChart data={report.trendSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="period" stroke={axisStroke} tick={{ fill: tickFill, fontSize: 11 }} />
                <YAxis stroke={axisStroke} tick={{ fill: tickFill, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="primary"
                  name={report.primarySeriesLabel}
                  stroke={primary}
                  fill={primary}
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="secondary"
                  name={report.secondarySeriesLabel}
                  stroke={secondary}
                  fill={secondary}
                  fillOpacity={0.1}
                  strokeWidth={2}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Segment Target Breakdown & Domain Metrics */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
              {report.breakdownChartTitle}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {report.breakdownChartSubtitle}
            </p>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={report.breakdownSeries}
                layout="vertical"
                margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                <XAxis type="number" stroke={axisStroke} tick={{ fill: tickFill, fontSize: 10 }} />
                <YAxis
                  type="category"
                  dataKey="segment"
                  width={92}
                  stroke={axisStroke}
                  tick={{ fill: tickFill, fontSize: 10 }}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="actual" name="Actual" fill={primary} radius={[0, 4, 4, 0]} />
                <Bar dataKey="target" name="Target" fill={secondary} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-neutral-100 dark:border-neutral-800">
            <span className="text-neutral-500">{report.kpis[0]?.label}</span>
            <span className="font-bold text-neutral-950 dark:text-white">{report.kpis[0]?.value}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
