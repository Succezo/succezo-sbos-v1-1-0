import type { Router } from 'express';
import type {
  MicroserviceModuleDefinition,
  MicroserviceModuleManifest,
  ModuleMigration,
  ModuleRuntimeContext,
} from '../../platform/registry/types';

/**
 * Standardized factory for constructing independent Microservice Module Definitions.
 * Ensures every module exposes uniform lifecycle hooks, baseline schema migration tracking,
 * scoped repository verification, and standardized health telemetry.
 */
export function createStandardDomainModule(params: {
  manifest: MicroserviceModuleManifest;
  createRouter: (ctx: ModuleRuntimeContext) => Router;
  createRootRouter?: (ctx: ModuleRuntimeContext) => Router;
  migrations?: ModuleMigration[];
  healthCheck?: (ctx: ModuleRuntimeContext) => Promise<Record<string, unknown>> | Record<string, unknown>;
}): MicroserviceModuleDefinition {
  const baselineMigration: ModuleMigration = {
    version: params.manifest.version,
    name: `init-${params.manifest.id}-ownership-schema`,
    up: (ctx) => {
      ctx.logger.debug('Applied module ownership baseline migration', {
        ownedBuckets: params.manifest.ownedBuckets,
      });
    },
    down: (ctx) => {
      ctx.logger.debug('Reverted module ownership baseline migration', {
        ownedBuckets: params.manifest.ownedBuckets,
      });
    },
  };

  return {
    manifest: params.manifest,
    migrations:
      params.migrations && params.migrations.length > 0
        ? params.migrations
        : [baselineMigration],
    createRouter: params.createRouter,
    createRootRouter: params.createRootRouter,
    healthCheck:
      params.healthCheck ||
      ((ctx) => ({
        status: 'healthy',
        moduleId: ctx.moduleId,
        version: ctx.version,
        ownedBuckets: ctx.repository.ownedBuckets,
        mountPrefixes: params.manifest.contract.mountPrefixes,
      })),
    onInstall: (ctx) => {
      ctx.logger.info('Microservice module installed', {
        version: ctx.version,
        ownedBuckets: params.manifest.ownedBuckets,
      });
    },
    onActivate: (ctx) => {
      ctx.logger.info('Microservice module activated', {
        version: ctx.version,
        mountPrefixes: params.manifest.contract.mountPrefixes,
      });
    },
    onDeactivate: (ctx) => {
      ctx.logger.info('Microservice module deactivated', {
        version: ctx.version,
      });
    },
    onUpgrade: (ctx, fromVersion, toVersion) => {
      ctx.logger.info('Microservice module upgraded', {
        fromVersion,
        toVersion,
      });
    },
    onRollback: (ctx, fromVersion, toVersion) => {
      ctx.logger.warn('Microservice module rolled back', {
        fromVersion,
        toVersion,
      });
    },
  };
}
