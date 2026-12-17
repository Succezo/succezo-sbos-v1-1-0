import { authorizedFetch, registerTenantCacheCleaner } from '../../utils/apiClient';

export interface HrHcmClientCacheEntry<T = any> {
  tenantId: string;
  data: T;
  etag?: string;
  fetchedAt: number;
  lastAccessedAt: number;
  expiresAt: number;
  byteSize?: number;
}

export interface HrHcmFetchResult<T = any> {
  data: T;
  source: 'memory_lru' | 'session' | 'indexeddb' | 'network' | 'revalidated_304';
  etag?: string;
  fetchedAt: number;
}

export interface ClientLruCacheStats {
  evictionPolicy: 'lru+ttl';
  size: number;
  maxEntries: number;
  ttlMs: number;
  currentBytes: number;
  maxBytes: number;
  hits: number;
  misses: number;
  evictions: number;
  ttlEvictions: number;
}

interface InternalLruNode<T> {
  value: T;
  bytes: number;
  accessCount: number;
  createdAt: number;
  expiresAt: number;
}

/**
 * Scan-resistant, byte-weighted O(1) Least-Recently-Used (LRU) + Time-Based TTL in-memory cache.
 *
 * Refinements over plain LRU:
 * - Hybrid LRU + TTL eviction: every node tracks `expiresAt` and expires automatically
 *   on read, on write-time sweep before LRU eviction, and via optional periodic TTL reaping.
 * - Enforces both entry count (`maxEntries`) and estimated heap byte budget (`maxBytes`).
 * - Gives multi-hit hot tenants a second chance before eviction so single-touch agency
 *   scans do not displace actively-worked tenants.
 */
export class BoundedLruCache<T> {
  private readonly store = new Map<string, InternalLruNode<T>>();
  private readonly maxEntries: number;
  private readonly maxBytes: number;
  private readonly ttlMs: number;
  private readonly sizeOf: (value: T) => number;
  private reaperTimer: ReturnType<typeof setInterval> | null = null;
  private currentBytes = 0;
  private hits = 0;
  private misses = 0;
  private evictions = 0;
  private ttlEvictions = 0;

  constructor(
    maxEntries = 24,
    options?: {
      maxBytes?: number;
      ttlMs?: number;
      sizeOf?: (value: T) => number;
    }
  ) {
    this.maxEntries = Math.max(2, maxEntries);
    this.maxBytes = Math.max(64 * 1024, options?.maxBytes ?? 8 * 1024 * 1024);
    this.ttlMs = Math.max(50, options?.ttlMs ?? 5 * 60_000);
    this.sizeOf = options?.sizeOf ?? (() => 1024);
  }

  get(key: string, now = Date.now()): T | undefined {
    const node = this.store.get(key);
    if (node === undefined) {
      this.misses += 1;
      return undefined;
    }
    if (now >= node.expiresAt) {
      this.store.delete(key);
      this.currentBytes = Math.max(0, this.currentBytes - node.bytes);
      this.ttlEvictions += 1;
      this.misses += 1;
      return undefined;
    }
    node.accessCount += 1;
    // Promote accessed key to most-recently-used tail
    this.store.delete(key);
    this.store.set(key, node);
    this.hits += 1;
    return node.value;
  }

  peek(key: string, now = Date.now()): T | undefined {
    const node = this.store.get(key);
    if (!node) return undefined;
    if (now >= node.expiresAt) {
      this.store.delete(key);
      this.currentBytes = Math.max(0, this.currentBytes - node.bytes);
      this.ttlEvictions += 1;
      return undefined;
    }
    return node.value;
  }

  set(key: string, value: T, ttlOverrideMs?: number, now = Date.now()): void {
    const bytes = Math.max(64, this.sizeOf(value));
    const effectiveTtl =
      typeof ttlOverrideMs === 'number' && Number.isFinite(ttlOverrideMs) && ttlOverrideMs > 0
        ? ttlOverrideMs
        : this.ttlMs;
    const existing = this.store.get(key);
    if (existing) {
      this.currentBytes = Math.max(0, this.currentBytes - existing.bytes);
      this.store.delete(key);
    }

    // Evict TTL-expired entries first before displacing live LRU tenants
    if (this.store.size >= this.maxEntries || this.currentBytes + bytes > this.maxBytes) {
      this.purgeExpired(now);
    }

    while (
      this.store.size > 0 &&
      (this.store.size >= this.maxEntries || this.currentBytes + bytes > this.maxBytes)
    ) {
      this.evictScanResistantVictim();
    }

    this.store.set(key, {
      value,
      bytes,
      accessCount: 1,
      createdAt: now,
      expiresAt: now + effectiveTtl,
    });
    this.currentBytes += bytes;
  }

  purgeExpired(now = Date.now()): number {
    let removed = 0;
    for (const [key, node] of this.store.entries()) {
      if (now >= node.expiresAt) {
        this.store.delete(key);
        this.currentBytes = Math.max(0, this.currentBytes - node.bytes);
        removed += 1;
      }
    }
    this.ttlEvictions += removed;
    return removed;
  }

  startTtlReaper(intervalMs = 30_000): void {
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

  purgeWhere(predicate: (value: T, key: string) => boolean): number {
    let removed = 0;
    for (const [key, node] of this.store.entries()) {
      if (predicate(node.value, key)) {
        this.store.delete(key);
        this.currentBytes = Math.max(0, this.currentBytes - node.bytes);
        removed += 1;
      }
    }
    return removed;
  }

  delete(key: string): boolean {
    const existing = this.store.get(key);
    if (!existing) return false;
    this.currentBytes = Math.max(0, this.currentBytes - existing.bytes);
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
    this.currentBytes = 0;
  }

  getStats(): ClientLruCacheStats {
    return {
      evictionPolicy: 'lru+ttl',
      size: this.store.size,
      maxEntries: this.maxEntries,
      ttlMs: this.ttlMs,
      currentBytes: this.currentBytes,
      maxBytes: this.maxBytes,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
      ttlEvictions: this.ttlEvictions,
    };
  }

  private evictScanResistantVictim(): void {
    const maxScans = Math.min(this.store.size, 3);
    for (let i = 0; i < maxScans; i++) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) return;
      const candidate = this.store.get(oldestKey);
      if (!candidate) {
        this.store.delete(oldestKey);
        return;
      }
      if (candidate.accessCount >= 2 && i < maxScans - 1) {
        candidate.accessCount = 1;
        this.store.delete(oldestKey);
        this.store.set(oldestKey, candidate);
        continue;
      }
      this.store.delete(oldestKey);
      this.currentBytes = Math.max(0, this.currentBytes - candidate.bytes);
      this.evictions += 1;
      return;
    }
  }
}

const SESSION_KEY_PREFIX = 'succezo_hr_hcm_overview_v1:';
const HR_HCM_IDB_NAME = 'succezo_hr_hcm_cache_db';
/** Schema v2 adds `by_lastAccessedAt` (true LRU) and `by_expiresAt` (O(k) expiry sweep) indexes */
export const HR_HCM_IDB_VERSION = 2;
const HR_HCM_IDB_STORE = 'overview_snapshots';
const MAX_IDB_ENTRIES = 16;
const IDB_TOUCH_THROTTLE_MS = 15_000;

export const HR_HCM_FRESH_TTL_MS = 30_000; // 30s fresh window — zero network hit on rapid tab switches
export const HR_HCM_STALE_TTL_MS = 5 * 60_000; // 5m session stale-while-revalidate window
export const HR_HCM_IDB_TTL_MS = 30 * 60_000; // 30m persistent IndexedDB warm-hydration window

function estimateEntryBytes(entry: HrHcmClientCacheEntry): number {
  if (typeof entry.byteSize === 'number' && entry.byteSize > 0) return entry.byteSize;
  try {
    return JSON.stringify(entry.data).length * 2;
  } catch {
    return 16 * 1024;
  }
}

const memoryLru = new BoundedLruCache<HrHcmClientCacheEntry>(24, {
  maxBytes: 8 * 1024 * 1024,
  ttlMs: HR_HCM_STALE_TTL_MS,
  sizeOf: estimateEntryBytes,
});
if (typeof window !== 'undefined') {
  memoryLru.startTtlReaper(30_000);
}
const inFlightRequests = new Map<string, Promise<HrHcmFetchResult>>();

function normalizeTenant(tenantId?: string): string {
  return String(tenantId || 'default-workspace').trim() || 'default-workspace';
}

function sessionStorageKey(tenantId: string): string {
  return `${SESSION_KEY_PREFIX}${tenantId}`;
}

function normalizeEntry(raw: Partial<HrHcmClientCacheEntry>, tenantId: string): HrHcmClientCacheEntry | null {
  if (!raw || raw.tenantId !== tenantId || !raw.data || typeof raw.fetchedAt !== 'number') {
    return null;
  }
  const lastAccessedAt = typeof raw.lastAccessedAt === 'number' ? raw.lastAccessedAt : raw.fetchedAt;
  const expiresAt = typeof raw.expiresAt === 'number' ? raw.expiresAt : raw.fetchedAt + HR_HCM_IDB_TTL_MS;
  return {
    tenantId,
    data: raw.data,
    etag: raw.etag,
    fetchedAt: raw.fetchedAt,
    lastAccessedAt,
    expiresAt,
    byteSize: raw.byteSize,
  };
}

// ---------------------------------------------------------------------------
// L2 Persistent IndexedDB Cache Layer (Schema v2: `by_lastAccessedAt` + `by_expiresAt`)
// ---------------------------------------------------------------------------
let idbOpenPromise: Promise<IDBDatabase | null> | null = null;

function openHrHcmCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbOpenPromise) return idbOpenPromise;

  idbOpenPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(HR_HCM_IDB_NAME, HR_HCM_IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        const tx = req.transaction;
        let store: IDBObjectStore;
        if (!db.objectStoreNames.contains(HR_HCM_IDB_STORE)) {
          store = db.createObjectStore(HR_HCM_IDB_STORE, { keyPath: 'tenantId' });
        } else {
          store = tx!.objectStore(HR_HCM_IDB_STORE);
        }
        if (!store.indexNames.contains('by_fetchedAt')) {
          store.createIndex('by_fetchedAt', 'fetchedAt', { unique: false });
        }
        if (!store.indexNames.contains('by_lastAccessedAt')) {
          store.createIndex('by_lastAccessedAt', 'lastAccessedAt', { unique: false });
        }
        if (!store.indexNames.contains('by_expiresAt')) {
          store.createIndex('by_expiresAt', 'expiresAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        idbOpenPromise = null;
        resolve(null);
      };
    } catch {
      idbOpenPromise = null;
      resolve(null);
    }
  });
  return idbOpenPromise;
}

/**
 * Eagerly opens the IndexedDB handle during workspace idle time so the first
 * cache lookup skips the initial 5-15ms `indexedDB.open()` handshake latency.
 */
export function warmHrHcmCacheDb(): void {
  if (typeof indexedDB === 'undefined') return;
  void openHrHcmCacheDb();
}

async function touchIndexedDbAccessTime(entry: HrHcmClientCacheEntry): Promise<void> {
  const db = await openHrHcmCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HR_HCM_IDB_STORE, 'readwrite');
      tx.objectStore(HR_HCM_IDB_STORE).put({
        ...entry,
        lastAccessedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function readIndexedDbEntry(tenantId: string): Promise<HrHcmClientCacheEntry | null> {
  const db = await openHrHcmCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HR_HCM_IDB_STORE, 'readonly');
      const req = tx.objectStore(HR_HCM_IDB_STORE).get(tenantId);
      req.onsuccess = () => {
        const record = normalizeEntry(req.result as Partial<HrHcmClientCacheEntry>, tenantId);
        if (!record) {
          resolve(null);
          return;
        }
        const now = Date.now();
        if (now >= record.expiresAt || now - record.fetchedAt > HR_HCM_IDB_TTL_MS) {
          void deleteIndexedDbEntry(tenantId);
          resolve(null);
          return;
        }
        // Refresh LRU recency timestamp asynchronously (throttled to avoid write amplification)
        if (now - record.lastAccessedAt > IDB_TOUCH_THROTTLE_MS) {
          record.lastAccessedAt = now;
          void touchIndexedDbAccessTime(record);
        }
        resolve(record);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Single-transaction atomic write + key-only (`openKeyCursor`) expiry sweep & LRU prune.
 * Avoids opening a second readwrite transaction and avoids deserializing full tenant
 * payloads during maintenance sweeps.
 */
async function writeIndexedDbEntry(entry: HrHcmClientCacheEntry): Promise<void> {
  const db = await openHrHcmCacheDb();
  if (!db) return;
  const now = Date.now();
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HR_HCM_IDB_STORE, 'readwrite');
      const store = tx.objectStore(HR_HCM_IDB_STORE);
      store.put(entry);

      // 1) O(k) key-only sweep of expired entries via `by_expiresAt` index
      if (store.indexNames.contains('by_expiresAt') && typeof IDBKeyRange !== 'undefined') {
        const expIdx = store.index('by_expiresAt');
        const expCursorReq = expIdx.openKeyCursor(IDBKeyRange.upperBound(now));
        expCursorReq.onsuccess = () => {
          const cursor = expCursorReq.result;
          if (!cursor) return;
          store.delete(cursor.primaryKey);
          cursor.continue();
        };
      }

      // 2) Key-only LRU overflow eviction ordered by `by_lastAccessedAt` (fallback `by_fetchedAt`)
      const countReq = store.count();
      countReq.onsuccess = () => {
        const excess = countReq.result - MAX_IDB_ENTRIES;
        if (excess <= 0) return;
        let removed = 0;
        const lruIndexName = store.indexNames.contains('by_lastAccessedAt')
          ? 'by_lastAccessedAt'
          : 'by_fetchedAt';
        const lruIdx = store.index(lruIndexName);
        const keyCursorReq = lruIdx.openKeyCursor();
        keyCursorReq.onsuccess = () => {
          const cursor = keyCursorReq.result;
          if (!cursor || removed >= excess) return;
          if (cursor.primaryKey !== entry.tenantId) {
            store.delete(cursor.primaryKey);
            removed += 1;
          }
          cursor.continue();
        };
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function deleteIndexedDbEntry(tenantId: string): Promise<void> {
  const db = await openHrHcmCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HR_HCM_IDB_STORE, 'readwrite');
      tx.objectStore(HR_HCM_IDB_STORE).delete(tenantId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function clearIndexedDbStore(): Promise<void> {
  const db = await openHrHcmCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HR_HCM_IDB_STORE, 'readwrite');
      tx.objectStore(HR_HCM_IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// ---------------------------------------------------------------------------
// Session Storage Fast Sync Mirror
// ---------------------------------------------------------------------------
function readSessionCache(tenantId: string): HrHcmClientCacheEntry | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(sessionStorageKey(tenantId));
    if (!raw) return null;
    const parsed = normalizeEntry(JSON.parse(raw) as Partial<HrHcmClientCacheEntry>, tenantId);
    if (!parsed) return null;
    if (Date.now() - parsed.fetchedAt > HR_HCM_STALE_TTL_MS) {
      window.sessionStorage.removeItem(sessionStorageKey(tenantId));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeSessionCache(entry: HrHcmClientCacheEntry): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(sessionStorageKey(entry.tenantId), JSON.stringify(entry));
  } catch {
    // Ignore quota or private-browsing errors
  }
}

function storeInAllLayers(entry: HrHcmClientCacheEntry): void {
  const now = Date.now();
  memoryLru.purgeWhere((item) => now - item.fetchedAt > HR_HCM_STALE_TTL_MS);
  memoryLru.set(entry.tenantId, entry);
  writeSessionCache(entry);
  void writeIndexedDbEntry(entry);
}

/**
 * Synchronous L1 (Bounded LRU) + sessionStorage lookup for immediate zero-spinner hydration.
 */
export function readHrHcmClientCache(
  tenantId?: string
): { entry: HrHcmClientCacheEntry; isFresh: boolean; layer: 'memory_lru' | 'session' } | null {
  const key = normalizeTenant(tenantId);
  const now = Date.now();

  const mem = memoryLru.get(key);
  if (mem) {
    const age = now - mem.fetchedAt;
    if (age <= HR_HCM_STALE_TTL_MS) {
      mem.lastAccessedAt = now;
      return { entry: mem, isFresh: age <= HR_HCM_FRESH_TTL_MS, layer: 'memory_lru' };
    }
    memoryLru.delete(key);
  }

  const sess = readSessionCache(key);
  if (sess) {
    sess.lastAccessedAt = now;
    memoryLru.set(key, sess);
    const age = now - sess.fetchedAt;
    return { entry: sess, isFresh: age <= HR_HCM_FRESH_TTL_MS, layer: 'session' };
  }

  return null;
}

/**
 * Asynchronous L2 IndexedDB hydration for cold browser sessions/reloads.
 * Promotes warm IndexedDB snapshots into L1 LRU immediately so the workspace
 * exits its shimmer skeleton state before any network round-trip completes.
 */
export async function hydrateHrHcmClientCache(
  tenantId?: string
): Promise<{ entry: HrHcmClientCacheEntry; isFresh: boolean; layer: 'memory_lru' | 'session' | 'indexeddb' } | null> {
  const syncHit = readHrHcmClientCache(tenantId);
  if (syncHit) return syncHit;

  const key = normalizeTenant(tenantId);
  const idbEntry = await readIndexedDbEntry(key);
  if (!idbEntry) return null;

  memoryLru.set(key, idbEntry);
  writeSessionCache(idbEntry);
  const age = Date.now() - idbEntry.fetchedAt;
  return {
    entry: idbEntry,
    isFresh: age <= HR_HCM_FRESH_TTL_MS,
    layer: 'indexeddb',
  };
}

export function getHrHcmClientLruStats(): ClientLruCacheStats {
  return memoryLru.getStats();
}

/**
 * Proactively sweeps TTL-expired HR/HCM snapshots from L1 memory LRU and sessionStorage.
 */
export function purgeExpiredHrHcmClientCaches(now = Date.now()): number {
  let removed = memoryLru.purgeExpired(now);
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
        const key = window.sessionStorage.key(i);
        if (!key || !key.startsWith(SESSION_KEY_PREFIX)) continue;
        const raw = window.sessionStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as Partial<HrHcmClientCacheEntry>;
        if (
          typeof parsed.fetchedAt !== 'number' ||
          now - parsed.fetchedAt > HR_HCM_STALE_TTL_MS ||
          (typeof parsed.expiresAt === 'number' && now >= parsed.expiresAt)
        ) {
          window.sessionStorage.removeItem(key);
          removed += 1;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return removed;
}

export function invalidateHrHcmClientCache(tenantId?: string): void {
  if (!tenantId) {
    clearAllHrHcmClientCaches();
    return;
  }
  const key = normalizeTenant(tenantId);
  memoryLru.delete(key);
  inFlightRequests.delete(key);
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.removeItem(sessionStorageKey(key));
    } catch {
      // ignore
    }
  }
  void deleteIndexedDbEntry(key);
}

export function clearAllHrHcmClientCaches(): void {
  memoryLru.clear();
  inFlightRequests.clear();
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith(SESSION_KEY_PREFIX)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      // ignore
    }
  }
  void clearIndexedDbStore();
}

// Automatically flush L1 LRU, sessionStorage, and IndexedDB on tenant switch or sign-out
registerTenantCacheCleaner(clearAllHrHcmClientCaches);

/**
 * Fetches HR/HCM overview with:
 * - L1 Scan-Resistant Byte-Weighted LRU & L2 IndexedDB v2 (`by_lastAccessedAt` / `by_expiresAt`)
 * - In-flight promise deduplication across Workspace prefetch & module mount
 * - Conditional HTTP ETag (`If-None-Match` -> `304 Not Modified`) revalidation
 */
export async function fetchHrHcmOverviewCached(
  tenantId?: string,
  options?: { forceRefresh?: boolean; skipFreshShortcut?: boolean }
): Promise<HrHcmFetchResult> {
  const key = normalizeTenant(tenantId);
  const forceRefresh = Boolean(options?.forceRefresh);
  const cached = forceRefresh ? null : await hydrateHrHcmClientCache(key);

  if (!forceRefresh && !options?.skipFreshShortcut && cached?.isFresh) {
    return {
      data: cached.entry.data,
      source: cached.layer,
      etag: cached.entry.etag,
      fetchedAt: cached.entry.fetchedAt,
    };
  }

  if (!forceRefresh) {
    const existingFlight = inFlightRequests.get(key);
    if (existingFlight) {
      return existingFlight;
    }
  }

  const requestPromise = (async (): Promise<HrHcmFetchResult> => {
    const headers: Record<string, string> = {
      'X-Tenant-ID': key,
    };
    if (!forceRefresh && cached?.entry.etag) {
      headers['If-None-Match'] = cached.entry.etag;
    }
    if (forceRefresh) {
      headers['Cache-Control'] = 'no-store';
    }

    const url = forceRefresh
      ? '/api/services/hr-hcm/overview?forceRefresh=true'
      : '/api/services/hr-hcm/overview';

    const res = await authorizedFetch(url, { headers });

    // Conditional revalidation hit: reuse cached payload with zero JSON parse overhead
    if (res.status === 304 && cached?.entry) {
      const now = Date.now();
      const refreshed: HrHcmClientCacheEntry = {
        ...cached.entry,
        etag: res.headers.get('ETag') || cached.entry.etag,
        fetchedAt: now,
        lastAccessedAt: now,
        expiresAt: now + HR_HCM_IDB_TTL_MS,
      };
      storeInAllLayers(refreshed);
      return {
        data: refreshed.data,
        source: 'revalidated_304',
        etag: refreshed.etag,
        fetchedAt: refreshed.fetchedAt,
      };
    }

    const rawText = await res.text();
    const json = rawText ? JSON.parse(rawText) : {};
    if (!res.ok) {
      throw new Error(json?.error || 'Unable to load HR/HCM overview.');
    }

    const now = Date.now();
    const etag = res.headers.get('ETag') || undefined;
    const entry: HrHcmClientCacheEntry = {
      tenantId: key,
      data: json,
      etag,
      fetchedAt: now,
      lastAccessedAt: now,
      expiresAt: now + HR_HCM_IDB_TTL_MS,
      byteSize: rawText.length * 2,
    };
    storeInAllLayers(entry);
    return {
      data: json,
      source: 'network',
      etag,
      fetchedAt: entry.fetchedAt,
    };
  })();

  inFlightRequests.set(key, requestPromise);
  try {
    return await requestPromise;
  } finally {
    if (inFlightRequests.get(key) === requestPromise) {
      inFlightRequests.delete(key);
    }
  }
}

/**
 * Silent background prefetch invoked by BusinessOsWorkspace when HR/HCM is entitled
 * (on idle or when hovering/focusing the HR/HCM navigation control).
 */
export function prefetchHrHcmOverview(tenantId?: string): void {
  warmHrHcmCacheDb();
  const key = normalizeTenant(tenantId);
  const cached = readHrHcmClientCache(key);
  if (cached?.isFresh || inFlightRequests.has(key)) return;
  void fetchHrHcmOverviewCached(key).catch(() => {
    // Non-fatal speculative prefetch failure
  });
}
