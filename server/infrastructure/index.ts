import { persistence } from '../persistence';
import { crossModuleEventBus } from '../services/crossModuleEventBus';
import { InMemoryCacheAdapter, type ICacheProvider } from './cache';
import { InProcessJobQueue, type IBackgroundJobQueue } from './jobQueue';
import { platformLogger, type ILogger } from './logger';
import { ScopedModuleRepository } from './repository';
import { PeriodicSnapshotService, type PeriodicSnapshotStatus } from './snapshotService';
import { LocalObjectStorageAdapter, type IObjectStorageProvider } from './storage';
import type { TenantBucketKey } from '../persistence';

export interface PlatformInfrastructure {
  readonly logger: ILogger;
  readonly eventBus: typeof crossModuleEventBus;
  readonly persistence: typeof persistence;
  readonly snapshots: PeriodicSnapshotService;
  getCache(): ICacheProvider;
  setCacheProvider(provider: ICacheProvider): void;
  getStorage(): IObjectStorageProvider;
  setStorageProvider(provider: IObjectStorageProvider): void;
  getJobQueue(): IBackgroundJobQueue;
  setJobQueueProvider(provider: IBackgroundJobQueue): void;
  createScopedRepository(moduleId: string, ownedBuckets: readonly TenantBucketKey[]): ScopedModuleRepository;
  getHealthSnapshot(): Promise<{
    healthy: boolean;
    persistence: Awaited<ReturnType<typeof persistence.getHealth>>;
    cache: Awaited<ReturnType<ICacheProvider['healthCheck']>>;
    storage: Awaited<ReturnType<IObjectStorageProvider['healthCheck']>>;
    jobQueue: Awaited<ReturnType<IBackgroundJobQueue['healthCheck']>>;
    snapshots: PeriodicSnapshotStatus;
  }>;
}

class PlatformInfrastructureContainer implements PlatformInfrastructure {
  public readonly logger = platformLogger;
  public readonly eventBus = crossModuleEventBus;
  public readonly persistence = persistence;

  private cacheProvider: ICacheProvider = new InMemoryCacheAdapter();
  private storageProvider: IObjectStorageProvider = new LocalObjectStorageAdapter();
  private jobQueueProvider: IBackgroundJobQueue = new InProcessJobQueue();

  public readonly snapshots: PeriodicSnapshotService = new PeriodicSnapshotService({
    storageProvider: () => this.storageProvider,
    jobQueueProvider: () => this.jobQueueProvider,
  });

  getCache(): ICacheProvider {
    return this.cacheProvider;
  }

  setCacheProvider(provider: ICacheProvider): void {
    this.cacheProvider = provider;
    this.logger.info('Cache infrastructure adapter switched', { provider: provider.providerName });
  }

  getStorage(): IObjectStorageProvider {
    return this.storageProvider;
  }

  setStorageProvider(provider: IObjectStorageProvider): void {
    this.storageProvider = provider;
    this.logger.info('Storage infrastructure adapter switched', { provider: provider.providerName });
  }

  getJobQueue(): IBackgroundJobQueue {
    return this.jobQueueProvider;
  }

  setJobQueueProvider(provider: IBackgroundJobQueue): void {
    this.jobQueueProvider = provider;
    this.logger.info('Job queue infrastructure adapter switched', { provider: provider.providerName });
  }

  createScopedRepository(
    moduleId: string,
    ownedBuckets: readonly TenantBucketKey[]
  ): ScopedModuleRepository {
    return new ScopedModuleRepository(moduleId, ownedBuckets);
  }

  async getHealthSnapshot() {
    const [dbHealth, cacheHealth, storageHealth, jobHealth] = await Promise.all([
      this.persistence.getHealth(),
      this.cacheProvider.healthCheck(),
      this.storageProvider.healthCheck(),
      this.jobQueueProvider.healthCheck(),
    ]);

    return {
      healthy: dbHealth.ready && cacheHealth.healthy && storageHealth.healthy && jobHealth.healthy,
      persistence: dbHealth,
      cache: cacheHealth,
      storage: storageHealth,
      jobQueue: jobHealth,
      snapshots: this.snapshots.getStatus(),
    };
  }
}

export const infrastructure: PlatformInfrastructure = new PlatformInfrastructureContainer();
export const snapshotService: PeriodicSnapshotService = infrastructure.snapshots;

export * from './logger';
export * from './cache';
export * from './storage';
export * from './jobQueue';
export * from './repository';
export * from './serviceAuth';
export * from './snapshotService';
