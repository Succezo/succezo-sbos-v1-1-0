import {
  persistence,
  type TenantBucketKey,
  type TenantScopedRecord,
} from '../persistence';

export class ModuleOwnershipViolationError extends Error {
  public readonly statusCode = 403;
  public readonly code = 'MODULE_DATA_OWNERSHIP_VIOLATION';
  public readonly moduleId: string;
  public readonly requestedBucket: string;
  public readonly ownedBuckets: readonly string[];

  constructor(moduleId: string, requestedBucket: string, ownedBuckets: readonly string[]) {
    super(
      `Module '${moduleId}' is forbidden from accessing unowned data bucket '${requestedBucket}'. ` +
        `Owned buckets: [${ownedBuckets.join(', ')}]. Use published APIs or the CrossModuleEventBus instead.`
    );
    this.name = 'ModuleOwnershipViolationError';
    this.moduleId = moduleId;
    this.requestedBucket = requestedBucket;
    this.ownedBuckets = ownedBuckets;
  }
}

/**
 * Enforces strict database/data ownership boundaries per microservice module.
 * Each microservice receives a scoped repository authorized ONLY for its declared `ownedBuckets`.
 * Attempting to read or mutate another module's bucket throws `ModuleOwnershipViolationError`
 * and logs an immutable security audit entry.
 */
export class ScopedModuleRepository {
  public readonly moduleId: string;
  private readonly ownedBucketSet: ReadonlySet<TenantBucketKey>;
  public readonly ownedBuckets: readonly TenantBucketKey[];

  constructor(moduleId: string, ownedBuckets: readonly TenantBucketKey[]) {
    this.moduleId = moduleId;
    this.ownedBuckets = Object.freeze([...ownedBuckets]);
    this.ownedBucketSet = new Set(ownedBuckets);
  }

  private assertBucketOwned(bucket: TenantBucketKey, tenantId: string): void {
    if (!this.ownedBucketSet.has(bucket)) {
      persistence.appendAuditLog({
        tenantId,
        actorUid: `service:${this.moduleId}`,
        actorRole: 'system',
        actorType: 'system',
        capabilityId: 'platform.data_ownership.enforce',
        riskTier: 'tier_4_high_impact_approval',
        resourceType: 'DataBucket',
        resourceId: bucket,
        outcome: 'denied',
        detail: {
          code: 'MODULE_DATA_OWNERSHIP_VIOLATION',
          moduleId: this.moduleId,
          requestedBucket: bucket,
          ownedBuckets: this.ownedBuckets,
        },
      });
      throw new ModuleOwnershipViolationError(this.moduleId, bucket, this.ownedBuckets);
    }
  }

  list<T extends TenantScopedRecord>(bucket: TenantBucketKey, tenantId: string): T[] {
    this.assertBucketOwned(bucket, tenantId);
    return persistence.listByTenant<T>(bucket, tenantId);
  }

  get<T extends TenantScopedRecord>(
    bucket: TenantBucketKey,
    tenantId: string,
    id: string
  ): T | null {
    this.assertBucketOwned(bucket, tenantId);
    return persistence.getInTenant<T>(bucket, tenantId, id);
  }

  upsert<T extends TenantScopedRecord>(bucket: TenantBucketKey, record: T): T {
    this.assertBucketOwned(bucket, record.tenantId);
    return persistence.upsertInTenant<T>(bucket, record);
  }

  delete(bucket: TenantBucketKey, tenantId: string, id: string): boolean {
    this.assertBucketOwned(bucket, tenantId);
    return persistence.deleteInTenant(bucket, tenantId, id);
  }

  canAccess(bucket: TenantBucketKey): boolean {
    return this.ownedBucketSet.has(bucket);
  }

  enqueueOutboxEvent(
    tenantId: string,
    eventType: string,
    aggregateType: string,
    aggregateId: string,
    payload: Record<string, unknown>
  ) {
    return persistence.enqueueOutboxEvent(
      tenantId,
      eventType,
      aggregateType,
      aggregateId,
      payload
    );
  }

  checkIdempotency(tenantId: string, scope: string, key: string) {
    return persistence.checkIdempotency(tenantId, scope, key);
  }

  saveIdempotency(
    tenantId: string,
    scope: string,
    key: string,
    status: number,
    body: unknown
  ) {
    return persistence.saveIdempotency(tenantId, scope, key, status, body);
  }

  appendAuditLog(
    entry: Parameters<typeof persistence.appendAuditLog>[0]
  ) {
    return persistence.appendAuditLog(entry);
  }

  getPersistenceHealth() {
    return persistence.getHealth();
  }
}
