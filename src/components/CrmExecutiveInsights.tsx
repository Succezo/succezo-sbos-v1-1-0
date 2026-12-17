import React, { useState } from 'react';
import {
  TrendingUp,
  Award,
  Users,
  DollarSign,
  Activity,
  Calendar,
  Sparkles,
  ArrowUpRight,
  ShieldCheck,
  CheckCircle2,
  PieChart as PieChartIcon,
  BarChart3,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { CustomerProfile360 } from '../types';
import { useTheme } from '../utils/themeManager';

interface CrmExecutiveInsightsProps {
  customers: CustomerProfile360[];
}

const SALES_VELOCITY_DATA = [
  { month: 'Jun 2026', velocityGmv: 1850000, dealsClosed: 6, avgCycleDays: 34 },
  { month: 'Jul 2026', velocityGmv: 2420000, dealsClosed: 8, avgCycleDays: 29 },
  { month: 'Aug 2026', velocityGmv: 2190000, dealsClosed: 7, avgCycleDays: 31 },
  { month: 'Sep 2026', velocityGmv: 3100000, dealsClosed: 11, avgCycleDays: 24 },
  { month: 'Oct 2026', velocityGmv: 3850000, dealsClosed: 14, avgCycleDays: 21 },
  { month: 'Nov 2026', velocityGmv: 4420000, dealsClosed: 16, avgCycleDays: 18 },
];

const LTV_COHORT_DATA = [
  { cohort: 'Q1 Sovereign', m1: 195000, m3: 380000, m6: 620000, m12: 1180000 },
  { cohort: 'Q2 Sovereign', m1: 220000, m3: 410000, m6: 710000, m12: 1340000 },
  { cohort: 'Q3 Sovereign', m1: 250000, m3: 490000, m6: 850000, m12: 1520000 },
  { cohort: 'Q4 Sovereign', m1: 290000, m3: 560000, m6: 980000, m12: 1840000 },
];

const NPS_DISTRIBUTION = [
  { name: 'Promoters (9-10)', value: 89, color: '#10b981' },
  { name: 'Passives (7-8)', value: 9, color: '#f59e0b' },
  { name: 'Detractors (0-6)', value: 2, color: '#f43f5e' },
];

export const CrmExecutiveInsights: React.FC<CrmExecutiveInsightsProps> = ({ customers }) => {
  const { isDark } = useTheme();
  const [timeframe, setTimeframe] = useState<'6M' | '1Y' | 'ALL'>('6M');
  const [activeMetric, setActiveMetric] = useState<'velocity' | 'nps' | 'ltv'>('velocity');

  const gridStroke = isDark ? '#262626' : '#e5e5e5';
  const axisStroke = isDark ? '#737373' : '#525252';
  const tooltipStyle = isDark
    ? { backgroundColor: '#171717', borderColor: '#404040', borderRadius: '8px', color: '#f5f5f5' }
    : { backgroundColor: '#ffffff', borderColor: '#d4d4d4', borderRadius: '8px', color: '#0a0a0a' };

  const totalWonValue = customers
    .filter((c) => c.stage === 'won')
    .reduce((sum, c) => sum + (c.dealValue || 0), 0);

  const avgSalesVelocity = '$147.3K / day';
  const npsScore = 87; // Out of 100

  return (
    <div className="p-5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-6 shadow-xl animate-in fade-in">
      {/* Widget Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
              Executive CRM Intelligence & Analytics
            </span>
          </div>
          <h3 className="text-lg font-bold text-neutral-950 dark:text-neutral-100">
            Sales Velocity, NPS & Luxury Customer LTV Trends
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Aggregated telemetry tracking capital conversion velocity, collector loyalty advocacy, and multi-quarter patron lifetime value.
          </p>
        </div>

        {/* Metric Selector Buttons */}
        <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-950 p-1 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs font-mono">
          <button
            onClick={() => setActiveMetric('velocity')}
            className={`px-3 py-1.5 rounded cursor-pointer transition-colors ${
              activeMetric === 'velocity'
                ? 'bg-amber-400 text-neutral-950 font-bold'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
            }`}
          >
            Sales Velocity
          </button>
          <button
            onClick={() => setActiveMetric('nps')}
            className={`px-3 py-1.5 rounded cursor-pointer transition-colors ${
              activeMetric === 'nps'
                ? 'bg-amber-400 text-neutral-950 font-bold'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
            }`}
          >
            NPS Advocacy
          </button>
          <button
            onClick={() => setActiveMetric('ltv')}
            className={`px-3 py-1.5 rounded cursor-pointer transition-colors ${
              activeMetric === 'ltv'
                ? 'bg-amber-400 text-neutral-950 font-bold'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
            }`}
          >
            LTV Cohorts
          </button>
        </div>
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Current Sales Velocity</span>
          <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">{avgSalesVelocity}</div>
          <span className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono mt-0.5 block">+34% vs prior quarter</span>
        </div>

        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Net Promoter Score</span>
          <div className="text-xl font-bold font-mono text-amber-700 dark:text-amber-300 mt-1">+{npsScore} NPS</div>
          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono mt-0.5 block">89% Active Promoters</span>
        </div>

        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Avg Deal Velocity Cycle</span>
          <div className="text-xl font-bold font-mono text-sky-700 dark:text-sky-400 mt-1">18.4 Days</div>
          <span className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono mt-0.5 block">From inquiry to wire settlement</span>
        </div>

        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">12-Month Sovereign LTV</span>
          <div className="text-xl font-bold font-mono text-neutral-950 dark:text-neutral-100 mt-1">$1.84M / Patron</div>
          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono mt-0.5 block">High repeat allocation rate</span>
        </div>
      </div>

      {/* ==============================================================
          CHART 1: SALES VELOCITY
         ============================================================== */}
      {activeMetric === 'velocity' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-neutral-800 dark:text-neutral-300 font-semibold uppercase">
              Monthly Deal Settlement Volume & Velocity Acceleration
            </span>
            <span className="text-neutral-600 dark:text-neutral-500">Unit: Gross Capital (USD)</span>
          </div>

          <div className="h-64 w-full bg-neutral-50 dark:bg-neutral-950 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={SALES_VELOCITY_DATA} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="velocityGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="month" stroke={axisStroke} fontSize={11} tickLine={false} />
                <YAxis
                  stroke={axisStroke}
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(val) => `$${(val / 1000000).toFixed(1)}M`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: isDark ? '#f59e0b' : '#b45309', fontSize: '12px' }}
                  formatter={(val: any) => [`$${Number(val).toLocaleString()}`, 'Velocity GMV']}
                />
                <Area
                  type="monotone"
                  dataKey="velocityGmv"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#velocityGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ==============================================================
          CHART 2: NET PROMOTER SCORE (NPS) GAUGE & BREAKDOWN
         ============================================================== */}
      {activeMetric === 'nps' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-6 space-y-3">
            <h5 className="text-xs font-mono uppercase text-neutral-800 dark:text-neutral-300 font-semibold">
              Collector NPS Category Distribution
            </h5>
            <div className="h-60 bg-neutral-50 dark:bg-neutral-950 p-2 rounded-xl border border-neutral-200 dark:border-neutral-800 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={NPS_DISTRIBUTION}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {NPS_DISTRIBUTION.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: any) => [`${val}%`, 'Patrons']}
                  />
                  <Legend
                    verticalAlign="bottom"
                    formatter={(value) => <span className="text-neutral-700 dark:text-neutral-300 text-xs font-mono">{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="md:col-span-6 space-y-3">
            <h5 className="text-xs font-mono uppercase text-neutral-800 dark:text-neutral-300 font-semibold">
              NPS Loyalty Benchmark Synthesis
            </h5>
            <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 text-xs leading-relaxed">
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
                <span className="text-neutral-600 dark:text-neutral-400">Industry NPS Benchmark:</span>
                <span className="text-neutral-900 dark:text-neutral-200 font-mono font-bold">+62 NPS</span>
              </div>
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
                <span className="text-neutral-600 dark:text-neutral-400">Succezo Workspace Verified Score:</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-mono font-bold">+87 NPS (Top 0.1%)</span>
              </div>
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
                <span className="text-neutral-600 dark:text-neutral-400">Referral Multiplier:</span>
                <span className="text-amber-700 dark:text-amber-300 font-mono font-bold">3.2 New Accounts / Won Client</span>
              </div>
              <p className="text-neutral-600 dark:text-neutral-400 pt-1">
                94% of enterprise client onboarding engagements result in repeat expansion orders within 180 days, driven by transparent billing, automated SLA tracking, and insured fulfillment.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          CHART 3: CUSTOMER LIFETIME VALUE (LTV) COHORT CURVES
         ============================================================== */}
      {activeMetric === 'ltv' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-neutral-800 dark:text-neutral-300 font-semibold uppercase">
              Quarterly Client Cohort LTV Progression Curve
            </span>
            <span className="text-neutral-600 dark:text-neutral-500">Value: Cumulative Revenue (INR / USD Eq.)</span>
          </div>

          <div className="h-64 w-full bg-neutral-50 dark:bg-neutral-950 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={LTV_COHORT_DATA} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="cohort" stroke={axisStroke} fontSize={11} tickLine={false} />
                <YAxis
                  stroke={axisStroke}
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(val) => `$${(val / 1000000).toFixed(1)}M`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: any) => [`$${Number(val).toLocaleString()}`, '']}
                />
                <Legend
                  formatter={(value) => <span className="text-neutral-700 dark:text-neutral-300 text-xs font-mono">{value}</span>}
                />
                <Line type="monotone" name="Month 1" dataKey="m1" stroke="#94a3b8" strokeWidth={2} dot />
                <Line type="monotone" name="Month 3" dataKey="m3" stroke="#0284c7" strokeWidth={2} dot />
                <Line type="monotone" name="Month 6" dataKey="m6" stroke="#d97706" strokeWidth={2} dot />
                <Line type="monotone" name="Month 12" dataKey="m12" stroke="#059669" strokeWidth={2.5} dot />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
