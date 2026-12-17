import type { BlueprintModuleId, ModuleDomainCategory } from '../modules/moduleRegistry';
import type { DomainServiceId, IServiceContainer } from '../services/contracts';

export type ClientModuleStatus =
  | 'registered'
  | 'initialized'
  | 'active'
  | 'deactivated'
  | 'error';

export interface ModuleLifecycleContext {
  moduleId: string;
  config: Record<string, unknown>;
  registry: IClientModuleRegistry;
  services?: IServiceContainer;
}

export interface ModuleLifecycleHooks {
  onRegister?(ctx: ModuleLifecycleContext): void | Promise<void>;
  onInit?(ctx: ModuleLifecycleContext): void | Promise<void>;
  onActivate?(ctx: ModuleLifecycleContext): void | Promise<void>;
  onDeactivate?(ctx: ModuleLifecycleContext): void | Promise<void>;
  onConfigChange?(
    nextConfig: Record<string, unknown>,
    prevConfig: Record<string, unknown>,
    ctx: ModuleLifecycleContext
  ): void | Promise<void>;
  onDestroy?(ctx: ModuleLifecycleContext): void | Promise<void>;
}

export interface ClientModuleManifest {
  id: BlueprintModuleId | string;
  blueprintNumber: string;
  name: string;
  shortName: string;
  version: string;
  category: ModuleDomainCategory;
  description: string;
  serviceContainerId: DomainServiceId;
  dependencies: string[];
  workspaceTabs: string[];
  apiPrefixes: string[];
  defaultConfig: Record<string, unknown>;
  lifecycle: ModuleLifecycleHooks;
}

export interface ModuleHealthSnapshot {
  healthy: boolean;
  state: 'healthy' | 'degraded' | 'offline';
  latencyMs: number;
  checkedAt: string;
  message: string;
}

export interface RegisteredModuleEntry {
  manifest: ClientModuleManifest;
  status: ClientModuleStatus;
  config: Record<string, unknown>;
  registeredAt: string;
  initializedAt?: string;
  activatedAt?: string;
  deactivatedAt?: string;
  lastError?: string;
  health?: ModuleHealthSnapshot;
}

export interface ModuleLifecycleLogEntry {
  id: string;
  moduleId: string;
  action: 'register' | 'init' | 'activate' | 'deactivate' | 'config_update' | 'unregister' | 'error';
  detail: string;
  timestamp: string;
}

export interface DependencyValidationResult {
  valid: boolean;
  missingDependencies: string[];
  inactiveDependencies: string[];
  circularPath?: string[];
}

export interface IClientModuleRegistry {
  attachServices(services: IServiceContainer): void;
  register(manifest: ClientModuleManifest): RegisteredModuleEntry;
  registerMany(manifests: ClientModuleManifest[]): RegisteredModuleEntry[];
  unregister(moduleId: string, options?: { force?: boolean }): Promise<void>;
  initialize(moduleId: string): Promise<RegisteredModuleEntry>;
  activate(moduleId: string, options?: { autoActivateDependencies?: boolean }): Promise<RegisteredModuleEntry>;
  deactivate(moduleId: string, options?: { force?: boolean }): Promise<RegisteredModuleEntry>;
  activateAll(): Promise<string[]>;
  getManifest(moduleId: string): ClientModuleManifest | undefined;
  getRecord(moduleId: string): RegisteredModuleEntry | undefined;
  getStatus(moduleId: string): ClientModuleStatus | 'unregistered';
  getConfig(moduleId: string): Record<string, unknown>;
  updateConfig(moduleId: string, patch: Record<string, unknown>): Promise<Record<string, unknown>>;
  resetConfig(moduleId: string): Promise<Record<string, unknown>>;
  listAll(): RegisteredModuleEntry[];
  listByCategory(category: ModuleDomainCategory): RegisteredModuleEntry[];
  listByServiceContainer(serviceContainerId: DomainServiceId): RegisteredModuleEntry[];
  getDependents(moduleId: string): string[];
  validateDependencies(moduleId: string): DependencyValidationResult;
  getDependencyGraph(): Record<string, string[]>;
  runHealthCheck(moduleId: string): ModuleHealthSnapshot;
  runAllHealthChecks(): Record<string, ModuleHealthSnapshot>;
  getAuditLogs(moduleId?: string): ModuleLifecycleLogEntry[];
  subscribe(listener: () => void): () => void;
}

/**
 * Centralized Client-Side Module Registry Service
 *
 * Maintains lifecycle status, dependency DAG validation, runtime configuration,
 * and lifecycle hook execution for all 32 enterprise blueprint modules.
 */
export class ModuleRegistry implements IClientModuleRegistry {
  private readonly entries = new Map<string, RegisteredModuleEntry>();
  private readonly listeners = new Set<() => void>();
  private readonly auditLogs: ModuleLifecycleLogEntry[] = [];
  private services?: IServiceContainer;

  constructor(services?: IServiceContainer) {
    this.services = services;
  }

  attachServices(services: IServiceContainer): void {
    this.services = services;
  }

  private emitChange(): void {
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch {
        // isolate subscriber errors
      }
    });
  }

  private logAction(
    moduleId: string,
    action: ModuleLifecycleLogEntry['action'],
    detail: string
  ): void {
    this.auditLogs.unshift({
      id: `modlog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      moduleId,
      action,
      detail,
      timestamp: new Date().toISOString(),
    });
    if (this.auditLogs.length > 250) {
      this.auditLogs.length = 250;
    }
    this.services?.eventBus.emit('module:lifecycle_changed', {
      moduleId,
      status: action,
    });
  }

  private buildContext(entry: RegisteredModuleEntry): ModuleLifecycleContext {
    return {
      moduleId: entry.manifest.id,
      config: { ...entry.config },
      registry: this,
      services: this.services,
    };
  }

  register(manifest: ClientModuleManifest): RegisteredModuleEntry {
    const id = manifest.id?.trim();
    if (!id) {
      throw new Error('Module manifest must specify a non-empty unique id.');
    }
    if (this.entries.has(id)) {
      throw new Error(`Module '${id}' is already registered in ModuleRegistry.`);
    }
    if (!manifest.lifecycle || typeof manifest.lifecycle !== 'object') {
      throw new Error(`Module '${id}' must export a lifecycle hooks object.`);
    }

    const entry: RegisteredModuleEntry = {
      manifest: {
        ...manifest,
        id,
        dependencies: Array.from(new Set(manifest.dependencies || [])).filter((d) => d !== id),
      },
      status: 'registered',
      config: { ...(manifest.defaultConfig || {}) },
      registeredAt: new Date().toISOString(),
    };

    this.entries.set(id, entry);
    this.logAction(id, 'register', `Registered ${manifest.name} v${manifest.version}`);

    if (manifest.lifecycle.onRegister) {
      void Promise.resolve(manifest.lifecycle.onRegister(this.buildContext(entry))).catch((err) => {
        entry.lastError = err instanceof Error ? err.message : String(err);
      });
    }

    this.emitChange();
    return entry;
  }

  registerMany(manifests: ClientModuleManifest[]): RegisteredModuleEntry[] {
    return manifests.map((m) => this.register(m));
  }

  private detectCircularDependency(
    startId: string,
    visited = new Set<string>(),
    stack: string[] = []
  ): string[] | undefined {
    if (stack.includes(startId)) {
      return [...stack.slice(stack.indexOf(startId)), startId];
    }
    if (visited.has(startId)) return undefined;
    visited.add(startId);
    const entry = this.entries.get(startId);
    if (!entry) return undefined;

    const nextStack = [...stack, startId];
    for (const dep of entry.manifest.dependencies) {
      const cycle = this.detectCircularDependency(dep, visited, nextStack);
      if (cycle) return cycle;
    }
    return undefined;
  }

  validateDependencies(moduleId: string): DependencyValidationResult {
    const entry = this.entries.get(moduleId);
    if (!entry) {
      return {
        valid: false,
        missingDependencies: [moduleId],
        inactiveDependencies: [],
      };
    }

    const missingDependencies: string[] = [];
    const inactiveDependencies: string[] = [];

    for (const depId of entry.manifest.dependencies) {
      const depEntry = this.entries.get(depId);
      if (!depEntry) {
        missingDependencies.push(depId);
      } else if (depEntry.status !== 'active') {
        inactiveDependencies.push(depId);
      }
    }

    const circularPath = this.detectCircularDependency(moduleId);
    const valid =
      missingDependencies.length === 0 &&
      inactiveDependencies.length === 0 &&
      !circularPath;

    return {
      valid,
      missingDependencies,
      inactiveDependencies,
      ...(circularPath ? { circularPath } : {}),
    };
  }

  async initialize(moduleId: string): Promise<RegisteredModuleEntry> {
    const entry = this.entries.get(moduleId);
    if (!entry) {
      throw new Error(`Cannot initialize unregistered module '${moduleId}'.`);
    }
    if (entry.status === 'initialized' || entry.status === 'active') {
      return entry;
    }

    const depCheck = this.validateDependencies(moduleId);
    if (depCheck.missingDependencies.length > 0) {
      throw new Error(
        `Module '${moduleId}' has missing dependencies: ${depCheck.missingDependencies.join(', ')}`
      );
    }
    if (depCheck.circularPath) {
      throw new Error(
        `Circular module dependency detected: ${depCheck.circularPath.join(' -> ')}`
      );
    }

    try {
      if (entry.manifest.lifecycle.onInit) {
        await entry.manifest.lifecycle.onInit(this.buildContext(entry));
      }
      entry.status = 'initialized';
      entry.initializedAt = new Date().toISOString();
      entry.lastError = undefined;
      this.logAction(moduleId, 'init', `Initialized ${entry.manifest.name}`);
      this.emitChange();
      return entry;
    } catch (err) {
      entry.status = 'error';
      entry.lastError = err instanceof Error ? err.message : String(err);
      this.logAction(moduleId, 'error', `Initialization failed: ${entry.lastError}`);
      this.emitChange();
      throw err;
    }
  }

  async activate(
    moduleId: string,
    options: { autoActivateDependencies?: boolean } = {}
  ): Promise<RegisteredModuleEntry> {
    const entry = this.entries.get(moduleId);
    if (!entry) {
      throw new Error(`Cannot activate unregistered module '${moduleId}'.`);
    }
    if (entry.status === 'active') {
      return entry;
    }

    const depCheck = this.validateDependencies(moduleId);
    if (depCheck.missingDependencies.length > 0) {
      throw new Error(
        `Cannot activate '${moduleId}'; missing dependencies: ${depCheck.missingDependencies.join(', ')}`
      );
    }
    if (depCheck.circularPath) {
      throw new Error(
        `Cannot activate '${moduleId}'; circular dependency: ${depCheck.circularPath.join(' -> ')}`
      );
    }
    if (depCheck.inactiveDependencies.length > 0) {
      if (options.autoActivateDependencies) {
        for (const depId of depCheck.inactiveDependencies) {
          await this.activate(depId, options);
        }
      } else {
        throw new Error(
          `Cannot activate '${moduleId}'; inactive dependencies: ${depCheck.inactiveDependencies.join(', ')}`
        );
      }
    }

    if (entry.status === 'registered' || entry.status === 'error') {
      await this.initialize(moduleId);
    }

    try {
      if (entry.manifest.lifecycle.onActivate) {
        await entry.manifest.lifecycle.onActivate(this.buildContext(entry));
      }
      entry.status = 'active';
      entry.activatedAt = new Date().toISOString();
      entry.lastError = undefined;
      entry.health = this.evaluateEntryHealth(entry);
      this.logAction(moduleId, 'activate', `Activated ${entry.manifest.name}`);
      this.emitChange();
      return entry;
    } catch (err) {
      entry.status = 'error';
      entry.lastError = err instanceof Error ? err.message : String(err);
      this.logAction(moduleId, 'error', `Activation failed: ${entry.lastError}`);
      this.emitChange();
      throw err;
    }
  }

  async deactivate(
    moduleId: string,
    options: { force?: boolean } = {}
  ): Promise<RegisteredModuleEntry> {
    const entry = this.entries.get(moduleId);
    if (!entry) {
      throw new Error(`Cannot deactivate unregistered module '${moduleId}'.`);
    }
    if (entry.status !== 'active') {
      return entry;
    }

    const activeDependents = this.getDependents(moduleId).filter(
      (depId) => this.entries.get(depId)?.status === 'active'
    );
    if (activeDependents.length > 0 && !options.force) {
      throw new Error(
        `Cannot deactivate '${moduleId}'; active dependents rely on it: ${activeDependents.join(', ')}`
      );
    }

    if (entry.manifest.lifecycle.onDeactivate) {
      await entry.manifest.lifecycle.onDeactivate(this.buildContext(entry));
    }
    entry.status = 'deactivated';
    entry.deactivatedAt = new Date().toISOString();
    entry.health = this.evaluateEntryHealth(entry);
    this.logAction(moduleId, 'deactivate', `Deactivated ${entry.manifest.name}`);
    this.emitChange();
    return entry;
  }

  async unregister(moduleId: string, options: { force?: boolean } = {}): Promise<void> {
    const entry = this.entries.get(moduleId);
    if (!entry) return;

    const dependents = this.getDependents(moduleId);
    if (dependents.length > 0 && !options.force) {
      throw new Error(
        `Cannot unregister '${moduleId}'; modules depend on it: ${dependents.join(', ')}`
      );
    }

    if (entry.status === 'active') {
      await this.deactivate(moduleId, { force: options.force });
    }
    if (entry.manifest.lifecycle.onDestroy) {
      await entry.manifest.lifecycle.onDestroy(this.buildContext(entry));
    }

    this.entries.delete(moduleId);
    this.logAction(moduleId, 'unregister', `Unregistered ${entry.manifest.name}`);
    this.emitChange();
  }

  /**
   * Topologically orders registered modules by dependency DAG and activates all cleanly.
   */
  async activateAll(): Promise<string[]> {
    const inDegree = new Map<string, number>();
    const adj = new Map<string, string[]>();

    for (const [id, entry] of this.entries.entries()) {
      inDegree.set(id, 0);
      adj.set(id, []);
      for (const dep of entry.manifest.dependencies) {
        if (!this.entries.has(dep)) {
          throw new Error(`Module '${id}' depends on missing module '${dep}'.`);
        }
      }
    }

    for (const [id, entry] of this.entries.entries()) {
      for (const dep of entry.manifest.dependencies) {
        adj.get(dep)!.push(id);
        inDegree.set(id, (inDegree.get(id) || 0) + 1);
      }
    }

    const queue: string[] = [];
    for (const [id, deg] of inDegree.entries()) {
      if (deg === 0) queue.push(id);
    }

    const order: string[] = [];
    while (queue.length > 0) {
      const current = queue.shift()!;
      order.push(current);
      for (const dependent of adj.get(current) || []) {
        const nextDeg = (inDegree.get(dependent) || 1) - 1;
        inDegree.set(dependent, nextDeg);
        if (nextDeg === 0) queue.push(dependent);
      }
    }

    if (order.length !== this.entries.size) {
      throw new Error('Cannot activateAll(): circular dependency detected in module registry.');
    }

    for (const id of order) {
      await this.activate(id);
    }
    return order;
  }

  getManifest(moduleId: string): ClientModuleManifest | undefined {
    return this.entries.get(moduleId)?.manifest;
  }

  getRecord(moduleId: string): RegisteredModuleEntry | undefined {
    return this.entries.get(moduleId);
  }

  getStatus(moduleId: string): ClientModuleStatus | 'unregistered' {
    return this.entries.get(moduleId)?.status ?? 'unregistered';
  }

  getConfig(moduleId: string): Record<string, unknown> {
    const entry = this.entries.get(moduleId);
    if (!entry) return {};
    return { ...entry.config };
  }

  async updateConfig(
    moduleId: string,
    patch: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const entry = this.entries.get(moduleId);
    if (!entry) {
      throw new Error(`Cannot update config for unregistered module '${moduleId}'.`);
    }
    const prevConfig = { ...entry.config };
    const nextConfig = { ...entry.config, ...patch };
    entry.config = nextConfig;

    if (entry.manifest.lifecycle.onConfigChange) {
      await entry.manifest.lifecycle.onConfigChange(
        { ...nextConfig },
        prevConfig,
        this.buildContext(entry)
      );
    }
    this.logAction(moduleId, 'config_update', `Updated config keys: ${Object.keys(patch).join(', ')}`);
    this.emitChange();
    return { ...nextConfig };
  }

  async resetConfig(moduleId: string): Promise<Record<string, unknown>> {
    const entry = this.entries.get(moduleId);
    if (!entry) {
      throw new Error(`Cannot reset config for unregistered module '${moduleId}'.`);
    }
    return this.updateConfig(moduleId, { ...entry.manifest.defaultConfig });
  }

  listAll(): RegisteredModuleEntry[] {
    return Array.from(this.entries.values()).sort((a, b) =>
      a.manifest.blueprintNumber.localeCompare(b.manifest.blueprintNumber)
    );
  }

  listByCategory(category: ModuleDomainCategory): RegisteredModuleEntry[] {
    return this.listAll().filter((e) => e.manifest.category === category);
  }

  listByServiceContainer(serviceContainerId: DomainServiceId): RegisteredModuleEntry[] {
    return this.listAll().filter((e) => e.manifest.serviceContainerId === serviceContainerId);
  }

  getDependents(moduleId: string): string[] {
    const result: string[] = [];
    for (const [id, entry] of this.entries.entries()) {
      if (entry.manifest.dependencies.includes(moduleId)) {
        result.push(id);
      }
    }
    return result;
  }

  getDependencyGraph(): Record<string, string[]> {
    const graph: Record<string, string[]> = {};
    for (const [id, entry] of this.entries.entries()) {
      graph[id] = [...entry.manifest.dependencies];
    }
    return graph;
  }

  private evaluateEntryHealth(entry: RegisteredModuleEntry): ModuleHealthSnapshot {
    const start =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    const depCheck = this.validateDependencies(entry.manifest.id);
    const hasServiceContainer = this.services
      ? Boolean(this.services.getDomainService(entry.manifest.serviceContainerId))
      : true;
    const end =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    const latencyMs = Math.max(0.05, Math.round((end - start) * 100) / 100);
    const checkedAt = new Date().toISOString();

    if (entry.status === 'error') {
      return {
        healthy: false,
        state: 'offline',
        latencyMs,
        checkedAt,
        message: entry.lastError || 'Module encountered a lifecycle error.',
      };
    }

    if (entry.status === 'deactivated') {
      return {
        healthy: false,
        state: 'offline',
        latencyMs,
        checkedAt,
        message: 'Module is intentionally deactivated.',
      };
    }

    if (!depCheck.valid || !hasServiceContainer) {
      const reasons: string[] = [];
      if (depCheck.missingDependencies.length > 0) {
        reasons.push(`missing deps: ${depCheck.missingDependencies.join(', ')}`);
      }
      if (depCheck.inactiveDependencies.length > 0) {
        reasons.push(`inactive deps: ${depCheck.inactiveDependencies.join(', ')}`);
      }
      if (depCheck.circularPath) {
        reasons.push(`cycle: ${depCheck.circularPath.join(' -> ')}`);
      }
      if (!hasServiceContainer) {
        reasons.push(`service container '${entry.manifest.serviceContainerId}' unbound`);
      }
      return {
        healthy: false,
        state: 'degraded',
        latencyMs,
        checkedAt,
        message: reasons.join('; ') || 'Dependency check failed.',
      };
    }

    return {
      healthy: entry.status === 'active',
      state: entry.status === 'active' ? 'healthy' : 'degraded',
      latencyMs,
      checkedAt,
      message:
        entry.status === 'active'
          ? `Nominal · container '${entry.manifest.serviceContainerId}' ready`
          : `Status '${entry.status}' awaiting activation`,
    };
  }

  runHealthCheck(moduleId: string): ModuleHealthSnapshot {
    const entry = this.entries.get(moduleId);
    if (!entry) {
      return {
        healthy: false,
        state: 'offline',
        latencyMs: 0,
        checkedAt: new Date().toISOString(),
        message: `Module '${moduleId}' is not registered.`,
      };
    }
    const snapshot = this.evaluateEntryHealth(entry);
    entry.health = snapshot;
    this.services?.eventBus.emit(
      'moduleHealthChecked',
      {
        moduleId,
        healthy: snapshot.healthy,
        latencyMs: snapshot.latencyMs,
        checkedAt: snapshot.checkedAt,
      },
      { sourceModule: 'module-registry' }
    );
    this.emitChange();
    return snapshot;
  }

  runAllHealthChecks(): Record<string, ModuleHealthSnapshot> {
    const results: Record<string, ModuleHealthSnapshot> = {};
    for (const [id, entry] of this.entries.entries()) {
      const snapshot = this.evaluateEntryHealth(entry);
      entry.health = snapshot;
      results[id] = snapshot;
    }
    this.emitChange();
    return results;
  }

  getAuditLogs(moduleId?: string): ModuleLifecycleLogEntry[] {
    if (!moduleId) return [...this.auditLogs];
    return this.auditLogs.filter((l) => l.moduleId === moduleId);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const clientModuleRegistry = new ModuleRegistry();
