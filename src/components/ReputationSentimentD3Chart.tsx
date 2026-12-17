import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { BarChart3, TrendingUp, X } from 'lucide-react';
import { GbpReputationReviewDto } from '../services/googleBusinessProfileApi';

export type SentimentGranularity = 'daily' | 'weekly' | 'monthly';
export type SentimentChartMode = 'area_line' | 'diverging_bars';

export interface SentimentTimeBucket {
  key: string;
  label: string;
  startMs: number;
  endMs: number;
  date: Date;
  positive: number;
  neutral: number;
  negative: number;
  total: number;
  avgRating: number;
  netSentimentPct: number;
}

export interface ReputationSentimentD3ChartProps {
  reviews: GbpReputationReviewDto[];
  selectedBucketKey?: string | null;
  onSelectBucket?: (bucket: SentimentTimeBucket | null) => void;
  isDarkMode?: boolean;
}

function classifyReviewSentiment(review: GbpReputationReviewDto): 'positive' | 'neutral' | 'negative' {
  if (review.starRating >= 4 || review.sentiment === 'Positive') return 'positive';
  if (review.starRating <= 2 || review.sentiment === 'Critical') return 'negative';
  return 'neutral';
}

export function buildSentimentTimeBuckets(
  reviews: GbpReputationReviewDto[],
  granularity: SentimentGranularity
): SentimentTimeBucket[] {
  const now = new Date();
  const buckets: SentimentTimeBucket[] = [];

  if (granularity === 'daily') {
    const days = 14;
    for (let i = days - 1; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 0, 0, 0, 0);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);
      buckets.push({
        key: `day-${start.toISOString().slice(0, 10)}`,
        label: d3.timeFormat('%b %d')(start),
        startMs: start.getTime(),
        endMs: end.getTime(),
        date: start,
        positive: 0,
        neutral: 0,
        negative: 0,
        total: 0,
        avgRating: 0,
        netSentimentPct: 0,
      });
    }
  } else if (granularity === 'weekly') {
    const weeks = 8;
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    for (let i = weeks - 1; i >= 0; i--) {
      const end = new Date(todayStart.getTime() - i * 7 * 24 * 60 * 60 * 1000 + 24 * 60 * 60 * 1000 - 1);
      const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000 + 1);
      buckets.push({
        key: `week-${start.toISOString().slice(0, 10)}`,
        label: d3.timeFormat('%b %d')(start),
        startMs: start.getTime(),
        endMs: end.getTime(),
        date: start,
        positive: 0,
        neutral: 0,
        negative: 0,
        total: 0,
        avgRating: 0,
        netSentimentPct: 0,
      });
    }
  } else {
    const months = 6;
    for (let i = months - 1; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      buckets.push({
        key: `month-${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
        label: d3.timeFormat('%b %Y')(start),
        startMs: start.getTime(),
        endMs: end.getTime(),
        date: start,
        positive: 0,
        neutral: 0,
        negative: 0,
        total: 0,
        avgRating: 0,
        netSentimentPct: 0,
      });
    }
  }

  const ratingSums = new Map<string, number>();

  for (const rev of reviews) {
    const ts = new Date(rev.createdAt).getTime();
    if (!Number.isFinite(ts)) continue;
    const bucket = buckets.find((b) => ts >= b.startMs && ts <= b.endMs);
    if (!bucket) continue;

    const cls = classifyReviewSentiment(rev);
    if (cls === 'positive') bucket.positive += 1;
    else if (cls === 'negative') bucket.negative += 1;
    else bucket.neutral += 1;

    bucket.total += 1;
    ratingSums.set(bucket.key, (ratingSums.get(bucket.key) || 0) + (Number(rev.starRating) || 0));
  }

  for (const b of buckets) {
    if (b.total > 0) {
      b.avgRating = Number(((ratingSums.get(b.key) || 0) / b.total).toFixed(2));
      b.netSentimentPct = Math.round(((b.positive - b.negative) / b.total) * 100);
    }
  }

  return buckets;
}

export const ReputationSentimentD3Chart: React.FC<ReputationSentimentD3ChartProps> = ({
  reviews,
  selectedBucketKey,
  onSelectBucket,
  isDarkMode = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [granularity, setGranularity] = useState<SentimentGranularity>('monthly');
  const [chartMode, setChartMode] = useState<SentimentChartMode>('area_line');
  const [showPositive, setShowPositive] = useState(true);
  const [showNegative, setShowNegative] = useState(true);
  const [showNeutral, setShowNeutral] = useState(false);
  const [containerWidth, setContainerWidth] = useState<number>(760);
  const [hovered, setHovered] = useState<{
    bucket: SentimentTimeBucket;
    x: number;
    y: number;
  } | null>(null);

  const buckets = useMemo(
    () => buildSentimentTimeBuckets(reviews, granularity),
    [reviews, granularity]
  );

  const periodTotals = useMemo(() => {
    const positive = buckets.reduce((acc, b) => acc + b.positive, 0);
    const negative = buckets.reduce((acc, b) => acc + b.negative, 0);
    const neutral = buckets.reduce((acc, b) => acc + b.neutral, 0);
    const total = positive + negative + neutral;
    const positiveShare = total > 0 ? Math.round((positive / total) * 100) : 0;
    const negativeShare = total > 0 ? Math.round((negative / total) * 100) : 0;
    return { positive, negative, neutral, total, positiveShare, negativeShare };
  }, [buckets]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const nextWidth = Math.floor(entries[0]?.contentRect?.width || 760);
      if (nextWidth > 200) setContainerWidth(nextWidth);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || buckets.length === 0) return;

    const width = Math.max(320, containerWidth);
    const height = 290;
    const margin = { top: 20, right: 24, bottom: 38, left: 42 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height);

    const axisTextColor = isDarkMode ? 'rgba(186, 230, 253, 0.78)' : '#475569';
    const gridStrokeColor = isDarkMode ? 'rgba(125, 211, 252, 0.14)' : 'rgba(15, 23, 42, 0.08)';
    const zeroLineColor = isDarkMode ? 'rgba(186, 230, 253, 0.35)' : 'rgba(15, 23, 42, 0.25)';

    const positiveColor = '#14B8A6';
    const negativeColor = '#FF5436';
    const neutralColor = '#F59E0B';

    const defs = svg.append('defs');

    const posGrad = defs
      .append('linearGradient')
      .attr('id', 'gbp-pos-area-grad')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    posGrad.append('stop').attr('offset', '0%').attr('stop-color', positiveColor).attr('stop-opacity', 0.34);
    posGrad.append('stop').attr('offset', '100%').attr('stop-color', positiveColor).attr('stop-opacity', 0.02);

    const negGrad = defs
      .append('linearGradient')
      .attr('id', 'gbp-neg-area-grad')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    negGrad.append('stop').attr('offset', '0%').attr('stop-color', negativeColor).attr('stop-opacity', 0.32);
    negGrad.append('stop').attr('offset', '100%').attr('stop-color', negativeColor).attr('stop-opacity', 0.02);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const xBand = d3
      .scaleBand<string>()
      .domain(buckets.map((b) => b.key))
      .range([0, innerWidth])
      .padding(chartMode === 'diverging_bars' ? 0.34 : 0.12);

    const xCenter = (b: SentimentTimeBucket) => (xBand(b.key) ?? 0) + xBand.bandwidth() / 2;

    if (chartMode === 'area_line') {
      const maxVal = Math.max(
        3,
        d3.max(buckets, (b) =>
          Math.max(
            showPositive ? b.positive : 0,
            showNegative ? b.negative : 0,
            showNeutral ? b.neutral : 0
          )
        ) || 3
      );

      const yScale = d3.scaleLinear().domain([0, maxVal + 1]).nice().range([innerHeight, 0]);

      // Horizontal gridlines
      g.append('g')
        .selectAll('line')
        .data(yScale.ticks(5))
        .join('line')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', (d) => yScale(d))
        .attr('y2', (d) => yScale(d))
        .attr('stroke', gridStrokeColor)
        .attr('stroke-dasharray', '3,3');

      // Y Axis
      g.append('g')
        .call(d3.axisLeft(yScale).ticks(5).tickFormat(d3.format('d')))
        .call((axis) => axis.select('.domain').remove())
        .call((axis) => axis.selectAll('.tick line').remove())
        .call((axis) =>
          axis
            .selectAll('text')
            .attr('fill', axisTextColor)
            .attr('font-size', '11px')
            .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        );

      // Selected bucket vertical highlight
      if (selectedBucketKey) {
        const sel = buckets.find((b) => b.key === selectedBucketKey);
        if (sel) {
          g.append('rect')
            .attr('x', xBand(sel.key) ?? 0)
            .attr('y', 0)
            .attr('width', xBand.bandwidth())
            .attr('height', innerHeight)
            .attr('rx', 6)
            .attr('fill', isDarkMode ? 'rgba(255, 107, 26, 0.14)' : 'rgba(255, 107, 26, 0.1)');
        }
      }

      // Positive area + curve
      if (showPositive) {
        const posArea = d3
          .area<SentimentTimeBucket>()
          .x((d) => xCenter(d))
          .y0(innerHeight)
          .y1((d) => yScale(d.positive))
          .curve(d3.curveMonotoneX);

        const posLine = d3
          .line<SentimentTimeBucket>()
          .x((d) => xCenter(d))
          .y((d) => yScale(d.positive))
          .curve(d3.curveMonotoneX);

        g.append('path').datum(buckets).attr('fill', 'url(#gbp-pos-area-grad)').attr('d', posArea);
        g.append('path')
          .datum(buckets)
          .attr('fill', 'none')
          .attr('stroke', positiveColor)
          .attr('stroke-width', 2.5)
          .attr('d', posLine);

        g.selectAll('.dot-pos')
          .data(buckets)
          .join('circle')
          .attr('cx', (d) => xCenter(d))
          .attr('cy', (d) => yScale(d.positive))
          .attr('r', (d) => (d.key === selectedBucketKey ? 5.5 : 3.5))
          .attr('fill', positiveColor)
          .attr('stroke', isDarkMode ? '#071636' : '#ffffff')
          .attr('stroke-width', 1.8);
      }

      // Negative area + curve
      if (showNegative) {
        const negArea = d3
          .area<SentimentTimeBucket>()
          .x((d) => xCenter(d))
          .y0(innerHeight)
          .y1((d) => yScale(d.negative))
          .curve(d3.curveMonotoneX);

        const negLine = d3
          .line<SentimentTimeBucket>()
          .x((d) => xCenter(d))
          .y((d) => yScale(d.negative))
          .curve(d3.curveMonotoneX);

        g.append('path').datum(buckets).attr('fill', 'url(#gbp-neg-area-grad)').attr('d', negArea);
        g.append('path')
          .datum(buckets)
          .attr('fill', 'none')
          .attr('stroke', negativeColor)
          .attr('stroke-width', 2.5)
          .attr('d', negLine);

        g.selectAll('.dot-neg')
          .data(buckets)
          .join('circle')
          .attr('cx', (d) => xCenter(d))
          .attr('cy', (d) => yScale(d.negative))
          .attr('r', (d) => (d.key === selectedBucketKey ? 5.5 : 3.5))
          .attr('fill', negativeColor)
          .attr('stroke', isDarkMode ? '#071636' : '#ffffff')
          .attr('stroke-width', 1.8);
      }

      // Neutral dashed curve
      if (showNeutral) {
        const neuLine = d3
          .line<SentimentTimeBucket>()
          .x((d) => xCenter(d))
          .y((d) => yScale(d.neutral))
          .curve(d3.curveMonotoneX);

        g.append('path')
          .datum(buckets)
          .attr('fill', 'none')
          .attr('stroke', neutralColor)
          .attr('stroke-width', 1.8)
          .attr('stroke-dasharray', '4,4')
          .attr('d', neuLine);
      }

      // Interactive hover crosshair line
      const hoverLine = g
        .append('line')
        .attr('y1', 0)
        .attr('y2', innerHeight)
        .attr('stroke', isDarkMode ? 'rgba(255, 133, 66, 0.7)' : 'rgba(255, 107, 26, 0.7)')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '3,3')
        .style('opacity', 0);

      // Interactive hit columns for crisp hover & click-to-filter
      g.selectAll('.hit-col')
        .data(buckets)
        .join('rect')
        .attr('x', (d) => xBand(d.key) ?? 0)
        .attr('y', 0)
        .attr('width', xBand.bandwidth())
        .attr('height', innerHeight)
        .attr('fill', 'transparent')
        .style('cursor', 'pointer')
        .on('mouseenter', function (_event, d) {
          const cx = xCenter(d);
          hoverLine.attr('x1', cx).attr('x2', cx).style('opacity', 1);
          setHovered({
            bucket: d,
            x: margin.left + cx,
            y: margin.top + Math.min(yScale(d.positive), yScale(d.negative)),
          });
        })
        .on('mouseleave', () => {
          hoverLine.style('opacity', 0);
          setHovered(null);
        })
        .on('click', (_event, d) => {
          onSelectBucket?.(selectedBucketKey === d.key ? null : d);
        });
    } else {
      // Diverging positive (up) vs negative (down) bars
      const maxPos = Math.max(2, d3.max(buckets, (b) => (showPositive ? b.positive : 0)) || 2);
      const maxNeg = Math.max(2, d3.max(buckets, (b) => (showNegative ? b.negative : 0)) || 2);
      const symmetricMax = Math.max(maxPos, maxNeg) + 1;

      const yScale = d3
        .scaleLinear()
        .domain([-symmetricMax, symmetricMax])
        .nice()
        .range([innerHeight, 0]);

      const zeroY = yScale(0);

      g.append('g')
        .selectAll('line')
        .data(yScale.ticks(6))
        .join('line')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', (d) => yScale(d))
        .attr('y2', (d) => yScale(d))
        .attr('stroke', (d) => (d === 0 ? zeroLineColor : gridStrokeColor))
        .attr('stroke-width', (d) => (d === 0 ? 1.4 : 1))
        .attr('stroke-dasharray', (d) => (d === 0 ? 'none' : '3,3'));

      g.append('g')
        .call(
          d3
            .axisLeft(yScale)
            .ticks(6)
            .tickFormat((v) => {
              const num = Number(v);
              return num === 0 ? '0' : `${num > 0 ? '+' : '-'}${Math.abs(num)}`;
            })
        )
        .call((axis) => axis.select('.domain').remove())
        .call((axis) => axis.selectAll('.tick line').remove())
        .call((axis) =>
          axis
            .selectAll('text')
            .attr('fill', axisTextColor)
            .attr('font-size', '11px')
            .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        );

      const barWidth = Math.min(34, xBand.bandwidth());
      const barOffset = (xBand.bandwidth() - barWidth) / 2;

      if (showPositive) {
        g.selectAll('.bar-pos')
          .data(buckets)
          .join('rect')
          .attr('x', (d) => (xBand(d.key) ?? 0) + barOffset)
          .attr('y', (d) => yScale(d.positive))
          .attr('width', barWidth)
          .attr('height', (d) => Math.max(0, zeroY - yScale(d.positive)))
          .attr('rx', 4)
          .attr('fill', positiveColor)
          .attr('fill-opacity', (d) => (selectedBucketKey && d.key !== selectedBucketKey ? 0.35 : 0.9));
      }

      if (showNegative) {
        g.selectAll('.bar-neg')
          .data(buckets)
          .join('rect')
          .attr('x', (d) => (xBand(d.key) ?? 0) + barOffset)
          .attr('y', zeroY)
          .attr('width', barWidth)
          .attr('height', (d) => Math.max(0, yScale(-d.negative) - zeroY))
          .attr('rx', 4)
          .attr('fill', negativeColor)
          .attr('fill-opacity', (d) => (selectedBucketKey && d.key !== selectedBucketKey ? 0.35 : 0.9));
      }

      g.selectAll('.bar-hit')
        .data(buckets)
        .join('rect')
        .attr('x', (d) => xBand(d.key) ?? 0)
        .attr('y', 0)
        .attr('width', xBand.bandwidth())
        .attr('height', innerHeight)
        .attr('fill', 'transparent')
        .style('cursor', 'pointer')
        .on('mouseenter', (_event, d) => {
          setHovered({
            bucket: d,
            x: margin.left + xCenter(d),
            y: margin.top + Math.max(12, yScale(d.positive) - 8),
          });
        })
        .on('mouseleave', () => setHovered(null))
        .on('click', (_event, d) => {
          onSelectBucket?.(selectedBucketKey === d.key ? null : d);
        });
    }

    // X Axis (shared across both modes)
    const tickStride =
      granularity === 'daily' && width < 680 ? 3 : granularity === 'daily' ? 2 : 1;

    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(
        d3
          .axisBottom(xBand)
          .tickValues(buckets.filter((_b, idx) => idx % tickStride === 0).map((b) => b.key))
          .tickFormat((key) => buckets.find((b) => b.key === key)?.label || key)
      )
      .call((axis) => axis.select('.domain').attr('stroke', gridStrokeColor))
      .call((axis) => axis.selectAll('.tick line').remove())
      .call((axis) =>
        axis
          .selectAll('text')
          .attr('fill', axisTextColor)
          .attr('font-size', '11px')
          .attr('dy', '1.1em')
          .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      );
  }, [
    buckets,
    chartMode,
    containerWidth,
    granularity,
    isDarkMode,
    onSelectBucket,
    selectedBucketKey,
    showNegative,
    showNeutral,
    showPositive,
  ]);

  const activeBucket = useMemo(
    () => buckets.find((b) => b.key === selectedBucketKey) || null,
    [buckets, selectedBucketKey]
  );

  return (
    <section
      data-testid="reputation-sentiment-d3-chart"
      className="rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md p-5 space-y-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-950 dark:text-white tracking-tight">
            Sentiment Trend Analysis (Positive vs. Negative Reviews)
          </h3>
          <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
            D3 time-series distribution of fetched Google Business Profile reviews · Click any period to filter reviews below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Granularity Segmented Control */}
          <div className="inline-flex items-center p-0.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-blue-50/70 dark:bg-[#071636]/80">
            {(
              [
                { id: 'daily', label: '14D Daily' },
                { id: 'weekly', label: '8W Weekly' },
                { id: 'monthly', label: '6M Monthly' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setGranularity(opt.id);
                  onSelectBucket?.(null);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  granularity === opt.id
                    ? 'sz-btn-corenge'
                    : 'text-slate-600 dark:text-sky-100/75 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Chart Mode Switcher */}
          <div className="inline-flex items-center p-0.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-blue-50/70 dark:bg-[#071636]/80">
            <button
              type="button"
              onClick={() => setChartMode('area_line')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'area_line'
                  ? 'bg-white dark:bg-[#143373] text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-sky-100/75'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Trend Lines
            </button>
            <button
              type="button"
              onClick={() => setChartMode('diverging_bars')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'diverging_bars'
                  ? 'bg-white dark:bg-[#143373] text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-sky-100/75'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Diverging Bars
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Series Legend & Window Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-blue-100/80 dark:border-sky-300/15 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => setShowPositive((v) => !v)}
            className={`inline-flex items-center gap-2 font-medium transition-opacity cursor-pointer ${
              showPositive ? 'opacity-100 text-slate-900 dark:text-white' : 'opacity-40 text-slate-500'
            }`}
          >
            <span className="w-3 h-1 rounded-full bg-teal-500" />
            <span>Positive (4–5★)</span>
            <span className="font-mono tabular-nums text-teal-600 dark:text-teal-300 font-semibold">
              {periodTotals.positive} ({periodTotals.positiveShare}%)
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowNegative((v) => !v)}
            className={`inline-flex items-center gap-2 font-medium transition-opacity cursor-pointer ${
              showNegative ? 'opacity-100 text-slate-900 dark:text-white' : 'opacity-40 text-slate-500'
            }`}
          >
            <span className="w-3 h-1 rounded-full bg-[#FF5436]" />
            <span>Negative (1–2★)</span>
            <span className="font-mono tabular-nums text-red-600 dark:text-red-400 font-semibold">
              {periodTotals.negative} ({periodTotals.negativeShare}%)
            </span>
          </button>

          {chartMode === 'area_line' && (
            <button
              type="button"
              onClick={() => setShowNeutral((v) => !v)}
              className={`inline-flex items-center gap-2 font-medium transition-opacity cursor-pointer ${
                showNeutral ? 'opacity-100 text-slate-900 dark:text-white' : 'opacity-45 text-slate-500'
              }`}
            >
              <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-500" />
              <span>Neutral (3★)</span>
              <span className="font-mono tabular-nums text-amber-600 dark:text-amber-300 font-semibold">
                {periodTotals.neutral}
              </span>
            </button>
          )}
        </div>

        {activeBucket && (
          <div className="inline-flex items-center gap-2 text-xs text-[#FF6B1A] dark:text-[#FF8542] font-semibold">
            <span>Filtered to {activeBucket.label}</span>
            <button
              type="button"
              onClick={() => onSelectBucket?.(null)}
              className="inline-flex items-center gap-1 underline hover:opacity-80 cursor-pointer"
            >
              <X className="w-3 h-3" />
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Responsive D3 SVG Canvas */}
      <div ref={containerRef} className="relative w-full min-h-[290px]">
        <svg
          ref={svgRef}
          role="img"
          aria-label="D3 sentiment trend chart comparing positive and negative Google Business Profile reviews over time"
          className="w-full h-[290px] block overflow-visible"
        />

        {/* Floating Tabular Tooltip */}
        {hovered && (
          <div
            className="pointer-events-none absolute z-20 rounded-lg border border-blue-200 dark:border-sky-300/30 bg-white/95 dark:bg-[#071636]/95 px-3 py-2 text-xs shadow-lg backdrop-blur-md"
            style={{
              left: Math.min(Math.max(12, hovered.x - 84), Math.max(12, containerWidth - 205)),
              top: Math.max(6, Math.min(hovered.y - 12, 160)),
              width: 196,
            }}
          >
            <div className="font-mono font-semibold text-slate-950 dark:text-white border-b border-blue-100 dark:border-sky-300/15 pb-1 mb-1.5 flex items-center justify-between">
              <span>{hovered.bucket.label}</span>
              <span className="text-[11px] text-slate-500 dark:text-sky-200/70 tabular-nums">
                {hovered.bucket.total} total
              </span>
            </div>
            <div className="space-y-1 font-mono tabular-nums text-[11px]">
              <div className="flex items-center justify-between text-teal-600 dark:text-teal-300">
                <span>Positive (4–5★)</span>
                <span className="font-bold">{hovered.bucket.positive}</span>
              </div>
              <div className="flex items-center justify-between text-red-600 dark:text-red-400">
                <span>Negative (1–2★)</span>
                <span className="font-bold">{hovered.bucket.negative}</span>
              </div>
              <div className="flex items-center justify-between text-amber-600 dark:text-amber-300">
                <span>Neutral (3★)</span>
                <span className="font-bold">{hovered.bucket.neutral}</span>
              </div>
              {hovered.bucket.total > 0 && (
                <div className="pt-1 mt-1 border-t border-blue-100 dark:border-sky-300/15 flex items-center justify-between text-slate-700 dark:text-sky-100">
                  <span>Avg / Net</span>
                  <span className="font-semibold">
                    {hovered.bucket.avgRating.toFixed(1)}★ · {hovered.bucket.netSentimentPct >= 0 ? '+' : ''}
                    {hovered.bucket.netSentimentPct}%
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
