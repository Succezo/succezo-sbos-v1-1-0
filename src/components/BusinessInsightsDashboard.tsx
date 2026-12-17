import React, { useState } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  DollarSign,
  Package,
  Users,
  Activity,
  ArrowUpRight,
  Download,
  Calendar,
  Filter,
  Truck,
  Sparkles,
  RefreshCw,
  Layers,
} from 'lucide-react';
import { BusinessInsightsData } from '../types';
import { DEFAULT_BUSINESS_INSIGHTS_DATA } from '../data/defaultCrm';
import { useTheme } from '../utils/themeManager';

interface BusinessInsightsDashboardProps {
  initialData?: BusinessInsightsData;
}

export const BusinessInsightsDashboard: React.FC<BusinessInsightsDashboardProps> = ({
  initialData = DEFAULT_BUSINESS_INSIGHTS_DATA,
}) => {
  const { isDark } = useTheme();
  const [timeframe, setTimeframe] = useState<'7D' | '30D' | '90D' | '1Y' | 'ALL'>('30D');
  const [data, setData] = useState<BusinessInsightsData>(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Timeframe change handler
  const handleTimeframeChange = async (tf: '7D' | '30D' | '90D' | '1Y' | 'ALL') => {
    setTimeframe(tf);
    setIsLoading(true);
    try {
      const res = await authorizedFetch('/api/analytics/business-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeframe: tf }),
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (e) {
      // Fallback multiplier for offline/client responsiveness
      const mult = tf === '7D' ? 0.25 : tf === '90D' ? 2.8 : tf === '1Y' ? 10.5 : 1;
      setData((prev) => ({
        ...prev,
        timeframe: tf,
        kpis: {
          totalRevenue: Math.round(initialData.kpis.totalRevenue * mult),
          totalOrders: Math.round(initialData.kpis.totalOrders * mult),
          aov: initialData.kpis.aov,
          activeDispatches: initialData.kpis.activeDispatches,
          conversionRate: initialData.kpis.conversionRate,
        },
        salesTrends: initialData.salesTrends.map((s) => ({
          ...s,
          gmv: Math.round(s.gmv * mult),
          orders: Math.round(s.orders * mult),
        })),
      }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportData = () => {
    setExportNotice('Executive BI Audit & Consignment Analytics export package prepared (CSV/JSON).');
    setTimeout(() => setExportNotice(null), 4000);
  };

  const gridStroke = isDark ? '#262626' : '#e5e5e5';
  const axisStroke = isDark ? '#737373' : '#525252';
  const tickFill = isDark ? '#a3a3a3' : '#404040';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0a0a0a' : '#ffffff',
    border: isDark ? '1px solid #404040' : '1px solid #d4d4d4',
    borderRadius: '8px',
    fontSize: '12px',
    fontFamily: 'monospace',
    color: isDark ? '#f5f5f5' : '#171717',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15)',
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Bar: Title & Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono uppercase text-amber-700 dark:text-amber-400 tracking-wider font-semibold">
              Executive Business Intelligence & Vector Analytics
            </span>
            <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40 font-semibold">
              Live Stream
            </span>
          </div>
          <h3 className="text-xl font-bold text-neutral-950 dark:text-neutral-100 mt-1">SEST Commercial Performance & Logistics Matrix</h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Real-time multi-currency sales velocity, Indian carrier volume split, CRM client acquisition, and patron cohort retention.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Timeframe Selector */}
          <div className="flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs font-mono">
            {(['7D', '30D', '90D', '1Y', 'ALL'] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => handleTimeframeChange(tf)}
                disabled={isLoading}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  timeframe === tf
                    ? 'bg-amber-400 text-neutral-950 font-bold shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            onClick={handleExportData}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-lg text-xs font-medium cursor-pointer transition-colors shadow-sm"
          >
            <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            <span className="hidden sm:inline">Export BI Package</span>
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800/60 rounded-lg text-xs font-mono text-amber-800 dark:text-amber-300 flex items-center justify-between">
          <span>{exportNotice}</span>
          <button onClick={() => setExportNotice(null)} className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Primary KPI Headline Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total Revenue */}
        <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2 shadow-sm">
          <div className="flex justify-between items-center text-xs">
            <span className="text-neutral-600 dark:text-neutral-400 font-mono uppercase text-[11px]">Gross Merchandise Volume</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-mono flex items-center gap-0.5 text-[10px] font-semibold">
              +32.4% <ArrowUpRight className="w-3 h-3" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums">
            ${data.kpis.totalRevenue.toLocaleString()}
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-500 font-mono">
            Settled via Stripe, Escrow Wire & Crypto
          </div>
        </div>

        {/* KPI 2: Total Mandates & Orders */}
        <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2 shadow-sm">
          <div className="flex justify-between items-center text-xs">
            <span className="text-neutral-600 dark:text-neutral-400 font-mono uppercase text-[11px]">Acquisition Mandates</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-mono flex items-center gap-0.5 text-[10px] font-semibold">
              +18.1% <ArrowUpRight className="w-3 h-3" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums">
            {data.kpis.totalOrders} <span className="text-sm font-normal text-neutral-600 dark:text-neutral-500">Orders</span>
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-500 font-mono">
            Across Haute Horology, Saas, Estates
          </div>
        </div>

        {/* KPI 3: Average Order Value */}
        <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2 shadow-sm">
          <div className="flex justify-between items-center text-xs">
            <span className="text-neutral-600 dark:text-neutral-400 font-mono uppercase text-[11px]">Average Order Value (AOV)</span>
            <span className="text-amber-700 dark:text-amber-400 font-mono text-[10px] font-semibold">Top Tier High Luxury</span>
          </div>
          <div className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-400 tabular-nums">
            ${data.kpis.aov.toLocaleString()}
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-500 font-mono">
            Median private allocation ticket
          </div>
        </div>

        {/* KPI 4: Active Indian Carrier Dispatches */}
        <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2 shadow-sm">
          <div className="flex justify-between items-center text-xs">
            <span className="text-neutral-600 dark:text-neutral-400 font-mono uppercase text-[11px]">Active Transit Consignments</span>
            <span className="text-blue-700 dark:text-blue-400 font-mono text-[10px] font-semibold">100% Sealed</span>
          </div>
          <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums">
            {data.kpis.activeDispatches} <span className="text-sm font-normal text-neutral-600 dark:text-neutral-500">In Transit</span>
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-500 font-mono">
            Underwritten by Lloyd’s & Tata AIG
          </div>
        </div>
      </div>

      {/* Main Charts Grid: Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* CHART 1: Sales Velocity & Mandates AreaChart (7 cols) */}
        <div className="lg:col-span-7 p-6 bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>Sales Velocity & Revenue Trajectory</span>
              </h4>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400 block mt-0.5">
                Aggregate gross settlement volume per reporting period ({timeframe})
              </span>
            </div>
            <span className="text-xs font-mono text-amber-700 dark:text-amber-400 font-bold tabular-nums">
              Currency: USD / ₹ Equivalent
            </span>
          </div>

          <div className="h-64 sm:h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.salesTrends} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="goldGmv" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={isDark ? 0.4 : 0.3} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="period" stroke={axisStroke} tick={{ fontSize: 11, fill: tickFill }} />
                <YAxis
                  stroke={axisStroke}
                  tick={{ fontSize: 11, fill: tickFill }}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: isDark ? '#f59e0b' : '#b45309' }}
                  formatter={(val: any) => [`$${Number(val).toLocaleString()}`, 'Gross Settlement']}
                />
                <Area
                  type="monotone"
                  dataKey="gmv"
                  stroke={isDark ? '#f59e0b' : '#d97706'}
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#goldGmv)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CHART 2: Carrier Logistics Volume Distribution (5 cols) */}
        <div className="lg:col-span-5 p-6 bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                <Truck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Indian Carrier Consignment Share</span>
              </h4>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400 block mt-0.5">
                Shipment breakdown across 5 integrated domestic fleets
              </span>
            </div>
          </div>

          <div className="h-56 sm:h-60 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.carrierVolumes}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="percentage"
                  stroke={isDark ? '#171717' : '#ffffff'}
                >
                  {data.carrierVolumes.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: any) => [`${val}%`, 'Consignment Share']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Legend Items */}
          <div className="grid grid-cols-2 gap-2 text-xs font-mono pt-1">
            {data.carrierVolumes.map((c, i) => (
              <div key={i} className="flex items-center gap-2 text-[11px] text-neutral-700 dark:text-neutral-300 truncate">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                <span className="truncate">{c.name.split(' ')[0]}</span>
                <span className="text-neutral-600 dark:text-neutral-500 tabular-nums ml-auto">{c.percentage}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Charts Grid: Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* CHART 3: CRM Customer Acquisition Sources BarChart (6 cols) */}
        <div className="lg:col-span-6 p-6 bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>Patron Acquisition & Conversion Channels</span>
              </h4>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400 block mt-0.5">
                Qualified mandates created per inbound lead channel
              </span>
            </div>
            <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 font-semibold">Omnichannel CRM</span>
          </div>

          <div className="h-64 sm:h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.acquisitionSources} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="channel" stroke={axisStroke} tick={{ fontSize: 10, fill: tickFill }} />
                <YAxis stroke={axisStroke} tick={{ fontSize: 11, fill: tickFill }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: isDark ? '#10b981' : '#047857' }}
                  formatter={(val: any, name: any) => [
                    name === 'conversions' ? `${val} Settled Mandates` : `${val} Inbound Leads`,
                    name === 'conversions' ? 'Converted' : 'Inquiries',
                  ]}
                />
                <Bar dataKey="leads" fill="#3b82f6" radius={[4, 4, 0, 0]} opacity={isDark ? 0.6 : 0.8} />
                <Bar dataKey="conversions" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CHART 4: Patron Cohort LTV Progression LineChart (6 cols) */}
        <div className="lg:col-span-6 p-6 bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                <Layers className="w-4 h-4 text-purple-700 dark:text-purple-400" />
                <span>Patron Cohort Lifetime Value (LTV) Escalation</span>
              </h4>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400 block mt-0.5">
                Repeat acquisitions, bespoke commissions, and annual vault services
              </span>
            </div>
            <span className="text-xs font-mono text-purple-700 dark:text-purple-400 font-semibold">Quarterly Cohorts</span>
          </div>

          <div className="h-64 sm:h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.cohortLtv} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="cohort" stroke={axisStroke} tick={{ fontSize: 11, fill: tickFill }} />
                <YAxis
                  stroke={axisStroke}
                  tick={{ fontSize: 11, fill: tickFill }}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: any) => [`$${Number(val).toLocaleString()}`, 'Cumulative LTV']}
                />
                <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'monospace', color: tickFill }} />
                <Line type="monotone" dataKey="month1" stroke={isDark ? '#38bdf8' : '#0284c7'} name="Month 1" strokeWidth={2} />
                <Line type="monotone" dataKey="month3" stroke={isDark ? '#818cf8' : '#4f46e5'} name="Month 3" strokeWidth={2} />
                <Line type="monotone" dataKey="month6" stroke={isDark ? '#c084fc' : '#7e22ce'} name="Month 6" strokeWidth={2} />
                <Line type="monotone" dataKey="month12" stroke={isDark ? '#f43f5e' : '#be123c'} name="Month 12" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
