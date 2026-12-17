import type { ILogger, ScopedModuleRepository } from '../../infrastructure';
import type { TenantBucketKey, TenantScopedRecord } from '../../persistence';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

/**
 * Canonical contract descriptor exported by every microservice's `contract.ts`.
 * Ensures all 15 domain microservices expose an identical versioned API & event interface.
 */
export interface MicroserviceContractDescriptor {
  readonly moduleId: string;
  readonly apiVersion: string;
  readonly contractVersion: string;
  readonly mountPrefixes: readonly string[];
  readonly rootMounts?: readonly string[];
  readonly ownedBuckets: readonly TenantBucketKey[];
  readonly publishedEvents: readonly string[];
  readonly consumedEvents: readonly string[];
}

/**
 * Canonical health telemetry returned by every microservice's `service.ts`.
 */
export interface StandardServiceHealth {
  readonly status: 'healthy' | 'degraded';
  readonly moduleId: string;
  readonly version: string;
  readonly ownedBuckets: readonly TenantBucketKey[];
  readonly checkedAt: string;
  readonly [key: string]: unknown;
}

/**
 * Canonical Repository Base Class.
 * Wraps `ScopedModuleRepository` so every microservice enforces strict bucket ownership,
 * tenant isolation, idempotency, outbox publishing, and audit logging through ONE pattern.
 */
export class BaseMicroserviceRepository {
  public readonly moduleId: string;
  protected readonly scopedRepo: ScopedModuleRepository;

  constructor(ctx: ModuleRuntimeContext) {
    this.moduleId = ctx.moduleId;
    this.scopedRepo = ctx.repository;
  }

  public get ownedBuckets(): readonly TenantBucketKey[] {
    return this.scopedRepo.ownedBuckets;
  }

  public canAccess(bucket: TenantBucketKey): boolean {
    return this.scopedRepo.canAccess(bucket);
  }

  public list<T extends TenantScopedRecord>(bucket: TenantBucketKey, tenantId: string): T[] {
    return this.scopedRepo.list<T>(bucket, tenantId);
  }

  public get<T extends TenantScopedRecord>(
    bucket: TenantBucketKey,
    tenantId: string,
    id: string
  ): T | null {
    return this.scopedRepo.get<T>(bucket, tenantId, id);
  }

  public upsert<T extends TenantScopedRecord>(bucket: TenantBucketKey, record: T): T {
    return this.scopedRepo.upsert<T>(bucket, record);
  }

  public delete(bucket: TenantBucketKey, tenantId: string, id: string): boolean {
    return this.scopedRepo.delete(bucket, tenantId, id);
  }

  public enqueueOutboxEvent(
    tenantId: string,
    eventType: string,
    aggregateType: string,
    aggregateId: string,
    payload: Record<string, unknown>
  ) {
    return this.scopedRepo.enqueueOutboxEvent(
      tenantId,
      eventType,
      aggregateType,
      aggregateId,
      payload
    );
  }

  public checkIdempotency(tenantId: string, scope: string, key: string) {
    return this.scopedRepo.checkIdempotency(tenantId, scope, key);
  }

  public saveIdempotency(
    tenantId: string,
    scope: string,
    key: string,
    status: number,
    body: unknown
  ) {
    return this.scopedRepo.saveIdempotency(tenantId, scope, key, status, body);
  }

  public appendAuditLog(entry: Parameters<ScopedModuleRepository['appendAuditLog']>[0]) {
    return this.scopedRepo.appendAuditLog(entry);
  }

  public getPersistenceHealth() {
    return this.scopedRepo.getPersistenceHealth();
  }
}

/**
 * Canonical Domain Service Base Class.
 * Every microservice's `service.ts` extends this base to standardize runtime context access,
 * structured logging, event bus publication, S2S token issuance, and health reporting.
 */
export class BaseMicroserviceService<
  TRepo extends BaseMicroserviceRepository = BaseMicroserviceRepository,
> {
  public readonly moduleId: string;
  public readonly version: string;
  public readonly repository: TRepo;
  protected readonly ctx: ModuleRuntimeContext;
  protected readonly logger: ILogger;

  constructor(ctx: ModuleRuntimeContext, repository: TRepo) {
    this.ctx = ctx;
    this.moduleId = ctx.moduleId;
    this.version = ctx.version;
    this.repository = repository;
    this.logger = ctx.logger;
  }

  public getConfig(): Record<string, string | number | boolean> {
    return this.ctx.getConfig();
  }

  public get eventBus() {
    return this.ctx.infrastructure.eventBus;
  }

  public get cache() {
    return this.ctx.infrastructure.getCache();
  }

  public get storage() {
    return this.ctx.infrastructure.getStorage();
  }

  public get jobQueue() {
    return this.ctx.infrastructure.getJobQueue();
  }

  public issueServiceToken(targetModuleId: string, tenantId: string, scopes: string[]): string {
    return this.ctx.issueServiceToken(targetModuleId, tenantId, scopes);
  }

  public async getHealthTelemetry(): Promise<StandardServiceHealth> {
    return {
      status: 'healthy',
      moduleId: this.moduleId,
      version: this.version,
      ownedBuckets: this.repository.ownedBuckets,
      checkedAt: new Date().toISOString(),
    };
  }
}
