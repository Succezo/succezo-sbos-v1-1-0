import { useState, useEffect, useCallback } from 'react';
import { OfflineOutboxItem } from '../types';
export type { OfflineOutboxItem } from '../types';
import { auth } from '../firebase/config';
import {
  upsertDocumentByPath,
  updateDocumentByPath,
  deleteDocumentByPath,
  saveSiteConfigToFirestore,
} from '../firebase/firestoreService';
import {
  openSuccezoOfflineDb,
  OUTBOX_STORE_NAME,
  sortOutboxChronologically,
  setLastSyncedTimestamp,
  getUgcSyncSummary,
  UgcSyncSummary,
} from './offlineUgcDb';

const FALLBACK_LS_KEY = 'succezo_offline_outbox_v1';
let localSeqCounter = 0;

async function readAllOutbox(): Promise<OfflineOutboxItem[]> {
  const db = await openSuccezoOfflineDb();
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(OUTBOX_STORE_NAME, 'readonly');
        const req = tx.objectStore(OUTBOX_STORE_NAME).getAll();
        req.onsuccess = () =>
          resolve(sortOutboxChronologically((req.result as OfflineOutboxItem[]) || []));
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }
  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    return raw ? sortOutboxChronologically(JSON.parse(raw) as OfflineOutboxItem[]) : [];
  } catch {
    return [];
  }
}

export async function listOfflineOutbox(): Promise<OfflineOutboxItem[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  return (await readAllOutbox()).filter((item) => item.ownerUid === uid);
}

async function saveOutboxItem(item: OfflineOutboxItem): Promise<void> {
  const db = await openSuccezoOfflineDb();
  if (db) {
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(OUTBOX_STORE_NAME, 'readwrite');
        tx.objectStore(OUTBOX_STORE_NAME).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Unable to save the offline change.'));
        tx.onabort = () => reject(tx.error || new Error('Offline change was not saved.'));
      } catch (error) {
        reject(error);
      }
    });
    return;
  }
  try {
    const existing = await readAllOutbox();
    const filtered = existing.filter((i) => i.id !== item.id);
    filtered.push(item);
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(filtered));
  } catch (error) {
    throw new Error('Unable to save the offline change. Check available browser storage.', { cause: error });
  }
}

export async function removeOfflineMutation(id: string): Promise<void> {
  const db = await openSuccezoOfflineDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(OUTBOX_STORE_NAME, 'readwrite');
        tx.objectStore(OUTBOX_STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    return;
  }
  try {
    const existing = await readAllOutbox();
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(existing.filter((i) => i.id !== id)));
  } catch {
    // ignore
  }
}

async function registerBackgroundSyncTag(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const syncManager = (reg as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } }).sync;
    if (syncManager) {
      await syncManager.register('succezo-ugc-sync');
    }
  } catch {
    // Background Sync API optional in some browsers; fallback uses window online event
  }
}

export async function enqueueOfflineMutation(params: {
  opType: 'upsert' | 'update' | 'delete';
  collectionPath: string;
  docId: string;
  tenantId: string;
  payload?: any;
}): Promise<OfflineOutboxItem> {
  const idempotencyKey = crypto.randomUUID();
  localSeqCounter += 1;
  const item: OfflineOutboxItem = {
    id: idempotencyKey,
    ownerUid: auth.currentUser?.uid,
    opType: params.opType,
    collectionPath: params.collectionPath,
    docId: params.docId,
    payload: params.payload,
    tenantId: params.tenantId,
    idempotencyKey,
    sequence: Date.now() * 1000 + (localSeqCounter % 1000),
    createdAt: new Date().toISOString(),
    retryCount: 0,
    status: 'pending',
  };
  await saveOutboxItem(item);
  registerBackgroundSyncTag().catch(() => {});
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('succezo:outbox_changed'));
  }
  return item;
}

let activeFlushPromise: Promise<{ flushed: number; failed: number; remaining: number }> | null = null;

export async function flushOfflineOutbox(): Promise<{
  flushed: number;
  failed: number;
  remaining: number;
}> {
  if (activeFlushPromise) return activeFlushPromise;

  activeFlushPromise = (async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const cur = await listOfflineOutbox();
      return { flushed: 0, failed: 0, remaining: cur.length };
    }
    if (!auth.currentUser) {
      const cur = await listOfflineOutbox();
      return { flushed: 0, failed: 0, remaining: cur.length };
    }

    const user = auth.currentUser;
    const claims = (await user.getIdTokenResult()).claims;
    const workspace = typeof claims.tenant_id === 'string' ? claims.tenant_id : 'default-workspace';
    const items = (await listOfflineOutbox()).filter((item) => item.tenantId === workspace);
    const blockedDocuments = new Set<string>();
    let flushed = 0;
    let failed = 0;

    for (const item of items) {
      if (auth.currentUser?.uid !== user.uid) break;
      const document = item.collectionPath + '/' + item.docId;
      if (blockedDocuments.has(document)) continue;
      try {
        await saveOutboxItem({ ...item, status: 'replaying' });
        if (item.collectionPath === 'site_configs' && item.opType === 'upsert' && item.payload) {
          await saveSiteConfigToFirestore(item.docId, item.payload);
        } else if (item.opType === 'upsert' && item.payload) {
          await upsertDocumentByPath(item.collectionPath, item.docId, item.payload);
        } else if (item.opType === 'update' && item.payload) {
          await updateDocumentByPath(item.collectionPath, item.docId, item.payload);
        } else if (item.opType === 'delete') {
          await deleteDocumentByPath(item.collectionPath, item.docId);
        }
        await removeOfflineMutation(item.id);
        flushed++;
      } catch (err: any) {
        blockedDocuments.add(document);
        failed++;
        await saveOutboxItem({
          ...item,
          status: 'failed',
          retryCount: item.retryCount + 1,
          lastError: err?.message || 'Replay failed',
        });
      }
    }

    if (flushed > 0 || items.length === 0) {
      setLastSyncedTimestamp();
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('succezo:outbox_changed'));
    }
    const remaining = (await listOfflineOutbox()).length;
    return { flushed, failed, remaining };
  })();

  try {
    return await activeFlushPromise;
  } finally {
    activeFlushPromise = null;
  }
}

export function useOfflineOutboxStatus(tenantId?: string) {
  const [items, setItems] = useState<OfflineOutboxItem[]>([]);
  const [isFlushing, setIsFlushing] = useState(false);
  const [ugcSummary, setUgcSummary] = useState<UgcSyncSummary>({
    collectionsPersisted: 0,
    totalRecordsPersisted: 0,
    mediaAssetsCount: 0,
    mediaBytesSaved: 0,
    lastSyncedAt: null,
    breakdown: {},
  });

  const refresh = useCallback(async () => {
    const [list, summary] = await Promise.all([
      listOfflineOutbox(),
      getUgcSyncSummary(tenantId),
    ]);
    setItems(list);
    setUgcSummary(summary);
  }, [tenantId]);

  const flushNow = useCallback(async () => {
    setIsFlushing(true);
    try {
      const res = await flushOfflineOutbox();
      await refresh();
      return res;
    } finally {
      setIsFlushing(false);
    }
  }, [refresh]);

  useEffect(() => {
    refresh();
    const onChanged = () => {
      refresh();
    };
    const onOnline = () => {
      flushNow();
    };
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'TRIGGER_OUTBOX_FLUSH') {
        flushNow();
      }
    };

    window.addEventListener('succezo:outbox_changed', onChanged);
    window.addEventListener('succezo:ugc_db_changed', onChanged);
    window.addEventListener('online', onOnline);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    return () => {
      window.removeEventListener('succezo:outbox_changed', onChanged);
      window.removeEventListener('succezo:ugc_db_changed', onChanged);
      window.removeEventListener('online', onOnline);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [refresh, flushNow]);

  return {
    items,
    pendingCount: items.filter((i) => i.status !== 'failed').length,
    failedCount: items.filter((i) => i.status === 'failed').length,
    totalCount: items.length,
    isFlushing,
    ugcSummary,
    flushNow,
    refresh,
  };
}
