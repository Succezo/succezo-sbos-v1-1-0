import type { Router } from 'express';
import type { PlatformInfrastructure, ScopedModuleRepository, ILogger } from '../../infrastructure';
import type { TenantBucketKey } from '../../persistence';
import type { ModuleServiceId } from '../../../src/modules/moduleRegistry';

export type ModuleLifecycleState =
  | 'registered'
  | 'installed'
  | 'active'
  | 'inactive'
  | 'upgrading'
  | 'degraded'
  | 'uninstalled';

export type ModuleDomainLayer =
  | 'platform-core'
  | 'intelligence'
  | 'commerce-revenue'
  | 'finance-ledger'
  | 'customer-engagement'
  | 'people-hrms'
  | 'operations-workflow'
  | 'supply-chain'
  | 'growth-reputation'
  | 'industry-verticals'
  | 'integrations-gateway';

export interface ModuleDependencySpec {
  moduleId: string;
  versionRange: string; // e.g., "^1.0.0", ">=1.0.0", "~1.2.0", "*"
  optional?: boolean;
}

export interface ModuleContractSpec {
  apiVersion: string; // e.g. "v1"
  contractVersion: string; // SemVer e.g. "1.0.0"
  mountPrefixes: string[]; // e.g. ['/crm', '/staff-vcards']
  publishedEvents: string[];
  consumedEvents: string[];
  /** Non-API public root paths (e.g. /robots.txt, /sitemap.xml, /auth/callback) */
  rootMounts?: string[];
}

export interface ModuleConfigFieldSchema {
  key: string;
  type: 'string' | 'number' | 'boolean';
  defaultValue: string | number | boolean;
  description: string;
  secret?: boolean;
}

export interface ModuleMigration {
  version: string; // SemVer or sequential tag e.g. "1.0.0"
  name: string;
  up(ctx: ModuleRuntimeContext): Promise<void> | void;
  down(ctx: ModuleRuntimeContext): Promise<void> | void;
}

export interface ModuleHealthReport {
  moduleId: string;
  version: string;
  state: ModuleLifecycleState;
  healthy: boolean;
  checkedAt: string;
  latencyMs: number;
  details?: Record<string, unknown>;
  error?: string;
}

export interface MicroserviceModuleManifest {
  id: string;
  name: string;
  version: string; // SemVer e.g. "1.0.0"
  description: string;
  domain: ModuleDomainLayer;
  ownerTeam: string;
  platformCompatibility: string; // SemVer range against platformEnv.platformVersion e.g. "^2.0.0"
  blueprintModuleIds: ModuleServiceId[];
  dependencies: ModuleDependencySpec[];
  permissions: string[];
  ownedBuckets: TenantBucketKey[];
  contract: ModuleContractSpec;
  configSchema: ModuleConfigFieldSchema[];
  critical?: boolean; // Critical core modules cannot be deactivated without explicit force
}

export interface ModuleRuntimeContext {
  readonly moduleId: string;
  readonly version: string;
  readonly infrastructure: PlatformInfrastructure;
  readonly repository: ScopedModuleRepository;
  readonly logger: ILogger;
  getConfig(): Record<string, string | number | boolean>;
  issueServiceToken(targetModuleId: string, tenantId: string, scopes: string[]): string;
}

export interface MicroserviceModuleDefinition {
  manifest: MicroserviceModuleManifest;
  migrations?: ModuleMigration[];
  createRouter(ctx: ModuleRuntimeContext): Router;
  createRootRouter?(ctx: ModuleRuntimeContext): Router;
  healthCheck?(ctx: ModuleRuntimeContext): Promise<Record<string, unknown>> | Record<string, unknown>;
  onInstall?(ctx: ModuleRuntimeContext): Promise<void> | void;
  onActivate?(ctx: ModuleRuntimeContext): Promise<void> | void;
  onDeactivate?(ctx: ModuleRuntimeContext): Promise<void> | void;
  onUpgrade?(
    ctx: ModuleRuntimeContext,
    fromVersion: string,
    toVersion: string
  ): Promise<void> | void;
  onRollback?(
    ctx: ModuleRuntimeContext,
    fromVersion: string,
    toVersion: string
  ): Promise<void> | void;
  onUninstall?(ctx: ModuleRuntimeContext): Promise<void> | void;
}

export interface ModuleLifecycleAuditEntry {
  id: string;
  timestamp: string;
  moduleId: string;
  action:
    | 'register'
    | 'install'
    | 'activate'
    | 'deactivate'
    | 'upgrade'
    | 'rollback'
    | 'replace'
    | 'uninstall'
    | 'config_update'
    | 'migration_up'
    | 'migration_down';
  actorUid: string;
  fromVersion?: string;
  toVersion?: string;
  fromState?: ModuleLifecycleState;
  toState?: ModuleLifecycleState;
  outcome: 'success' | 'rejected' | 'failed';
  reason?: string;
  metadata?: Record<string, unknown>;
}

export interface RegisteredModuleSnapshot {
  id: string;
  name: string;
  version: string;
  previousVersion?: string;
  description: string;
  domain: ModuleDomainLayer;
  ownerTeam: string;
  state: ModuleLifecycleState;
  critical: boolean;
  platformCompatibility: string;
  blueprintModuleIds: ModuleServiceId[];
  dependencies: ModuleDependencySpec[];
  dependents: string[];
  permissions: string[];
  ownedBuckets: TenantBucketKey[];
  contract: ModuleContractSpec;
  appliedMigrations: string[];
  config: Record<string, string | number | boolean>;
  installedAt?: string;
  activatedAt?: string;
  updatedAt: string;
}
