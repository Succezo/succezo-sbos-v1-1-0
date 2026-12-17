import { useCallback, useEffect, useState } from 'react';
import { authorizedFetch, getActiveTenantId, setActiveTenantId } from './apiClient';
import {
  AgencyClientRecord,
  AgencyModulePolicy,
  AgencyRecord,
  checkModuleEntitlement,
  ClientModuleOverride,
  EffectiveEntitlementsSnapshot,
  getEnabledSubmoduleIds,
  isWorkspaceTabEntitled,
  MODULE_SERVICE_CATALOG,
  ModuleBundlePreset,
  ModuleDomainCategory,
  ModuleDomainMeta,
  ModuleOwnershipBoundary,
  ModuleServiceId,
  ModuleServiceManifest,
} from '../modules/moduleRegistry';

export const MODULE_ENTITLEMENTS_UPDATED_EVENT = 'succezo:module-entitlements-updated';
export const ACTIVE_TENANT_CHANGED_EVENT = 'succezo:active-tenant-changed';

export interface GovernanceAgencyNode extends AgencyRecord {
  policy: AgencyModulePolicy;
  enabledModuleCount: number;
  totalModuleCount: number;
  clients: Array<
    AgencyClientRecord & {
      override: ClientModuleOverride;
      effective: EffectiveEntitlementsSnapshot;
    }
  >;
}

export interface SuperAdminGovernanceResponse {
  ok: boolean;
  catalog: ModuleServiceManifest[];
  domains?: Record<ModuleDomainCategory, ModuleDomainMeta>;
  ownershipBoundaries?: ModuleOwnershipBoundary[];
  presets: ModuleBundlePreset[];
  agencies: GovernanceAgencyNode[];
}

export function broadcastModuleEntitlementsUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(MODULE_ENTITLEMENTS_UPDATED_EVENT));
}

export function switchActiveClientWorkspace(tenantId: string): void {
  const normalized = (tenantId || 'default-workspace').trim() || 'default-workspace';
  setActiveTenantId(normalized);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(ACTIVE_TENANT_CHANGED_EVENT, { detail: { tenantId: normalized } })
    );
    window.dispatchEvent(new CustomEvent(MODULE_ENTITLEMENTS_UPDATED_EVENT));
  }
}

export async function fetchEffectiveEntitlements(
  tenantId?: string
): Promise<EffectiveEntitlementsSnapshot | null> {
  const target = (tenantId || getActiveTenantId()).trim() || 'default-workspace';
  const resp = await authorizedFetch(
    `/api/platform/modules/effective?tenantId=${encodeURIComponent(target)}`,
    {
      headers: {
        'X-Tenant-ID': target,
      },
    }
  );
  if (!resp.ok) {
    return null;
  }
  const data = (await resp.json()) as { ok?: boolean; effective?: EffectiveEntitlementsSnapshot };
  return data.effective || null;
}

export async function fetchSuperAdminGovernance(): Promise<SuperAdminGovernanceResponse> {
  const resp = await authorizedFetch('/api/platform/modules/agencies');
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || 'Failed to load agency module governance.');
  }
  return data as SuperAdminGovernanceResponse;
}

export async function bulkToggleAgencyDomainRequest(
  agencyId: string,
  domain: ModuleDomainCategory,
  enabled: boolean
): Promise<{ ok: boolean; domain: ModuleDomainCategory; enabled: boolean; affectedModules: ModuleServiceId[] }> {
  const resp = await authorizedFetch(
    `/api/platform/modules/agencies/${encodeURIComponent(agencyId)}/domain-toggle`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain, enabled }),
    }
  );
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || 'Failed to update domain modules for agency.');
  }
  broadcastModuleEntitlementsUpdated();
  return data;
}

export async function bulkToggleClientDomainRequest(
  clientId: string,
  domain: ModuleDomainCategory,
  enabled: boolean
): Promise<{ ok: boolean; domain: ModuleDomainCategory; enabled: boolean; affectedModules: ModuleServiceId[] }> {
  const resp = await authorizedFetch(
    `/api/platform/modules/clients/${encodeURIComponent(clientId)}/domain-toggle`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain, enabled }),
    }
  );
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || 'Failed to update domain overrides for client.');
  }
  broadcastModuleEntitlementsUpdated();
  return data;
}

export function useModuleEntitlements(explicitTenantId?: string) {
  const [activeTenantId, setLocalTenantId] = useState<string>(() =>
    explicitTenantId || getActiveTenantId()
  );
  const [effective, setEffective] = useState<EffectiveEntitlementsSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (explicitTenantId) {
      setLocalTenantId(explicitTenantId);
    }
  }, [explicitTenantId]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const target = explicitTenantId || getActiveTenantId();
      setLocalTenantId(target);
      const snapshot = await fetchEffectiveEntitlements(target);
      if (snapshot) {
        setEffective(snapshot);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load module entitlements.');
    } finally {
      setLoading(false);
    }
  }, [explicitTenantId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onUpdated = () => {
      void refresh();
    };
    const onTenantChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tenantId?: string }>).detail;
      if (detail?.tenantId && !explicitTenantId) {
        setLocalTenantId(detail.tenantId);
      }
      void refresh();
    };
    window.addEventListener(MODULE_ENTITLEMENTS_UPDATED_EVENT, onUpdated);
    window.addEventListener(ACTIVE_TENANT_CHANGED_EVENT, onTenantChange);
    return () => {
      window.removeEventListener(MODULE_ENTITLEMENTS_UPDATED_EVENT, onUpdated);
      window.removeEventListener(ACTIVE_TENANT_CHANGED_EVENT, onTenantChange);
    };
  }, [explicitTenantId, refresh]);

  const isModuleEnabled = useCallback(
    (moduleId: ModuleServiceId): boolean => {
      if (!effective) return true;
      return checkModuleEntitlement(effective, moduleId).allowed;
    },
    [effective]
  );

  const isSubmoduleEnabled = useCallback(
    (moduleId: ModuleServiceId, submoduleId: string): boolean => {
      if (!effective) return true;
      return checkModuleEntitlement(effective, moduleId, submoduleId).allowed;
    },
    [effective]
  );

  const getEnabledSubmodules = useCallback(
    (moduleId: ModuleServiceId): string[] => getEnabledSubmoduleIds(moduleId, effective),
    [effective]
  );

  const isTabEnabled = useCallback(
    (tabId: string): boolean => isWorkspaceTabEntitled(tabId, effective),
    [effective]
  );

  return {
    activeTenantId,
    effective,
    loading,
    error,
    catalog: MODULE_SERVICE_CATALOG,
    refresh,
    isModuleEnabled,
    isSubmoduleEnabled,
    getEnabledSubmodules,
    isTabEnabled,
  };
}
