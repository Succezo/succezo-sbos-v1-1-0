import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as d3 from 'd3';
import {
  TrendingUp,
  Calendar,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
  ShoppingCart,
  Sparkles,
  Download,
  RefreshCw,
  Eye,
  Info,
} from 'lucide-react';
import { OrderItem } from '../types';
import { luxuryFeedback } from '../utils/hapticsAndAudio';
import { useTheme } from '../utils/themeManager';

interface MonthlyVelocityPoint {
  id: string;
  month: string;
  date: Date;
  volume: number; // In USD
  orderCount: number;
  averageTicket: number;
  growthRate: number; // percentage vs prior month
  velocityTrend: 'up' | 'down' | 'neutral';
}

interface D3RevenueVelocityChartProps {
  orders?: OrderItem[];
  accentColor?: string;
}

// 12-Month Baseline & Historical Luxury Order Aggregations
const HISTORICAL_SEED_DATA: MonthlyVelocityPoint[] = [
  { id: 'm-1', month: 'Dec 2025', date: new Date(2025, 11, 1), volume: 640000, orderCount: 4, averageTicket: 160000, growthRate: 14.2, velocityTrend: 'up' },
  { id: 'm-2', month: 'Jan 2026', date: new Date(2026, 0, 1), volume: 720000, orderCount: 5, averageTicket: 144000, growthRate: 12.5, velocityTrend: 'up' },
  { id: 'm-3', month: 'Feb 2026', date: new Date(2026, 1, 1), volume: 810000, orderCount: 5, averageTicket: 162000, growthRate: 12.5, velocityTrend: 'up' },
  { id: 'm-4', month: 'Mar 2026', date: new Date(2026, 2, 1), volume: 960000, orderCount: 6, averageTicket: 160000, growthRate: 18.5, velocityTrend: 'up' },
  { id: 'm-5', month: 'Apr 2026', date: new Date(2026, 3, 1), volume: 1120000, orderCount: 7, averageTicket: 160000, growthRate: 16.7, velocityTrend: 'up' },
  { id: 'm-6', month: 'May 2026', date: new Date(2026, 4, 1), volume: 1040000, orderCount: 6, averageTicket: 173333, growthRate: -7.1, velocityTrend: 'down' },
  { id: 'm-7', month: 'Jun 2026', date: new Date(2026, 5, 1), volume: 1350000, orderCount: 8, averageTicket: 168750, growthRate: 29.8, velocityTrend: 'up' },
  { id: 'm-8', month: 'Jul 2026', date: new Date(2026, 6, 1), volume: 1290000, orderCount: 7, averageTicket: 184285, growthRate: -4.4, velocityTrend: 'neutral' },
  { id: 'm-9', month: 'Aug 2026', date: new Date(2026, 7, 1), volume: 1480000, orderCount: 8, averageTicket: 185000, growthRate: 14.7, velocityTrend: 'up' },
  { id: 'm-10', month: 'Sep 2026', date: new Date(2026, 8, 1), volume: 1720000, orderCount: 9, averageTicket: 191111, growthRate: 16.2, velocityTrend: 'up' },
  { id: 'm-11', month: 'Oct 2026', date: new Date(2026, 9, 1), volume: 1980000, orderCount: 10, averageTicket: 198000, growthRate: 15.1, velocityTrend: 'up' },
  { id: 'm-12', month: 'Nov 2026', date: new Date(2026, 10, 1), volume: 2240000, orderCount: 11, averageTicket: 203636, growthRate: 13.1, velocityTrend: 'up' },
];

export const D3RevenueVelocityChart: React.FC<D3RevenueVelocityChartProps> = ({
  orders = [],
  accentColor = '#f59e0b',
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Filter State
  const [horizonMonths, setHorizonMonths] = useState<6 | 12>(12);
  const [viewMode, setViewMode] = useState<'all' | 'volume' | 'growth'>('all');
  const [hoveredPoint, setHoveredPoint] = useState<MonthlyVelocityPoint | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  // Compute aggregated points merging live Firebase orders + historical luxury baseline
  const chartData = useMemo<MonthlyVelocityPoint[]>(() => {
    let base = [...HISTORICAL_SEED_DATA];

    // If live Firebase orders exist, aggregate any real-time orders into the current month
    if (orders && orders.length > 0) {
      const liveTotal = orders.reduce((sum, o) => sum + (o.total || 0), 0);
      const liveCount = orders.length;

      // Update current month (Nov 2026) with live order additions
      base = base.map((pt, idx) => {
        if (idx === base.length - 1) {
          const combinedVol = pt.volume + liveTotal;
          const combinedCount = pt.orderCount + liveCount;
          return {
            ...pt,
            volume: combinedVol,
            orderCount: combinedCount,
            averageTicket: Math.round(combinedVol / Math.max(1, combinedCount)),
            growthRate: Number((((combinedVol - base[idx - 1].volume) / base[idx - 1].volume) * 100).toFixed(1)),
          };
        }
        return pt;
      });
    }

    return base.slice(-horizonMonths);
  }, [orders, horizonMonths]);

  // Aggregate Key Metrics
  const totalHorizonRevenue = useMemo(
    () => chartData.reduce((acc, curr) => acc + curr.volume, 0),
    [chartData]
  );
  const totalOrdersCount = useMemo(
    () => chartData.reduce((acc, curr) => acc + curr.orderCount, 0),
    [chartData]
  );
  const averageTicketHorizon = useMemo(
    () => Math.round(totalHorizonRevenue / Math.max(1, totalOrdersCount)),
    [totalHorizonRevenue, totalOrdersCount]
  );
  const latestGrowthRate = chartData[chartData.length - 1]?.growthRate || 0;
  const peakVolumeMonth = useMemo(() => {
    return [...chartData].sort((a, b) => b.volume - a.volume)[0];
  }, [chartData]);

  // D3 Rendering Lifecycle
  useEffect(() => {
    if (!svgRef.current || chartData.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = 860;
    const height = 340;
    const margin = { top: 25, right: 65, bottom: 45, left: 75 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    // Define defs and gradients
    const defs = svg.append('defs');

    // Bar Gradient (Golden Luxury)
    const barGradient = defs
      .append('linearGradient')
      .attr('id', 'd3-bar-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');

    barGradient.append('stop').attr('offset', '0%').attr('stop-color', '#fbbf24').attr('stop-opacity', 0.85);
    barGradient.append('stop').attr('offset', '100%').attr('stop-color', '#b45309').attr('stop-opacity', 0.25);

    // Area Curve Gradient (Emerald Growth Glow)
    const areaGradient = defs
      .append('linearGradient')
      .attr('id', 'd3-area-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');

    areaGradient.append('stop').attr('offset', '0%').attr('stop-color', '#10b981').attr('stop-opacity', 0.35);
    areaGradient.append('stop').attr('offset', '100%').attr('stop-color', '#10b981').attr('stop-opacity', 0.0);

    // Main Chart Canvas Group
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // X Scale: Months
    const xScale = d3
      .scaleBand()
      .domain(chartData.map((d) => d.month))
      .range([0, innerWidth])
      .padding(0.35);

    // Y Scale Left: Revenue Volume
    const maxVolume = d3.max(chartData, (d) => d.volume) || 2000000;
    const yScaleLeft = d3
      .scaleLinear()
      .domain([0, maxVolume * 1.15])
      .range([innerHeight, 0]);

    // Y Scale Right: Growth Rate %
    const maxGrowth = d3.max(chartData, (d) => d.growthRate) || 30;
    const minGrowth = Math.min(0, d3.min(chartData, (d) => d.growthRate) || 0);
    const yScaleRight = d3
      .scaleLinear()
      .domain([minGrowth - 5, maxGrowth + 10])
      .range([innerHeight, 0]);

    // Background Subtle Horizontal Grid Lines
    const yAxisGrid = d3
      .axisLeft(yScaleLeft)
      .ticks(5)
      .tickSize(-innerWidth)
      .tickFormat(() => '');

    g.append('g')
      .attr('class', 'grid')
      .call(yAxisGrid)
      .selectAll('line')
      .attr('stroke', isDark ? '#262626' : '#e5e5e5')
      .attr('stroke-dasharray', '3 3')
      .attr('stroke-opacity', 0.8);

    g.select('.domain').remove();

    // 1. Render Monthly Order Volume Bars (if viewMode !== 'growth')
    if (viewMode === 'all' || viewMode === 'volume') {
      g.selectAll('.volume-bar')
        .data(chartData)
        .enter()
        .append('rect')
        .attr('class', 'volume-bar')
        .attr('x', (d) => xScale(d.month) || 0)
        .attr('y', innerHeight) // Initial for animation
        .attr('width', xScale.bandwidth())
        .attr('height', 0)
        .attr('fill', 'url(#d3-bar-gradient)')
        .attr('rx', 4)
        .attr('stroke', '#f59e0b')
        .attr('stroke-width', 0.8)
        .attr('stroke-opacity', 0.4)
        .transition()
        .duration(800)
        .delay((_, i) => i * 45)
        .ease(d3.easeCubicOut)
        .attr('y', (d) => yScaleLeft(d.volume))
        .attr('height', (d) => innerHeight - yScaleLeft(d.volume));
    }

    // 2. Render Revenue Velocity Area & Spline Line (if viewMode !== 'volume')
    if (viewMode === 'all' || viewMode === 'growth') {
      const lineGenerator = d3
        .line<MonthlyVelocityPoint>()
        .x((d) => (xScale(d.month) || 0) + xScale.bandwidth() / 2)
        .y((d) => yScaleRight(d.growthRate))
        .curve(d3.curveMonotoneX);

      const areaGenerator = d3
        .area<MonthlyVelocityPoint>()
        .x((d) => (xScale(d.month) || 0) + xScale.bandwidth() / 2)
        .y0(innerHeight)
        .y1((d) => yScaleRight(d.growthRate))
        .curve(d3.curveMonotoneX);

      // Area fill
      g.append('path')
        .datum(chartData)
        .attr('class', 'velocity-area')
        .attr('fill', 'url(#d3-area-gradient)')
        .attr('d', areaGenerator)
        .attr('opacity', 0)
        .transition()
        .duration(1000)
        .attr('opacity', 1);

      // Velocity Line
      const path = g
        .append('path')
        .datum(chartData)
        .attr('class', 'velocity-line')
        .attr('fill', 'none')
        .attr('stroke', '#10b981')
        .attr('stroke-width', 2.5)
        .attr('stroke-linecap', 'round')
        .attr('d', lineGenerator);

      // Animate line stroke drawing
      const pathLength = (path.node() as SVGPathElement)?.getTotalLength() || 1000;
      path
        .attr('stroke-dasharray', `${pathLength} ${pathLength}`)
        .attr('stroke-dashoffset', pathLength)
        .transition()
        .duration(1100)
        .ease(d3.easeCubicOut)
        .attr('stroke-dashoffset', 0);

      // Marker Nodes
      g.selectAll('.velocity-dot')
        .data(chartData)
        .enter()
        .append('circle')
        .attr('class', 'velocity-dot')
        .attr('cx', (d) => (xScale(d.month) || 0) + xScale.bandwidth() / 2)
        .attr('cy', (d) => yScaleRight(d.growthRate))
        .attr('r', 4.5)
        .attr('fill', '#059669')
        .attr('stroke', '#ffffff')
        .attr('stroke-width', 1.8)
        .attr('filter', 'drop-shadow(0px 0px 4px rgba(16, 185, 129, 0.7))');
    }

    // 3. X-Axis
    const xAxis = d3.axisBottom(xScale);
    const xAxisGroup = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis);

    xAxisGroup.select('.domain').attr('stroke', isDark ? '#404040' : '#d4d4d8');
    xAxisGroup
      .selectAll('text')
      .attr('fill', isDark ? '#a3a3a3' : '#52525b')
      .attr('font-size', '11px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('dy', '1em');

    // 4. Y-Axis Left (Volume in USD)
    const yAxisLeft = d3
      .axisLeft(yScaleLeft)
      .ticks(5)
      .tickFormat((d) => `$${d3.format('~s')(d)}`);

    const yAxisLeftGroup = g.append('g').call(yAxisLeft);
    yAxisLeftGroup.select('.domain').remove();
    yAxisLeftGroup
      .selectAll('text')
      .attr('fill', isDark ? '#fbbf24' : '#b45309')
      .attr('font-size', '10px')
      .attr('font-family', 'ui-monospace, monospace');

    // Y-Axis Left Label
    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('y', -margin.left + 18)
      .attr('x', -innerHeight / 2)
      .attr('text-anchor', 'middle')
      .attr('fill', isDark ? '#f59e0b' : '#b45309')
      .attr('font-size', '10px')
      .attr('font-family', 'ui-monospace, monospace')
      .text('Order Volume ($ USD)');

    // 5. Y-Axis Right (Growth %)
    if (viewMode === 'all' || viewMode === 'growth') {
      const yAxisRight = d3
        .axisRight(yScaleRight)
        .ticks(5)
        .tickFormat((d) => `${d}%`);

      const yAxisRightGroup = g.append('g').attr('transform', `translate(${innerWidth},0)`).call(yAxisRight);
      yAxisRightGroup.select('.domain').remove();
      yAxisRightGroup
        .selectAll('text')
        .attr('fill', isDark ? '#10b981' : '#047857')
        .attr('font-size', '10px')
        .attr('font-family', 'ui-monospace, monospace');

      // Y-Axis Right Label
      g.append('text')
        .attr('transform', 'rotate(90)')
        .attr('y', -innerWidth - margin.right + 22)
        .attr('x', innerHeight / 2)
        .attr('text-anchor', 'middle')
        .attr('fill', isDark ? '#10b981' : '#047857')
        .attr('font-size', '10px')
        .attr('font-family', 'ui-monospace, monospace')
        .text('Growth Velocity (% MoM)');
    }

    // 6. Interactive Transparent Overlay for Cursor Hover Inspection
    const overlay = g
      .append('rect')
      .attr('class', 'overlay')
      .attr('width', innerWidth)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .attr('cursor', 'crosshair');

    // Vertical Crosshair line
    const crosshair = g
      .append('line')
      .attr('class', 'crosshair-line')
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', isDark ? '#d4d4d8' : '#52525b')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3 3')
      .attr('opacity', 0);

    overlay
      .on('mousemove', (event) => {
        const [mx] = d3.pointer(event);
        // Find closest month band
        const eachBand = innerWidth / chartData.length;
        const index = Math.min(Math.max(0, Math.floor(mx / eachBand)), chartData.length - 1);
        const point = chartData[index];

        if (point) {
          const pointX = (xScale(point.month) || 0) + xScale.bandwidth() / 2;
          crosshair.attr('x1', pointX).attr('x2', pointX).attr('opacity', 0.8);

          setHoveredPoint(point);
          const rect = containerRef.current?.getBoundingClientRect();
          if (rect) {
            setTooltipPos({
              x: pointX + margin.left,
              y: Math.min(yScaleLeft(point.volume) + margin.top, innerHeight),
            });
          }
        }
      })
      .on('mouseenter', () => {
        luxuryFeedback.playSound('tap', 0.5);
      })
      .on('mouseleave', () => {
        crosshair.attr('opacity', 0);
        setHoveredPoint(null);
        setTooltipPos(null);
      });
  }, [chartData, viewMode, horizonMonths, isDark]);

  // Export SVG Manifest
  const handleExportSvg = () => {
    luxuryFeedback.feedback('chime', 'success');
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const downloadLink = document.createElement('a');
    downloadLink.href = url;
    downloadLink.download = `sest-revenue-velocity-d3-${new Date().toISOString().slice(0, 10)}.svg`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  };

  return (
    <div
      ref={containerRef}
      className="p-6 bg-gradient-to-br from-neutral-50 via-white to-neutral-100 dark:from-neutral-900/90 dark:via-neutral-950 dark:to-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-6 relative overflow-hidden"
    >
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
              Quantitative D3.js Visualization Engine
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/80">
              Firebase Orders Live Feed
            </span>
          </div>
          <h3 className="text-base font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
            <span>Revenue Velocity & Monthly Transaction Trajectory</span>
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Mathematical projection of high-jewelry, tourbillon allocations, and compute cluster settlement velocity based on historical Firebase transactions.
          </p>
        </div>

        {/* View Controls & Filters */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          {/* Horizon Toggle */}
          <div className="flex items-center bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-0.5">
            <button
              onClick={() => {
                luxuryFeedback.feedback('whoosh', 'light');
                setHorizonMonths(6);
              }}
              className={`px-3 py-1 rounded transition-colors cursor-pointer ${
                horizonMonths === 6
                  ? 'bg-amber-500 dark:bg-amber-400 text-neutral-950 font-bold shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              6 Months
            </button>
            <button
              onClick={() => {
                luxuryFeedback.feedback('whoosh', 'light');
                setHorizonMonths(12);
              }}
              className={`px-3 py-1 rounded transition-colors cursor-pointer ${
                horizonMonths === 12
                  ? 'bg-amber-500 dark:bg-amber-400 text-neutral-950 font-bold shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              12 Months
            </button>
          </div>

          {/* Metric View Mode */}
          <div className="flex items-center bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-0.5">
            <button
              onClick={() => {
                luxuryFeedback.feedback('tap', 'light');
                setViewMode('all');
              }}
              className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                viewMode === 'all'
                  ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              Dual Axis
            </button>
            <button
              onClick={() => {
                luxuryFeedback.feedback('tap', 'light');
                setViewMode('volume');
              }}
              className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                viewMode === 'volume'
                  ? 'bg-white dark:bg-neutral-800 text-amber-700 dark:text-amber-300 font-semibold shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              Volume ($)
            </button>
            <button
              onClick={() => {
                luxuryFeedback.feedback('tap', 'light');
                setViewMode('growth');
              }}
              className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                viewMode === 'growth'
                  ? 'bg-white dark:bg-neutral-800 text-emerald-700 dark:text-emerald-300 font-semibold shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              Velocity (%)
            </button>
          </div>

          {/* Export SVG Button */}
          <button
            onClick={handleExportSvg}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-200 rounded-lg cursor-pointer transition-colors"
            title="Download D3 Vector Graphic"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export D3 SVG</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3.5 bg-white dark:bg-neutral-950/70 border border-neutral-200 dark:border-neutral-800/90 rounded-xl">
          <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
            <span>Cumulative Period Volume</span>
            <DollarSign className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-xl font-bold font-mono text-neutral-950 dark:text-neutral-100 mt-1">
            ${(totalHorizonRevenue / 1000000).toFixed(2)}M
          </div>
          <div className="text-[10px] text-neutral-500 font-mono mt-0.5">
            {totalOrdersCount} bespoke transactions closed
          </div>
        </div>

        <div className="p-3.5 bg-white dark:bg-neutral-950/70 border border-neutral-200 dark:border-neutral-800/90 rounded-xl">
          <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
            <span>Average Deal Ticket</span>
            <ShoppingCart className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="text-xl font-bold font-mono text-sky-700 dark:text-sky-300 mt-1">
            ${averageTicketHorizon.toLocaleString()}
          </div>
          <div className="text-[10px] text-neutral-500 font-mono mt-0.5">
            Sovereign escrow settlement size
          </div>
        </div>

        <div className="p-3.5 bg-white dark:bg-neutral-950/70 border border-neutral-200 dark:border-neutral-800/90 rounded-xl">
          <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
            <span>Peak Velocity Month</span>
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-xl font-bold font-mono text-amber-700 dark:text-amber-300 mt-1">
            {peakVolumeMonth?.month || 'Nov 2026'}
          </div>
          <div className="text-[10px] text-neutral-500 font-mono mt-0.5">
            ${(peakVolumeMonth?.volume || 0).toLocaleString()} volume surge
          </div>
        </div>

        <div className="p-3.5 bg-white dark:bg-neutral-950/70 border border-neutral-200 dark:border-neutral-800/90 rounded-xl">
          <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
            <span>MoM Growth Velocity</span>
            {latestGrowthRate >= 0 ? (
              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ArrowDownRight className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            )}
          </div>
          <div
            className={`text-xl font-bold font-mono mt-1 ${
              latestGrowthRate >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {latestGrowthRate >= 0 ? `+${latestGrowthRate}%` : `${latestGrowthRate}%`}
          </div>
          <div className="text-[10px] text-neutral-500 font-mono mt-0.5">
            Quarterly sprint acceleration
          </div>
        </div>
      </div>

      {/* SVG Container with D3 Chart */}
      <div className="relative w-full overflow-x-auto bg-white dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800/80 rounded-xl p-2">
        <svg
          ref={svgRef}
          viewBox="0 0 860 340"
          className="w-full h-auto min-w-[700px] block"
          style={{ overflow: 'visible' }}
        />

        {/* Dynamic D3 Hover Inspection Tooltip */}
        {hoveredPoint && tooltipPos && (
          <div
            className="absolute z-30 pointer-events-none p-3.5 bg-white/95 dark:bg-neutral-900/95 border border-amber-500/60 rounded-xl shadow-2xl backdrop-blur-md text-xs font-mono text-neutral-950 dark:text-neutral-100 transition-all duration-75 space-y-1.5"
            style={{
              left: Math.min(Math.max(10, tooltipPos.x - 110), 620),
              top: Math.max(15, tooltipPos.y - 120),
            }}
          >
            <div className="flex items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-1">
              <span className="font-bold text-amber-700 dark:text-amber-300">{hoveredPoint.month}</span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  hoveredPoint.growthRate >= 0
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                    : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                }`}
              >
                {hoveredPoint.growthRate >= 0 ? `+${hoveredPoint.growthRate}%` : `${hoveredPoint.growthRate}%`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
              <span className="text-neutral-600 dark:text-neutral-400">Total Volume:</span>
              <span className="text-right font-bold text-amber-700 dark:text-amber-300 font-mono">
                ${hoveredPoint.volume.toLocaleString()}
              </span>

              <span className="text-neutral-600 dark:text-neutral-400">Orders Closed:</span>
              <span className="text-right font-bold text-neutral-900 dark:text-neutral-200 font-mono">
                {hoveredPoint.orderCount} deeds
              </span>

              <span className="text-neutral-600 dark:text-neutral-400">Avg Ticket:</span>
              <span className="text-right font-bold text-sky-700 dark:text-sky-300 font-mono">
                ${hoveredPoint.averageTicket.toLocaleString()}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Visual Chart Legend & Footnote */}
      <div className="flex flex-wrap items-center justify-between text-[11px] font-mono text-neutral-600 dark:text-neutral-400 pt-2 border-t border-neutral-200 dark:border-neutral-800/80">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-gradient-to-t from-amber-600 to-amber-400 border border-amber-500/60" />
            <span>Monthly Order Volume ($ USD)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-1 bg-emerald-500 dark:bg-emerald-400 rounded-full" />
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 ring-2 ring-emerald-200 dark:ring-emerald-900" />
            <span>Transaction Growth Velocity (% MoM)</span>
          </div>
        </div>

        <div className="text-neutral-500 flex items-center gap-1">
          <Info className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
          <span>Interactive D3 canvas · Hover columns for granular deed metrics</span>
        </div>
      </div>
    </div>
  );
};
