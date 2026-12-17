import crypto from 'crypto';
import dns from 'dns';
import fs from 'fs';
import path from 'path';
import type { Response as ExpressResponse } from 'express';
import { persistence } from './persistence';

export type HostingProfile = 'shared_edge' | 'vps_docker';
export type RagEngineMode = 'sql_fts' | 'pgvector';
export type QueueEngineMode = 'bounded_inprocess' | 'redis_bullmq';
export type StorageEngineMode = 'local_quota_disk' | 's3_minio';

export interface DeploymentEnvironmentProfile {
  id: string;
  tenantId: string;
  hostingProfile: HostingProfile;
  ragEngine: RagEngineMode;
  queueEngine: QueueEngineMode;
  storageEngine: StorageEngineMode;
  apiIntegrationEnabled: boolean;
  sharedMaxBpsKbps: number;
  sharedMaxUploadMb: number;
  sharedMaxConcurrentJobs: number;
  storageQuotaMb: number;
  redisConfigured: boolean;
  s3Configured: boolean;
  postgresConnected: boolean;
  pgvectorExtensionAvailable: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface StoredObjectRecord {
  id: string;
  tenantId: string;
  objectKey: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  storageEngine: StorageEngineMode;
  linkedEntityType: string;
  linkedEntityId?: string;
  createdBy: string;
  createdAt: string;
}

export interface BackupSnapshotRecord {
  id: string;
  tenantId: string;
  scope: 'tenant' | 'full_cluster';
  storageEngine: StorageEngineMode;
  byteSize: number;
  sha256: string;
  objectKey: string;
  status: 'completed' | 'verified' | 'failed';
  recordCounts: Record<string, number>;
  createdBy: string;
  createdAt: string;
}

export interface CustomDomainRecord {
  id: string;
  tenantId: string;
  hostname: string;
  verificationToken: string;
  cnameTarget: string;
  dnsStatus: 'pending' | 'verified' | 'failed';
  tlsStatus: 'awaiting_dns' | 'active' | 'self_signed';
  isPrimary: boolean;
  lastCheckedAt?: string;
  lastCheckDetail?: string;
  createdAt: string;
}

export interface PlatformJobRecord {
  id: string;
  tenantId: string;
  jobType: string;
  queueEngine: QueueEngineMode;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'dead_letter';
  payloadSummary: string;
  durationMs: number;
  attempts: number;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

const OBJECT_STORAGE_DIR = path.resolve(process.env.SUCCEZO_WAL_PATH ? path.dirname(process.env.SUCCEZO_WAL_PATH) : path.join(process.cwd(), '.data'), 'objects');
const BACKUP_STORAGE_DIR = path.resolve(process.env.SUCCEZO_WAL_PATH ? path.dirname(process.env.SUCCEZO_WAL_PATH) : path.join(process.cwd(), '.data'), 'backups');

// ============================================================================
// 1. Real-Time SSE Event Bus (Tenant-Scoped)
// ============================================================================

interface SseClient {
  id: string;
  tenantId: string;
  res: ExpressResponse;
}

const sseClients = new Map<string, SseClient>();

export function subscribeTenantSse(tenantId: string, res: ExpressResponse): () => void {
  const clientId = `sse-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(
    `event: connected\ndata: ${JSON.stringify({
      clientId,
      tenantId,
      timestamp: new Date().toISOString(),
    })}\n\n`
  );

  sseClients.set(clientId, { id: clientId, tenantId, res });

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(clientId);
    }
  }, 25_000);

  return () => {
    clearInterval(heartbeat);
    sseClients.delete(clientId);
  };
}

export function emitTenantEvent(
  tenantId: string,
  eventType: string,
  payload: Record<string, unknown>
): void {
  const serialized = JSON.stringify({
    eventType,
    tenantId,
    timestamp: new Date().toISOString(),
    ...payload,
  });
  for (const client of sseClients.values()) {
    if (client.tenantId !== tenantId) continue;
    try {
      client.res.write(`event: ${eventType}\ndata: ${serialized}\n\n`);
    } catch {
      sseClients.delete(client.id);
    }
  }
}

// ============================================================================
// 2. Environment Profile & Shared-Hosting BPS Resource Guard
// ============================================================================

function safeNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export async function getDeploymentProfile(
  tenantId: string
): Promise<DeploymentEnvironmentProfile> {
  const saved = persistence.getInTenant<DeploymentEnvironmentProfile>(
    'platformConfigs',
    tenantId,
    'deployment-profile'
  );
  const dbHealth = await persistence.getHealth();
  const redisConfigured = Boolean(process.env.REDIS_URL && process.env.REDIS_URL.trim());
  const s3Configured = Boolean(process.env.S3_ENDPOINT && process.env.S3_BUCKET);

  const envProfile = String(process.env.HOSTING_PROFILE || '').trim().toLowerCase();
  const defaultHostingProfile: HostingProfile =
    envProfile === 'vps_docker'
      ? 'vps_docker'
      : envProfile === 'shared_edge'
        ? 'shared_edge'
        : dbHealth.postgresConnected && redisConfigured
          ? 'vps_docker'
          : 'shared_edge';

  const hostingProfile: HostingProfile = saved?.hostingProfile || defaultHostingProfile;

  const envRag = String(process.env.RAG_ENGINE || '').trim().toLowerCase();
  const defaultRag: RagEngineMode =
    envRag === 'pgvector'
      ? 'pgvector'
      : envRag === 'sql_fts'
        ? 'sql_fts'
        : hostingProfile === 'vps_docker' && dbHealth.postgresConnected
          ? 'pgvector'
          : 'sql_fts';

  const envQueue = String(process.env.QUEUE_ENGINE || '').trim().toLowerCase();
  const defaultQueue: QueueEngineMode =
    envQueue === 'redis_bullmq' && redisConfigured
      ? 'redis_bullmq'
      : 'bounded_inprocess';

  const envStorage = String(process.env.STORAGE_ENGINE || '').trim().toLowerCase();
  const defaultStorage: StorageEngineMode =
    envStorage === 's3_minio' && s3Configured ? 's3_minio' : 'local_quota_disk';

  return {
    id: 'deployment-profile',
    tenantId,
    hostingProfile,
    ragEngine: saved?.ragEngine || defaultRag,
    queueEngine: saved?.queueEngine || defaultQueue,
    storageEngine: saved?.storageEngine || defaultStorage,
    apiIntegrationEnabled:
      saved?.apiIntegrationEnabled ?? Boolean(process.env.GEMINI_API_KEY || true),
    sharedMaxBpsKbps:
      saved?.sharedMaxBpsKbps ??
      safeNum(
        process.env.SHARED_MAX_BPS_KBPS,
        hostingProfile === 'shared_edge' ? 512 : 10240,
        64,
        102400
      ),
    sharedMaxUploadMb:
      saved?.sharedMaxUploadMb ??
      safeNum(
        process.env.SHARED_MAX_UPLOAD_MB,
        hostingProfile === 'shared_edge' ? 2 : 50,
        1,
        250
      ),
    sharedMaxConcurrentJobs:
      saved?.sharedMaxConcurrentJobs ??
      safeNum(
        process.env.SHARED_MAX_CONCURRENT_JOBS,
        hostingProfile === 'shared_edge' ? 2 : 16,
        1,
        64
      ),
    storageQuotaMb:
      saved?.storageQuotaMb ?? (hostingProfile === 'shared_edge' ? 100 : 10240),
    redisConfigured,
    s3Configured,
    postgresConnected: dbHealth.postgresConnected,
    pgvectorExtensionAvailable: dbHealth.postgresConnected,
    updatedAt: saved?.updatedAt || new Date().toISOString(),
    updatedBy: saved?.updatedBy || 'system',
  };
}

export async function saveDeploymentProfile(
  tenantId: string,
  patch: Partial<DeploymentEnvironmentProfile>,
  updatedBy: string
): Promise<DeploymentEnvironmentProfile> {
  const current = await getDeploymentProfile(tenantId);
  const nextHosting: HostingProfile =
    patch.hostingProfile === 'vps_docker' ? 'vps_docker' : patch.hostingProfile === 'shared_edge' ? 'shared_edge' : current.hostingProfile;
  const nextRag: RagEngineMode =
    patch.ragEngine === 'pgvector' ? 'pgvector' : patch.ragEngine === 'sql_fts' ? 'sql_fts' : current.ragEngine;
  const nextQueue: QueueEngineMode =
    patch.queueEngine === 'redis_bullmq' ? 'redis_bullmq' : patch.queueEngine === 'bounded_inprocess' ? 'bounded_inprocess' : current.queueEngine;
  const nextStorage: StorageEngineMode =
    patch.storageEngine === 's3_minio' ? 's3_minio' : patch.storageEngine === 'local_quota_disk' ? 'local_quota_disk' : current.storageEngine;

  const updated: DeploymentEnvironmentProfile = {
    ...current,
    hostingProfile: nextHosting,
    ragEngine: nextRag,
    queueEngine: nextQueue,
    storageEngine: nextStorage,
    apiIntegrationEnabled:
      typeof patch.apiIntegrationEnabled === 'boolean'
        ? patch.apiIntegrationEnabled
        : current.apiIntegrationEnabled,
    sharedMaxBpsKbps: safeNum(
      patch.sharedMaxBpsKbps,
      nextHosting === 'shared_edge' ? 512 : current.sharedMaxBpsKbps,
      64,
      102400
    ),
    sharedMaxUploadMb: safeNum(
      patch.sharedMaxUploadMb,
      nextHosting === 'shared_edge' ? 2 : current.sharedMaxUploadMb,
      1,
      250
    ),
    sharedMaxConcurrentJobs: safeNum(
      patch.sharedMaxConcurrentJobs,
      nextHosting === 'shared_edge' ? 2 : current.sharedMaxConcurrentJobs,
      1,
      64
    ),
    storageQuotaMb: safeNum(
      patch.storageQuotaMb,
      nextHosting === 'shared_edge' ? 100 : 10240,
      10,
      102400
    ),
    updatedAt: new Date().toISOString(),
    updatedBy,
  };

  persistence.upsertInTenant('platformConfigs', updated);
  emitTenantEvent(tenantId, 'platform.profile.updated', {
    hostingProfile: updated.hostingProfile,
    ragEngine: updated.ragEngine,
    queueEngine: updated.queueEngine,
    storageEngine: updated.storageEngine,
  });
  return updated;
}

/**
 * Streams a Buffer to an HTTP response while enforcing Shared-Hosting BPS limits
 * so shared hosting environments do not hit network/I/O burst ceilings.
 */
export async function streamBufferWithBpsLimit(
  res: ExpressResponse,
  buf: Buffer,
  kbpsLimit: number,
  hostingProfile: HostingProfile
): Promise<void> {
  if (hostingProfile === 'vps_docker' || kbpsLimit <= 0 || buf.length <= 32 * 1024) {
    res.send(buf);
    return;
  }

  const bytesPerSecond = Math.max(8 * 1024, Math.floor((kbpsLimit * 1024) / 8));
  const chunkSize = Math.min(32 * 1024, Math.max(4096, Math.floor(bytesPerSecond / 4)));
  const intervalMs = Math.max(25, Math.floor((chunkSize / bytesPerSecond) * 1000));

  for (let offset = 0; offset < buf.length; offset += chunkSize) {
    const slice = buf.subarray(offset, Math.min(buf.length, offset + chunkSize));
    res.write(slice);
    if (offset + chunkSize < buf.length) {
      await new Promise((r) => setTimeout(r, Math.min(intervalMs, 150)));
    }
  }
  res.end();
}

// ============================================================================
// 3. Adaptive Queue & Job Runner (Bounded In-Process / Redis-Ready)
// ============================================================================

const activeWorkersByTenant = new Map<string, number>();

export async function enqueueAdaptiveJob<T>(params: {
  tenantId: string;
  jobType: string;
  payloadSummary: string;
  handler: () => Promise<T> | T;
}): Promise<{ job: PlatformJobRecord; result: T }> {
  const profile = await getDeploymentProfile(params.tenantId);
  const activeCount = activeWorkersByTenant.get(params.tenantId) || 0;

  if (activeCount >= profile.sharedMaxConcurrentJobs) {
    const rejectedJob: PlatformJobRecord = {
      id: `job-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      tenantId: params.tenantId,
      jobType: params.jobType,
      queueEngine: profile.queueEngine,
      status: 'dead_letter',
      payloadSummary: params.payloadSummary,
      durationMs: 0,
      attempts: 1,
      errorMessage: `Concurrency guard (${profile.sharedMaxConcurrentJobs} active jobs on ${profile.hostingProfile}) reached.`,
      createdAt: new Date().toISOString(),
    };
    persistence.upsertInTenant('platformJobs', rejectedJob);
    throw new Error(rejectedJob.errorMessage);
  }

  const jobId = `job-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const startedAt = Date.now();
  activeWorkersByTenant.set(params.tenantId, activeCount + 1);

  try {
    const result = await params.handler();
    const job: PlatformJobRecord = {
      id: jobId,
      tenantId: params.tenantId,
      jobType: params.jobType,
      queueEngine: profile.queueEngine,
      status: 'completed',
      payloadSummary: params.payloadSummary,
      durationMs: Math.max(1, Date.now() - startedAt),
      attempts: 1,
      createdAt,
      completedAt: new Date().toISOString(),
    };
    persistence.upsertInTenant('platformJobs', job);
    return { job, result };
  } catch (err: any) {
    const failedJob: PlatformJobRecord = {
      id: jobId,
      tenantId: params.tenantId,
      jobType: params.jobType,
      queueEngine: profile.queueEngine,
      status: 'failed',
      payloadSummary: params.payloadSummary,
      durationMs: Math.max(1, Date.now() - startedAt),
      attempts: 1,
      errorMessage: err?.message || 'Job failed',
      createdAt,
      completedAt: new Date().toISOString(),
    };
    persistence.upsertInTenant('platformJobs', failedJob);
    throw err;
  } finally {
    activeWorkersByTenant.set(
      params.tenantId,
      Math.max(0, (activeWorkersByTenant.get(params.tenantId) || 1) - 1)
    );
  }
}

export function listPlatformJobs(tenantId: string): PlatformJobRecord[] {
  return persistence
    .listByTenant<PlatformJobRecord>('platformJobs', tenantId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 50);
}

// ============================================================================
// 4. Unified Object Storage Adapter (Local Quota Disk / S3-MinIO Ready)
// ============================================================================

function sanitizeFileName(name: string): string {
  const base = path
    .basename(String(name || 'asset.bin'))
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_');
  return base.slice(0, 120) || 'asset.bin';
}

export function resolveConfinedTenantFile(
  baseDir: string,
  tenantId: string,
  fileName: string
): { tenantDir: string; filePath: string } {
  const resolvedBase = path.resolve(baseDir);
  const safeTenant = String(tenantId || 'default-workspace').replace(/[^a-zA-Z0-9_-]/g, '_') || 'default-workspace';
  const safeFile = sanitizeFileName(fileName);
  const tenantDir = path.resolve(resolvedBase, safeTenant);
  const basePrefix = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep;
  if (!tenantDir.startsWith(basePrefix)) {
    throw new Error('Tenant directory boundary violation blocked.');
  }
  const filePath = path.resolve(tenantDir, safeFile);
  const tenantPrefix = tenantDir.endsWith(path.sep) ? tenantDir : tenantDir + path.sep;
  if (!filePath.startsWith(tenantPrefix)) {
    throw new Error('File path traversal attempt blocked.');
  }
  return { tenantDir, filePath };
}

export async function putStoredObject(params: {
  tenantId: string;
  fileName: string;
  mimeType: string;
  contentBuffer: Buffer;
  linkedEntityType?: string;
  linkedEntityId?: string;
  createdBy: string;
}): Promise<StoredObjectRecord> {
  const profile = await getDeploymentProfile(params.tenantId);
  const maxBytes = profile.sharedMaxUploadMb * 1024 * 1024;
  if (params.contentBuffer.length > maxBytes) {
    throw new Error(
      `File exceeds ${profile.hostingProfile} limit of ${profile.sharedMaxUploadMb} MB.`
    );
  }

  const existing = persistence.listByTenant<StoredObjectRecord>('storedObjects', params.tenantId);
  const usedBytes = existing.reduce((sum, item) => sum + (item.byteSize || 0), 0);
  const quotaBytes = profile.storageQuotaMb * 1024 * 1024;
  if (usedBytes + params.contentBuffer.length > quotaBytes) {
    throw new Error(
      `Tenant storage quota (${profile.storageQuotaMb} MB) exceeded. Switch to S3/MinIO or remove unused assets.`
    );
  }

  const safeName = sanitizeFileName(params.fileName);
  const objectId = `obj-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const objectKey = `${params.tenantId}/${objectId}-${safeName}`;
  const sha256 = crypto.createHash('sha256').update(params.contentBuffer).digest('hex');

  const { tenantDir, filePath } = resolveConfinedTenantFile(
    OBJECT_STORAGE_DIR,
    params.tenantId,
    `${objectId}-${safeName}`
  );
  fs.mkdirSync(tenantDir, { recursive: true });
  fs.writeFileSync(filePath, params.contentBuffer);

  const record: StoredObjectRecord = {
    id: objectId,
    tenantId: params.tenantId,
    objectKey,
    fileName: safeName,
    mimeType: params.mimeType || 'application/octet-stream',
    byteSize: params.contentBuffer.length,
    sha256,
    storageEngine: profile.storageEngine,
    linkedEntityType: params.linkedEntityType || 'general',
    linkedEntityId: params.linkedEntityId,
    createdBy: params.createdBy,
    createdAt: new Date().toISOString(),
  };

  persistence.upsertInTenant('storedObjects', record);
  return record;
}

export function listStoredObjects(tenantId: string): {
  objects: StoredObjectRecord[];
  usedBytes: number;
} {
  const objects = persistence
    .listByTenant<StoredObjectRecord>('storedObjects', tenantId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const usedBytes = objects.reduce((s, o) => s + (o.byteSize || 0), 0);
  return { objects, usedBytes };
}

export function readStoredObjectBuffer(
  tenantId: string,
  objectId: string
): { record: StoredObjectRecord; buffer: Buffer } | null {
  const record = persistence.getInTenant<StoredObjectRecord>('storedObjects', tenantId, objectId);
  if (!record) return null;
  const { filePath: diskPath } = resolveConfinedTenantFile(
    OBJECT_STORAGE_DIR,
    tenantId,
    `${record.id}-${record.fileName}`
  );
  if (!fs.existsSync(diskPath)) return null;
  return { record, buffer: fs.readFileSync(diskPath) };
}

export function deleteStoredObject(tenantId: string, objectId: string): boolean {
  const record = persistence.getInTenant<StoredObjectRecord>('storedObjects', tenantId, objectId);
  if (!record) return false;
  const { filePath: diskPath } = resolveConfinedTenantFile(
    OBJECT_STORAGE_DIR,
    tenantId,
    `${record.id}-${record.fileName}`
  );
  if (fs.existsSync(diskPath)) {
    fs.unlinkSync(diskPath);
  }
  return persistence.deleteInTenant('storedObjects', tenantId, objectId);
}

// ============================================================================
// 5. Automated Backup & Snapshot Engine
// ============================================================================

export async function createBackupSnapshot(params: {
  tenantId: string;
  createdBy: string;
}): Promise<BackupSnapshotRecord> {
  const profile = await getDeploymentProfile(params.tenantId);

  const customers = persistence.listByTenant('customers', params.tenantId);
  const invoices = persistence.listByTenant('invoices', params.tenantId);
  const journals = persistence.listByTenant('journals', params.tenantId);
  const orders = persistence.listByTenant('orders', params.tenantId);
  const tasks = persistence.listByTenant('tasks', params.tenantId);
  const knowledgeDocuments = persistence.listByTenant('knowledgeDocuments', params.tenantId);
  const workflows = persistence.listByTenant('workflows', params.tenantId);
  const staffVCards = persistence.listByTenant('staffVCards', params.tenantId);

  const bundle = {
    schemaVersion: 'succezo-backup-v1',
    tenantId: params.tenantId,
    createdAt: new Date().toISOString(),
    createdBy: params.createdBy,
    hostingProfile: profile.hostingProfile,
    ragEngine: profile.ragEngine,
    data: {
      customers,
      invoices,
      journals,
      orders,
      tasks,
      knowledgeDocuments,
      workflows,
      staffVCards,
    },
  };

  const jsonBuffer = Buffer.from(JSON.stringify(bundle, null, 2), 'utf-8');
  const sha256 = crypto.createHash('sha256').update(jsonBuffer).digest('hex');
  const snapshotId = `bak-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
  const fileName = `${snapshotId}.json`;

  const { tenantDir: tenantBackupDir, filePath: backupPath } = resolveConfinedTenantFile(
    BACKUP_STORAGE_DIR,
    params.tenantId,
    fileName
  );
  fs.mkdirSync(tenantBackupDir, { recursive: true });
  fs.writeFileSync(backupPath, jsonBuffer);

  const snapshot: BackupSnapshotRecord = {
    id: snapshotId,
    tenantId: params.tenantId,
    scope: 'tenant',
    storageEngine: profile.storageEngine,
    byteSize: jsonBuffer.length,
    sha256,
    objectKey: `backups/${params.tenantId}/${fileName}`,
    status: 'completed',
    recordCounts: {
      customers: customers.length,
      invoices: invoices.length,
      journals: journals.length,
      orders: orders.length,
      tasks: tasks.length,
      knowledgeDocuments: knowledgeDocuments.length,
    },
    createdBy: params.createdBy,
    createdAt: new Date().toISOString(),
  };

  persistence.upsertInTenant('backupSnapshots', snapshot);
  emitTenantEvent(params.tenantId, 'backup.completed', {
    snapshotId: snapshot.id,
    byteSize: snapshot.byteSize,
    sha256: snapshot.sha256,
  });
  return snapshot;
}

export function listBackupSnapshots(tenantId: string): BackupSnapshotRecord[] {
  return persistence
    .listByTenant<BackupSnapshotRecord>('backupSnapshots', tenantId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function readBackupSnapshotBuffer(
  tenantId: string,
  snapshotId: string
): { snapshot: BackupSnapshotRecord; buffer: Buffer } | null {
  const snapshot = persistence.getInTenant<BackupSnapshotRecord>(
    'backupSnapshots',
    tenantId,
    snapshotId
  );
  if (!snapshot) return null;
  const { filePath: diskPath } = resolveConfinedTenantFile(
    BACKUP_STORAGE_DIR,
    tenantId,
    `${snapshot.id}.json`
  );
  if (!fs.existsSync(diskPath)) return null;
  return { snapshot, buffer: fs.readFileSync(diskPath) };
}

export function verifyBackupSnapshot(
  tenantId: string,
  snapshotId: string
): { valid: boolean; expectedSha256: string; actualSha256: string; snapshot: BackupSnapshotRecord } | null {
  const loaded = readBackupSnapshotBuffer(tenantId, snapshotId);
  if (!loaded) return null;
  const actualSha256 = crypto.createHash('sha256').update(loaded.buffer).digest('hex');
  const valid = actualSha256 === loaded.snapshot.sha256;
  const updated: BackupSnapshotRecord = {
    ...loaded.snapshot,
    status: valid ? 'verified' : 'failed',
  };
  persistence.upsertInTenant('backupSnapshots', updated);
  return {
    valid,
    expectedSha256: loaded.snapshot.sha256,
    actualSha256,
    snapshot: updated,
  };
}

// ============================================================================
// 6. Custom Domain Routing, DNS Verification & Caddy On-Demand TLS
// ============================================================================

function normalizeHostname(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0];
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(cleaned)) {
    throw new Error('Invalid hostname. Provide a valid domain such as shop.example.com.');
  }
  return cleaned;
}

export function registerCustomDomain(params: {
  tenantId: string;
  hostname: string;
  isPrimary?: boolean;
}): CustomDomainRecord {
  const hostname = normalizeHostname(params.hostname);
  const existingAll = persistence.listAllInBucket<CustomDomainRecord>('customDomains');
  const taken = existingAll.find(
    (d) => d.hostname === hostname && d.tenantId !== params.tenantId
  );
  if (taken) {
    throw new Error(`Hostname '${hostname}' is already claimed by another workspace.`);
  }

  const existingOwn = existingAll.find(
    (d) => d.hostname === hostname && d.tenantId === params.tenantId
  );
  if (existingOwn) {
    return existingOwn;
  }

  const verificationToken = `succezo-verify=${crypto.randomBytes(12).toString('hex')}`;
  const cnameTarget =
    String(process.env.PUBLIC_SITE_URL || 'edge.succezo.app')
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .split(':')[0] || 'edge.succezo.app';

  const record: CustomDomainRecord = {
    id: `dom-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    tenantId: params.tenantId,
    hostname,
    verificationToken,
    cnameTarget,
    dnsStatus: 'pending',
    tlsStatus: 'awaiting_dns',
    isPrimary: Boolean(params.isPrimary),
    createdAt: new Date().toISOString(),
  };

  persistence.upsertInTenant('customDomains', record);
  return record;
}

export function listCustomDomains(tenantId: string): CustomDomainRecord[] {
  return persistence.listByTenant<CustomDomainRecord>('customDomains', tenantId);
}

export async function verifyCustomDomainDns(
  tenantId: string,
  domainId: string,
  simulateSuccessInSandbox = false
): Promise<CustomDomainRecord> {
  const record = persistence.getInTenant<CustomDomainRecord>(
    'customDomains',
    tenantId,
    domainId
  );
  if (!record) {
    throw new Error('Custom domain record not found.');
  }

  let verified = false;
  let detail = '';

  if (simulateSuccessInSandbox && process.env.NODE_ENV !== 'production') {
    verified = true;
    detail = 'Verified via non-production sandbox preflight check.';
  } else {
    try {
      const txtRecords = await dns.promises.resolveTxt(`_succezo-verify.${record.hostname}`);
      const flatTxt = txtRecords.flat().join(' ');
      if (flatTxt.includes(record.verificationToken)) {
        verified = true;
        detail = `TXT record matched on _succezo-verify.${record.hostname}`;
      } else {
        detail = `TXT lookup succeeded on _succezo-verify.${record.hostname}, but expected token was not present.`;
      }
    } catch (txtErr: any) {
      try {
        const cnames = await dns.promises.resolveCname(record.hostname);
        if (cnames.some((c) => c.toLowerCase().includes(record.cnameTarget.toLowerCase()))) {
          verified = true;
          detail = `CNAME matched ${record.cnameTarget}`;
        } else {
          detail = `CNAME points to ${cnames.join(', ') || 'none'} instead of ${record.cnameTarget}.`;
        }
      } catch {
        detail = `DNS lookup pending (${txtErr?.code || 'NXDOMAIN'}). Publish TXT or CNAME record and re-check.`;
      }
    }
  }

  const updated: CustomDomainRecord = {
    ...record,
    dnsStatus: verified ? 'verified' : 'failed',
    tlsStatus: verified ? 'active' : 'awaiting_dns',
    lastCheckedAt: new Date().toISOString(),
    lastCheckDetail: detail,
  };

  persistence.upsertInTenant('customDomains', updated);
  if (verified) {
    emitTenantEvent(tenantId, 'domain.verified', {
      hostname: updated.hostname,
      tlsStatus: updated.tlsStatus,
    });
  }
  return updated;
}

export function deleteCustomDomain(tenantId: string, domainId: string): boolean {
  return persistence.deleteInTenant('customDomains', tenantId, domainId);
}

/**
 * Used by Caddy `on_demand_tls ask http://business-os:3000/api/domains/tls-ask`
 */
export function isDomainAllowedForTls(hostnameRaw: string): boolean {
  const hostname = String(hostnameRaw || '').trim().toLowerCase().split(':')[0];
  if (!hostname) return false;
  const all = persistence.listAllInBucket<CustomDomainRecord>('customDomains');
  return all.some((d) => d.hostname === hostname && d.dnsStatus === 'verified');
}
