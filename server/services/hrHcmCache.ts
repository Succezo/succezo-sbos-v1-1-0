import crypto from 'crypto';

export interface HrHcmCacheEntry<T = Record<string, unknown>> {
  tenantId: string;
  payload: T;
  /** Pre-serialized JSON string so repeat cache HITs avoid re-running JSON.stringify */
  serializedJson: string;
  byteLength: number;
  etag: string;
  stateVersion: string;
  computedAt: number;
  lastAccessedAt: number;
  expiresAt: number;
  hardExpiresAt: number;
  accessCount: number;
}

export interface HrHcmCacheStats {
  evictionPolicy: 'lru+ttl';
  size: number;
  maxEntries: number;
  ttlMs: number;
  maxAgeMs: number;
  sweepIntervalMs: number;
  autoSweepActive: boolean;
  totalBytes: number;
  hits: number;
  misses: number;
  invalidations: number;
  evictions: number;
  ttlEvictions: number;
  expiredSweeps: number;
}

/**
 * Bounded, scan-resistant LRU + Time-Based TTL tenant-isolated cache for computed HR/HCM
 * overview snapshots.
 *
 * Freshness & latency strategy:
 * - Hybrid LRU + TTL eviction: entries expire after `ttlMs` (sliding window) and are
 *   strictly bounded by `hardExpiresAt` (`computedAt + maxAgeMs`) so hot entries cannot
 *   become stale indefinitely.
 * - Background non-blocking TTL reaper (`startTtlReaper`) periodically purges expired
 *   tenant entries without blocking Node process exit (`.unref()`).
 * - Pre-serializes JSON once per write so repeat hits bypass Express `JSON.stringify`.
 * - Sweeps TTL-expired entries before evicting live entries under capacity pressure.
 * - Uses scan-resistant second-chance LRU: single-touch cold entries are evicted before
 *   frequently-accessed hot tenant snapshots.
 */
export class HrHcmTenantOverviewCache<T = Record<string, unknown>> {
  private readonly store = new Map<string, HrHcmCacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly maxAgeMs: number;
  private readonly sweepIntervalMs: number;
  private reaperTimer: ReturnType<typeof setInterval> | null = null;
  private totalBytes = 0;
  private hits = 0;
  private misses = 0;
  private invalidations = 0;
  private evictions = 0;
  private ttlEvictions = 0;
  private expiredSweeps = 0;

  constructor(options?: {
    maxEntries?: number;
    ttlMs?: number;
    maxAgeMs?: number;
    sweepIntervalMs?: number;
    autoStartReaper?: boolean;
  }) {
    this.maxEntries = Math.max(8, options?.maxEntries ?? 128);
    this.ttlMs = Math.max(50, options?.ttlMs ?? 30_000);
    this.maxAgeMs = Math.max(this.ttlMs, options?.maxAgeMs ?? this.ttlMs * 4);
    this.sweepIntervalMs = Math.max(1000, options?.sweepIntervalMs ?? 15_000);
    if (options?.autoStartReaper) {
      this.startTtlReaper(this.sweepIntervalMs);
    }
  }

  startTtlReaper(intervalMs = this.sweepIntervalMs): void {
    this.stopTtlReaper();
    const safeInterval = Math.max(1000, intervalMs);
    const timer = setInterval(() => {
      this.purgeExpired(Date.now());
    }, safeInterval);
    if (typeof (timer as { unref?: () => void }).unref === 'function') {
      (timer as { unref: () => void }).unref();
    }
    this.reaperTimer = timer;
  }

  stopTtlReaper(): void {
    if (this.reaperTimer !== null) {
      clearInterval(this.reaperTimer);
      this.reaperTimer = null;
    }
  }

  get(
    tenantId: string,
    expectedStateVersion?: string,
    now = Date.now()
  ): HrHcmCacheEntry<T> | null {
    const key = this.normalizeKey(tenantId);
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }

    if (now >= entry.expiresAt || now >= entry.hardExpiresAt) {
      this.removeKey(key);
      this.ttlEvictions += 1;
      this.expiredSweeps += 1;
      this.misses += 1;
      return null;
    }

    if (expectedStateVersion && entry.stateVersion !== expectedStateVersion) {
      this.removeKey(key);
      this.misses += 1;
      return null;
    }

    // Refresh recency (tail of Map) + bump frequency + extend sliding TTL capped by hardExpiresAt
    entry.lastAccessedAt = now;
    entry.accessCount += 1;
    entry.expiresAt = Math.min(entry.hardExpiresAt, now + this.ttlMs);
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry;
  }

  set(
    tenantId: string,
    payload: T,
    stateVersion: string,
    ttlOverrideMs?: number,
    now = Date.now()
  ): HrHcmCacheEntry<T> {
    const key = this.normalizeKey(tenantId);
    const effectiveTtl =
      typeof ttlOverrideMs === 'number' && Number.isFinite(ttlOverrideMs) && ttlOverrideMs > 0
        ? ttlOverrideMs
        : this.ttlMs;
    const effectiveMaxAge = Math.max(effectiveTtl, Math.min(this.maxAgeMs, effectiveTtl * 4));
    const serializedJson = JSON.stringify(payload);
    const byteLength = Buffer.byteLength(serializedJson, 'utf8');
    const digest = crypto
      .createHash('sha256')
      .update(`${key}|${stateVersion}|${serializedJson}`)
      .digest('hex')
      .slice(0, 16);
    const etag = `W/"hr-hcm-${key}-${digest}"`;

    if (this.store.has(key)) {
      this.removeKey(key);
    } else if (this.store.size >= this.maxEntries) {
      this.purgeExpired(now);
      if (this.store.size >= this.maxEntries) {
        this.evictScanResistantVictim();
      }
    }

    const entry: HrHcmCacheEntry<T> = {
      tenantId: key,
      payload,
      serializedJson,
      byteLength,
      etag,
      stateVersion,
      computedAt: now,
      lastAccessedAt: now,
      expiresAt: now + effectiveTtl,
      hardExpiresAt: now + effectiveMaxAge,
      accessCount: 1,
    };
    this.store.set(key, entry);
    this.totalBytes += byteLength;
    return entry;
  }

  purgeExpired(now = Date.now()): number {
    let removed = 0;
    for (const [k, entry] of this.store.entries()) {
      if (now >= entry.expiresAt || now >= entry.hardExpiresAt) {
        this.store.delete(k);
        this.totalBytes = Math.max(0, this.totalBytes - entry.byteLength);
        removed += 1;
      }
    }
    this.ttlEvictions += removed;
    this.expiredSweeps += removed;
    return removed;
  }

  invalidate(tenantId: string): boolean {
    const key = this.normalizeKey(tenantId);
    const removed = this.removeKey(key);
    if (removed) {
      this.invalidations += 1;
    }
    return removed;
  }

  clear(): void {
    const count = this.store.size;
    this.store.clear();
    this.totalBytes = 0;
    if (count > 0) {
      this.invalidations += count;
    }
  }

  getStats(): HrHcmCacheStats {
    return {
      evictionPolicy: 'lru+ttl',
      size: this.store.size,
      maxEntries: this.maxEntries,
      ttlMs: this.ttlMs,
      maxAgeMs: this.maxAgeMs,
      sweepIntervalMs: this.sweepIntervalMs,
      autoSweepActive: this.reaperTimer !== null,
      totalBytes: this.totalBytes,
      hits: this.hits,
      misses: this.misses,
      invalidations: this.invalidations,
      evictions: this.evictions,
      ttlEvictions: this.ttlEvictions,
      expiredSweeps: this.expiredSweeps,
    };
  }

  /**
   * Scan-resistant second-chance LRU eviction:
   * Inspects from least-recently-used head; if a candidate is hot (`accessCount >= 2`),
   * demotes its accessCount and gives it a second chance at the MRU tail so one-off
   * cold agency scans cannot push active tenants out of cache.
   */
  private evictScanResistantVictim(): void {
    const maxScans = Math.min(this.store.size, 4);
    for (let i = 0; i < maxScans; i++) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) return;
      const candidate = this.store.get(oldestKey);
      if (!candidate) {
        this.store.delete(oldestKey);
        return;
      }
      if (candidate.accessCount >= 2 && i < maxScans - 1) {
        // Second-chance promotion for hot tenant entry
        candidate.accessCount = 1;
        this.store.delete(oldestKey);
        this.store.set(oldestKey, candidate);
        continue;
      }
      this.removeKey(oldestKey);
      this.evictions += 1;
      return;
    }
  }

  private removeKey(key: string): boolean {
    const existing = this.store.get(key);
    if (!existing) return false;
    this.store.delete(key);
    this.totalBytes = Math.max(0, this.totalBytes - existing.byteLength);
    return true;
  }

  private normalizeKey(tenantId: string): string {
    return String(tenantId || 'default-workspace').trim() || 'default-workspace';
  }
}

export const hrHcmOverviewCache = new HrHcmTenantOverviewCache({
  maxEntries: 128,
  ttlMs: 30_000,
  maxAgeMs: 120_000,
  sweepIntervalMs: 15_000,
  autoStartReaper: true,
});
