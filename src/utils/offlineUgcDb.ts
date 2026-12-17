import { auth } from '../firebase/config';
import { ConvertedMediaAsset, OfflineOutboxItem } from '../types';

export const OFFLINE_DB_NAME = 'succezo_offline_outbox_db';
export const OFFLINE_DB_VERSION = 2;
export const OUTBOX_STORE_NAME = 'outbox_mutations';
export const UGC_SNAPSHOT_STORE_NAME = 'ugc_snapshots';
export const MEDIA_ASSETS_STORE_NAME = 'media_assets';

export interface UgcSnapshotRecord<T = unknown> {
  ownerUid?: string;
  key: string;
  tenantId: string;
  collection: string;
  data: T;
  itemCount: number;
  updatedAt: string;
}

export interface UgcSyncSummary {
  collectionsPersisted: number;
  totalRecordsPersisted: number;
  mediaAssetsCount: number;
  mediaBytesSaved: number;
  lastSyncedAt: string | null;
  breakdown: Record<string, number>;
}

const LAST_SYNCED_LS_KEY = 'succezo_offline_last_synced_at_v2';

export function openSuccezoOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(OUTBOX_STORE_NAME)) {
          const outboxStore = db.createObjectStore(OUTBOX_STORE_NAME, { keyPath: 'id' });
          outboxStore.createIndex('by_createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(UGC_SNAPSHOT_STORE_NAME)) {
          const ugcStore = db.createObjectStore(UGC_SNAPSHOT_STORE_NAME, { keyPath: 'key' });
          ugcStore.createIndex('by_tenantId', 'tenantId', { unique: false });
        }
        if (!db.objectStoreNames.contains(MEDIA_ASSETS_STORE_NAME)) {
          const mediaStore = db.createObjectStore(MEDIA_ASSETS_STORE_NAME, { keyPath: 'id' });
          mediaStore.createIndex('by_tenantId', 'tenantId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function makeUgcKey(tenantId: string, collection: string): string {
  return `${auth.currentUser?.uid || 'anonymous'}:${tenantId || 'global'}:${collection}`;
}

function estimateCount(data: unknown): number {
  if (Array.isArray(data)) return data.length;
  if (data && typeof data === 'object') return Object.keys(data as Record<string, unknown>).length;
  return data ? 1 : 0;
}

export async function saveUgcSnapshot<T>(
  tenantId: string,
  collection: string,
  data: T
): Promise<void> {
  const db = await openSuccezoOfflineDb();
  if (!db) return;
  const record: UgcSnapshotRecord<T> = {
    key: makeUgcKey(tenantId, collection),
    ownerUid: auth.currentUser?.uid || 'anonymous',
    tenantId,
    collection,
    data,
    itemCount: estimateCount(data),
    updatedAt: new Date().toISOString(),
  };
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(UGC_SNAPSHOT_STORE_NAME, 'readwrite');
      tx.objectStore(UGC_SNAPSHOT_STORE_NAME).put(record);
      tx.oncomplete = () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('succezo:ugc_db_changed'));
        }
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadUgcSnapshot<T>(
  tenantId: string,
  collection: string
): Promise<UgcSnapshotRecord<T> | null> {
  const db = await openSuccezoOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(UGC_SNAPSHOT_STORE_NAME, 'readonly');
      const req = tx.objectStore(UGC_SNAPSHOT_STORE_NAME).get(makeUgcKey(tenantId, collection));
      req.onsuccess = () => resolve((req.result as UgcSnapshotRecord<T>) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listUgcSnapshots(tenantId?: string): Promise<UgcSnapshotRecord[]> {
  const db = await openSuccezoOfflineDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(UGC_SNAPSHOT_STORE_NAME, 'readonly');
      const req = tx.objectStore(UGC_SNAPSHOT_STORE_NAME).getAll();
      req.onsuccess = () => {
        const all = ((req.result as UgcSnapshotRecord[]) || []).filter((record) => record.ownerUid === (auth.currentUser?.uid || 'anonymous'));
        resolve(tenantId ? all.filter((r) => r.tenantId === tenantId || r.tenantId === 'global') : all);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveMediaAsset(asset: ConvertedMediaAsset): Promise<void> {
  const db = await openSuccezoOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(MEDIA_ASSETS_STORE_NAME, 'readwrite');
      tx.objectStore(MEDIA_ASSETS_STORE_NAME).put({ ...asset, ownerUid: auth.currentUser?.uid || 'anonymous' });
      tx.oncomplete = () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('succezo:ugc_db_changed'));
        }
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getMediaAsset(id: string): Promise<ConvertedMediaAsset | null> {
  const db = await openSuccezoOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_ASSETS_STORE_NAME, 'readonly');
      const req = tx.objectStore(MEDIA_ASSETS_STORE_NAME).get(id);
      req.onsuccess = () => {
        const asset = req.result as ConvertedMediaAsset | undefined;
        resolve(asset?.ownerUid === (auth.currentUser?.uid || 'anonymous') ? asset : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listMediaAssets(tenantId?: string): Promise<ConvertedMediaAsset[]> {
  const db = await openSuccezoOfflineDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_ASSETS_STORE_NAME, 'readonly');
      const req = tx.objectStore(MEDIA_ASSETS_STORE_NAME).getAll();
      req.onsuccess = () => {
        const all = ((req.result as ConvertedMediaAsset[]) || []).filter((asset) => asset.ownerUid === (auth.currentUser?.uid || 'anonymous'));
        const filtered = tenantId ? all.filter((m) => m.tenantId === tenantId || m.tenantId === 'global') : all;
        filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        resolve(filtered);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteMediaAsset(id: string): Promise<void> {
  if (!id) return;
  const db = await openSuccezoOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(MEDIA_ASSETS_STORE_NAME, 'readwrite');
      tx.objectStore(MEDIA_ASSETS_STORE_NAME).delete(id);
      tx.oncomplete = () => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('succezo:ugc_db_changed'));
        }
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function setLastSyncedTimestamp(iso = new Date().toISOString()): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LAST_SYNCED_LS_KEY, iso);
  } catch {
    // ignore
  }
}

export function getLastSyncedTimestamp(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(LAST_SYNCED_LS_KEY);
  } catch {
    return null;
  }
}

export async function getUgcSyncSummary(tenantId?: string): Promise<UgcSyncSummary> {
  const [snapshots, mediaAssets] = await Promise.all([
    listUgcSnapshots(tenantId),
    listMediaAssets(tenantId),
  ]);
  const breakdown: Record<string, number> = {};
  let totalRecordsPersisted = 0;
  for (const snap of snapshots) {
    breakdown[snap.collection] = snap.itemCount;
    totalRecordsPersisted += snap.itemCount;
  }
  const mediaBytesSaved = mediaAssets.reduce(
    (sum, m) => sum + Math.max(0, (m.originalBytes || 0) - (m.convertedBytes || 0)),
    0
  );
  return {
    collectionsPersisted: snapshots.length,
    totalRecordsPersisted,
    mediaAssetsCount: mediaAssets.length,
    mediaBytesSaved,
    lastSyncedAt: getLastSyncedTimestamp(),
    breakdown,
  };
}

/**
 * Pure deterministic FIFO sorter for outbox mutations.
 */
export function sortOutboxChronologically(items: OfflineOutboxItem[]): OfflineOutboxItem[] {
  return [...items].sort((a, b) => {
    const seqA = typeof a.sequence === 'number' ? a.sequence : 0;
    const seqB = typeof b.sequence === 'number' ? b.sequence : 0;
    const timeDiff = a.createdAt.localeCompare(b.createdAt);
    if (timeDiff !== 0) return timeDiff;
    return seqA - seqB;
  });
}

/**
 * Pure deterministic reconciler: overlays un-flushed IndexedDB outbox mutations
 * on top of remote snapshots so offline-created/edited/deleted UGC (including ledger
 * entries, reversals, customer profiles & notes) is never overwritten during reconnect
 * before outbox replay finishes.
 */
export function reconcileCollectionWithOutbox<T extends Record<string, any>>(params: {
  collectionPath: string;
  remoteItems: T[];
  outboxItems: OfflineOutboxItem[];
  idKey?: string;
}): T[] {
  const { collectionPath, remoteItems, outboxItems, idKey = 'id' } = params;
  const relevant = sortOutboxChronologically(
    outboxItems.filter((item) => item.collectionPath === collectionPath)
  );
  if (relevant.length === 0) return remoteItems;

  const map = new Map<string, T>();
  for (const r of remoteItems) {
    const key = String(r[idKey]);
    map.set(key, { ...r });
  }

  for (const mut of relevant) {
    const docId = String(mut.docId);
    if (mut.opType === 'delete') {
      map.delete(docId);
    } else if (mut.opType === 'upsert' && mut.payload) {
      const existing = map.get(docId);
      map.set(docId, {
        ...(existing || {}),
        ...mut.payload,
        [idKey]: mut.payload[idKey] || docId,
      });
    } else if (mut.opType === 'update' && mut.payload) {
      const existing = map.get(docId);
      if (existing) {
        map.set(docId, {
          ...existing,
          ...mut.payload,
        });
      }
    }
  }

  return Array.from(map.values());
}
