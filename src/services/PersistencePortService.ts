import { auth } from '../firebase/config';
import {
  enqueueOfflineMutation,
  flushOfflineOutbox,
  listOfflineOutbox,
  removeOfflineMutation,
  type OfflineOutboxItem,
} from '../utils/offlineOutbox';
import {
  loadUgcSnapshot,
  reconcileCollectionWithOutbox,
  saveUgcSnapshot,
} from '../utils/offlineUgcDb';
import type {
  DomainEventName,
  DomainEventPayloadMap,
  IEventBridge,
  IPersistencePort,
} from './contracts';

/**
 * Lightweight typed domain event bridge allowing decoupled service containers
 * to publish and subscribe to events without concrete cross-domain imports.
 */
export class DomainEventBridge implements IEventBridge {
  private readonly handlers = new Map<DomainEventName, Set<(payload: any) => void>>();

  emit<K extends DomainEventName>(event: K, payload: DomainEventPayloadMap[K]): void {
    const bucket = this.handlers.get(event);
    if (!bucket) return;
    bucket.forEach((fn) => {
      try {
        fn(payload);
      } catch {
        // isolate listener exceptions across domain boundaries
      }
    });
  }

  on<K extends DomainEventName>(
    event: K,
    handler: (payload: DomainEventPayloadMap[K]) => void
  ): () => void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    const bucket = this.handlers.get(event)!;
    bucket.add(handler);
    return () => {
      bucket.delete(handler);
    };
  }
}

/**
 * Concrete persistence port encapsulating localStorage, IndexedDB UGC snapshots,
 * and offline outbox reconciliation behind the IPersistencePort interface.
 */
export class PersistencePortService implements IPersistencePort {
  isOnline(): boolean {
    if (typeof navigator === 'undefined') return true;
    return navigator.onLine;
  }

  hasAuthenticatedSession(): boolean {
    return Boolean(auth.currentUser);
  }

  readLocal<T>(key: string, fallback: T): T {
    if (typeof localStorage === 'undefined') return fallback;
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  writeLocal<T>(key: string, value: T): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage quota errors; IndexedDB holds authoritative copy
    }
  }

  async loadSnapshot<T>(scope: string, key: string): Promise<{ data: T } | null> {
    try {
      const snap = await loadUgcSnapshot<T>(scope, key);
      return snap && snap.data !== undefined ? { data: snap.data } : null;
    } catch {
      return null;
    }
  }

  async saveSnapshot<T>(scope: string, key: string, data: T): Promise<void> {
    try {
      await saveUgcSnapshot(scope, key, data);
    } catch {
      // non-blocking IndexedDB write
    }
  }

  async listOutbox(): Promise<OfflineOutboxItem[]> {
    try {
      return await listOfflineOutbox();
    } catch {
      return [];
    }
  }

  async flushOutbox(): Promise<void> {
    await flushOfflineOutbox();
  }

  async removeOutboxMutation(id: string): Promise<void> {
    await removeOfflineMutation(id);
  }

  async enqueueMutation(input: {
    opType: 'upsert' | 'update' | 'delete';
    collectionPath: string;
    docId: string;
    tenantId: string;
    payload?: unknown;
  }): Promise<void> {
    await enqueueOfflineMutation(input);
  }

  async persistWithOutbox(params: {
    collectionPath: string;
    docId: string;
    tenantId: string;
    payload: unknown;
    remoteFn: () => Promise<void>;
    opType?: 'upsert' | 'update';
  }): Promise<void> {
    const opType = params.opType ?? 'upsert';
    if (!this.isOnline() || !this.hasAuthenticatedSession()) {
      await this.enqueueMutation({
        opType,
        collectionPath: params.collectionPath,
        docId: params.docId,
        tenantId: params.tenantId,
        payload: params.payload,
      });
      return;
    }
    try {
      await params.remoteFn();
    } catch {
      await this.enqueueMutation({
        opType,
        collectionPath: params.collectionPath,
        docId: params.docId,
        tenantId: params.tenantId,
        payload: params.payload,
      });
    }
  }

  async deleteWithOutbox(params: {
    collectionPath: string;
    docId: string;
    tenantId: string;
    remoteFn: () => Promise<void>;
  }): Promise<void> {
    if (this.isOnline() && this.hasAuthenticatedSession()) {
      try {
        await params.remoteFn();
        return;
      } catch {
        // fall through to offline outbox
      }
    }
    await this.enqueueMutation({
      opType: 'delete',
      collectionPath: params.collectionPath,
      docId: params.docId,
      tenantId: params.tenantId,
    });
  }

  async reconcileWithOutbox<T extends Record<string, any>>(
    collectionPath: string,
    remoteItems: T[],
    outboxItems?: OfflineOutboxItem[]
  ): Promise<T[]> {
    const outbox = outboxItems ?? (await this.listOutbox());
    return reconcileCollectionWithOutbox({
      collectionPath,
      remoteItems,
      outboxItems: outbox,
    });
  }
}
