import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { BarChart3, TrendingUp, TrendingDown } from 'lucide-react';
import { GrowthChannelConnection, OmnichannelSocialPost } from '../types';
import { useTheme } from '../utils/themeManager';

export interface SocialPerformanceTrackerProps {
  posts: OmnichannelSocialPost[];
  channels: GrowthChannelConnection[];
}

type TrackedPlatform = 'facebook' | 'instagram' | 'linkedin';
type TimeHorizon = '4W' | '3M' | '6M';

interface PlatformConfig {
  id: TrackedPlatform;
  label: string;
  short: string;
  stroke: string;
  textClass: string;
  baseMonthlyEngagement: number;
  baseImpressions: number;
  growthCurve: Record<TimeHorizon, number[]>;
}

const TRACKED_PLATFORMS: PlatformConfig[] = [
  {
    id: 'facebook',
    label: 'Facebook',
    short: 'FB',
    stroke: '#2563eb',
    textClass: 'text-blue-700 dark:text-blue-400',
    baseMonthlyEngagement: 2140,
    baseImpressions: 34200,
    growthCurve: {
      '4W': [6.4, 9.2, 11.8, 15.4],
      '3M': [5.8, 8.1, 10.4, 13.2, 16.5, 19.8],
      '6M': [4.2, 7.6, 11.4, 14.8, 19.2, 24.6],
    },
  },
  {
    id: 'instagram',
    label: 'Instagram',
    short: 'IG',
    stroke: '#db2777',
    textClass: 'text-pink-700 dark:text-pink-400',
    baseMonthlyEngagement: 4680,
    baseImpressions: 62500,
    growthCurve: {
      '4W': [11.2, 16.5, 21.8, 28.4],
      '3M': [9.4, 14.1, 18.7, 24.2, 29.5, 34.8],
      '6M': [8.5, 13.8, 19.4, 26.2, 33.1, 41.2],
    },
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    short: 'IN',
    stroke: '#0284c7',
    textClass: 'text-sky-700 dark:text-sky-400',
    baseMonthlyEngagement: 1490,
    baseImpressions: 24800,
    growthCurve: {
      '4W': [4.8, 7.5, 10.6, 14.2],
      '3M': [5.1, 7.9, 11.2, 14.9, 18.3, 22.1],
      '6M': [3.6, 6.9, 10.8, 15.4, 21.6, 27.9],
    },
  },
];

const HORIZON_LABELS: Record<TimeHorizon, string[]> = {
  '4W': ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'],
  '3M': ['Sep W1', 'Sep W3', 'Oct W1', 'Oct W3', 'Nov W1', 'Nov W2'],
  '6M': ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
};

export const SocialPerformanceTracker: React.FC<SocialPerformanceTrackerProps> = ({
  posts,
  channels,
}) => {
  const { isDark } = useTheme();
  const [timeHorizon, setTimeHorizon] = useState<TimeHorizon>('6M');
  const [visiblePlatforms, setVisiblePlatforms] = useState<Record<TrackedPlatform, boolean>>({
    facebook: true,
    instagram: true,
    linkedin: true,
  });

  const livePostBoosts = useMemo(() => {
    const boosts: Record<TrackedPlatform, { engagement: number; impressions: number; count: number }> = {
      facebook: { engagement: 0, impressions: 0, count: 0 },
      instagram: { engagement: 0, impressions: 0, count: 0 },
      linkedin: { engagement: 0, impressions: 0, count: 0 },
    };

    posts.forEach((post) => {
      const totalActions =
        (post.metrics?.likes || 0) +
        (post.metrics?.comments || 0) +
        (post.metrics?.shares || 0) +
        (post.metrics?.saves || 0);
      const imps = post.metrics?.impressions || 0;

      (['facebook', 'instagram', 'linkedin'] as TrackedPlatform[]).forEach((plat) => {
        if (post.platforms.includes(plat)) {
          boosts[plat].count += 1;
          boosts[plat].engagement += Math.round(totalActions * 0.45);
          boosts[plat].impressions += Math.round(imps * 0.45);
        }
      });
    });

    return boosts;
  }, [posts]);

  const chartSeries = useMemo(() => {
    const labels = HORIZON_LABELS[timeHorizon];
    const horizonScale = timeHorizon === '4W' ? 0.35 : timeHorizon === '3M' ? 0.68 : 1;

    return labels.map((period, idx) => {
      const progress = (idx + 1) / labels.length;
      const row: Record<string, string | number> = { period };

      TRACKED_PLATFORMS.forEach((cfg) => {
        const growthPct = Number(
          (
            cfg.growthCurve[timeHorizon][idx] +
            (idx === labels.length - 1 ? Math.min(4.5, livePostBoosts[cfg.id].count * 0.9) : 0)
          ).toFixed(1)
        );
        const liveExtra =
          idx === labels.length - 1 ? livePostBoosts[cfg.id].engagement : Math.round(livePostBoosts[cfg.id].engagement * 0.25 * progress);
        const engagement = Math.round(
          cfg.baseMonthlyEngagement * horizonScale * (0.62 + 0.38 * progress) * (1 + growthPct / 100) +
            liveExtra
        );

        row[cfg.id] = engagement;
        row[`${cfg.id}Growth`] = growthPct;
      });

      return row;
    });
  }, [timeHorizon, livePostBoosts]);

  const platformSummaries = useMemo(() => {
    const latest = chartSeries[chartSeries.length - 1] || {};
    const first = chartSeries[0] || {};

    return TRACKED_PLATFORMS.map((cfg) => {
      const latestVal = Number(latest[cfg.id] || 0);
      const startVal = Math.max(1, Number(first[cfg.id] || 1));
      const latestGrowthPct = Number(latest[`${cfg.id}Growth`] || 0);
      const periodDeltaPct = Number((((latestVal - startVal) / startVal) * 100).toFixed(1));
      const channelConn = channels.find((c) => c.id === cfg.id);
      const impressions =
        Math.round(cfg.baseImpressions * (timeHorizon === '4W' ? 0.4 : timeHorizon === '3M' ? 0.75 : 1)) +
        livePostBoosts[cfg.id].impressions;
      const engRate = impressions > 0 ? Number(((latestVal / impressions) * 100).toFixed(2)) : 0;

      return {
        ...cfg,
        connected: channelConn?.connected ?? true,
        handle: channelConn?.handleOrAccount || cfg.label,
        latestEngagement: latestVal,
        impressions,
        engRate,
        latestGrowthPct,
        periodDeltaPct,
        trackedPosts: livePostBoosts[cfg.id].count,
      };
    });
  }, [chartSeries, channels, livePostBoosts, timeHorizon]);

  const togglePlatform = (id: TrackedPlatform) => {
    const activeCount = Object.values(visiblePlatforms).filter(Boolean).length;
    if (visiblePlatforms[id] && activeCount === 1) return; // keep at least one line visible
    setVisiblePlatforms((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const axisTickColor = isDark ? '#a3a3a3' : '#525252';
  const gridStrokeColor = isDark ? '#262626' : '#e5e5e5';

  return (
    <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-sky-700 dark:text-sky-400">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>SOCIAL PERFORMANCE TRACKER</span>
            <span>·</span>
            <span>FACEBOOK · INSTAGRAM · LINKEDIN</span>
          </div>
          <h3 className="text-base font-bold text-neutral-950 dark:text-white mt-0.5">
            Engagement Trends & Growth Velocity Over Time
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Network Series Filter Toggles */}
          <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-0.5">
            {TRACKED_PLATFORMS.map((plat) => {
              const active = visiblePlatforms[plat.id];
              return (
                <button
                  key={plat.id}
                  type="button"
                  onClick={() => togglePlatform(plat.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-sm'
                      : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                  }`}
                >
                  <span className={active ? plat.textClass : ''}>{plat.short}</span> · {plat.label}
                </button>
              );
            })}
          </div>

          {/* Time Horizon Toggle */}
          <div className="flex items-center bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-0.5 font-mono">
            {(['4W', '3M', '6M'] as TimeHorizon[]).map((horizon) => (
              <button
                key={horizon}
                type="button"
                onClick={() => setTimeHorizon(horizon)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                  timeHorizon === horizon
                    ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-amber-400 shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {horizon}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3 Platform KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {platformSummaries.map((item) => {
          const isPositive = item.latestGrowthPct >= 0;
          return (
            <div
              key={item.id}
              className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className={`font-mono font-bold uppercase ${item.textClass}`}>
                  {item.short} · {item.label}
                </span>
                <span
                  className={`flex items-center gap-1 font-mono text-[11px] font-bold tabular-nums ${
                    isPositive
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {isPositive ? (
                    <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>+{item.latestGrowthPct}% Growth</span>
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2 pt-0.5">
                <span className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white">
                  {item.latestEngagement.toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                  {item.engRate}% ER · {item.trackedPosts} Posts
                </span>
              </div>

              <div className="text-[11px] font-mono text-neutral-500 truncate">
                {item.handle} · +{item.periodDeltaPct}% over {timeHorizon}
              </div>
            </div>
          );
        })}
      </div>

      {/* Two Synchronized Recharts Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Chart 1: Multi-Platform Engagement Volume Trends (6 Cols) */}
        <div className="lg:col-span-6 p-4 bg-neutral-50/70 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Omnichannel Engagement Volume ({timeHorizon})
              </h4>
              <p className="text-[11px] text-neutral-500">
                Likes, comments, shares, and saves across Facebook, Instagram, and LinkedIn
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="fbEngGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="igEngGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#db2777" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#db2777" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="liEngGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStrokeColor} vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStrokeColor }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload || !payload.length) return null;
                    const row = payload[0].payload;
                    return (
                      <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 px-3 py-2 rounded-lg shadow-lg text-xs space-y-1">
                        <div className="font-mono font-bold text-neutral-950 dark:text-white">
                          {label} · Engagement
                        </div>
                        {visiblePlatforms.instagram && (
                          <div className="font-mono text-pink-700 dark:text-pink-400 tabular-nums">
                            Instagram: {Number(row.instagram).toLocaleString('en-IN')} (+{row.instagramGrowth}%)
                          </div>
                        )}
                        {visiblePlatforms.facebook && (
                          <div className="font-mono text-blue-700 dark:text-blue-400 tabular-nums">
                            Facebook: {Number(row.facebook).toLocaleString('en-IN')} (+{row.facebookGrowth}%)
                          </div>
                        )}
                        {visiblePlatforms.linkedin && (
                          <div className="font-mono text-sky-700 dark:text-sky-400 tabular-nums">
                            LinkedIn: {Number(row.linkedin).toLocaleString('en-IN')} (+{row.linkedinGrowth}%)
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                {visiblePlatforms.instagram && (
                  <Area
                    type="monotone"
                    dataKey="instagram"
                    name="Instagram"
                    stroke="#db2777"
                    strokeWidth={2}
                    fill="url(#igEngGrad)"
                  />
                )}
                {visiblePlatforms.facebook && (
                  <Area
                    type="monotone"
                    dataKey="facebook"
                    name="Facebook"
                    stroke="#2563eb"
                    strokeWidth={2}
                    fill="url(#fbEngGrad)"
                  />
                )}
                {visiblePlatforms.linkedin && (
                  <Area
                    type="monotone"
                    dataKey="linkedin"
                    name="LinkedIn"
                    stroke="#0284c7"
                    strokeWidth={2}
                    fill="url(#liEngGrad)"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Growth Percentage Trajectory Over Time (6 Cols) */}
        <div className="lg:col-span-6 p-4 bg-neutral-50/70 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Growth Percentage Over Time (%)
              </h4>
              <p className="text-[11px] text-neutral-500">
                Period-over-period engagement acceleration rate across Facebook, Instagram & LinkedIn
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartSeries} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStrokeColor} vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStrokeColor }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val) => `+${val}%`}
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine y={0} stroke={gridStrokeColor} strokeDasharray="2 2" />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload || !payload.length) return null;
                    const row = payload[0].payload;
                    return (
                      <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 px-3 py-2 rounded-lg shadow-lg text-xs space-y-1">
                        <div className="font-mono font-bold text-neutral-950 dark:text-white">
                          {label} · Growth Rate
                        </div>
                        {visiblePlatforms.instagram && (
                          <div className="font-mono text-pink-700 dark:text-pink-400 tabular-nums">
                            Instagram Growth: +{row.instagramGrowth}%
                          </div>
                        )}
                        {visiblePlatforms.facebook && (
                          <div className="font-mono text-blue-700 dark:text-blue-400 tabular-nums">
                            Facebook Growth: +{row.facebookGrowth}%
                          </div>
                        )}
                        {visiblePlatforms.linkedin && (
                          <div className="font-mono text-sky-700 dark:text-sky-400 tabular-nums">
                            LinkedIn Growth: +{row.linkedinGrowth}%
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                {visiblePlatforms.instagram && (
                  <Line
                    type="monotone"
                    dataKey="instagramGrowth"
                    name="Instagram Growth %"
                    stroke="#db2777"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#db2777' }}
                  />
                )}
                {visiblePlatforms.facebook && (
                  <Line
                    type="monotone"
                    dataKey="facebookGrowth"
                    name="Facebook Growth %"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#2563eb' }}
                  />
                )}
                {visiblePlatforms.linkedin && (
                  <Line
                    type="monotone"
                    dataKey="linkedinGrowth"
                    name="LinkedIn Growth %"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#0284c7' }}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Compact Platform Comparison Matrix Table */}
      <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-lg bg-white dark:bg-neutral-950">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-[11px] font-mono text-neutral-500">
              <th className="py-2.5 px-4 font-semibold">Network</th>
              <th className="py-2.5 px-4 font-semibold">Account Handle</th>
              <th className="py-2.5 px-4 font-semibold text-right">Impressions ({timeHorizon})</th>
              <th className="py-2.5 px-4 font-semibold text-right">Latest Interactions</th>
              <th className="py-2.5 px-4 font-semibold text-right">Engagement Rate</th>
              <th className="py-2.5 px-4 font-semibold text-right">Current Growth %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 font-mono tabular-nums">
            {platformSummaries.map((row) => (
              <tr key={row.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40">
                <td className={`py-2.5 px-4 font-bold ${row.textClass}`}>{row.label}</td>
                <td className="py-2.5 px-4 font-sans text-neutral-700 dark:text-neutral-300">
                  {row.handle}
                </td>
                <td className="py-2.5 px-4 text-right text-neutral-900 dark:text-neutral-200">
                  {row.impressions.toLocaleString('en-IN')}
                </td>
                <td className="py-2.5 px-4 text-right text-neutral-900 dark:text-neutral-200">
                  {row.latestEngagement.toLocaleString('en-IN')}
                </td>
                <td className="py-2.5 px-4 text-right text-neutral-700 dark:text-neutral-300">
                  {row.engRate}%
                </td>
                <td className="py-2.5 px-4 text-right font-bold text-emerald-700 dark:text-emerald-400">
                  +{row.latestGrowthPct}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
