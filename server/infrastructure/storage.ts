import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface StoredObjectMetadata {
  objectKey: string;
  tenantId: string;
  moduleId: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

/**
 * Pluggable Object Storage Provider contract (local disk by default; S3 / GCS / R2 swappable).
 */
export interface IObjectStorageProvider {
  readonly providerName: string;
  putObject(params: {
    tenantId: string;
    moduleId: string;
    fileName: string;
    contentType: string;
    data: Buffer;
  }): Promise<StoredObjectMetadata>;
  getObject(params: { tenantId: string; objectKey: string }): Promise<Buffer | null>;
  deleteObject(params: { tenantId: string; objectKey: string }): Promise<boolean>;
  healthCheck(): Promise<{ healthy: boolean; provider: string; baseDir: string }>;
}

function sanitizeSegment(raw: string): string {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_');
  return clean || 'item';
}

export class LocalObjectStorageAdapter implements IObjectStorageProvider {
  public readonly providerName = 'local-confined-fs';
  private readonly baseDir: string;

  constructor(baseDir: string = path.resolve(process.env.SUCCEZO_WAL_PATH ? path.dirname(process.env.SUCCEZO_WAL_PATH) : path.join(process.cwd(), '.data'), 'objects')) {
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  private resolveConfinedPath(tenantId: string, objectKey: string): string {
    const safeTenant = sanitizeSegment(tenantId);
    const tenantRoot = path.resolve(this.baseDir, safeTenant);
    const resolved = path.resolve(tenantRoot, objectKey);
    const normalizedRoot = tenantRoot.endsWith(path.sep) ? tenantRoot : tenantRoot + path.sep;
    if (!resolved.startsWith(normalizedRoot)) {
      throw new Error('Path traversal attempt blocked by storage boundary.');
    }
    return resolved;
  }

  async putObject(params: {
    tenantId: string;
    moduleId: string;
    fileName: string;
    contentType: string;
    data: Buffer;
  }): Promise<StoredObjectMetadata> {
    const safeTenant = sanitizeSegment(params.tenantId);
    const safeModule = sanitizeSegment(params.moduleId);
    const safeFile = sanitizeSegment(params.fileName);
    const uniqueName = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}-${safeFile}`;
    const objectKey = path.posix.join(safeModule, uniqueName);
    const absPath = this.resolveConfinedPath(safeTenant, objectKey);

    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, params.data);

    const sha256 = crypto.createHash('sha256').update(params.data).digest('hex');
    return {
      objectKey,
      tenantId: safeTenant,
      moduleId: safeModule,
      contentType: params.contentType || 'application/octet-stream',
      sizeBytes: params.data.length,
      sha256,
      createdAt: new Date().toISOString(),
    };
  }

  async getObject(params: { tenantId: string; objectKey: string }): Promise<Buffer | null> {
    const absPath = this.resolveConfinedPath(params.tenantId, params.objectKey);
    if (!fs.existsSync(absPath)) return null;
    return fs.readFileSync(absPath);
  }

  async deleteObject(params: { tenantId: string; objectKey: string }): Promise<boolean> {
    const absPath = this.resolveConfinedPath(params.tenantId, params.objectKey);
    if (!fs.existsSync(absPath)) return false;
    fs.unlinkSync(absPath);
    return true;
  }

  async healthCheck(): Promise<{ healthy: boolean; provider: string; baseDir: string }> {
    return {
      healthy: fs.existsSync(this.baseDir),
      provider: this.providerName,
      baseDir: this.baseDir,
    };
  }
}
