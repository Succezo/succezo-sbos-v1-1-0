import { performance } from 'perf_hooks';
import { centralModuleRegistry } from '../platform/registry/bootstrapRegistry';
import { persistence } from '../persistence';
import { crmProfileIndex } from './crmProfileIndex';
import { HrHcmTenantOverviewCache, hrHcmOverviewCache } from './hrHcmCache';
import { resolveEffectiveEntitlementsForTenant } from './moduleEntitlementService';
import { probeHrHcmOverviewCache } from './hrHcmMicroservice';

export type TrackedMicroserviceId = 'crm' | 'payroll' | 'hr-hcm';
export type MicroserviceHealthStatus = 'healthy' | 'degraded' | 'unhealthy';

export interface MicroserviceLatencySample {
  timestamp: string;
  latencyMs: number;
  statusCode: number;
  path: string;
  method: string;
  cacheHit?: boolean;
}

export interface MicroserviceCacheTelemetry {
  layerName: string;
  policy: string;
  hits: number;
  misses: number;
  hitRatioPercent: number;
  size: number;
  maxEntries: number;
  ttlMs: number | null;
  ttlEvictions: number;
  invalidations: number;
  extraMetricLabel: string;
  extraMetricValue: string;
}

export interface MicroserviceHealthMetrics {
  serviceId: TrackedMicroserviceId;
  displayName: string;
  registryModuleId: string;
  moduleVersion: string;
  lifecycleState: string;
  entitled: boolean;
  healthStatus: MicroserviceHealthStatus;
  healthReason: string;
  latency: {
    lastMs: number;
    avgMs: number;
    p50Ms: number;
    p95Ms: number;
    p99Ms: number;
    sampleCount: number;
    sloTargetMs: number;
  };
  cache: MicroserviceCacheTelemetry;
  traffic: {
    totalRequests: number;
    errorCount: number;
    errorRatePercent: number;
    lastRequestAt: string | null;
  };
  latencyHistory: MicroserviceLatencySample[];
}

export interface MicroservicesTelemetrySnapshot {
  tenantId: string;
  generatedAt: string;
  overallStatus: MicroserviceHealthStatus;
  services: MicroserviceHealthMetrics[];
}

interface ServiceMetricBucket {
  totalRequests: number;
  errorCount: number;
  lastRequestAt: string | null;
  samples: MicroserviceLatencySample[];
}

const MAX_LATENCY_SAMPLES = 120;
const SPARKLINE_SAMPLE_LIMIT = 24;
const DEFAULT_SLO_TARGET_MS = 250;

/**
 * Bounded LRU + Time-Based TTL cache for Payroll roster & payruns read paths
 * (`GET /api/hrms/employees` and Payroll health probes), with write-through invalidation.
 */
export const payrollRosterCache = new HrHcmTenantOverviewCache<Record<string, unknown>>({
  maxEntries: 128,
  ttlMs: 30_000,
  maxAgeMs: 120_000,
  sweepIntervalMs: 15_000,
  autoStartReaper: true,
});

const SERVICE_REGISTRY_MAP: Record<
  TrackedMicroserviceId,
  { displayName: string; registryModuleId: string; sloTargetMs: number }
> = {
  crm: {
    displayName: 'CRM Microservice',
    registryModuleId: 'crm-engagement',
    sloTargetMs: 200,
  },
  payroll: {
    displayName: 'Payroll Engine',
    registryModuleId: 'hrms-payroll',
    sloTargetMs: 250,
  },
  'hr-hcm': {
    displayName: 'HR / HCM Microservice',
    registryModuleId: 'hrms-payroll',
    sloTargetMs: 250,
  },
};

function createEmptyBucket(): ServiceMetricBucket {
  return {
    totalRequests: 0,
    errorCount: 0,
    lastRequestAt: null,
    samples: [],
  };
}

const serviceBuckets = new Map<TrackedMicroserviceId, ServiceMetricBucket>([
  ['crm', createEmptyBucket()],
  ['payroll', createEmptyBucket()],
  ['hr-hcm', createEmptyBucket()],
]);

type TelemetryObserver = (snapshot: MicroservicesTelemetrySnapshot) => void;
const telemetryObservers = new Map<string, Set<TelemetryObserver>>();

function normalizeTenantId(raw?: string): string {
  const trimmed = String(raw || '').trim();
  return trimmed || 'default-workspace';
}

function roundMs(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Number(value.toFixed(2));
}

function computePercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return roundMs(sorted[idx]);
}

function computeHitRatioPercent(hits: number, misses: number): number {
  const total = hits + misses;
  if (total <= 0) return 0;
  return Number(((hits / total) * 100).toFixed(1));
}

/**
 * Records a real measured microservice request latency sample and HTTP outcome.
 */
export function recordMicroserviceRequest(input: {
  serviceId: TrackedMicroserviceId;
  tenantId?: string;
  path: string;
  method?: string;
  statusCode: number;
  latencyMs: number;
  cacheHit?: boolean;
}): void {
  const bucket = serviceBuckets.get(input.serviceId) || createEmptyBucket();
  if (!serviceBuckets.has(input.serviceId)) {
    serviceBuckets.set(input.serviceId, bucket);
  }

  const now = new Date().toISOString();
  const safeLatency = roundMs(Math.max(0.05, Number(input.latencyMs) || 0));
  bucket.totalRequests += 1;
  if (input.statusCode >= 500) {
    bucket.errorCount += 1;
  }
  bucket.lastRequestAt = now;
  bucket.samples.push({
    timestamp: now,
    latencyMs: safeLatency,
    statusCode: input.statusCode,
    path: String(input.path || '/').slice(0, 120),
    method: String(input.method || 'GET').toUpperCase(),
    cacheHit: input.cacheHit,
  });
  if (bucket.samples.length > MAX_LATENCY_SAMPLES) {
    bucket.samples.splice(0, bucket.samples.length - MAX_LATENCY_SAMPLES);
  }
}

export function resetMicroserviceTelemetryForTesting(): void {
  serviceBuckets.set('crm', createEmptyBucket());
  serviceBuckets.set('payroll', createEmptyBucket());
  serviceBuckets.set('hr-hcm', createEmptyBucket());
}

export function invalidatePayrollServerCache(tenantId?: string): void {
  if (tenantId) {
    payrollRosterCache.invalidate(tenantId);
  } else {
    payrollRosterCache.clear();
  }
}

function readPayrollRosterStateVersion(tenantId: string): string {
  const employees = persistence.listByTenant('employees', tenantId);
  const payruns = persistence.listByTenant('payruns', tenantId);
  const payrollGls = persistence.listByTenant('payrollGlPostings', tenantId);
  const latestEmp = employees.reduce(
    (max, item) => (String(item.updatedAt || '') > max ? String(item.updatedAt || '') : max),
    ''
  );
  const latestPayrun = payruns.reduce(
    (max, item) => (String(item.updatedAt || item.calculatedAt || '') > max ? String(item.updatedAt || item.calculatedAt || '') : max),
    ''
  );
  return `${employees.length}:${payruns.length}:${payrollGls.length}:${latestEmp}:${latestPayrun}`;
}

export function getCachedPayrollRoster(tenantIdRaw: string): {
  cacheStatus: 'HIT' | 'MISS';
  etag: string;
  serializedJson: string;
  payload: Record<string, unknown>;
} {
  const tenantId = normalizeTenantId(tenantIdRaw);
  const stateVersion = readPayrollRosterStateVersion(tenantId);
  const existing = payrollRosterCache.get(tenantId, stateVersion);
  if (existing) {
    return {
      cacheStatus: 'HIT',
      etag: existing.etag,
      serializedJson: existing.serializedJson,
      payload: existing.payload,
    };
  }

  const payload: Record<string, unknown> = {
    success: true,
    tenantId,
    employees: persistence.listByTenant('employees', tenantId),
    payruns: persistence.listByTenant('payruns', tenantId),
  };
  const created = payrollRosterCache.set(tenantId, payload, stateVersion);
  return {
    cacheStatus: 'MISS',
    etag: created.etag,
    serializedJson: created.serializedJson,
    payload: created.payload,
  };
}

function buildServiceTelemetryCard(
  serviceId: TrackedMicroserviceId,
  tenantId: string
): MicroserviceHealthMetrics {
  const meta = SERVICE_REGISTRY_MAP[serviceId];
  const bucket = serviceBuckets.get(serviceId) || createEmptyBucket();
  const registryRecord = centralModuleRegistry.get(meta.registryModuleId);
  const lifecycleState = registryRecord?.state || 'active';
  const moduleVersion = registryRecord?.version || '2.0.0';

  const effective = resolveEffectiveEntitlementsForTenant(tenantId);
  const entitled = effective.modules[serviceId]?.effectiveEnabled ?? true;

  const latencies = bucket.samples.map((s) => s.latencyMs);
  const sorted = [...latencies].sort((a, b) => a - b);
  const avgMs =
    latencies.length > 0
      ? roundMs(latencies.reduce((sum, n) => sum + n, 0) / latencies.length)
      : 0;
  const p50Ms = computePercentile(sorted, 50);
  const p95Ms = computePercentile(sorted, 95);
  const p99Ms = computePercentile(sorted, 99);
  const lastMs = latencies.length > 0 ? roundMs(latencies[latencies.length - 1]) : 0;

  const errorRatePercent =
    bucket.totalRequests > 0
      ? Number(((bucket.errorCount / bucket.totalRequests) * 100).toFixed(2))
      : 0;

  let cache: MicroserviceCacheTelemetry;
  if (serviceId === 'crm') {
    const crmTel = crmProfileIndex.getTelemetry(tenantId);
    const hits = crmTel.performance.indexHits;
    const totalLookups = crmTel.performance.totalLookups;
    const misses = Math.max(0, totalLookups - hits);
    cache = {
      layerName: 'Profile Secondary Index',
      policy: 'write-through+inverted',
      hits,
      misses,
      hitRatioPercent:
        totalLookups > 0 ? Number(crmTel.performance.hitRatePercent.toFixed(1)) : 0,
      size: crmTel.counts.accounts + crmTel.counts.customers + crmTel.counts.leads,
      maxEntries: Math.max(256, crmTel.counts.invertedTokens + crmTel.counts.accounts + 64),
      ttlMs: null,
      ttlEvictions: 0,
      invalidations: crmTel.performance.rebuildCount,
      extraMetricLabel: 'Scan Rows Avoided',
      extraMetricValue: `${crmTel.performance.scanRowsAvoided.toLocaleString('en-IN')}`,
    };
  } else if (serviceId === 'payroll') {
    const stats = payrollRosterCache.getStats();
    const payrunCount = persistence.listByTenant('payruns', tenantId).length;
    const payrollGlCount = persistence.listByTenant('payrollGlPostings', tenantId).length;
    cache = {
      layerName: 'Roster & Payrun Cache',
      policy: stats.evictionPolicy,
      hits: stats.hits,
      misses: stats.misses,
      hitRatioPercent: computeHitRatioPercent(stats.hits, stats.misses),
      size: stats.size,
      maxEntries: stats.maxEntries,
      ttlMs: stats.ttlMs,
      ttlEvictions: stats.ttlEvictions,
      invalidations: stats.invalidations,
      extraMetricLabel: 'Payruns / GL',
      extraMetricValue: `${payrunCount} / ${payrollGlCount}`,
    };
  } else {
    const stats = hrHcmOverviewCache.getStats();
    cache = {
      layerName: 'Tenant Overview Cache',
      policy: stats.evictionPolicy,
      hits: stats.hits,
      misses: stats.misses,
      hitRatioPercent: computeHitRatioPercent(stats.hits, stats.misses),
      size: stats.size,
      maxEntries: stats.maxEntries,
      ttlMs: stats.ttlMs,
      ttlEvictions: stats.ttlEvictions,
      invalidations: stats.invalidations,
      extraMetricLabel: 'TTL Evictions',
      extraMetricValue: `${stats.ttlEvictions} · ${(stats.totalBytes / 1024).toFixed(1)} KB`,
    };
  }

  let healthStatus: MicroserviceHealthStatus = 'healthy';
  let healthReason = 'Nominal · Service & cache layer responsive';

  if (lifecycleState !== 'active') {
    healthStatus = 'unhealthy';
    healthReason = `Module '${meta.registryModuleId}' is ${lifecycleState}`;
  } else if (!entitled) {
    healthStatus = 'degraded';
    healthReason = 'Entitlement gated for active tenant';
  } else if (errorRatePercent >= 15 || p95Ms >= meta.sloTargetMs * 3) {
    healthStatus = 'unhealthy';
    healthReason =
      errorRatePercent >= 15
        ? `Elevated 5xx error rate (${errorRatePercent}%)`
        : `p95 latency (${p95Ms}ms) breached critical threshold`;
  } else if (errorRatePercent >= 5 || p95Ms >= meta.sloTargetMs) {
    healthStatus = 'degraded';
    healthReason =
      errorRatePercent >= 5
        ? `Error rate warning (${errorRatePercent}%)`
        : `p95 latency (${p95Ms}ms) exceeded ${meta.sloTargetMs}ms SLO`;
  } else if (bucket.totalRequests === 0) {
    healthReason = 'Active · Ready for telemetry probe';
  }

  return {
    serviceId,
    displayName: meta.displayName,
    registryModuleId: meta.registryModuleId,
    moduleVersion,
    lifecycleState,
    entitled,
    healthStatus,
    healthReason,
    latency: {
      lastMs,
      avgMs,
      p50Ms,
      p95Ms,
      p99Ms,
      sampleCount: bucket.samples.length,
      sloTargetMs: meta.sloTargetMs || DEFAULT_SLO_TARGET_MS,
    },
    cache,
    traffic: {
      totalRequests: bucket.totalRequests,
      errorCount: bucket.errorCount,
      errorRatePercent,
      lastRequestAt: bucket.lastRequestAt,
    },
    latencyHistory: bucket.samples.slice(-SPARKLINE_SAMPLE_LIMIT),
  };
}

/**
 * Returns a complete real-time telemetry snapshot for CRM, Payroll, and HR/HCM.
 */
export function getMicroservicesTelemetrySnapshot(
  tenantIdRaw: string
): MicroservicesTelemetrySnapshot {
  const tenantId = normalizeTenantId(tenantIdRaw);
  const services: MicroserviceHealthMetrics[] = [
    buildServiceTelemetryCard('crm', tenantId),
    buildServiceTelemetryCard('payroll', tenantId),
    buildServiceTelemetryCard('hr-hcm', tenantId),
  ];

  const overallStatus: MicroserviceHealthStatus = services.some(
    (s) => s.healthStatus === 'unhealthy'
  )
    ? 'unhealthy'
    : services.some((s) => s.healthStatus === 'degraded')
    ? 'degraded'
    : 'healthy';

  return {
    tenantId,
    generatedAt: new Date().toISOString(),
    overallStatus,
    services,
  };
}

/**
 * Executes real, non-mutating latency & cache health probes against CRM, Payroll,
 * and HR/HCM microservices, records measured latencies, and notifies SSE observers.
 */
export function runMicroserviceHealthProbe(
  tenantIdRaw: string
): MicroservicesTelemetrySnapshot {
  const tenantId = normalizeTenantId(tenantIdRaw);

  // 1. CRM Profile Index Probe
  const crmStart = performance.now();
  const crmResult = crmProfileIndex.queryProfiles(tenantId, { limit: 10 });
  const crmLatency = performance.now() - crmStart;
  recordMicroserviceRequest({
    serviceId: 'crm',
    tenantId,
    path: '/api/services/crm/profiles/lookup [probe]',
    method: 'GET',
    statusCode: 200,
    latencyMs: crmLatency,
    cacheHit: crmResult.indexStrategy.length > 0,
  });

  // 2. Payroll Roster & Payrun Cache Probe
  const payrollStart = performance.now();
  const payrollProbe = getCachedPayrollRoster(tenantId);
  const payrollLatency = performance.now() - payrollStart;
  recordMicroserviceRequest({
    serviceId: 'payroll',
    tenantId,
    path: '/api/hrms/employees [probe]',
    method: 'GET',
    statusCode: 200,
    latencyMs: payrollLatency,
    cacheHit: payrollProbe.cacheStatus === 'HIT',
  });

  // 3. HR/HCM Overview LRU+TTL Cache Probe
  const hrStart = performance.now();
  const hrProbe = probeHrHcmOverviewCache(tenantId);
  const hrLatency = performance.now() - hrStart;
  recordMicroserviceRequest({
    serviceId: 'hr-hcm',
    tenantId,
    path: '/api/services/hr-hcm/overview [probe]',
    method: 'GET',
    statusCode: 200,
    latencyMs: hrLatency,
    cacheHit: hrProbe.cacheStatus === 'HIT',
  });

  const snapshot = getMicroservicesTelemetrySnapshot(tenantId);
  broadcastTelemetrySnapshot(tenantId, snapshot);
  return snapshot;
}

export function observeMicroserviceTelemetry(
  tenantIdRaw: string,
  observer: TelemetryObserver
): () => void {
  const tenantId = normalizeTenantId(tenantIdRaw);
  let set = telemetryObservers.get(tenantId);
  if (!set) {
    set = new Set();
    telemetryObservers.set(tenantId, set);
  }
  set.add(observer);
  return () => {
    const existing = telemetryObservers.get(tenantId);
    if (!existing) return;
    existing.delete(observer);
    if (existing.size === 0) {
      telemetryObservers.delete(tenantId);
    }
  };
}

export function broadcastTelemetrySnapshot(
  tenantIdRaw: string,
  precomputed?: MicroservicesTelemetrySnapshot
): void {
  const tenantId = normalizeTenantId(tenantIdRaw);
  const observers = telemetryObservers.get(tenantId);
  if (!observers || observers.size === 0) return;
  const snapshot = precomputed || getMicroservicesTelemetrySnapshot(tenantId);
  for (const observer of observers) {
    try {
      observer(snapshot);
    } catch {
      // Never let a single disconnected observer disrupt broadcast
    }
  }
}
