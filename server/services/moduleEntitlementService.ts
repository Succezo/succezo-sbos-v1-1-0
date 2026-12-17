import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { persistence } from '../persistence';
import {
  AgencyClientRecord,
  AgencyModulePolicy,
  AgencyRecord,
  applyDomainBulkToggleToOverride,
  applyDomainBulkToggleToPolicy,
  buildDefaultAgencyModulePolicy,
  buildEmptyClientModuleOverride,
  buildModuleMapFromPreset,
  checkModuleEntitlement,
  ClientModuleOverride,
  EffectiveEntitlementsSnapshot,
  MODULE_BUNDLE_PRESETS,
  MODULE_DOMAIN_META,
  MODULE_MANIFEST_BY_ID,
  MODULE_OWNERSHIP_BOUNDARIES,
  MODULE_SERVICE_CATALOG,
  ModuleDomainCategory,
  ModuleServiceId,
  ModuleToggleState,
  resolveEffectiveModuleEntitlements,
  SparseModuleOverride,
} from '../../src/modules/moduleRegistry';

const PLATFORM_SCOPE_ID = '__platform_modules__';

let seeded = false;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Ensures initial multi-agency & multi-client seed records exist so SuperAdmins
 * can immediately govern Agency ceilings and per-Client overrides without breaking
 * existing default workspaces.
 */
export function ensureSeededAgenciesAndClients(): void {
  if (seeded) return;
  const existingAgencies = persistence.listByTenant<AgencyRecord & { tenantId: string }>(
    'agencies',
    PLATFORM_SCOPE_ID
  );

  if (existingAgencies.length === 0) {
    const now = new Date().toISOString();

    const defaultAgencies: AgencyRecord[] = [
      {
        id: 'agency-apex',
        name: 'Apex Enterprise Agency',
        slug: 'apex-enterprise',
        planTier: 'enterprise',
        status: 'active',
        contactEmail: 'ops@apex-agency.in',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'agency-meridian',
        name: 'Meridian Digital Agency',
        slug: 'meridian-digital',
        planTier: 'growth',
        status: 'active',
        contactEmail: 'hello@meridian-agency.in',
        createdAt: now,
        updatedAt: now,
      },
    ];

    for (const agency of defaultAgencies) {
      persistence.upsertInTenant('agencies', {
        ...agency,
        tenantId: PLATFORM_SCOPE_ID,
      });
      const defaultPolicy = buildDefaultAgencyModulePolicy(agency.id, 'system-seed');
      persistence.upsertInTenant('agencyModulePolicies', {
        ...defaultPolicy,
        tenantId: PLATFORM_SCOPE_ID,
      });
    }

    const defaultClients: AgencyClientRecord[] = [
      {
        id: 'client-default',
        agencyId: 'agency-apex',
        tenantId: 'default-workspace',
        name: 'Succezo Flagship Workspace',
        industryPackId: 'solo_consultant',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'client-vanguard-retail',
        agencyId: 'agency-apex',
        tenantId: 'client-vanguard-retail',
        name: 'Vanguard Retail & Mart',
        industryPackId: 'retail_supermarket',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'client-meridian-studio',
        agencyId: 'agency-meridian',
        tenantId: 'client-meridian-studio',
        name: 'Meridian Growth Studio',
        industryPackId: 'digital_agency',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    ];

    for (const client of defaultClients) {
      persistence.upsertInTenant('agencyClients', {
        ...client,
        tenantId: PLATFORM_SCOPE_ID,
        clientTenantId: client.tenantId,
      });
      const emptyOverride = buildEmptyClientModuleOverride(client, 'system-seed');
      persistence.upsertInTenant('clientModuleOverrides', {
        ...emptyOverride,
        tenantId: PLATFORM_SCOPE_ID,
        clientTenantId: client.tenantId,
      });
    }
  }

  seeded = true;
}

export function listAgencies(): AgencyRecord[] {
  ensureSeededAgenciesAndClients();
  return persistence
    .listByTenant<AgencyRecord & { tenantId: string }>('agencies', PLATFORM_SCOPE_ID)
    .map(({ tenantId: _ignored, ...rest }) => rest as AgencyRecord);
}

export function getAgencyById(agencyId: string): AgencyRecord | null {
  ensureSeededAgenciesAndClients();
  const rec = persistence.getInTenant<AgencyRecord & { tenantId: string }>(
    'agencies',
    PLATFORM_SCOPE_ID,
    agencyId
  );
  if (!rec) return null;
  const { tenantId: _ignored, ...rest } = rec;
  return rest as AgencyRecord;
}

export function listAgencyClients(agencyId?: string): AgencyClientRecord[] {
  ensureSeededAgenciesAndClients();
  const all = persistence
    .listByTenant<AgencyClientRecord & { clientTenantId?: string; tenantId: string }>(
      'agencyClients',
      PLATFORM_SCOPE_ID
    )
    .map((rec) => ({
      id: rec.id,
      agencyId: rec.agencyId,
      tenantId: rec.clientTenantId || rec.id,
      name: rec.name,
      industryPackId: rec.industryPackId || 'solo_consultant',
      status: rec.status || 'active',
      createdAt: rec.createdAt,
      updatedAt: rec.updatedAt,
    }));
  if (!agencyId) return all;
  return all.filter((c) => c.agencyId === agencyId);
}

export function getAgencyClientByIdOrTenant(idOrTenant: string): AgencyClientRecord | null {
  const clients = listAgencyClients();
  return (
    clients.find((c) => c.id === idOrTenant || c.tenantId === idOrTenant) || null
  );
}

export function getAgencyModulePolicy(agencyId: string): AgencyModulePolicy {
  ensureSeededAgenciesAndClients();
  const stored = persistence.getInTenant<AgencyModulePolicy & { tenantId: string }>(
    'agencyModulePolicies',
    PLATFORM_SCOPE_ID,
    `agency-policy:${agencyId}`
  );
  if (!stored) {
    return buildDefaultAgencyModulePolicy(agencyId, 'system');
  }
  const { tenantId: _ignored, ...rest } = stored;
  return rest as AgencyModulePolicy;
}

export function getClientModuleOverride(clientId: string): ClientModuleOverride | null {
  ensureSeededAgenciesAndClients();
  const stored = persistence.getInTenant<
    ClientModuleOverride & { clientTenantId?: string; tenantId: string }
  >('clientModuleOverrides', PLATFORM_SCOPE_ID, `client-override:${clientId}`);
  if (!stored) return null;
  return {
    id: stored.id,
    clientId: stored.clientId,
    tenantId: stored.clientTenantId || stored.clientId,
    agencyId: stored.agencyId,
    modules: stored.modules || {},
    version: Number(stored.version || 1),
    updatedBy: stored.updatedBy || 'system',
    updatedAt: stored.updatedAt || new Date().toISOString(),
  };
}

export function createAgency(params: {
  name: string;
  planTier?: 'starter' | 'growth' | 'enterprise';
  contactEmail?: string;
  actorUid?: string;
}): { agency: AgencyRecord; policy: AgencyModulePolicy } {
  ensureSeededAgenciesAndClients();
  const cleanName = params.name.trim().slice(0, 120);
  if (!cleanName) {
    throw new Error('Agency name is required.');
  }
  const slug = slugify(cleanName) || `agency-${crypto.randomBytes(3).toString('hex')}`;
  const id = `agency-${slug}-${crypto.randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();

  const agency: AgencyRecord = {
    id,
    name: cleanName,
    slug,
    planTier: params.planTier || 'growth',
    status: 'active',
    contactEmail: params.contactEmail?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };

  persistence.upsertInTenant('agencies', {
    ...agency,
    tenantId: PLATFORM_SCOPE_ID,
  });

  const policy = buildDefaultAgencyModulePolicy(id, params.actorUid || 'superadmin');
  persistence.upsertInTenant('agencyModulePolicies', {
    ...policy,
    tenantId: PLATFORM_SCOPE_ID,
  });

  persistence.appendAuditLog({
    tenantId: PLATFORM_SCOPE_ID,
    actorUid: params.actorUid || 'superadmin',
    actorRole: 'superadmin',
    actorType: 'human',
    capabilityId: 'platform.rbac.manage',
    riskTier: 'tier_3_business_impacting',
    resourceType: 'Agency',
    resourceId: agency.id,
    outcome: 'allowed',
    detail: { action: 'create_agency', name: agency.name, planTier: agency.planTier },
  });

  return { agency, policy };
}

export function createAgencyClient(params: {
  agencyId: string;
  name: string;
  industryPackId?: string;
  tenantId?: string;
  actorUid?: string;
}): { client: AgencyClientRecord; override: ClientModuleOverride } {
  ensureSeededAgenciesAndClients();
  const agency = getAgencyById(params.agencyId);
  if (!agency) {
    throw new Error(`Agency '${params.agencyId}' not found.`);
  }
  const cleanName = params.name.trim().slice(0, 120);
  if (!cleanName) {
    throw new Error('Client name is required.');
  }
  const slug = slugify(cleanName) || `client-${crypto.randomBytes(3).toString('hex')}`;
  const id = `client-${slug}-${crypto.randomBytes(2).toString('hex')}`;
  const tenantId = (params.tenantId?.trim() || id).slice(0, 80);
  const now = new Date().toISOString();

  const client: AgencyClientRecord = {
    id,
    agencyId: agency.id,
    tenantId,
    name: cleanName,
    industryPackId: params.industryPackId?.trim() || 'solo_consultant',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  persistence.upsertInTenant('agencyClients', {
    ...client,
    tenantId: PLATFORM_SCOPE_ID,
    clientTenantId: client.tenantId,
  });

  const override = buildEmptyClientModuleOverride(client, params.actorUid || 'superadmin');
  persistence.upsertInTenant('clientModuleOverrides', {
    ...override,
    tenantId: PLATFORM_SCOPE_ID,
    clientTenantId: client.tenantId,
  });

  persistence.appendAuditLog({
    tenantId: client.tenantId,
    actorUid: params.actorUid || 'superadmin',
    actorRole: 'superadmin',
    actorType: 'human',
    capabilityId: 'platform.rbac.manage',
    riskTier: 'tier_3_business_impacting',
    resourceType: 'AgencyClient',
    resourceId: client.id,
    outcome: 'allowed',
    detail: { action: 'create_client', agencyId: agency.id, name: client.name },
  });

  return { client, override };
}

function sanitizeAgencyModulesPayload(
  raw: Record<string, unknown> | undefined,
  existing: AgencyModulePolicy
): Record<ModuleServiceId, ModuleToggleState> {
  const next = {} as Record<ModuleServiceId, ModuleToggleState>;
  for (const manifest of MODULE_SERVICE_CATALOG) {
    const prev = existing.modules[manifest.id];
    const incoming = raw?.[manifest.id] as
      | { enabled?: boolean; submodules?: Record<string, boolean> }
      | undefined;

    const enabled =
      typeof incoming?.enabled === 'boolean'
        ? incoming.enabled
        : prev?.enabled ?? manifest.defaultEnabled;

    const submodules: Record<string, boolean> = {};
    for (const sub of manifest.submodules) {
      if (incoming?.submodules && typeof incoming.submodules[sub.id] === 'boolean') {
        submodules[sub.id] = incoming.submodules[sub.id];
      } else if (prev?.submodules && typeof prev.submodules[sub.id] === 'boolean') {
        submodules[sub.id] = prev.submodules[sub.id];
      } else {
        submodules[sub.id] = enabled;
      }
    }
    next[manifest.id] = { enabled, submodules };
  }
  return next;
}

export function saveAgencyModulePolicy(params: {
  agencyId: string;
  modules: Record<string, unknown>;
  actorUid: string;
}): AgencyModulePolicy {
  ensureSeededAgenciesAndClients();
  const agency = getAgencyById(params.agencyId);
  if (!agency) {
    throw new Error(`Agency '${params.agencyId}' not found.`);
  }
  const existing = getAgencyModulePolicy(agency.id);
  const sanitized = sanitizeAgencyModulesPayload(params.modules, existing);

  const updated: AgencyModulePolicy = {
    id: `agency-policy:${agency.id}`,
    agencyId: agency.id,
    modules: sanitized,
    version: (existing.version || 1) + 1,
    updatedBy: params.actorUid,
    updatedAt: new Date().toISOString(),
  };

  persistence.upsertInTenant('agencyModulePolicies', {
    ...updated,
    tenantId: PLATFORM_SCOPE_ID,
  });

  persistence.appendAuditLog({
    tenantId: PLATFORM_SCOPE_ID,
    actorUid: params.actorUid,
    actorRole: 'superadmin',
    actorType: 'human',
    capabilityId: 'platform.rbac.manage',
    riskTier: 'tier_4_high_impact_approval',
    resourceType: 'AgencyModulePolicy',
    resourceId: agency.id,
    outcome: 'allowed',
    detail: { version: updated.version, agencyName: agency.name },
  });

  return updated;
}

export function applyPresetToAgencyPolicy(params: {
  agencyId: string;
  presetId: string;
  actorUid: string;
}): AgencyModulePolicy {
  const preset = MODULE_BUNDLE_PRESETS.find((p) => p.id === params.presetId);
  if (!preset) {
    throw new Error(`Unknown module bundle preset '${params.presetId}'.`);
  }
  const modules = buildModuleMapFromPreset(preset);
  return saveAgencyModulePolicy({
    agencyId: params.agencyId,
    modules,
    actorUid: params.actorUid,
  });
}

export function bulkToggleAgencyDomain(params: {
  agencyId: string;
  domain: ModuleDomainCategory;
  enabled: boolean;
  actorUid: string;
}): AgencyModulePolicy {
  if (!MODULE_DOMAIN_META[params.domain]) {
    throw new Error(`Unknown module domain '${params.domain}'.`);
  }
  const existing = getAgencyModulePolicy(params.agencyId);
  const nextModules = applyDomainBulkToggleToPolicy(
    existing.modules,
    params.domain,
    params.enabled
  );
  return saveAgencyModulePolicy({
    agencyId: params.agencyId,
    modules: nextModules,
    actorUid: params.actorUid,
  });
}

export function bulkToggleClientDomain(params: {
  clientId: string;
  domain: ModuleDomainCategory;
  enabled: boolean;
  actorUid: string;
}): { override: ClientModuleOverride; effective: EffectiveEntitlementsSnapshot } {
  if (!MODULE_DOMAIN_META[params.domain]) {
    throw new Error(`Unknown module domain '${params.domain}'.`);
  }
  ensureSeededAgenciesAndClients();
  const client = getAgencyClientByIdOrTenant(params.clientId);
  if (!client) {
    throw new Error(`Client '${params.clientId}' not found.`);
  }
  const agencyPolicy = getAgencyModulePolicy(client.agencyId);
  const existingOverride = getClientModuleOverride(client.id);
  const nextOverrides = applyDomainBulkToggleToOverride(
    existingOverride?.modules || {},
    agencyPolicy.modules,
    params.domain,
    params.enabled
  );
  return saveClientModuleOverride({
    clientId: client.id,
    modules: nextOverrides,
    actorUid: params.actorUid,
  });
}

function sanitizeClientOverridesPayload(
  raw: Record<string, unknown> | undefined
): Partial<Record<ModuleServiceId, SparseModuleOverride>> {
  const next: Partial<Record<ModuleServiceId, SparseModuleOverride>> = {};
  if (!raw || typeof raw !== 'object') return next;

  for (const manifest of MODULE_SERVICE_CATALOG) {
    const incoming = raw[manifest.id] as
      | { enabled?: boolean; submodules?: Record<string, boolean> }
      | undefined;
    if (!incoming || typeof incoming !== 'object') continue;

    const entry: SparseModuleOverride = {};
    if (typeof incoming.enabled === 'boolean') {
      entry.enabled = incoming.enabled;
    }
    if (incoming.submodules && typeof incoming.submodules === 'object') {
      const subs: Record<string, boolean> = {};
      for (const sub of manifest.submodules) {
        if (typeof incoming.submodules[sub.id] === 'boolean') {
          subs[sub.id] = incoming.submodules[sub.id];
        }
      }
      if (Object.keys(subs).length > 0) {
        entry.submodules = subs;
      }
    }
    if (entry.enabled !== undefined || entry.submodules !== undefined) {
      next[manifest.id] = entry;
    }
  }

  return next;
}

export function saveClientModuleOverride(params: {
  clientId: string;
  modules: Record<string, unknown>;
  actorUid: string;
}): { override: ClientModuleOverride; effective: EffectiveEntitlementsSnapshot } {
  ensureSeededAgenciesAndClients();
  const client = getAgencyClientByIdOrTenant(params.clientId);
  if (!client) {
    throw new Error(`Client '${params.clientId}' not found.`);
  }
  const agency = getAgencyById(client.agencyId);
  if (!agency) {
    throw new Error(`Parent agency '${client.agencyId}' not found.`);
  }

  const existing = getClientModuleOverride(client.id);
  const sanitized = sanitizeClientOverridesPayload(params.modules);

  const updated: ClientModuleOverride = {
    id: `client-override:${client.id}`,
    clientId: client.id,
    tenantId: client.tenantId,
    agencyId: client.agencyId,
    modules: sanitized,
    version: (existing?.version || 0) + 1,
    updatedBy: params.actorUid,
    updatedAt: new Date().toISOString(),
  };

  persistence.upsertInTenant('clientModuleOverrides', {
    ...updated,
    tenantId: PLATFORM_SCOPE_ID,
    clientTenantId: client.tenantId,
  });

  const agencyPolicy = getAgencyModulePolicy(agency.id);
  const effective = resolveEffectiveModuleEntitlements({
    agency,
    client,
    agencyPolicy,
    clientOverride: updated,
  });

  persistence.appendAuditLog({
    tenantId: client.tenantId,
    actorUid: params.actorUid,
    actorRole: 'superadmin',
    actorType: 'human',
    capabilityId: 'platform.rbac.manage',
    riskTier: 'tier_4_high_impact_approval',
    resourceType: 'ClientModuleOverride',
    resourceId: client.id,
    outcome: 'allowed',
    detail: {
      agencyId: agency.id,
      version: updated.version,
      enabledModuleCount: effective.enabledModuleCount,
    },
  });

  return { override: updated, effective };
}

export function resetClientModuleOverride(params: {
  clientId: string;
  actorUid: string;
}): { override: ClientModuleOverride; effective: EffectiveEntitlementsSnapshot } {
  return saveClientModuleOverride({
    clientId: params.clientId,
    modules: {},
    actorUid: params.actorUid,
  });
}

/**
 * Resolves the effective module & submodule entitlements for any tenantId or clientId.
 * Unregistered ad-hoc tenants (e.g. unit test ephemeral tenants) receive the full
 * default entitlement set to remain backwards-compatible.
 */
export function resolveEffectiveEntitlementsForTenant(
  tenantOrClientId: string
): EffectiveEntitlementsSnapshot {
  ensureSeededAgenciesAndClients();
  const normalized = (tenantOrClientId || 'default-workspace').trim() || 'default-workspace';
  const client = getAgencyClientByIdOrTenant(normalized);

  if (!client) {
    return resolveEffectiveModuleEntitlements({
      agency: { id: 'agency-unassigned', name: 'Default Platform Agency' },
      client: { id: normalized, name: normalized, tenantId: normalized },
      agencyPolicy: buildDefaultAgencyModulePolicy('agency-unassigned', 'system'),
      clientOverride: null,
    });
  }

  const agency = getAgencyById(client.agencyId) || {
    id: client.agencyId,
    name: client.agencyId,
  };
  const agencyPolicy = getAgencyModulePolicy(agency.id);
  const clientOverride = getClientModuleOverride(client.id);

  return resolveEffectiveModuleEntitlements({
    agency,
    client,
    agencyPolicy,
    clientOverride,
  });
}

/**
 * Programmatic entitlement check used by Express middleware and executeGovernedCapability.
 */
export function assertTenantModuleEntitled(
  tenantId: string,
  moduleId: ModuleServiceId,
  submoduleId?: string
): {
  allowed: boolean;
  snapshot: EffectiveEntitlementsSnapshot;
  blockedBy?: 'agency_ceiling' | 'client_override';
  reason?: string;
} {
  const snapshot = resolveEffectiveEntitlementsForTenant(tenantId);
  const check = checkModuleEntitlement(snapshot, moduleId, submoduleId);
  return {
    allowed: check.allowed,
    snapshot,
    blockedBy: check.blockedBy,
    reason: check.reason,
  };
}

/**
 * Express middleware enforcing per-agency / per-client module and optional submodule access.
 * Returns HTTP 403 Forbidden with structured JSON metadata if disabled.
 */
export function requireModuleEntitlement(
  moduleId: ModuleServiceId,
  submoduleId?: string
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const tenantId =
      req.tenantId ||
      req.auth?.tenantId ||
      (typeof req.headers['x-tenant-id'] === 'string' && req.headers['x-tenant-id'].trim()) ||
      'default-workspace';

    const result = assertTenantModuleEntitled(tenantId, moduleId, submoduleId);
    if (!result.allowed) {
      const manifest = MODULE_MANIFEST_BY_ID[moduleId];
      persistence.appendAuditLog({
        tenantId,
        actorUid: req.auth?.uid || 'anonymous',
        actorRole: req.auth?.role || 'client',
        actorType: 'human',
        capabilityId: `module.${moduleId}${submoduleId ? `.${submoduleId}` : ''}`,
        riskTier: 'tier_2_low_risk_reversible',
        resourceType: manifest?.name || moduleId,
        outcome: 'denied',
        detail: {
          code: submoduleId ? 'SUBMODULE_DISABLED' : 'MODULE_DISABLED',
          moduleId,
          submoduleId: submoduleId || null,
          blockedBy: result.blockedBy,
          path: req.originalUrl,
        },
      });

      return res.status(403).json({
        error: result.reason || `Module '${moduleId}' is disabled for this workspace.`,
        code: submoduleId ? 'SUBMODULE_DISABLED' : 'MODULE_DISABLED',
        moduleId,
        submoduleId: submoduleId || null,
        tenantId,
        agencyId: result.snapshot.agencyId,
        clientId: result.snapshot.clientId,
        blockedBy: result.blockedBy || 'client_override',
      });
    }

    return next();
  };
}

/**
 * Returns the full SuperAdmin control plane payload: all agencies, their policies,
 * all clients, their sparse overrides, and each client's computed effective snapshot.
 */
export function getSuperAdminGovernanceSnapshot() {
  const agencies = listAgencies();
  const clients = listAgencyClients();

  return {
    catalog: MODULE_SERVICE_CATALOG,
    domains: MODULE_DOMAIN_META,
    ownershipBoundaries: MODULE_OWNERSHIP_BOUNDARIES,
    presets: MODULE_BUNDLE_PRESETS,
    agencies: agencies.map((agency) => {
      const policy = getAgencyModulePolicy(agency.id);
      const agencyClients = clients
        .filter((c) => c.agencyId === agency.id)
        .map((client) => {
          const override = getClientModuleOverride(client.id) || buildEmptyClientModuleOverride(client);
          const effective = resolveEffectiveModuleEntitlements({
            agency,
            client,
            agencyPolicy: policy,
            clientOverride: override,
          });
          return {
            ...client,
            override,
            effective,
          };
        });

      const enabledAgencyModules = MODULE_SERVICE_CATALOG.filter(
        (m) => policy.modules[m.id]?.enabled
      ).length;

      return {
        ...agency,
        policy,
        enabledModuleCount: enabledAgencyModules,
        totalModuleCount: MODULE_SERVICE_CATALOG.length,
        clients: agencyClients,
      };
    }),
  };
}

/**
 * Longest-prefix-first mapping from existing `/api/*` domain routes to their
 * governing modular service & submodule so every legacy endpoint enforces
 * the same per-agency / per-client HTTP 403 boundary as `/api/services/*`.
 */
const LEGACY_API_ROUTE_ENTITLEMENT_RULES: ReadonlyArray<{
  prefix: string;
  moduleId: ModuleServiceId;
  submoduleId?: string;
}> = [
  // POS vs Inventory (strictly separated)
  { prefix: '/erp/pos/shifts', moduleId: 'pos', submoduleId: 'pos.shifts' },
  { prefix: '/erp/pos/sales', moduleId: 'pos', submoduleId: 'pos.checkout' },
  { prefix: '/erp/pos', moduleId: 'pos' },
  { prefix: '/erp/inventory', moduleId: 'inventory', submoduleId: 'inventory.stock' },
  { prefix: '/erp/purchase-orders', moduleId: 'inventory', submoduleId: 'inventory.procurement' },
  { prefix: '/erp/vendor-bills', moduleId: 'inventory', submoduleId: 'inventory.procurement' },
  { prefix: '/erp/damage-returns', moduleId: 'inventory', submoduleId: 'inventory.rma' },
  { prefix: '/qr/assets', moduleId: 'inventory', submoduleId: 'inventory.movements' },
  // Accounting vs Finance vs Billing
  { prefix: '/finance/journals', moduleId: 'accounting', submoduleId: 'accounting.coa_journals' },
  { prefix: '/finance/ar-ap-aging', moduleId: 'accounting', submoduleId: 'accounting.ar_ap' },
  { prefix: '/finance', moduleId: 'accounting' },
  { prefix: '/field-expenses', moduleId: 'finance', submoduleId: 'finance.expenses' },
  { prefix: '/erp/invoices', moduleId: 'billing', submoduleId: 'billing.invoices' },
  { prefix: '/agreements', moduleId: 'billing', submoduleId: 'billing.contracts' },
  // CRM & Staff vCards
  { prefix: '/crm/timeline', moduleId: 'crm', submoduleId: 'crm.customer_360' },
  { prefix: '/crm', moduleId: 'crm' },
  { prefix: '/vcards', moduleId: 'crm', submoduleId: 'crm.vcards' },
  // GBP vs Social
  { prefix: '/growth', moduleId: 'gbp', submoduleId: 'gbp.locations' },
  { prefix: '/comms', moduleId: 'gbp', submoduleId: 'gbp.posts_seo' },
  { prefix: '/social', moduleId: 'social', submoduleId: 'social.publisher' },
  // Payroll vs HR/HCM (strictly separated)
  { prefix: '/hrms/payruns', moduleId: 'payroll', submoduleId: 'payroll.runs' },
  { prefix: '/hrms/leaves', moduleId: 'hr-hcm', submoduleId: 'hrms.leaves' },
  { prefix: '/hrms/security', moduleId: 'hr-hcm', submoduleId: 'hrms.attendance' },
  { prefix: '/hrms/biometric', moduleId: 'hr-hcm', submoduleId: 'hrms.attendance' },
  { prefix: '/hrms/hierarchy', moduleId: 'hr-hcm', submoduleId: 'hrms.roster' },
  { prefix: '/hrms/employees', moduleId: 'hr-hcm', submoduleId: 'hrms.roster' },
  { prefix: '/hrms', moduleId: 'hr-hcm' },
  // Projects, Booking, Support, Education, Integrations & Verticals
  { prefix: '/tasks', moduleId: 'projects', submoduleId: 'projects.tasks_views' },
  { prefix: '/appointments', moduleId: 'booking', submoduleId: 'booking.lifecycle' },
  { prefix: '/workflows', moduleId: 'projects', submoduleId: 'projects.time_workflows' },
  { prefix: '/support', moduleId: 'support', submoduleId: 'support.tickets' },
  { prefix: '/lms', moduleId: 'education', submoduleId: 'education.courses_lms' },
  { prefix: '/verticals', moduleId: 'verticals' },
];

export function createLegacyRouteEntitlementGuard() {
  return (req: Request, res: Response, next: NextFunction) => {
    const normalizedPath = req.path.startsWith('/v1/')
      ? req.path.slice(3)
      : req.path === '/v1'
        ? '/'
        : req.path;

    // Platform governance, registry, gateway & modular services handle their own middleware
    if (
      normalizedPath.startsWith('/platform/') ||
      normalizedPath.startsWith('/services/') ||
      normalizedPath.startsWith('/registry/') ||
      normalizedPath.startsWith('/gateway/')
    ) {
      return next();
    }
    const match = LEGACY_API_ROUTE_ENTITLEMENT_RULES.find((rule) =>
      normalizedPath === rule.prefix || normalizedPath.startsWith(`${rule.prefix}/`)
    );
    if (!match) {
      return next();
    }
    return requireModuleEntitlement(match.moduleId, match.submoduleId)(req, res, next);
  };
}

