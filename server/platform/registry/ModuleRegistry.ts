import crypto from 'crypto';
import type { Router } from 'express';
import { platformEnv } from '../../config/env';
import {
  infrastructure,
  issueServiceToken,
  type PlatformInfrastructure,
  type ScopedModuleRepository,
} from '../../infrastructure';
import {
  compareSemVer,
  isContractBackwardCompatible,
  parseSemVer,
  satisfiesSemVer,
} from './semver';
import type {
  MicroserviceModuleDefinition,
  ModuleHealthReport,
  ModuleLifecycleAuditEntry,
  ModuleLifecycleState,
  ModuleRuntimeContext,
  RegisteredModuleSnapshot,
} from './types';

interface PreviousVersionCheckpoint {
  definition: MicroserviceModuleDefinition;
  config: Record<string, string | number | boolean>;
  appliedMigrations: string[];
  router: Router;
  rootRouter?: Router;
}

interface InternalModuleRecord {
  definition: MicroserviceModuleDefinition;
  state: ModuleLifecycleState;
  config: Record<string, string | number | boolean>;
  appliedMigrations: string[];
  repository: ScopedModuleRepository;
  router: Router;
  rootRouter?: Router;
  installedAt?: string;
  activatedAt?: string;
  updatedAt: string;
  history: PreviousVersionCheckpoint[];
}

export interface DependencyValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Centralized Module Registry and Lifecycle Management Engine.
 *
 * Manages registration, discovery, SemVer compatibility, dependency graphs,
 * lifecycle transitions (install/activate/deactivate/uninstall), version upgrades,
 * ordered migrations with rollback checkpoints, hot-swappable contract-safe module
 * replacement, configuration validation, health monitoring, and immutable audit logs.
 */
export class CentralModuleRegistry {
  private readonly modules = new Map<string, InternalModuleRecord>();
  private readonly auditLogs: ModuleLifecycleAuditEntry[] = [];
  private readonly maxAuditEntries = 1000;
  private readonly infra: PlatformInfrastructure;
  private readonly platformVersion: string;

  constructor(options?: {
    infrastructure?: PlatformInfrastructure;
    platformVersion?: string;
  }) {
    this.infra = options?.infrastructure || infrastructure;
    this.platformVersion = options?.platformVersion || platformEnv.platformVersion;
  }

  public getPlatformVersion(): string {
    return this.platformVersion;
  }

  private buildDefaultConfig(
    def: MicroserviceModuleDefinition
  ): Record<string, string | number | boolean> {
    const cfg: Record<string, string | number | boolean> = {};
    for (const field of def.manifest.configSchema) {
      cfg[field.key] = field.defaultValue;
    }
    return cfg;
  }

  private buildRuntimeContext(
    def: MicroserviceModuleDefinition,
    repository: ScopedModuleRepository,
    configGetter: () => Record<string, string | number | boolean>
  ): ModuleRuntimeContext {
    return {
      moduleId: def.manifest.id,
      version: def.manifest.version,
      infrastructure: this.infra,
      repository,
      logger: this.infra.logger.child({ moduleId: def.manifest.id }),
      getConfig: () => ({ ...configGetter() }),
      issueServiceToken: (targetModuleId, tenantId, scopes) =>
        issueServiceToken({
          callerModuleId: def.manifest.id,
          targetModuleId,
          tenantId,
          scopes,
        }),
    };
  }

  private recordAudit(
    entry: Omit<ModuleLifecycleAuditEntry, 'id' | 'timestamp'>
  ): ModuleLifecycleAuditEntry {
    const full: ModuleLifecycleAuditEntry = {
      id: `mod-aud-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.auditLogs.unshift(full);
    if (this.auditLogs.length > this.maxAuditEntries) {
      this.auditLogs.length = this.maxAuditEntries;
    }

    if (entry.actorUid !== 'system-bootstrap') {
      this.infra.persistence.appendAuditLog({
        tenantId: '__platform_registry__',
        actorUid: entry.actorUid,
        actorRole: 'superadmin',
        actorType: entry.actorUid === 'system' ? 'system' : 'human',
        capabilityId: `platform.registry.${entry.action}`,
        riskTier:
          entry.action === 'uninstall' || entry.action === 'upgrade' || entry.action === 'replace'
            ? 'tier_4_high_impact_approval'
            : 'tier_3_business_impacting',
        resourceType: 'MicroserviceModule',
        resourceId: entry.moduleId,
        outcome: entry.outcome === 'success' ? 'allowed' : 'denied',
        detail: {
          action: entry.action,
          fromVersion: entry.fromVersion,
          toVersion: entry.toVersion,
          fromState: entry.fromState,
          toState: entry.toState,
          reason: entry.reason,
          ...(entry.metadata || {}),
        },
      });
    }

    return full;
  }

  public validatePlatformCompatibility(def: MicroserviceModuleDefinition): {
    compatible: boolean;
    reason?: string;
  } {
    try {
      parseSemVer(def.manifest.version);
      parseSemVer(def.manifest.contract.contractVersion);
    } catch (err: any) {
      return { compatible: false, reason: err?.message || 'Invalid SemVer format.' };
    }

    const ok = satisfiesSemVer(this.platformVersion, def.manifest.platformCompatibility);
    if (!ok) {
      return {
        compatible: false,
        reason: `Module '${def.manifest.id}@${def.manifest.version}' requires platform ${def.manifest.platformCompatibility}, but current platform is ${this.platformVersion}.`,
      };
    }
    return { compatible: true };
  }

  public validateDependencies(
    def: MicroserviceModuleDefinition,
    options?: { requireActive?: boolean }
  ): DependencyValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    for (const dep of def.manifest.dependencies) {
      if (dep.moduleId === def.manifest.id) {
        errors.push(`Module '${def.manifest.id}' cannot depend on itself.`);
        continue;
      }

      const target = this.modules.get(dep.moduleId);
      if (!target || target.state === 'uninstalled') {
        if (dep.optional) {
          warnings.push(`Optional dependency '${dep.moduleId}' is not installed.`);
        } else {
          errors.push(
            `Required dependency '${dep.moduleId}' (${dep.versionRange}) is not registered/installed.`
          );
        }
        continue;
      }

      if (!satisfiesSemVer(target.definition.manifest.version, dep.versionRange)) {
        errors.push(
          `Dependency version mismatch: '${def.manifest.id}' requires '${dep.moduleId}' ${dep.versionRange}, found ${target.definition.manifest.version}.`
        );
      }

      if (options?.requireActive && !dep.optional && target.state !== 'active') {
        errors.push(
          `Required dependency '${dep.moduleId}' must be active before activating '${def.manifest.id}' (current state: ${target.state}).`
        );
      }
    }

    // Cycle detection (DFS)
    const visited = new Set<string>();
    const stack = new Set<string>([def.manifest.id]);
    const checkCycle = (currentId: string): boolean => {
      const mod = currentId === def.manifest.id ? def : this.modules.get(currentId)?.definition;
      if (!mod) return false;
      for (const dep of mod.manifest.dependencies) {
        if (stack.has(dep.moduleId)) {
          errors.push(`Circular dependency detected involving '${currentId}' -> '${dep.moduleId}'.`);
          return true;
        }
        if (!visited.has(dep.moduleId)) {
          visited.add(dep.moduleId);
          stack.add(dep.moduleId);
          checkCycle(dep.moduleId);
          stack.delete(dep.moduleId);
        }
      }
      return false;
    };
    checkCycle(def.manifest.id);

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  public getActiveDependents(moduleId: string): string[] {
    const dependents: string[] = [];
    for (const [id, rec] of this.modules.entries()) {
      if (id === moduleId || rec.state !== 'active') continue;
      if (
        rec.definition.manifest.dependencies.some(
          (d) => d.moduleId === moduleId && !d.optional
        )
      ) {
        dependents.push(id);
      }
    }
    return dependents;
  }

  public getAllDependents(moduleId: string): string[] {
    const dependents: string[] = [];
    for (const [id, rec] of this.modules.entries()) {
      if (id === moduleId || rec.state === 'uninstalled') continue;
      if (rec.definition.manifest.dependencies.some((d) => d.moduleId === moduleId)) {
        dependents.push(id);
      }
    }
    return dependents;
  }

  /**
   * Registers a microservice module definition into the registry.
   */
  public register(
    def: MicroserviceModuleDefinition,
    actorUid = 'system'
  ): RegisteredModuleSnapshot {
    const compat = this.validatePlatformCompatibility(def);
    if (!compat.compatible) {
      this.recordAudit({
        moduleId: def.manifest.id,
        action: 'register',
        actorUid,
        toVersion: def.manifest.version,
        outcome: 'rejected',
        reason: compat.reason,
      });
      throw new Error(compat.reason);
    }

    if (this.modules.has(def.manifest.id)) {
      throw new Error(`Module '${def.manifest.id}' is already registered.`);
    }

    const repository = this.infra.createScopedRepository(
      def.manifest.id,
      def.manifest.ownedBuckets
    );
    const config = this.buildDefaultConfig(def);
    const ctx = this.buildRuntimeContext(def, repository, () => config);
    const router = def.createRouter(ctx);
    const rootRouter = def.createRootRouter ? def.createRootRouter(ctx) : undefined;

    const record: InternalModuleRecord = {
      definition: def,
      state: 'registered',
      config,
      appliedMigrations: [],
      repository,
      router,
      rootRouter,
      updatedAt: new Date().toISOString(),
      history: [],
    };

    this.modules.set(def.manifest.id, record);
    this.recordAudit({
      moduleId: def.manifest.id,
      action: 'register',
      actorUid,
      toVersion: def.manifest.version,
      toState: 'registered',
      outcome: 'success',
      metadata: {
        domain: def.manifest.domain,
        ownedBuckets: def.manifest.ownedBuckets,
        mountPrefixes: def.manifest.contract.mountPrefixes,
      },
    });

    return this.toSnapshot(record);
  }

  /**
   * Installs a registered module, validates dependencies, runs ordered migrations, and executes `onInstall`.
   */
  public async install(moduleId: string, actorUid = 'system'): Promise<RegisteredModuleSnapshot> {
    const rec = this.modules.get(moduleId);
    if (!rec) {
      throw new Error(`Module '${moduleId}' is not registered.`);
    }
    if (rec.state === 'installed' || rec.state === 'active') {
      return this.toSnapshot(rec);
    }

    const depCheck = this.validateDependencies(rec.definition, { requireActive: false });
    if (!depCheck.valid) {
      const reason = depCheck.errors.join(' ');
      this.recordAudit({
        moduleId,
        action: 'install',
        actorUid,
        fromState: rec.state,
        toVersion: rec.definition.manifest.version,
        outcome: 'rejected',
        reason,
      });
      throw new Error(reason);
    }

    const prevState = rec.state;
    const ctx = this.buildRuntimeContext(rec.definition, rec.repository, () => rec.config);

    // Execute pending migrations in order
    const migrations = rec.definition.migrations || [];
    const newlyApplied: string[] = [];
    try {
      for (const mig of migrations) {
        if (rec.appliedMigrations.includes(mig.version)) continue;
        await mig.up(ctx);
        rec.appliedMigrations.push(mig.version);
        newlyApplied.push(mig.version);
        this.recordAudit({
          moduleId,
          action: 'migration_up',
          actorUid,
          toVersion: mig.version,
          outcome: 'success',
          metadata: { migrationName: mig.name },
        });
      }
      if (rec.definition.onInstall) {
        await rec.definition.onInstall(ctx);
      }
    } catch (err: any) {
      // Automatic rollback of migrations applied in this failed install attempt
      for (const migVer of [...newlyApplied].reverse()) {
        const mig = migrations.find((m) => m.version === migVer);
        if (mig) {
          await Promise.resolve(mig.down(ctx)).catch(() => undefined);
          rec.appliedMigrations = rec.appliedMigrations.filter((v) => v !== migVer);
        }
      }
      this.recordAudit({
        moduleId,
        action: 'install',
        actorUid,
        fromState: prevState,
        outcome: 'failed',
        reason: err?.message || 'Module installation failed.',
      });
      throw err;
    }

    rec.state = 'installed';
    rec.installedAt = new Date().toISOString();
    rec.updatedAt = rec.installedAt;

    this.recordAudit({
      moduleId,
      action: 'install',
      actorUid,
      fromState: prevState,
      toState: 'installed',
      toVersion: rec.definition.manifest.version,
      outcome: 'success',
    });

    return this.toSnapshot(rec);
  }

  /**
   * Activates an installed or inactive module after confirming all required dependencies are active.
   */
  public async activate(moduleId: string, actorUid = 'system'): Promise<RegisteredModuleSnapshot> {
    const rec = this.modules.get(moduleId);
    if (!rec) {
      throw new Error(`Module '${moduleId}' is not registered.`);
    }
    if (rec.state === 'active') {
      return this.toSnapshot(rec);
    }
    if (rec.state === 'registered' || rec.state === 'uninstalled') {
      await this.install(moduleId, actorUid);
    }

    const depCheck = this.validateDependencies(rec.definition, { requireActive: true });
    if (!depCheck.valid) {
      const reason = depCheck.errors.join(' ');
      this.recordAudit({
        moduleId,
        action: 'activate',
        actorUid,
        fromState: rec.state,
        outcome: 'rejected',
        reason,
      });
      throw new Error(reason);
    }

    const prevState = rec.state;
    const ctx = this.buildRuntimeContext(rec.definition, rec.repository, () => rec.config);
    if (rec.definition.onActivate) {
      await rec.definition.onActivate(ctx);
    }

    rec.state = 'active';
    rec.activatedAt = new Date().toISOString();
    rec.updatedAt = rec.activatedAt;

    this.recordAudit({
      moduleId,
      action: 'activate',
      actorUid,
      fromState: prevState,
      toState: 'active',
      toVersion: rec.definition.manifest.version,
      outcome: 'success',
    });

    return this.toSnapshot(rec);
  }

  /**
   * Deactivates an active module, blocking if other active modules depend on it (or if marked critical unless forced).
   */
  public async deactivate(
    moduleId: string,
    actorUid = 'system',
    options?: { force?: boolean }
  ): Promise<RegisteredModuleSnapshot> {
    const rec = this.modules.get(moduleId);
    if (!rec) {
      throw new Error(`Module '${moduleId}' is not registered.`);
    }
    if (rec.state === 'inactive') {
      return this.toSnapshot(rec);
    }

    if (rec.definition.manifest.critical && !options?.force) {
      const reason = `Module '${moduleId}' is marked critical and cannot be deactivated without force=true.`;
      this.recordAudit({
        moduleId,
        action: 'deactivate',
        actorUid,
        fromState: rec.state,
        outcome: 'rejected',
        reason,
      });
      throw new Error(reason);
    }

    const activeDependents = this.getActiveDependents(moduleId);
    if (activeDependents.length > 0 && !options?.force) {
      const reason = `Cannot deactivate '${moduleId}' because active modules depend on it: [${activeDependents.join(', ')}].`;
      this.recordAudit({
        moduleId,
        action: 'deactivate',
        actorUid,
        fromState: rec.state,
        outcome: 'rejected',
        reason,
      });
      throw new Error(reason);
    }

    const prevState = rec.state;
    const ctx = this.buildRuntimeContext(rec.definition, rec.repository, () => rec.config);
    if (rec.definition.onDeactivate) {
      await rec.definition.onDeactivate(ctx);
    }

    rec.state = 'inactive';
    rec.updatedAt = new Date().toISOString();

    this.recordAudit({
      moduleId,
      action: 'deactivate',
      actorUid,
      fromState: prevState,
      toState: 'inactive',
      fromVersion: rec.definition.manifest.version,
      outcome: 'success',
    });

    return this.toSnapshot(rec);
  }

  /**
   * Uninstalls an inactive module, rolling back its migrations if requested and enforcing dependent guards.
   */
  public async uninstall(
    moduleId: string,
    actorUid = 'system',
    options?: { force?: boolean }
  ): Promise<RegisteredModuleSnapshot> {
    const rec = this.modules.get(moduleId);
    if (!rec) {
      throw new Error(`Module '${moduleId}' is not registered.`);
    }
    if (rec.definition.manifest.critical && !options?.force) {
      throw new Error(`Critical module '${moduleId}' cannot be uninstalled.`);
    }
    if (rec.state === 'active') {
      await this.deactivate(moduleId, actorUid, options);
    }
    const dependents = this.getAllDependents(moduleId);
    if (dependents.length > 0 && !options?.force) {
      const reason = `Cannot uninstall '${moduleId}' while dependent modules are installed: [${dependents.join(', ')}].`;
      this.recordAudit({
        moduleId,
        action: 'uninstall',
        actorUid,
        fromState: rec.state,
        outcome: 'rejected',
        reason,
      });
      throw new Error(reason);
    }

    const prevState = rec.state;
    const ctx = this.buildRuntimeContext(rec.definition, rec.repository, () => rec.config);
    if (rec.definition.onUninstall) {
      await rec.definition.onUninstall(ctx);
    }

    rec.state = 'uninstalled';
    rec.updatedAt = new Date().toISOString();

    this.recordAudit({
      moduleId,
      action: 'uninstall',
      actorUid,
      fromState: prevState,
      toState: 'uninstalled',
      fromVersion: rec.definition.manifest.version,
      outcome: 'success',
    });

    return this.toSnapshot(rec);
  }

  /**
   * Upgrades an existing module to a newer SemVer version with platform/dependency validation,
   * ordered migrations, automatic rollback on migration failure, and hot router replacement.
   */
  public async upgrade(
    moduleId: string,
    newDef: MicroserviceModuleDefinition,
    actorUid = 'system'
  ): Promise<RegisteredModuleSnapshot> {
    const rec = this.modules.get(moduleId);
    if (!rec) {
      throw new Error(`Module '${moduleId}' is not registered.`);
    }
    if (newDef.manifest.id !== moduleId) {
      throw new Error(`Upgrade manifest id '${newDef.manifest.id}' does not match '${moduleId}'.`);
    }

    const oldVersion = rec.definition.manifest.version;
    const newVersion = newDef.manifest.version;

    if (compareSemVer(newVersion, oldVersion) <= 0) {
      throw new Error(
        `Upgrade version '${newVersion}' must be greater than current version '${oldVersion}'.`
      );
    }

    const compat = this.validatePlatformCompatibility(newDef);
    if (!compat.compatible) {
      throw new Error(compat.reason);
    }

    const depCheck = this.validateDependencies(newDef, { requireActive: rec.state === 'active' });
    if (!depCheck.valid) {
      throw new Error(depCheck.errors.join(' '));
    }

    // Ensure no active dependent is broken by the upgraded version
    for (const [depId, other] of this.modules.entries()) {
      if (depId === moduleId || other.state === 'uninstalled') continue;
      const reqDep = other.definition.manifest.dependencies.find((d) => d.moduleId === moduleId);
      if (reqDep && !satisfiesSemVer(newVersion, reqDep.versionRange)) {
        throw new Error(
          `Upgrade to '${moduleId}@${newVersion}' breaks dependent '${depId}' requiring ${reqDep.versionRange}.`
        );
      }
    }

    const prevState = rec.state;
    const checkpoint: PreviousVersionCheckpoint = {
      definition: rec.definition,
      config: { ...rec.config },
      appliedMigrations: [...rec.appliedMigrations],
      router: rec.router,
      rootRouter: rec.rootRouter,
    };

    rec.state = 'upgrading';
    const nextRepository = this.infra.createScopedRepository(
      newDef.manifest.id,
      newDef.manifest.ownedBuckets
    );
    const mergedConfig = {
      ...this.buildDefaultConfig(newDef),
      ...rec.config,
    };
    const ctx = this.buildRuntimeContext(newDef, nextRepository, () => mergedConfig);

    const pendingMigrations = (newDef.migrations || []).filter(
      (m) => !rec.appliedMigrations.includes(m.version)
    );
    const newlyApplied: string[] = [];

    try {
      for (const mig of pendingMigrations) {
        await mig.up(ctx);
        newlyApplied.push(mig.version);
        this.recordAudit({
          moduleId,
          action: 'migration_up',
          actorUid,
          fromVersion: oldVersion,
          toVersion: mig.version,
          outcome: 'success',
          metadata: { migrationName: mig.name },
        });
      }

      if (newDef.onUpgrade) {
        await newDef.onUpgrade(ctx, oldVersion, newVersion);
      }

      const nextRouter = newDef.createRouter(ctx);
      const nextRootRouter = newDef.createRootRouter ? newDef.createRootRouter(ctx) : undefined;

      rec.history.push(checkpoint);
      rec.definition = newDef;
      rec.repository = nextRepository;
      rec.config = mergedConfig;
      rec.appliedMigrations = [...rec.appliedMigrations, ...newlyApplied];
      rec.router = nextRouter;
      rec.rootRouter = nextRootRouter;
      rec.state = prevState;
      rec.updatedAt = new Date().toISOString();

      this.recordAudit({
        moduleId,
        action: 'upgrade',
        actorUid,
        fromVersion: oldVersion,
        toVersion: newVersion,
        fromState: prevState,
        toState: rec.state,
        outcome: 'success',
        metadata: { migrationsApplied: newlyApplied },
      });

      return this.toSnapshot(rec);
    } catch (err: any) {
      // Automatic rollback on migration or hook failure
      for (const migVer of [...newlyApplied].reverse()) {
        const mig = pendingMigrations.find((m) => m.version === migVer);
        if (mig) {
          await Promise.resolve(mig.down(ctx)).catch(() => undefined);
          this.recordAudit({
            moduleId,
            action: 'migration_down',
            actorUid,
            fromVersion: migVer,
            toVersion: oldVersion,
            outcome: 'success',
            reason: 'Automatic rollback after failed upgrade',
          });
        }
      }
      rec.state = prevState;
      this.recordAudit({
        moduleId,
        action: 'upgrade',
        actorUid,
        fromVersion: oldVersion,
        toVersion: newVersion,
        fromState: prevState,
        toState: prevState,
        outcome: 'failed',
        reason: err?.message || 'Upgrade failed and was rolled back.',
      });
      throw err;
    }
  }

  /**
   * Rolls back an upgraded or replaced module to its previous checkpoint, executing `down()` migrations.
   */
  public async rollback(moduleId: string, actorUid = 'system'): Promise<RegisteredModuleSnapshot> {
    const rec = this.modules.get(moduleId);
    if (!rec) {
      throw new Error(`Module '${moduleId}' is not registered.`);
    }
    const checkpoint = rec.history.pop();
    if (!checkpoint) {
      throw new Error(`Module '${moduleId}' has no previous version checkpoint to roll back to.`);
    }

    const fromVersion = rec.definition.manifest.version;
    const toVersion = checkpoint.definition.manifest.version;
    const ctx = this.buildRuntimeContext(rec.definition, rec.repository, () => rec.config);

    // Run down() for migrations applied after the checkpoint
    const migrationsToUndo = rec.appliedMigrations
      .filter((ver) => !checkpoint.appliedMigrations.includes(ver))
      .reverse();

    for (const ver of migrationsToUndo) {
      const mig = (rec.definition.migrations || []).find((m) => m.version === ver);
      if (mig) {
        await mig.down(ctx);
        this.recordAudit({
          moduleId,
          action: 'migration_down',
          actorUid,
          fromVersion: ver,
          toVersion,
          outcome: 'success',
          metadata: { migrationName: mig.name },
        });
      }
    }

    if (rec.definition.onRollback) {
      await rec.definition.onRollback(ctx, fromVersion, toVersion);
    }

    rec.definition = checkpoint.definition;
    rec.config = checkpoint.config;
    rec.appliedMigrations = checkpoint.appliedMigrations;
    rec.router = checkpoint.router;
    rec.rootRouter = checkpoint.rootRouter;
    rec.updatedAt = new Date().toISOString();

    this.recordAudit({
      moduleId,
      action: 'rollback',
      actorUid,
      fromVersion,
      toVersion,
      fromState: rec.state,
      toState: rec.state,
      outcome: 'success',
      metadata: { migrationsReverted: migrationsToUndo },
    });

    return this.toSnapshot(rec);
  }

  /**
   * Hot-replaces a module implementation without modifying unrelated modules,
   * strictly enforcing backward compatibility on published API contracts.
   */
  public async replaceModule(
    moduleId: string,
    replacementDef: MicroserviceModuleDefinition,
    actorUid = 'system'
  ): Promise<RegisteredModuleSnapshot> {
    const rec = this.modules.get(moduleId);
    if (!rec) {
      throw new Error(`Module '${moduleId}' is not registered.`);
    }
    if (replacementDef.manifest.id !== moduleId) {
      throw new Error(
        `Replacement module id '${replacementDef.manifest.id}' must match '${moduleId}'.`
      );
    }

    const currentContract = rec.definition.manifest.contract;
    const nextContract = replacementDef.manifest.contract;
    if (
      currentContract.apiVersion !== nextContract.apiVersion ||
      !isContractBackwardCompatible(currentContract.contractVersion, nextContract.contractVersion)
    ) {
      const reason = `Incompatible contract replacement for '${moduleId}': current ${currentContract.apiVersion}@${currentContract.contractVersion}, replacement ${nextContract.apiVersion}@${nextContract.contractVersion}.`;
      this.recordAudit({
        moduleId,
        action: 'replace',
        actorUid,
        fromVersion: rec.definition.manifest.version,
        toVersion: replacementDef.manifest.version,
        outcome: 'rejected',
        reason,
      });
      throw new Error(reason);
    }

    // Ensure all existing published mount prefixes remain preserved
    for (const prefix of currentContract.mountPrefixes) {
      if (!nextContract.mountPrefixes.includes(prefix)) {
        const reason = `Replacement module '${moduleId}' dropped published mount prefix '${prefix}'.`;
        this.recordAudit({
          moduleId,
          action: 'replace',
          actorUid,
          fromVersion: rec.definition.manifest.version,
          toVersion: replacementDef.manifest.version,
          outcome: 'rejected',
          reason,
        });
        throw new Error(reason);
      }
    }

    const compat = this.validatePlatformCompatibility(replacementDef);
    if (!compat.compatible) {
      throw new Error(compat.reason);
    }

    const checkpoint: PreviousVersionCheckpoint = {
      definition: rec.definition,
      config: { ...rec.config },
      appliedMigrations: [...rec.appliedMigrations],
      router: rec.router,
      rootRouter: rec.rootRouter,
    };

    const nextRepository = this.infra.createScopedRepository(
      replacementDef.manifest.id,
      replacementDef.manifest.ownedBuckets
    );
    const nextConfig = {
      ...this.buildDefaultConfig(replacementDef),
      ...rec.config,
    };
    const ctx = this.buildRuntimeContext(replacementDef, nextRepository, () => nextConfig);
    const nextRouter = replacementDef.createRouter(ctx);
    const nextRootRouter = replacementDef.createRootRouter
      ? replacementDef.createRootRouter(ctx)
      : undefined;

    const fromVersion = rec.definition.manifest.version;
    rec.history.push(checkpoint);
    rec.definition = replacementDef;
    rec.repository = nextRepository;
    rec.config = nextConfig;
    rec.router = nextRouter;
    rec.rootRouter = nextRootRouter;
    rec.updatedAt = new Date().toISOString();

    this.recordAudit({
      moduleId,
      action: 'replace',
      actorUid,
      fromVersion,
      toVersion: replacementDef.manifest.version,
      fromState: rec.state,
      toState: rec.state,
      outcome: 'success',
    });

    return this.toSnapshot(rec);
  }

  public updateConfig(
    moduleId: string,
    patch: Record<string, unknown>,
    actorUid = 'system'
  ): RegisteredModuleSnapshot {
    const rec = this.modules.get(moduleId);
    if (!rec) {
      throw new Error(`Module '${moduleId}' is not registered.`);
    }

    const schemaByKey = new Map(rec.definition.manifest.configSchema.map((f) => [f.key, f]));
    const updatedKeys: string[] = [];

    for (const [key, rawVal] of Object.entries(patch || {})) {
      const field = schemaByKey.get(key);
      if (!field) {
        throw new Error(`Unknown configuration key '${key}' for module '${moduleId}'.`);
      }
      if (typeof rawVal !== field.type) {
        throw new Error(
          `Invalid type for '${moduleId}.${key}': expected ${field.type}, received ${typeof rawVal}.`
        );
      }
      rec.config[key] = rawVal as string | number | boolean;
      updatedKeys.push(key);
    }

    rec.updatedAt = new Date().toISOString();
    this.recordAudit({
      moduleId,
      action: 'config_update',
      actorUid,
      fromVersion: rec.definition.manifest.version,
      toVersion: rec.definition.manifest.version,
      outcome: 'success',
      metadata: { updatedKeys },
    });

    return this.toSnapshot(rec);
  }

  public async checkModuleHealth(moduleId: string): Promise<ModuleHealthReport> {
    const rec = this.modules.get(moduleId);
    if (!rec) {
      throw new Error(`Module '${moduleId}' is not registered.`);
    }

    const started = Date.now();
    if (rec.state !== 'active') {
      return {
        moduleId,
        version: rec.definition.manifest.version,
        state: rec.state,
        healthy: false,
        checkedAt: new Date().toISOString(),
        latencyMs: 0,
        details: { reason: `Module is in '${rec.state}' state` },
      };
    }

    try {
      const ctx = this.buildRuntimeContext(rec.definition, rec.repository, () => rec.config);
      const details = rec.definition.healthCheck
        ? await rec.definition.healthCheck(ctx)
        : { status: 'ok', ownedBuckets: rec.definition.manifest.ownedBuckets.length };

      return {
        moduleId,
        version: rec.definition.manifest.version,
        state: rec.state,
        healthy: true,
        checkedAt: new Date().toISOString(),
        latencyMs: Math.max(0, Date.now() - started),
        details,
      };
    } catch (err: any) {
      rec.state = 'degraded';
      return {
        moduleId,
        version: rec.definition.manifest.version,
        state: 'degraded',
        healthy: false,
        checkedAt: new Date().toISOString(),
        latencyMs: Math.max(0, Date.now() - started),
        error: err?.message || 'Health check failed',
      };
    }
  }

  public async checkAllHealth(): Promise<{
    healthy: boolean;
    platformVersion: string;
    totalModules: number;
    activeModules: number;
    unhealthyModules: number;
    checkedAt: string;
    modules: ModuleHealthReport[];
  }> {
    const reports = await Promise.all(
      Array.from(this.modules.keys()).map((id) => this.checkModuleHealth(id))
    );
    const activeModules = reports.filter((r) => r.state === 'active').length;
    const unhealthyModules = reports.filter((r) => !r.healthy).length;
    return {
      healthy: unhealthyModules === 0,
      platformVersion: this.platformVersion,
      totalModules: reports.length,
      activeModules,
      unhealthyModules,
      checkedAt: new Date().toISOString(),
      modules: reports,
    };
  }

  public getPermissionsMap(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const [id, rec] of this.modules.entries()) {
      out[id] = [...rec.definition.manifest.permissions];
    }
    return out;
  }

  public getDependencyGraph() {
    return {
      nodes: Array.from(this.modules.values()).map((r) => ({
        id: r.definition.manifest.id,
        name: r.definition.manifest.name,
        version: r.definition.manifest.version,
        domain: r.definition.manifest.domain,
        state: r.state,
      })),
      edges: Array.from(this.modules.values()).flatMap((r) =>
        r.definition.manifest.dependencies.map((d) => ({
          from: r.definition.manifest.id,
          to: d.moduleId,
          versionRange: d.versionRange,
          optional: Boolean(d.optional),
        }))
      ),
    };
  }

  public getLiveRouter(moduleId: string): {
    state: ModuleLifecycleState;
    version: string;
    apiVersion: string;
    contractVersion: string;
    router: Router;
    rootRouter?: Router;
  } | null {
    const rec = this.modules.get(moduleId);
    if (!rec) return null;
    return {
      state: rec.state,
      version: rec.definition.manifest.version,
      apiVersion: rec.definition.manifest.contract.apiVersion,
      contractVersion: rec.definition.manifest.contract.contractVersion,
      router: rec.router,
      rootRouter: rec.rootRouter,
    };
  }

  public get(moduleId: string): RegisteredModuleSnapshot | null {
    const rec = this.modules.get(moduleId);
    return rec ? this.toSnapshot(rec) : null;
  }

  public list(): RegisteredModuleSnapshot[] {
    return Array.from(this.modules.values()).map((r) => this.toSnapshot(r));
  }

  public getAuditLogs(moduleId?: string): ModuleLifecycleAuditEntry[] {
    if (!moduleId) return [...this.auditLogs];
    return this.auditLogs.filter((entry) => entry.moduleId === moduleId);
  }

  /**
   * Installs and activates all registered modules in topological dependency order.
   */
  public async activateAllRegistered(actorUid = 'system'): Promise<void> {
    const remaining = new Set(this.modules.keys());
    const activated = new Set<string>();
    let progress = true;

    while (remaining.size > 0 && progress) {
      progress = false;
      for (const id of Array.from(remaining)) {
        const rec = this.modules.get(id)!;
        const depsSatisfied = rec.definition.manifest.dependencies.every(
          (d) => d.optional || activated.has(d.moduleId)
        );
        if (!depsSatisfied) continue;
        await this.install(id, actorUid);
        await this.activate(id, actorUid);
        activated.add(id);
        remaining.delete(id);
        progress = true;
      }
    }

    if (remaining.size > 0) {
      throw new Error(
        `Unable to activate modules due to unresolved/cyclic dependencies: [${Array.from(remaining).join(', ')}]`
      );
    }
  }

  private toSnapshot(rec: InternalModuleRecord): RegisteredModuleSnapshot {
    const maskedConfig: Record<string, string | number | boolean> = {};
    const secretKeys = new Set(
      rec.definition.manifest.configSchema.filter((f) => f.secret).map((f) => f.key)
    );
    for (const [k, v] of Object.entries(rec.config)) {
      maskedConfig[k] = secretKeys.has(k) ? '[REDACTED]' : v;
    }

    const prevCheckpoint = rec.history[rec.history.length - 1];
    return {
      id: rec.definition.manifest.id,
      name: rec.definition.manifest.name,
      version: rec.definition.manifest.version,
      previousVersion: prevCheckpoint?.definition.manifest.version,
      description: rec.definition.manifest.description,
      domain: rec.definition.manifest.domain,
      ownerTeam: rec.definition.manifest.ownerTeam,
      state: rec.state,
      critical: Boolean(rec.definition.manifest.critical),
      platformCompatibility: rec.definition.manifest.platformCompatibility,
      blueprintModuleIds: [...rec.definition.manifest.blueprintModuleIds],
      dependencies: rec.definition.manifest.dependencies.map((d) => ({ ...d })),
      dependents: this.getAllDependents(rec.definition.manifest.id),
      permissions: [...rec.definition.manifest.permissions],
      ownedBuckets: [...rec.definition.manifest.ownedBuckets],
      contract: {
        ...rec.definition.manifest.contract,
        mountPrefixes: [...rec.definition.manifest.contract.mountPrefixes],
        publishedEvents: [...rec.definition.manifest.contract.publishedEvents],
        consumedEvents: [...rec.definition.manifest.contract.consumedEvents],
      },
      appliedMigrations: [...rec.appliedMigrations],
      config: maskedConfig,
      installedAt: rec.installedAt,
      activatedAt: rec.activatedAt,
      updatedAt: rec.updatedAt,
    };
  }
}

export const centralModuleRegistry = new CentralModuleRegistry();
