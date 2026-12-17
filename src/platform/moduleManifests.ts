import {
  MODULE_SERVICE_CATALOG,
  type BlueprintModuleId,
  type ModuleServiceManifest,
} from '../modules/moduleRegistry';
import type { DomainServiceId, IServiceContainer } from '../services/contracts';
import {
  clientModuleRegistry,
  type ClientModuleManifest,
  type IClientModuleRegistry,
  type ModuleLifecycleContext,
} from './ModuleRegistry';
export { clientModuleRegistry };

/**
 * Explicit acyclic dependency graph across all 32 canonical Blueprint modules.
 */
export const BLUEPRINT_32_DEPENDENCIES: Record<BlueprintModuleId, string[]> = {
  // Platform foundations (zero dependencies)
  database: [],
  storage: ['database'],
  'integration-hub': ['database'],
  notifications: ['database'],
  'ai-service': ['database'],
  analytics: ['database'],
  'seed-data': ['database'],
  iot: ['database', 'integration-hub'],

  // Core business domains
  crm: ['database'],
  inventory: ['database'],
  accounting: ['database'],
  'hr-hcm': ['database'],
  cms: ['database', 'storage'],
  'communication-hub': ['notifications', 'crm'],
  'multi-agent': ['ai-service', 'integration-hub'],

  // Commercial, Finance & Operations dependents
  sales: ['crm'],
  commerce: ['inventory', 'accounting'],
  ecommerce: ['commerce', 'inventory', 'cms'],
  booking: ['crm', 'notifications'],
  finance: ['accounting'],
  projects: ['crm', 'hr-hcm'],
  onboarding: ['hr-hcm', 'notifications'],
  'landing-cms': ['cms'],
  customization: ['landing-cms'],
  reviews: ['crm', 'notifications'],
  gbp: ['reviews', 'integration-hub'],
  surveys: ['crm', 'notifications'],

  // Specialized commercial & industry modules
  dine: ['commerce', 'inventory'],
  'food-restaurant': ['dine', 'booking'],
  hospitality: ['booking', 'commerce'],
  education: ['crm', 'cms', 'storage'],
  healthcare: ['booking', 'crm', 'storage'],
};

/**
 * Maps each of the 32 Blueprint modules to its owning interface-based domain service container.
 */
export const BLUEPRINT_32_SERVICE_CONTAINER_MAP: Record<BlueprintModuleId, DomainServiceId> = {
  commerce: 'commerce',
  crm: 'crm',
  sales: 'crm',
  ecommerce: 'commerce',
  booking: 'operations',
  dine: 'commerce',
  'food-restaurant': 'commerce',
  hospitality: 'operations',
  reviews: 'crm',
  gbp: 'crm',
  projects: 'operations',
  accounting: 'finance',
  finance: 'finance',
  inventory: 'commerce',
  'hr-hcm': 'operations',
  onboarding: 'operations',
  notifications: 'crm',
  'communication-hub': 'crm',
  cms: 'site-cms',
  'landing-cms': 'site-cms',
  customization: 'site-cms',
  surveys: 'crm',
  'ai-service': 'site-cms',
  'multi-agent': 'operations',
  analytics: 'finance',
  'integration-hub': 'auth-tenant',
  database: 'auth-tenant',
  storage: 'site-cms',
  'seed-data': 'auth-tenant',
  iot: 'operations',
  education: 'lms',
  healthcare: 'operations',
};

function createDefaultLifecycleHooks(moduleId: BlueprintModuleId) {
  return {
    onRegister(_ctx: ModuleLifecycleContext) {
      // Manifest registered cleanly in central registry
    },
    onInit(_ctx: ModuleLifecycleContext) {
      // Module validated dependencies & prepared configuration
    },
    onActivate(ctx: ModuleLifecycleContext) {
      if (moduleId === 'education' && ctx.services) {
        const activeTenant = ctx.services.authTenant.loadInitialTenantProfile().tenantId;
        ctx.services.lms.loadState(activeTenant);
      }
    },
    onDeactivate(_ctx: ModuleLifecycleContext) {
      // Graceful runtime pause without tearing down unrelated modules
    },
    onConfigChange(_nextConfig: Record<string, unknown>, _prevConfig: Record<string, unknown>) {
      // Configuration delta validated and applied
    },
  };
}

function toClientManifest(def: ModuleServiceManifest): ClientModuleManifest {
  const id = def.id as BlueprintModuleId;
  return {
    id,
    blueprintNumber: def.blueprintNumber || '00',
    name: def.name,
    shortName: def.shortName,
    version: '2.0.0',
    category: def.category,
    description: def.description,
    serviceContainerId: BLUEPRINT_32_SERVICE_CONTAINER_MAP[id] || 'operations',
    dependencies: BLUEPRINT_32_DEPENDENCIES[id] || [],
    workspaceTabs: [...def.workspaceTabs],
    apiPrefixes: [...def.apiPrefixes],
    defaultConfig: {
      enabledByDefault: def.defaultEnabled,
      serviceBasePath: def.serviceBasePath,
      submoduleCount: def.submodules.length,
      autoSyncEnabled: true,
    },
    lifecycle: createDefaultLifecycleHooks(id),
  };
}

/**
 * Canonical list of all 32 Blueprint Module Manifests (01..32).
 */
export const BLUEPRINT_32_MANIFESTS: ClientModuleManifest[] = MODULE_SERVICE_CATALOG.filter(
  (m) => m.isBlueprintCore
).map(toClientManifest);

let bootstrapPromise: Promise<string[]> | null = null;

/**
 * Registers all 32 Blueprint module manifests into the ModuleRegistry
 * and activates them in topological dependency order.
 */
export async function bootstrapClientModuleRegistry(
  registry: IClientModuleRegistry = clientModuleRegistry,
  services?: IServiceContainer
): Promise<string[]> {
  if (services) {
    registry.attachServices(services);
  }

  if (registry === clientModuleRegistry && bootstrapPromise) {
    return bootstrapPromise;
  }

  const run = async () => {
    for (const manifest of BLUEPRINT_32_MANIFESTS) {
      if (!registry.getRecord(manifest.id)) {
        registry.register(manifest);
      }
    }
    return registry.activateAll();
  };

  if (registry === clientModuleRegistry) {
    bootstrapPromise = run();
    return bootstrapPromise;
  }
  return run();
}
