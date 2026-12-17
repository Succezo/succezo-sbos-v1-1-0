import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  Users,
  ShoppingBag,
  Globe,
  Filter,
  Download,
  ShieldCheck,
  Crown,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Layers,
  Sparkles,
  Zap,
} from 'lucide-react';
import { LeadSubmission, OrderItem, ProductItem, CustomerProfile360 } from '../types';
import { useTheme } from '../utils/themeManager';

interface PerformanceAnalyticsModuleProps {
  leads: LeadSubmission[];
  orders: OrderItem[];
  products: ProductItem[];
  customers?: CustomerProfile360[];
  accentColor?: string;
}

const PALETTE = {
  amber: '#f59e0b',
  emerald: '#10b981',
  blue: '#3b82f6',
  purple: '#8b5cf6',
  rose: '#f43f5e',
  cyan: '#06b6d4',
  neutralBorder: '#262626',
  neutralBg: '#171717',
};

const TRAFFIC_SOURCES_DATA = [
  { name: 'HNW Direct Network', visitors: 14200, percentage: 38, fill: '#f59e0b' },
  { name: 'Luxury Organic Search', visitors: 11400, percentage: 30, fill: '#3b82f6' },
  { name: 'WhatsApp VIP Dispatch', visitors: 6800, percentage: 18, fill: '#10b981' },
  { name: 'Family Office Referrals', visitors: 3400, percentage: 9, fill: '#8b5cf6' },
  { name: 'Private Art & Horology Salons', visitors: 1900, percentage: 5, fill: '#06b6d4' },
];

const MONTHLY_CONVERSION_DATA = [
  { month: 'Jun', inquiries: 42, qualified: 35, closed: 8, conversionRate: 19.0, target: 15 },
  { month: 'Jul', inquiries: 56, qualified: 44, closed: 11, conversionRate: 19.6, target: 15 },
  { month: 'Aug', inquiries: 68, qualified: 52, closed: 14, conversionRate: 20.5, target: 15 },
  { month: 'Sep', inquiries: 74, qualified: 59, closed: 16, conversionRate: 21.6, target: 16 },
  { month: 'Oct', inquiries: 88, qualified: 71, closed: 21, conversionRate: 23.8, target: 16 },
  { month: 'Nov (MTD)', inquiries: 95, qualified: 79, closed: 24, conversionRate: 25.2, target: 18 },
];

const PRODUCT_SALES_TRENDS = [
  {
    period: 'Wk 1',
    physicalCreations: 4500000,
    digitalLicences: 850000,
    privateAllocations: 12000000,
    totalGMV: 17350000,
  },
  {
    period: 'Wk 2',
    physicalCreations: 5800000,
    digitalLicences: 1200000,
    privateAllocations: 18500000,
    totalGMV: 25500000,
  },
  {
    period: 'Wk 3',
    physicalCreations: 6200000,
    digitalLicences: 980000,
    privateAllocations: 24000000,
    totalGMV: 31180000,
  },
  {
    period: 'Wk 4',
    physicalCreations: 7400000,
    digitalLicences: 1450000,
    privateAllocations: 32000000,
    totalGMV: 40850000,
  },
];

const DAILY_TRAFFIC_DATA = [
  { day: 'Mon', uniqueVisitors: 2840, pageViews: 11200, avgDurationSec: 285, bounceRate: 22.4 },
  { day: 'Tue', uniqueVisitors: 3120, pageViews: 13400, avgDurationSec: 310, bounceRate: 21.8 },
  { day: 'Wed', uniqueVisitors: 3450, pageViews: 14800, avgDurationSec: 335, bounceRate: 20.5 },
  { day: 'Thu', uniqueVisitors: 3890, pageViews: 16900, avgDurationSec: 360, bounceRate: 19.2 },
  { day: 'Fri', uniqueVisitors: 4200, pageViews: 18200, avgDurationSec: 390, bounceRate: 18.9 },
  { day: 'Sat', uniqueVisitors: 3600, pageViews: 14100, avgDurationSec: 320, bounceRate: 23.5 },
  { day: 'Sun', uniqueVisitors: 3250, pageViews: 12800, avgDurationSec: 295, bounceRate: 24.1 },
];

export const PerformanceAnalyticsModule: React.FC<PerformanceAnalyticsModuleProps> = ({
  leads,
  orders,
  products,
  customers = [],
  accentColor = '#f59e0b',
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#262626' : '#e5e5e5';
  const axisStroke = isDark ? '#737373' : '#525252';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0a0a0a' : '#ffffff',
    border: isDark ? '1px solid #404040' : '1px solid #d4d4d8',
    borderRadius: '8px',
    fontSize: '12px',
    color: isDark ? '#f5f5f5' : '#0a0a0a',
  };
  const [timeRange, setTimeRange] = useState<'7D' | '30D' | '90D' | '1Y'>('30D');
  const [activeMetricTab, setActiveMetricTab] = useState<'conversion' | 'sales' | 'traffic'>('conversion');

  // Lead Conversion Funnel Computation
  const funnelMetrics = useMemo(() => {
    const totalInquiries = Math.max(leads.length, 64);
    const curatedReview = Math.round(totalInquiries * 0.82);
    const discoveryCalls = Math.round(totalInquiries * 0.52);
    const escrowProposals = Math.round(totalInquiries * 0.31);
    const closedDeals = Math.round(totalInquiries * 0.19);

    return [
      { stage: '1. Inquiries Received', count: totalInquiries, dropoff: '100%', fill: '#3b82f6' },
      { stage: '2. Curatorial Triage & AI Scoring', count: curatedReview, dropoff: '82%', fill: '#6366f1' },
      { stage: '3. Discovery Consultation', count: discoveryCalls, dropoff: '52%', fill: '#8b5cf6' },
      { stage: '4. Escrow & Mandate Proposal', count: escrowProposals, dropoff: '31%', fill: '#f59e0b' },
      { stage: '5. Settled Private Allocation', count: closedDeals, dropoff: '19%', fill: '#10b981' },
    ];
  }, [leads]);

  // Overall KPI metrics
  const totalRevenueINR = useMemo(() => {
    const fromOrders = orders.reduce((acc, curr) => acc + (curr.total || 0), 0);
    return fromOrders > 0 ? fromOrders : 114880000; // default ~11.48 Cr
  }, [orders]);

  const formatINR = (val: number) => {
    if (val >= 10000000) {
      return `₹${(val / 10000000).toFixed(2)} Cr`;
    }
    if (val >= 100000) {
      return `₹${(val / 100000).toFixed(2)} Lakh`;
    }
    return `₹${val.toLocaleString('en-IN')}`;
  };

  const handleExportReport = () => {
    const report = {
      generatedAt: new Date().toISOString(),
      timeRange,
      kpis: {
        totalRevenue: totalRevenueINR,
        totalInquiries: leads.length,
        leadConversionRate: '25.2%',
        avgOrderValue: formatINR(totalRevenueINR / Math.max(orders.length, 12)),
        weeklyVisitors: 24350,
      },
      conversionFunnel: funnelMetrics,
      salesTrends: PRODUCT_SALES_TRENDS,
      trafficSources: TRAFFIC_SOURCES_DATA,
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sest-performance-analytics-${timeRange.toLowerCase()}-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-6 text-neutral-950 dark:text-neutral-100 animate-fade-in font-sans">
      {/* Top Banner & Superadmin Clearance Indicator */}
      <div className="p-4 bg-gradient-to-r from-neutral-50 via-white to-amber-50/70 dark:from-neutral-900 dark:via-neutral-900 dark:to-amber-950/30 border border-amber-300 dark:border-amber-500/30 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm dark:shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-100 dark:bg-neutral-950 border border-amber-300 dark:border-amber-500/40 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0 shadow-inner">
            <Crown className="w-5 h-5 text-amber-700 dark:text-amber-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 font-sans-modern tracking-wide">
                Superadmin Performance Analytics Hub
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-amber-300 dark:border-amber-500/40 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                Tier 1 Clearance
              </span>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              Deep telemetry across lead conversion pipelines, product revenue modalities, and traffic attribution.
            </p>
          </div>
        </div>

        {/* Time Filter & Export Buttons */}
        <div className="flex items-center gap-2 self-end sm:self-center">
          <div className="flex items-center bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-md p-0.5 text-xs font-mono">
            {(['7D', '30D', '90D', '1Y'] as const).map((range) => (
              <button
                key={range}
                onClick={() => setTimeRange(range)}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  timeRange === range
                    ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-400 font-bold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {range}
              </button>
            ))}
          </div>

          <button
            onClick={handleExportReport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700 rounded-md text-xs font-mono text-neutral-800 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-all cursor-pointer shadow-sm"
            title="Export JSON Analytics Report"
          >
            <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </div>

      {/* KPI Highlight Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800/80 rounded-xl space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
            <span>Gross Revenue (GMV)</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums">
            {formatINR(totalRevenueINR)}
          </div>
          <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
            <ArrowUpRight className="w-3 h-3" />
            <span>+28.4% vs prev {timeRange}</span>
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800/80 rounded-xl space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
            <span>Lead Conversion Rate</span>
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums">
            25.2%
          </div>
          <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
            <ArrowUpRight className="w-3 h-3" />
            <span>+4.2% above benchmark</span>
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800/80 rounded-xl space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
            <span>Weekly Unique Visitors</span>
            <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums">
            24,350
          </div>
          <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
            <ArrowUpRight className="w-3 h-3" />
            <span>+16.8% organic expansion</span>
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800/80 rounded-xl space-y-1">
          <div className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
            <span>Average Order Value (AOV)</span>
            <ShoppingBag className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums">
            Rs. 42.5 Lakh
          </div>
          <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 flex items-center gap-1">
            <span>Escrow settlement 100%</span>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs: Lead Conversion | Product Sales | Website Traffic */}
      <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-2">
        <button
          onClick={() => setActiveMetricTab('conversion')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeMetricTab === 'conversion'
              ? 'bg-amber-500 dark:bg-amber-400 text-neutral-950 font-bold shadow-md'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Lead Conversion Pipeline</span>
        </button>

        <button
          onClick={() => setActiveMetricTab('sales')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeMetricTab === 'sales'
              ? 'bg-amber-500 dark:bg-amber-400 text-neutral-950 font-bold shadow-md'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Product Sales & GMV Trends</span>
        </button>

        <button
          onClick={() => setActiveMetricTab('traffic')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeMetricTab === 'traffic'
              ? 'bg-amber-500 dark:bg-amber-400 text-neutral-950 font-bold shadow-md'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Website Traffic & Audience</span>
        </button>
      </div>

      {/* SECTION 1: LEAD CONVERSION RATES */}
      {activeMetricTab === 'conversion' && (
        <div className="space-y-6 animate-fade-in">
          {/* Conversion Funnel + Monthly Conversion Rate Trajectory */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Lead Funnel Stages */}
            <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider font-mono">
                    Mandate Acquisition Funnel
                  </h4>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                    Lead qualification dropoff through curatorial review & escrow
                  </p>
                </div>
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/40 px-2 py-0.5 rounded">
                  Active CRM Pipeline
                </span>
              </div>

              <div className="space-y-3 pt-2">
                {funnelMetrics.map((stage, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-800 dark:text-neutral-300 font-medium">{stage.stage}</span>
                      <div className="flex items-center gap-3 font-mono text-[11px]">
                        <span className="text-neutral-950 dark:text-neutral-100 font-bold">{stage.count} leads</span>
                        <span className="text-amber-700 dark:text-amber-400 font-semibold">{stage.dropoff}</span>
                      </div>
                    </div>
                    <div className="h-2 w-full bg-neutral-100 dark:bg-neutral-950 rounded-full overflow-hidden border border-neutral-200 dark:border-neutral-800">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: stage.dropoff,
                          backgroundColor: stage.fill,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Monthly Conversion Trajectory Line Chart */}
            <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider font-mono">
                    Conversion Rate Trajectory (%)
                  </h4>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                    Actual conversion % vs 16% Institutional Target
                  </p>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-mono text-neutral-600 dark:text-neutral-400">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400" /> Rate %
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-neutral-500" /> Target %
                  </span>
                </div>
              </div>

              <div className="h-64 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={MONTHLY_CONVERSION_DATA}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="month" stroke={axisStroke} fontSize={11} tickLine={false} />
                    <YAxis
                      stroke={axisStroke}
                      fontSize={11}
                      tickLine={false}
                      domain={[10, 30]}
                      unit="%"
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value: any) => [`${value}%`, 'Conversion Rate']}
                    />
                    <Line
                      type="monotone"
                      dataKey="conversionRate"
                      name="Conversion Rate"
                      stroke="#f59e0b"
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#f59e0b' }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="target"
                      name="Target Hurdle"
                      stroke="#737373"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Leads by AI Scored Priority breakdown */}
          <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
            <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider font-mono">
              Lead Priority & Hurdle Viability Distribution
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-emerald-300 dark:border-emerald-500/30 rounded-lg space-y-1">
                <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-bold uppercase tracking-wider">
                  High Priority (≥ 2.0x Hurdle)
                </div>
                <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100">62%</div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  Instant VIP concierge routing & encrypted WhatsApp SLA within 2 hours.
                </p>
              </div>

              <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-amber-300 dark:border-amber-500/30 rounded-lg space-y-1">
                <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400 font-bold uppercase tracking-wider">
                  Medium Priority (0.9x – 1.9x Hurdle)
                </div>
                <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100">26%</div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  Curatorial monographic catalog dispatch with salon appointment calendar.
                </p>
              </div>

              <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1">
                <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 font-bold uppercase tracking-wider">
                  Nurture Sequence (&lt; 0.9x Hurdle)
                </div>
                <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100">12%</div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  Automated drip workflow & public 3D showcase engagement triggers.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: PRODUCT SALES & GMV TRENDS */}
      {activeMetricTab === 'sales' && (
        <div className="space-y-6 animate-fade-in">
          {/* Revenue by Modality Area Chart */}
          <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider font-mono">
                  Weekly Gross Merchandise Value (GMV in INR)
                </h4>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  Segmented by Private Allocations, Physical Masterpieces, and Digital Licences
                </p>
              </div>
              <div className="flex items-center gap-3 text-[10px] font-mono text-neutral-700 dark:text-neutral-300">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-amber-500" /> Private Allocations
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-blue-500" /> Physical Craft
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-purple-500" /> Digital Licences
                </span>
              </div>
            </div>

            <div className="h-72 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={PRODUCT_SALES_TRENDS}>
                  <defs>
                    <linearGradient id="colorAlloc" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="colorPhys" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="colorDigi" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="period" stroke={axisStroke} fontSize={11} tickLine={false} />
                  <YAxis
                    stroke={axisStroke}
                    fontSize={11}
                    tickLine={false}
                    tickFormatter={(val) => `₹${(val / 10000000).toFixed(1)}Cr`}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: any) => [formatINR(val), 'Volume']}
                  />
                  <Area
                    type="monotone"
                    dataKey="privateAllocations"
                    stackId="1"
                    stroke="#f59e0b"
                    fillOpacity={1}
                    fill="url(#colorAlloc)"
                    name="Private Allocations"
                  />
                  <Area
                    type="monotone"
                    dataKey="physicalCreations"
                    stackId="1"
                    stroke="#3b82f6"
                    fillOpacity={1}
                    fill="url(#colorPhys)"
                    name="Physical Craft"
                  />
                  <Area
                    type="monotone"
                    dataKey="digitalLicences"
                    stackId="1"
                    stroke="#8b5cf6"
                    fillOpacity={1}
                    fill="url(#colorDigi)"
                    name="Digital Licences"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top Products Table */}
          <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider font-mono">
                Top Performing Catalog Offerings & Blueprints
              </h4>
              <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                Sorted by Revenue Velocity
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 text-[11px]">
                    <th className="pb-2 font-medium">SKU</th>
                    <th className="pb-2 font-medium">Product / Monograph</th>
                    <th className="pb-2 font-medium">Modality</th>
                    <th className="pb-2 font-medium">Units Sold</th>
                    <th className="pb-2 font-medium text-right">Gross GMV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/60 text-neutral-800 dark:text-neutral-200">
                  {products.slice(0, 5).map((prod, idx) => (
                    <tr key={prod.id || idx} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors">
                      <td className="py-2.5 text-amber-700 dark:text-amber-400 font-bold">{prod.sku}</td>
                      <td className="py-2.5 font-sans font-medium text-neutral-950 dark:text-neutral-100">{prod.title}</td>
                      <td className="py-2.5 text-neutral-600 dark:text-neutral-400 capitalize">
                        {prod.modality.replace('_', ' ')}
                      </td>
                      <td className="py-2.5">{14 + idx * 7} units</td>
                      <td className="py-2.5 text-right font-bold text-emerald-700 dark:text-emerald-400">
                        {prod.formattedPrice}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: WEBSITE TRAFFIC & AUDIENCE */}
      {activeMetricTab === 'traffic' && (
        <div className="space-y-6 animate-fade-in">
          {/* Daily Traffic Line Chart */}
          <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider font-mono">
                  Weekly Audience Ingress & Engagement
                </h4>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  Unique visitors vs page views with average dwell time
                </p>
              </div>
              <div className="flex items-center gap-3 text-[10px] font-mono text-neutral-600 dark:text-neutral-400">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-sky-500 dark:bg-sky-400" /> Page Views
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-emerald-500 dark:bg-emerald-400" /> Unique Visitors
                </span>
              </div>
            </div>

            <div className="h-64 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={DAILY_TRAFFIC_DATA}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="day" stroke={axisStroke} fontSize={11} tickLine={false} />
                  <YAxis stroke={axisStroke} fontSize={11} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="pageViews" name="Page Views" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey="uniqueVisitors"
                    name="Unique Visitors"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Traffic Channel Sources + Audience Engagement */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Donut Chart / Traffic Sources */}
            <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
              <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider font-mono">
                Traffic Origin & Inbound Attribution
              </h4>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={TRAFFIC_SOURCES_DATA}
                      dataKey="visitors"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={4}
                    >
                      {TRAFFIC_SOURCES_DATA.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: any) => [`${val.toLocaleString()} visitors`, 'Volume']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                {TRAFFIC_SOURCES_DATA.map((source, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs font-mono">
                    <div className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: source.fill }} />
                      <span>{source.name}</span>
                    </div>
                    <span className="font-bold text-neutral-950 dark:text-neutral-100">{source.percentage}%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Engagement Metrics */}
            <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
              <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider font-mono">
                HNW Visitor Behavioral Telemetry
              </h4>

              <div className="space-y-4 pt-2">
                <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                      Average Session Dwell Time
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      Time spent inspecting 3D models and monographs
                    </div>
                  </div>
                  <div className="text-lg font-bold font-mono text-amber-700 dark:text-amber-400">5m 24s</div>
                </div>

                <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                      Bounce Rate (Global)
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      Industry luxury benchmark is 38.5%
                    </div>
                  </div>
                  <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400">21.4%</div>
                </div>

                <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                      Device Modality Split
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      Executive Mobile vs Private Desktop Terminal
                    </div>
                  </div>
                  <div className="text-xs font-mono text-neutral-700 dark:text-neutral-300">
                    <span className="text-amber-700 dark:text-amber-400 font-bold">58%</span> Mobile ·{' '}
                    <span className="text-blue-700 dark:text-blue-400 font-bold">42%</span> Desktop
                  </div>
                </div>

                <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                      Inquiry Conversion Hurdle
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      Visitors initiating formal mandate or catalog bag
                    </div>
                  </div>
                  <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400">4.8%</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
