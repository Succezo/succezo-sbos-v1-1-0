/**
 * Pluggable Cache Provider contract (supports in-memory LRU by default and drop-in Redis replacement).
 */
export interface ICacheProvider {
  readonly providerName: string;
  get<T = unknown>(namespace: string, key: string): Promise<T | null>;
  set<T = unknown>(namespace: string, key: string, value: T, ttlSeconds?: number): Promise<void>;
  delete(namespace: string, key: string): Promise<boolean>;
  invalidateNamespace(namespace: string): Promise<number>;
  healthCheck(): Promise<{ healthy: boolean; provider: string; entries: number }>;
}

interface CacheEntry {
  value: unknown;
  expiresAt: number | null;
}

export class InMemoryCacheAdapter implements ICacheProvider {
  public readonly providerName = 'in-memory-lru';
  private readonly store = new Map<string, CacheEntry>();
  private readonly maxEntries: number;

  constructor(maxEntries = 5000) {
    this.maxEntries = Math.max(100, maxEntries);
  }

  private buildKey(namespace: string, key: string): string {
    return `${namespace}::${key}`;
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [k, entry] of this.store.entries()) {
      if (entry.expiresAt !== null && entry.expiresAt <= now) {
        this.store.delete(k);
      }
    }
  }

  async get<T = unknown>(namespace: string, key: string): Promise<T | null> {
    const composite = this.buildKey(namespace, key);
    const entry = this.store.get(composite);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.store.delete(composite);
      return null;
    }
    // Refresh LRU order
    this.store.delete(composite);
    this.store.set(composite, entry);
    return entry.value as T;
  }

  async set<T = unknown>(
    namespace: string,
    key: string,
    value: T,
    ttlSeconds?: number
  ): Promise<void> {
    if (this.store.size >= this.maxEntries) {
      this.pruneExpired();
      while (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (!oldestKey) break;
        this.store.delete(oldestKey);
      }
    }
    const expiresAt =
      typeof ttlSeconds === 'number' && ttlSeconds > 0
        ? Date.now() + ttlSeconds * 1000
        : null;
    this.store.set(this.buildKey(namespace, key), { value, expiresAt });
  }

  async delete(namespace: string, key: string): Promise<boolean> {
    return this.store.delete(this.buildKey(namespace, key));
  }

  async invalidateNamespace(namespace: string): Promise<number> {
    const prefix = `${namespace}::`;
    let removed = 0;
    for (const key of Array.from(this.store.keys())) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  async healthCheck(): Promise<{ healthy: boolean; provider: string; entries: number }> {
    this.pruneExpired();
    return {
      healthy: true,
      provider: this.providerName,
      entries: this.store.size,
    };
  }
}
