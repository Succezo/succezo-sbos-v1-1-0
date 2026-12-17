import { apiClient } from './apiClient';

export interface RegistryModuleItem {
  id: string;
  name: string;
  version: string;
  previousVersion?: string;
  description: string;
  domain: string;
  ownerTeam: string;
  state: 'registered' | 'installed' | 'active' | 'inactive' | 'upgrading' | 'degraded' | 'uninstalled';
  critical: boolean;
  platformCompatibility: string;
  blueprintModuleIds: string[];
  dependencies: Array<{ moduleId: string; versionRange: string; optional?: boolean }>;
  dependents: string[];
  permissions: string[];
  ownedBuckets: string[];
  contract: {
    apiVersion: string;
    contractVersion: string;
    mountPrefixes: string[];
    publishedEvents: string[];
    consumedEvents: string[];
  };
  appliedMigrations: string[];
  config: Record<string, string | number | boolean>;
  updatedAt: string;
}

export interface RegistryCatalogResponse {
  ok: boolean;
  platformVersion: string;
  totalModules: number;
  activeModules: number;
  modules: RegistryModuleItem[];
}

export interface RegistryHealthReportItem {
  moduleId: string;
  version: string;
  state: string;
  healthy: boolean;
  checkedAt: string;
  latencyMs: number;
  error?: string;
}

export interface RegistryHealthResponse {
  ok: boolean;
  healthy: boolean;
  platformVersion: string;
  totalModules: number;
  activeModules: number;
  unhealthyModules: number;
  checkedAt: string;
  modules: RegistryHealthReportItem[];
}

export interface RegistryAuditLogItem {
  id: string;
  timestamp: string;
  moduleId: string;
  action: string;
  actorUid: string;
  fromVersion?: string;
  toVersion?: string;
  fromState?: string;
  toState?: string;
  outcome: 'success' | 'rejected' | 'failed';
  reason?: string;
}

export const moduleRegistryClient = {
  getCatalog: (tenantId?: string) =>
    apiClient.get<RegistryCatalogResponse>('/registry/catalog', { tenantId }),

  getHealth: (tenantId?: string) =>
    apiClient.get<RegistryHealthResponse>('/registry/health', { tenantId }),

  getAuditLogs: (moduleId?: string, tenantId?: string) =>
    apiClient.get<{ ok: boolean; logs: RegistryAuditLogItem[] }>(
      moduleId ? `/registry/audit-logs?moduleId=${encodeURIComponent(moduleId)}` : '/registry/audit-logs',
      { tenantId }
    ),

  activate: (moduleId: string, tenantId?: string) =>
    apiClient.post<{ ok: boolean; module: RegistryModuleItem }>(
      `/registry/modules/${encodeURIComponent(moduleId)}/activate`,
      {},
      { tenantId }
    ),

  deactivate: (moduleId: string, force = false, tenantId?: string) =>
    apiClient.post<{ ok: boolean; module: RegistryModuleItem }>(
      `/registry/modules/${encodeURIComponent(moduleId)}/deactivate`,
      { force },
      { tenantId }
    ),

  rollback: (moduleId: string, tenantId?: string) =>
    apiClient.post<{ ok: boolean; module: RegistryModuleItem }>(
      `/registry/modules/${encodeURIComponent(moduleId)}/rollback`,
      {},
      { tenantId }
    ),
};
