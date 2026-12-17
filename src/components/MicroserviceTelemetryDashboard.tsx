import React, { useMemo } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import type { ModuleServiceId } from '../modules/moduleRegistry';
import type {
  FlowStreamConnectionState,
  MicroserviceHealthMetrics,
  MicroserviceHealthStatus,
  MicroservicesTelemetrySnapshot,
} from '../utils/crossFunctionalFlowClient';

interface MicroserviceTelemetryDashboardProps {
  telemetry: MicroservicesTelemetrySnapshot | null;
  connectionState: FlowStreamConnectionState;
  probing: boolean;
  revalidating?: boolean;
  onRunProbe: () => void;
  onNavigateModule?: (moduleId: ModuleServiceId) => void;
}

function formatClock(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0.0ms';
  if (ms < 10) return `${ms.toFixed(2)}ms`;
  return `${ms.toFixed(1)}ms`;
}

function formatTtl(ttlMs: number | null): string {
  if (ttlMs === null) return 'Write-through';
  if (ttlMs >= 60_000) return `${Math.round(ttlMs / 60_000)}m TTL`;
  return `${Math.round(ttlMs / 1000)}s TTL`;
}

function getHealthPresentation(status: MicroserviceHealthStatus): {
  label: string;
  textClass: string;
  barClass: string;
  strokeHex: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  if (status === 'unhealthy') {
    return {
      label: 'Unhealthy',
      textClass: 'text-red-700 dark:text-red-400',
      barClass: 'bg-red-600 dark:bg-red-400',
      strokeHex: '#dc2626',
      Icon: XCircle,
    };
  }
  if (status === 'degraded') {
    return {
      label: 'Degraded',
      textClass: 'text-amber-700 dark:text-amber-400',
      barClass: 'bg-amber-600 dark:bg-amber-400',
      strokeHex: '#d97706',
      Icon: AlertTriangle,
    };
  }
  return {
    label: 'Healthy',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    barClass: 'bg-emerald-600 dark:bg-emerald-400',
    strokeHex: '#16a34a',
    Icon: CheckCircle2,
  };
}

const LatencySparkline: React.FC<{
  service: MicroserviceHealthMetrics;
  strokeHex: string;
}> = ({ service, strokeHex }) => {
  const width = 220;
  const height = 42;
  const padX = 4;
  const padY = 5;

  const { linePath, areaPath, lastPoint, maxObserved } = useMemo(() => {
    const samples = service.latencyHistory || [];
    if (samples.length === 0) {
      return { linePath: '', areaPath: '', lastPoint: null as { x: number; y: number } | null, maxObserved: 0 };
    }
    const maxVal = Math.max(
      1,
      ...samples.map((s) => s.latencyMs),
      Math.min(service.latency.sloTargetMs * 0.25, 25)
    );
    const xScale = d3
      .scaleLinear()
      .domain([0, Math.max(1, samples.length - 1)])
      .range([padX, width - padX]);
    const yScale = d3
      .scaleLinear()
      .domain([0, maxVal * 1.15])
      .range([height - padY, padY]);

    const lineGen = d3
      .line<{ latencyMs: number }>()
      .x((_d, i) => (samples.length === 1 ? width / 2 : xScale(i)))
      .y((d) => yScale(d.latencyMs))
      .curve(d3.curveMonotoneX);

    const areaGen = d3
      .area<{ latencyMs: number }>()
      .x((_d, i) => (samples.length === 1 ? width / 2 : xScale(i)))
      .y0(height - padY)
      .y1((d) => yScale(d.latencyMs))
      .curve(d3.curveMonotoneX);

    const lastIdx = samples.length - 1;
    return {
      linePath: lineGen(samples) || '',
      areaPath: areaGen(samples) || '',
      lastPoint: {
        x: samples.length === 1 ? width / 2 : xScale(lastIdx),
        y: yScale(samples[lastIdx].latencyMs),
      },
      maxObserved: Math.max(...samples.map((s) => s.latencyMs)),
    };
  }, [service.latencyHistory, service.latency.sloTargetMs]);

  if ((service.latencyHistory || []).length === 0) {
    return (
      <div className="h-[42px] flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400 border-t border-b border-dashed border-neutral-200 dark:border-neutral-800 px-1">
        <span>Awaiting telemetry samples</span>
        <span>Run Live Probe</span>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[42px] block overflow-visible"
        role="img"
        aria-label={`${service.displayName} response latency history`}
      >
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          className="stroke-neutral-200 dark:stroke-neutral-800"
          strokeWidth={1}
        />
        {areaPath && <path d={areaPath} fill={strokeHex} fillOpacity={0.1} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={strokeHex}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {lastPoint && (
          <circle
            cx={lastPoint.x}
            cy={lastPoint.y}
            r={3}
            fill={strokeHex}
            className="stroke-white dark:stroke-neutral-950"
            strokeWidth={1.25}
          />
        )}
      </svg>
      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
        <span>{service.latencyHistory.length} recent sample{service.latencyHistory.length === 1 ? '' : 's'}</span>
        <span>Peak {formatMs(maxObserved)} · SLO ≤ {service.latency.sloTargetMs}ms</span>
      </div>
    </div>
  );
};

export const MicroserviceTelemetryDashboard: React.FC<MicroserviceTelemetryDashboardProps> = ({
  telemetry,
  connectionState,
  probing,
  revalidating = false,
  onRunProbe,
  onNavigateModule,
}) => {
  const services = telemetry?.services || [];
  const overall = getHealthPresentation(telemetry?.overallStatus || 'healthy');
  const OverallIcon = overall.Icon;
  const shimmerClass = probing || revalidating ? 'workspace-shimmer-surface' : '';

  return (
    <section
      data-testid="microservice-telemetry-dashboard"
      className={`rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden ${shimmerClass}`}
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-neutral-500 shrink-0" />
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Core Microservice Health, Latency &amp; Cache Telemetry
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
            <span className={`inline-flex items-center gap-1 font-medium ${overall.textClass}`}>
              <OverallIcon className="w-3.5 h-3.5 shrink-0" />
              Overall: {overall.label}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  connectionState === 'connected'
                    ? 'bg-emerald-600 dark:bg-emerald-400'
                    : connectionState === 'reconnecting'
                    ? 'bg-amber-500'
                    : 'bg-neutral-400'
                }`}
              />
              {connectionState === 'connected'
                ? 'SSE Streaming'
                : connectionState === 'connecting'
                ? 'Connecting SSE'
                : connectionState === 'reconnecting'
                ? 'Reconnecting SSE'
                : 'Telemetry Ready'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px] tabular-nums">
              Updated {formatClock(telemetry?.generatedAt)}
            </span>
          </div>
        </div>

        <button
          type="button"
          data-testid="telemetry-probe-btn"
          onClick={onRunProbe}
          disabled={probing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
          {probing ? 'Probing Services…' : 'Run Live Probe'}
        </button>
      </div>

      {/* 3-Column Equal-Height Telemetry Grid: CRM, Payroll, HR/HCM */}
      {services.length === 0 ? (
        <div className="p-6 text-center space-y-2 text-xs text-neutral-500 dark:text-neutral-400">
          <p>No microservice telemetry captured yet for CRM, Payroll, and HR/HCM.</p>
          <button
            type="button"
            onClick={onRunProbe}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium cursor-pointer"
          >
            Run Initial Health Probe
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 dark:divide-neutral-800">
          {services.map((svc) => {
            const health = getHealthPresentation(svc.healthStatus);
            const HealthIcon = health.Icon;
            const cacheTotal = svc.cache.hits + svc.cache.misses;
            const clampedHitRatio = Math.max(0, Math.min(100, svc.cache.hitRatioPercent));
            const cacheToneClass =
              cacheTotal === 0
                ? 'bg-neutral-400 dark:bg-neutral-600'
                : clampedHitRatio >= 75
                ? 'bg-emerald-600 dark:bg-emerald-400'
                : clampedHitRatio >= 40
                ? 'bg-amber-600 dark:bg-amber-400'
                : 'bg-red-600 dark:bg-red-400';

            return (
              <div
                key={svc.serviceId}
                data-testid={`telemetry-card-${svc.serviceId}`}
                className="p-4 flex flex-col justify-between space-y-4"
              >
                {/* Service Title & Unboxed Health State */}
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                        {svc.displayName}
                      </h3>
                      <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                        {svc.registryModuleId} · v{svc.moduleVersion} · {svc.lifecycleState}
                      </div>
                    </div>
                    <div
                      data-testid={`telemetry-status-${svc.serviceId}`}
                      className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 whitespace-nowrap ${health.textClass}`}
                    >
                      <HealthIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{health.label}</span>
                    </div>
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 truncate">
                    {svc.healthReason}
                  </p>
                </div>

                {/* Response Latencies (Last / p50 / p95 / p99) + D3 Sparkline */}
                <div className="space-y-2.5 pt-3 border-t border-neutral-100 dark:border-neutral-900">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      Response Latency
                    </span>
                    <span
                      data-testid={`telemetry-latency-p95-${svc.serviceId}`}
                      className="text-sm font-mono font-semibold tabular-nums text-neutral-950 dark:text-white"
                    >
                      p95 {formatMs(svc.latency.p95Ms)}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
                    <div>
                      <div className="text-neutral-500 dark:text-neutral-400">Last</div>
                      <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {formatMs(svc.latency.lastMs)}
                      </div>
                    </div>
                    <div>
                      <div className="text-neutral-500 dark:text-neutral-400">Avg</div>
                      <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {formatMs(svc.latency.avgMs)}
                      </div>
                    </div>
                    <div>
                      <div className="text-neutral-500 dark:text-neutral-400">p50</div>
                      <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {formatMs(svc.latency.p50Ms)}
                      </div>
                    </div>
                    <div>
                      <div className="text-neutral-500 dark:text-neutral-400">p99</div>
                      <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {formatMs(svc.latency.p99Ms)}
                      </div>
                    </div>
                  </div>

                  <LatencySparkline service={svc} strokeHex={health.strokeHex} />
                </div>

                {/* Cache Hit Ratio & Eviction Telemetry */}
                <div className="space-y-2 pt-3 border-t border-neutral-100 dark:border-neutral-900">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 truncate">
                      <Database className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      {svc.cache.layerName}
                    </span>
                    <span
                      data-testid={`telemetry-cache-hit-ratio-${svc.serviceId}`}
                      className="text-sm font-mono font-semibold tabular-nums text-neutral-950 dark:text-white shrink-0"
                    >
                      {cacheTotal > 0 ? `${clampedHitRatio.toFixed(1)}%` : '—'}
                    </span>
                  </div>

                  <div
                    className="h-1.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden"
                    role="progressbar"
                    aria-valuenow={Math.round(clampedHitRatio)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${svc.displayName} cache hit ratio`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${cacheToneClass}`}
                      style={{ width: `${cacheTotal > 0 ? Math.max(4, clampedHitRatio) : 0}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                    <span>
                      {svc.cache.hits} hits / {svc.cache.misses} misses
                    </span>
                    <span>
                      {svc.cache.policy} · {formatTtl(svc.cache.ttlMs)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                    <span>{svc.cache.extraMetricLabel}</span>
                    <span className="text-neutral-800 dark:text-neutral-200">
                      {svc.cache.extraMetricValue}
                    </span>
                  </div>
                </div>

                {/* Quiet Footer Metadata & Module Navigation */}
                <div className="pt-3 border-t border-neutral-100 dark:border-neutral-900 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                  <span className="truncate">
                    {svc.traffic.totalRequests} req · {svc.traffic.errorRatePercent}% err ·{' '}
                    {formatClock(svc.traffic.lastRequestAt)}
                  </span>
                  {onNavigateModule && (
                    <button
                      type="button"
                      onClick={() => onNavigateModule(svc.serviceId)}
                      className="inline-flex items-center gap-1 text-neutral-900 dark:text-neutral-100 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
