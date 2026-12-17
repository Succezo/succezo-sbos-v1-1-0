import type { SectionVisibility, SiteTemplateConfig } from '../types';

export type AutoSyncStatus = 'idle' | 'pending' | 'syncing' | 'synced' | 'error';

export interface SiteConfigAutoSyncSnapshot {
  tenantId: string;
  templateId: string;
  config: SiteTemplateConfig;
  sections: SectionVisibility[];
}

export interface SiteConfigAutoSyncState {
  status: AutoSyncStatus;
  lastSyncedAt: string | null;
  lastError: string | null;
  pendingCount: number;
}

export type PublishSiteConfigWithSectionsFn = (
  tenantId: string,
  templateId: string,
  config: SiteTemplateConfig,
  sections: SectionVisibility[]
) => Promise<void>;

export interface DebouncedSiteConfigAutoSyncOptions {
  publishFn: PublishSiteConfigWithSectionsFn;
  debounceMs?: number;
  onStateChange?: (state: SiteConfigAutoSyncState) => void;
}

export interface DebouncedSiteConfigAutoSyncController {
  schedule: (snapshot: SiteConfigAutoSyncSnapshot) => void;
  flushNow: (snapshot: SiteConfigAutoSyncSnapshot) => Promise<void>;
  markRemoteSynced: (
    templateId: string,
    config: SiteTemplateConfig,
    sections: SectionVisibility[]
  ) => void;
  cancel: () => void;
  getState: () => SiteConfigAutoSyncState;
}

export function computeSiteConfigSyncFingerprint(
  templateId: string,
  config: SiteTemplateConfig,
  sections: SectionVisibility[]
): string {
  try {
    return JSON.stringify({
      templateId,
      config,
      sections: sections.map((s) => ({
        id: s.id,
        name: s.name,
        enabled: s.enabled,
        customization: s.customization ?? null,
      })),
    });
  } catch {
    return `${templateId}:${Date.now()}`;
  }
}

/**
 * Debounced, single-flight controller for automatically publishing SiteTemplateConfig
 * and SectionVisibility edits to Firestore via `publishSiteConfigWithSections`.
 *
 * Guarantees:
 * - Rapid edits within `debounceMs` coalesce into a single Firestore write.
 * - Edits made while a publish is in flight schedule a single trailing publish once the
 *   in-flight write completes (no dropped edits, no overlapping concurrent writes).
 * - Identical snapshots (or remote snapshots registered via `markRemoteSynced`) are skipped
 *   to prevent redundant Firestore writes and snapshot echo loops.
 */
export function createDebouncedSiteConfigAutoSync(
  options: DebouncedSiteConfigAutoSyncOptions
): DebouncedSiteConfigAutoSyncController {
  const debounceMs = Math.max(50, options.debounceMs ?? 1200);

  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight = false;
  let trailingPending = false;
  let cancelled = false;
  let latestSnapshot: SiteConfigAutoSyncSnapshot | null = null;
  let lastPublishedFingerprint: string | null = null;

  let state: SiteConfigAutoSyncState = {
    status: 'idle',
    lastSyncedAt: null,
    lastError: null,
    pendingCount: 0,
  };

  const emitState = (partial: Partial<SiteConfigAutoSyncState>) => {
    state = { ...state, ...partial };
    options.onStateChange?.({ ...state });
  };

  const clearPendingTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const executePublish = async (snapshot: SiteConfigAutoSyncSnapshot): Promise<void> => {
    const fp = computeSiteConfigSyncFingerprint(
      snapshot.templateId,
      snapshot.config,
      snapshot.sections
    );
    inFlight = true;
    trailingPending = false;
    emitState({ status: 'syncing', lastError: null, pendingCount: 0 });

    try {
      await options.publishFn(
        snapshot.tenantId,
        snapshot.templateId,
        snapshot.config,
        snapshot.sections
      );
      lastPublishedFingerprint = fp;
      const syncedAt = new Date().toISOString();
      emitState({
        status: 'synced',
        lastSyncedAt: syncedAt,
        lastError: null,
        pendingCount: 0,
      });
    } catch (err: any) {
      const msg =
        err?.message || 'Unable to sync configuration to Cloud Firestore. Changes remain saved locally.';
      emitState({
        status: 'error',
        lastError: msg,
        pendingCount: 0,
      });
      throw err;
    } finally {
      inFlight = false;
      if (trailingPending && !cancelled && latestSnapshot) {
        const nextSnap = latestSnapshot;
        const nextFp = computeSiteConfigSyncFingerprint(
          nextSnap.templateId,
          nextSnap.config,
          nextSnap.sections
        );
        trailingPending = false;
        if (nextFp !== lastPublishedFingerprint) {
          emitState({ status: 'pending', pendingCount: 1 });
          timer = setTimeout(() => {
            timer = null;
            if (!cancelled && latestSnapshot) {
              void executePublish(latestSnapshot).catch(() => {});
            }
          }, debounceMs);
        }
      }
    }
  };

  return {
    schedule(snapshot: SiteConfigAutoSyncSnapshot) {
      cancelled = false;
      const fp = computeSiteConfigSyncFingerprint(
        snapshot.templateId,
        snapshot.config,
        snapshot.sections
      );
      if (fp === lastPublishedFingerprint && !inFlight) {
        clearPendingTimer();
        if (state.status === 'pending') {
          emitState({ status: state.lastSyncedAt ? 'synced' : 'idle', pendingCount: 0 });
        }
        return;
      }

      latestSnapshot = snapshot;

      if (inFlight) {
        trailingPending = true;
        emitState({ pendingCount: state.pendingCount + 1 });
        return;
      }

      clearPendingTimer();
      emitState({
        status: 'pending',
        lastError: null,
        pendingCount: state.pendingCount + 1,
      });

      timer = setTimeout(() => {
        timer = null;
        if (cancelled || !latestSnapshot) return;
        const currentFp = computeSiteConfigSyncFingerprint(
          latestSnapshot.templateId,
          latestSnapshot.config,
          latestSnapshot.sections
        );
        if (currentFp === lastPublishedFingerprint) {
          emitState({ status: state.lastSyncedAt ? 'synced' : 'idle', pendingCount: 0 });
          return;
        }
        void executePublish(latestSnapshot).catch(() => {});
      }, debounceMs);
    },

    async flushNow(snapshot: SiteConfigAutoSyncSnapshot): Promise<void> {
      cancelled = false;
      clearPendingTimer();
      trailingPending = false;
      latestSnapshot = snapshot;
      await executePublish(snapshot);
    },

    markRemoteSynced(
      templateId: string,
      config: SiteTemplateConfig,
      sections: SectionVisibility[]
    ) {
      lastPublishedFingerprint = computeSiteConfigSyncFingerprint(templateId, config, sections);
    },

    cancel() {
      cancelled = true;
      trailingPending = false;
      clearPendingTimer();
      if (state.status === 'pending') {
        emitState({
          status: state.lastSyncedAt ? 'synced' : 'idle',
          pendingCount: 0,
        });
      }
    },

    getState() {
      return { ...state };
    },
  };
}
