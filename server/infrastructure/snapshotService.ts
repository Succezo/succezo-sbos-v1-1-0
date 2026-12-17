import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { persistence } from '../persistence';
import { platformLogger } from './logger';
import type { IBackgroundJobQueue } from './jobQueue';
import type { IObjectStorageProvider } from './storage';

export type SnapshotTriggerSource = 'scheduled' | 'manual' | 'shutdown';

export interface StateSnapshotIndexEntry {
  snapshotId: string;
  sequence: number;
  objectKey: string;
  sha256: string;
  sizeBytes: number;
  trigger: SnapshotTriggerSource;
  capturedAt: string;
  actorUid?: string;
  reason?: string;
  recordCount: number;
  bucketCount: number;
  bucketCounts: Record<string, number>;
  storageProvider: string;
  redactedSecrets: true;
}

export interface SnapshotIndexDocument {
  schemaVersion: '1.0';
  updatedAt: string;
  lastSequence: number;
  entries: StateSnapshotIndexEntry[];
}

export interface SnapshotVerificationResult {
  ok: boolean;
  snapshotId: string;
  objectKey: string;
  exists: boolean;
  checksumMatch: boolean;
  secretsStripped: boolean;
  expectedSha256: string;
  actualSha256: string | null;
  sizeBytes: number;
  verifiedAt: string;
  error?: string;
}

export interface PeriodicSnapshotStatus {
  running: boolean;
  intervalMs: number;
  maxRetention: number;
  storageProvider: string;
  indexPath: string;
  totalSnapshots: number;
  lastSnapshotAt: string | null;
  lastSnapshotId: string | null;
  lastTrigger: SnapshotTriggerSource | null;
  lastError: string | null;
  consecutiveFailures: number;
  nextScheduledAt: string | null;
}

export interface PeriodicSnapshotOptions {
  intervalMs?: number;
  maxRetention?: number;
  indexDir?: string;
  storageProvider?: () => IObjectStorageProvider;
  jobQueueProvider?: () => IBackgroundJobQueue;
}

const SNAPSHOT_TENANT_ID = '__system_snapshots__';
const SNAPSHOT_MODULE_ID = 'snapshot-safety';
const SNAPSHOT_JOB_TYPE = 'state.snapshot.capture';
const DEFAULT_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_MAX_RETENTION = 25;

function parseEnvPositiveInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

/**
 * Periodic Background State Snapshot Safety Service.
 *
 * Periodically captures a sanitized, secret-stripped snapshot of platform state,
 * uploads it to the pluggable path-confined Object Storage adapter with SHA-256
 * checksums, maintains a persistent chronological snapshot index, and enforces
 * bounded retention pruning.
 */
export class PeriodicSnapshotService {
  private intervalMs: number;
  private maxRetention: number;
  private readonly indexDir: string;
  private readonly indexPath: string;
  private readonly getStorageFn: () => IObjectStorageProvider;
  private readonly getJobQueueFn: () => IBackgroundJobQueue;

  private timer: ReturnType<typeof setInterval> | null = null;
  private initialTimer: ReturnType<typeof setTimeout> | null = null;
  private captureInFlight: Promise<StateSnapshotIndexEntry> | null = null;
  private jobHandlerRegistered = false;

  private indexDoc: SnapshotIndexDocument;
  private lastError: string | null = null;
  private consecutiveFailures = 0;
  private nextScheduledAt: string | null = null;

  constructor(options: PeriodicSnapshotOptions = {}) {
    this.intervalMs =
      typeof options.intervalMs === 'number' && Number.isFinite(options.intervalMs)
        ? Math.max(250, Math.floor(options.intervalMs))
        : parseEnvPositiveInt(process.env.SNAPSHOT_INTERVAL_MS, DEFAULT_INTERVAL_MS, 5_000, 24 * 60 * 60 * 1000);

    this.maxRetention =
      typeof options.maxRetention === 'number' && Number.isFinite(options.maxRetention)
        ? Math.max(1, Math.min(500, Math.floor(options.maxRetention)))
        : parseEnvPositiveInt(process.env.SNAPSHOT_MAX_RETENTION, DEFAULT_MAX_RETENTION, 1, 500);

    this.indexDir = path.resolve(
      options.indexDir || path.join(process.env.SUCCEZO_WAL_PATH ? path.dirname(process.env.SUCCEZO_WAL_PATH) : path.join(process.cwd(), '.data'), 'objects', SNAPSHOT_TENANT_ID, SNAPSHOT_MODULE_ID)
    );
    this.indexPath = path.join(this.indexDir, 'snapshot-index.json');
    this.getStorageFn = options.storageProvider!;
    this.getJobQueueFn = options.jobQueueProvider!;

    this.indexDoc = this.loadIndexFromDisk();
  }

  private ensureIndexDir(): void {
    if (!fs.existsSync(this.indexDir)) {
      fs.mkdirSync(this.indexDir, { recursive: true });
    }
  }

  private loadIndexFromDisk(): SnapshotIndexDocument {
    try {
      if (fs.existsSync(this.indexPath)) {
        const raw = fs.readFileSync(this.indexPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<SnapshotIndexDocument>;
        if (Array.isArray(parsed.entries)) {
          return {
            schemaVersion: '1.0',
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
            lastSequence:
              typeof parsed.lastSequence === 'number' && Number.isFinite(parsed.lastSequence)
                ? parsed.lastSequence
                : parsed.entries.length,
            entries: parsed.entries,
          };
        }
      }
    } catch (err: any) {
      platformLogger.warn('Failed to parse existing snapshot index; starting fresh index', {
        indexPath: this.indexPath,
        error: err?.message,
      });
    }
    return {
      schemaVersion: '1.0',
      updatedAt: new Date().toISOString(),
      lastSequence: 0,
      entries: [],
    };
  }

  private persistIndexToDisk(): void {
    this.ensureIndexDir();
    this.indexDoc.updatedAt = new Date().toISOString();
    const tmpPath = `${this.indexPath}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.indexDoc, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.indexPath);
  }

  private ensureJobHandler(): void {
    if (this.jobHandlerRegistered) return;
    const queue = this.getJobQueueFn();
    queue.registerHandler(SNAPSHOT_MODULE_ID, SNAPSHOT_JOB_TYPE, async (job) => {
      const payload = (job.payload || {}) as Record<string, unknown>;
      const trigger = (payload.trigger as SnapshotTriggerSource) || 'scheduled';
      const actorUid = typeof payload.actorUid === 'string' ? payload.actorUid : undefined;
      const reason = typeof payload.reason === 'string' ? payload.reason : undefined;
      await this.executeSnapshotCapture({ trigger, actorUid, reason });
    });
    this.jobHandlerRegistered = true;
  }

  /**
   * Starts periodic background snapshot scheduling. Uses `.unref()` timers so it
   * never prevents clean Node.js process termination or delays server boot.
   */
  start(
    intervalMsOverride?: number,
    options: { runInitialSnapshot?: boolean; initialDelayMs?: number } = {}
  ): PeriodicSnapshotStatus {
    this.ensureJobHandler();

    if (typeof intervalMsOverride === 'number' && Number.isFinite(intervalMsOverride)) {
      this.intervalMs = Math.max(250, Math.floor(intervalMsOverride));
    }

    if (this.timer) {
      return this.getStatus();
    }

    this.nextScheduledAt = new Date(Date.now() + this.intervalMs).toISOString();
    this.timer = setInterval(() => {
      this.nextScheduledAt = new Date(Date.now() + this.intervalMs).toISOString();
      void this.triggerSnapshot({
        trigger: 'scheduled',
        reason: 'periodic-safety-interval',
      }).catch((err: any) => {
        platformLogger.warn('Scheduled state snapshot failed', {
          error: err?.message || 'Unknown snapshot error',
        });
      });
    }, this.intervalMs);
    this.timer.unref();

    const runInitial = options.runInitialSnapshot ?? true;
    const initialDelay = Math.max(0, options.initialDelayMs ?? 1500);
    if (runInitial) {
      this.initialTimer = setTimeout(() => {
        this.initialTimer = null;
        void this.triggerSnapshot({
          trigger: 'scheduled',
          reason: 'startup-baseline-safety-snapshot',
        }).catch(() => undefined);
      }, initialDelay);
      this.initialTimer.unref();
    }

    platformLogger.info('Periodic background state snapshot service started', {
      intervalMs: this.intervalMs,
      maxRetention: this.maxRetention,
      indexedSnapshots: this.indexDoc.entries.length,
    });

    return this.getStatus();
  }

  stop(): void {
    if (this.initialTimer) {
      clearTimeout(this.initialTimer);
      this.initialTimer = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.nextScheduledAt = null;
  }

  async triggerSnapshot(
    opts: { trigger?: SnapshotTriggerSource; actorUid?: string; reason?: string } = {}
  ): Promise<StateSnapshotIndexEntry> {
    this.ensureJobHandler();

    if (this.captureInFlight) {
      return this.captureInFlight;
    }

    const trigger: SnapshotTriggerSource = opts.trigger || 'manual';
    const capturePromise = this.executeSnapshotCapture({
      trigger,
      actorUid: opts.actorUid,
      reason: opts.reason,
    }).finally(() => {
      this.captureInFlight = null;
    });

    this.captureInFlight = capturePromise;
    return capturePromise;
  }

  private async executeSnapshotCapture(opts: {
    trigger: SnapshotTriggerSource;
    actorUid?: string;
    reason?: string;
  }): Promise<StateSnapshotIndexEntry> {
    try {
      const storage = this.getStorageFn();
      const snapshotPayload = persistence.exportSanitizedStateSnapshot();
      const sequence = this.indexDoc.lastSequence + 1;
      const snapshotId = `snap-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
      const fileName = `${snapshotId}.json`;

      const envelope = {
        snapshotId,
        sequence,
        trigger: opts.trigger,
        reason: opts.reason || 'state-safety-backup',
        capturedAt: snapshotPayload.capturedAt,
        state: snapshotPayload,
      };

      const serialized = JSON.stringify(envelope);
      const buffer = Buffer.from(serialized, 'utf8');
      const expectedSha256 = crypto.createHash('sha256').update(buffer).digest('hex');

      const stored = await storage.putObject({
        tenantId: SNAPSHOT_TENANT_ID,
        moduleId: SNAPSHOT_MODULE_ID,
        fileName,
        contentType: 'application/json',
        data: buffer,
      });

      const nonEmptyBucketCount = Object.values(snapshotPayload.bucketCounts).filter((c) => c > 0).length;

      const entry: StateSnapshotIndexEntry = {
        snapshotId,
        sequence,
        objectKey: stored.objectKey,
        sha256: stored.sha256 || expectedSha256,
        sizeBytes: stored.sizeBytes,
        trigger: opts.trigger,
        capturedAt: snapshotPayload.capturedAt,
        actorUid: opts.actorUid,
        reason: opts.reason,
        recordCount: snapshotPayload.totalRecords,
        bucketCount: nonEmptyBucketCount,
        bucketCounts: snapshotPayload.bucketCounts,
        storageProvider: storage.providerName,
        redactedSecrets: true,
      };

      this.indexDoc.lastSequence = sequence;
      this.indexDoc.entries.push(entry);

      await this.pruneExcessSnapshots(storage);
      this.persistIndexToDisk();

      this.lastError = null;
      this.consecutiveFailures = 0;

      // Also record an indexed entry in the persistence backupSnapshots bucket for cross-module visibility
      persistence.upsertInTenant('backupSnapshots', {
        id: snapshotId,
        tenantId: 'default-workspace',
        sequence,
        objectKey: entry.objectKey,
        sha256: entry.sha256,
        sizeBytes: entry.sizeBytes,
        trigger: entry.trigger,
        capturedAt: entry.capturedAt,
        recordCount: entry.recordCount,
        storageProvider: entry.storageProvider,
      });

      persistence.enqueueOutboxEvent(
        'default-workspace',
        'system.snapshot.captured',
        'snapshot',
        entry.snapshotId,
        {
          snapshotId: entry.snapshotId,
          sequence: entry.sequence,
          objectKey: entry.objectKey,
          sha256: entry.sha256,
          sizeBytes: entry.sizeBytes,
          recordCount: entry.recordCount,
          trigger: entry.trigger,
          storageProvider: entry.storageProvider,
        }
      );

      platformLogger.info('State safety snapshot captured and indexed', {
        snapshotId: entry.snapshotId,
        sequence: entry.sequence,
        objectKey: entry.objectKey,
        sizeBytes: entry.sizeBytes,
        recordCount: entry.recordCount,
        trigger: entry.trigger,
      });

      return entry;
    } catch (err: any) {
      this.consecutiveFailures += 1;
      this.lastError = err?.message || 'Snapshot capture failed';
      platformLogger.error('State safety snapshot capture failed', {
        trigger: opts.trigger,
        consecutiveFailures: this.consecutiveFailures,
        error: this.lastError,
      });
      throw err;
    }
  }

  private async pruneExcessSnapshots(storage: IObjectStorageProvider): Promise<void> {
    while (this.indexDoc.entries.length > this.maxRetention) {
      const oldest = this.indexDoc.entries.shift();
      if (!oldest) break;
      try {
        await storage.deleteObject({
          tenantId: SNAPSHOT_TENANT_ID,
          objectKey: oldest.objectKey,
        });
      } catch (err: any) {
        platformLogger.warn('Failed to delete pruned snapshot object', {
          snapshotId: oldest.snapshotId,
          objectKey: oldest.objectKey,
          error: err?.message,
        });
      }
    }
  }

  listSnapshots(limit = 50): StateSnapshotIndexEntry[] {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit || 50)));
    return [...this.indexDoc.entries].reverse().slice(0, safeLimit);
  }

  getSnapshotEntry(snapshotId: string): StateSnapshotIndexEntry | null {
    return this.indexDoc.entries.find((e) => e.snapshotId === snapshotId) || null;
  }

  async verifySnapshot(snapshotId: string): Promise<SnapshotVerificationResult | null> {
    const entry = this.getSnapshotEntry(snapshotId);
    if (!entry) return null;

    const storage = this.getStorageFn();
    const verifiedAt = new Date().toISOString();

    try {
      const data = await storage.getObject({
        tenantId: SNAPSHOT_TENANT_ID,
        objectKey: entry.objectKey,
      });
      if (!data) {
        return {
          ok: false,
          snapshotId: entry.snapshotId,
          objectKey: entry.objectKey,
          exists: false,
          checksumMatch: false,
          secretsStripped: false,
          expectedSha256: entry.sha256,
          actualSha256: null,
          sizeBytes: 0,
          verifiedAt,
          error: 'Snapshot object missing from storage',
        };
      }

      const actualSha256 = crypto.createHash('sha256').update(data).digest('hex');
      const checksumMatch = actualSha256 === entry.sha256;

      let secretsStripped = false;
      try {
        const parsed = JSON.parse(data.toString('utf8')) as {
          state?: { buckets?: Record<string, unknown> };
        };
        const buckets = parsed?.state?.buckets || {};
        secretsStripped =
          !Object.prototype.hasOwnProperty.call(buckets, 'credentials') &&
          !Object.prototype.hasOwnProperty.call(buckets, 'oauthSessions');
      } catch {
        secretsStripped = false;
      }

      return {
        ok: checksumMatch && secretsStripped,
        snapshotId: entry.snapshotId,
        objectKey: entry.objectKey,
        exists: true,
        checksumMatch,
        secretsStripped,
        expectedSha256: entry.sha256,
        actualSha256,
        sizeBytes: data.byteLength,
        verifiedAt,
      };
    } catch (err: any) {
      return {
        ok: false,
        snapshotId: entry.snapshotId,
        objectKey: entry.objectKey,
        exists: false,
        checksumMatch: false,
        secretsStripped: false,
        expectedSha256: entry.sha256,
        actualSha256: null,
        sizeBytes: 0,
        verifiedAt,
        error: err?.message || 'Verification failed',
      };
    }
  }

  getStatus(): PeriodicSnapshotStatus {
    const latest =
      this.indexDoc.entries.length > 0
        ? this.indexDoc.entries[this.indexDoc.entries.length - 1]
        : null;
    const storage = this.getStorageFn();

    return {
      running: this.timer !== null,
      intervalMs: this.intervalMs,
      maxRetention: this.maxRetention,
      storageProvider: storage.providerName,
      indexPath: this.indexPath,
      totalSnapshots: this.indexDoc.entries.length,
      lastSnapshotAt: latest?.capturedAt || null,
      lastSnapshotId: latest?.snapshotId || null,
      lastTrigger: latest?.trigger || null,
      lastError: this.lastError,
      consecutiveFailures: this.consecutiveFailures,
      nextScheduledAt: this.nextScheduledAt,
    };
  }
}
