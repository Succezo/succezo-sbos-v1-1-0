import { Router } from 'express';
import { requireAuth, requireRole } from '../security';
import {
  CANONICAL_EVENT_CATALOG,
  MODULE_BUNDLE_PRESETS,
  MODULE_CATEGORY_LABELS,
  MODULE_DOMAIN_META,
  MODULE_DOMAIN_ORDER,
  MODULE_OWNERSHIP_BOUNDARIES,
  MODULE_SERVICE_CATALOG,
  ModuleDomainCategory,
  ModuleServiceId,
} from '../../src/modules/moduleRegistry';
import {
  applyPresetToAgencyPolicy,
  bulkToggleAgencyDomain,
  bulkToggleClientDomain,
  createAgency,
  createAgencyClient,
  getSuperAdminGovernanceSnapshot,
  requireModuleEntitlement,
  resetClientModuleOverride,
  resolveEffectiveEntitlementsForTenant,
  saveAgencyModulePolicy,
  saveClientModuleOverride,
} from './moduleEntitlementService';
import { persistence } from '../persistence';
import {
  BlueprintModuleRecord,
  createBlueprintModuleRecord,
  deleteBlueprintModuleRecord,
  DeliveryStageStatus,
  getBlueprintArchitectureSummary,
  getBlueprintWorkspaceSnapshot,
  getModuleCustomization,
  listAllModuleCustomizations,
  listApprovalGates,
  listBlueprintModuleRecords,
  listCanonicalEvents,
  resetModuleCustomization,
  resolveApprovalGate,
  saveModuleCustomization,
  toggleBlueprintDodItem,
  toggleBlueprintModuleFeature,
  updateBlueprintDeliveryStage,
  updateBlueprintModuleRecord,
} from './blueprintDomainService';
import {
  crossModuleEventBus,
  SPLIT_OWNERSHIP_EVENT_ROUTES,
} from './crossModuleEventBus';
import { attachCrmMicroserviceRoutes } from './crmMicroservice';
import { attachSalesMicroserviceRoutes } from './salesMicroservice';
import { attachEcommerceMicroserviceRoutes } from './ecommerceMicroservice';
import { attachBookingMicroserviceRoutes } from './bookingMicroservice';
import { attachGbpMicroserviceRoutes } from './gbpReviewService';
import { attachCmsMicroserviceRoutes } from './cmsMicroservice';
import { attachLandingCmsMicroserviceRoutes } from './landingCmsMicroservice';
import { attachCustomizationMicroserviceRoutes } from './customizationMicroservice';
import { attachSurveysMicroserviceRoutes } from './surveysMicroservice';
import { attachIotMicroserviceRoutes } from './iotMicroservice';
import { attachEducationMicroserviceRoutes } from './educationMicroservice';
import { attachHealthcareMicroserviceRoutes } from './healthcareMicroservice';
import { attachIntegrationHubMicroserviceRoutes } from './integrationHubMicroservice';
import { attachAnalyticsMicroserviceRoutes } from './analyticsMicroservice';
import { attachAiServiceMicroserviceRoutes } from './aiServiceMicroservice';
import { attachMultiAgentMicroserviceRoutes } from './multiAgentMicroservice';
import { attachHrHcmMicroserviceRoutes } from './hrHcmMicroservice';
import { attachOnboardingMicroserviceRoutes } from './onboardingMicroservice';
import { attachCommunicationHubMicroserviceRoutes } from './communicationHubMicroservice';
import { performance } from 'perf_hooks';
import {
  approveHeldSaga,
  completeBookingToInvoiceSaga,
  computeCrossFunctionalStateSnapshot,
  createStockTransferOrder,
  crossFunctionalFlowStream,
  executeCommerceOmnichannelSaga,
  executeHireToPaySaga,
  executeLeadToCashSaga,
  executeOffboardingClearance,
  executeProcureToPaySaga,
  getCrossFunctionalFlowOverview,
  getUnifiedCustomer360,
  receiveStockTransferOrder,
  reverseSagaJournalVoucher,
  runArDunningSweep,
  scanLowStockAutoReorder,
} from './crossFunctionalSagaService';
import {
  getMicroservicesTelemetrySnapshot,
  observeMicroserviceTelemetry,
  recordMicroserviceRequest,
  runMicroserviceHealthProbe,
  type TrackedMicroserviceId,
} from './microserviceTelemetry';

/**
 * SuperAdmin Module Governance Router (`/api/platform/modules/*`)
 * Controls Agency ceilings, per-Client overrides, 5-domain bulk toggles,
 * presets, ownership boundaries, and effective entitlement snapshots.
 */
export const platformModulesRouter = Router();

platformModulesRouter.get('/catalog', (_req, res) => {
  return res.json({
    ok: true,
    domainOrder: MODULE_DOMAIN_ORDER,
    domains: MODULE_DOMAIN_META,
    categories: MODULE_CATEGORY_LABELS,
    ownershipBoundaries: MODULE_OWNERSHIP_BOUNDARIES,
    canonicalEvents: CANONICAL_EVENT_CATALOG,
    presets: MODULE_BUNDLE_PRESETS,
    modules: MODULE_SERVICE_CATALOG,
    counts: {
      total: MODULE_SERVICE_CATALOG.length,
      blueprint: MODULE_SERVICE_CATALOG.filter((m) => m.isBlueprintCore).length,
      addons: MODULE_SERVICE_CATALOG.filter((m) => !m.isBlueprintCore).length,
    },
  });
});

platformModulesRouter.get('/effective', requireAuth, (req, res) => {
  const requestedTenant =
    req.tenantId ||
    req.auth?.tenantId ||
    'default-workspace';

  const snapshot = resolveEffectiveEntitlementsForTenant(requestedTenant);
  return res.json({
    ok: true,
    effective: snapshot,
  });
});

platformModulesRouter.get(
  '/agencies',
  requireAuth,
  requireRole(['superadmin', 'admin', 'agency']),
  (_req, res) => {
    const snapshot = getSuperAdminGovernanceSnapshot();
    return res.json({
      ok: true,
      ...snapshot,
    });
  }
);

platformModulesRouter.post(
  '/agencies',
  requireAuth,
  requireRole(['superadmin', 'admin']),
  (req, res) => {
    try {
      const { name, planTier, contactEmail } = req.body || {};
      const result = createAgency({
        name: String(name || ''),
        planTier:
          planTier === 'starter' || planTier === 'growth' || planTier === 'enterprise'
            ? planTier
            : 'growth',
        contactEmail: typeof contactEmail === 'string' ? contactEmail : undefined,
        actorUid: req.auth?.uid || 'superadmin',
      });
      return res.status(201).json({ ok: true, ...result });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to create agency.' });
    }
  }
);

platformModulesRouter.post(
  '/clients',
  requireAuth,
  requireRole(['superadmin', 'admin']),
  (req, res) => {
    try {
      const { agencyId, name, industryPackId, tenantId } = req.body || {};
      const result = createAgencyClient({
        agencyId: String(agencyId || ''),
        name: String(name || ''),
        industryPackId: typeof industryPackId === 'string' ? industryPackId : undefined,
        tenantId: typeof tenantId === 'string' ? tenantId : undefined,
        actorUid: req.auth?.uid || 'superadmin',
      });
      return res.status(201).json({ ok: true, ...result });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to create client.' });
    }
  }
);

platformModulesRouter.put(
  '/agencies/:agencyId/policy',
  requireAuth,
  requireRole(['superadmin', 'admin']),
  (req, res) => {
    try {
      const agencyId = String(req.params.agencyId || '');
      const { modules } = req.body || {};
      if (!modules || typeof modules !== 'object') {
        return res.status(400).json({ error: 'modules policy object is required.' });
      }
      const policy = saveAgencyModulePolicy({
        agencyId,
        modules,
        actorUid: req.auth?.uid || 'superadmin',
      });
      return res.json({
        ok: true,
        policy,
        governance: getSuperAdminGovernanceSnapshot(),
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to save agency policy.' });
    }
  }
);

platformModulesRouter.put(
  '/agencies/:agencyId/domain-toggle',
  requireAuth,
  requireRole(['superadmin', 'admin']),
  (req, res) => {
    try {
      const agencyId = String(req.params.agencyId || '');
      const domain = String(req.body?.domain || '') as ModuleDomainCategory;
      const enabled = Boolean(req.body?.enabled);
      const policy = bulkToggleAgencyDomain({
        agencyId,
        domain,
        enabled,
        actorUid: req.auth?.uid || 'superadmin',
      });
      return res.json({
        ok: true,
        policy,
        governance: getSuperAdminGovernanceSnapshot(),
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to toggle agency domain.' });
    }
  }
);

platformModulesRouter.post(
  '/agencies/:agencyId/preset',
  requireAuth,
  requireRole(['superadmin', 'admin']),
  (req, res) => {
    try {
      const agencyId = String(req.params.agencyId || '');
      const presetId = String(req.body?.presetId || '');
      const policy = applyPresetToAgencyPolicy({
        agencyId,
        presetId,
        actorUid: req.auth?.uid || 'superadmin',
      });
      return res.json({
        ok: true,
        policy,
        governance: getSuperAdminGovernanceSnapshot(),
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to apply bundle preset.' });
    }
  }
);

platformModulesRouter.put(
  '/clients/:clientId/overrides',
  requireAuth,
  requireRole(['superadmin', 'admin']),
  (req, res) => {
    try {
      const clientId = String(req.params.clientId || '');
      const { modules } = req.body || {};
      if (!modules || typeof modules !== 'object') {
        return res.status(400).json({ error: 'modules override object is required.' });
      }
      const result = saveClientModuleOverride({
        clientId,
        modules,
        actorUid: req.auth?.uid || 'superadmin',
      });
      return res.json({
        ok: true,
        ...result,
        governance: getSuperAdminGovernanceSnapshot(),
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to update client overrides.' });
    }
  }
);

platformModulesRouter.put(
  '/clients/:clientId/domain-toggle',
  requireAuth,
  requireRole(['superadmin', 'admin']),
  (req, res) => {
    try {
      const clientId = String(req.params.clientId || '');
      const domain = String(req.body?.domain || '') as ModuleDomainCategory;
      const enabled = Boolean(req.body?.enabled);
      const result = bulkToggleClientDomain({
        clientId,
        domain,
        enabled,
        actorUid: req.auth?.uid || 'superadmin',
      });
      return res.json({
        ok: true,
        ...result,
        governance: getSuperAdminGovernanceSnapshot(),
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to toggle client domain.' });
    }
  }
);

platformModulesRouter.delete(
  '/clients/:clientId/overrides',
  requireAuth,
  requireRole(['superadmin', 'admin']),
  (req, res) => {
    try {
      const clientId = String(req.params.clientId || '');
      const result = resetClientModuleOverride({
        clientId,
        actorUid: req.auth?.uid || 'superadmin',
      });
      return res.json({
        ok: true,
        ...result,
        governance: getSuperAdminGovernanceSnapshot(),
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to reset client overrides.' });
    }
  }
);

/**
 * Builds an isolated Express sub-router for a single modular microservice (`/api/services/<moduleId>/*`).
 * Enforces Agency Ceiling + Per-Client Overrides (HTTP 403) on every route.
 */
function buildIsolatedModuleServiceRouter(moduleId: ModuleServiceId): Router {
  const router = Router();
  const manifest = MODULE_SERVICE_CATALOG.find((m) => m.id === moduleId)!;

  router.use(requireAuth, requireModuleEntitlement(moduleId));

  // Measure real request latency & cache hit status for tracked core microservices
  if (moduleId === 'crm' || moduleId === 'payroll' || moduleId === 'hr-hcm') {
    const trackedId = moduleId as TrackedMicroserviceId;
    router.use((req, res, next) => {
      const start = performance.now();
      res.on('finish', () => {
        const cacheHeader = String(res.getHeader('X-Cache') || '').toUpperCase();
        recordMicroserviceRequest({
          serviceId: trackedId,
          tenantId: req.tenantId || req.auth?.tenantId || 'default-workspace',
          path: req.originalUrl || req.path,
          method: req.method,
          statusCode: res.statusCode,
          latencyMs: performance.now() - start,
          cacheHit: cacheHeader === 'HIT' ? true : cacheHeader === 'MISS' ? false : undefined,
        });
      });
      return next();
    });
  }

  // Health & entitlement status probe
  router.get('/status', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const effective = resolveEffectiveEntitlementsForTenant(tenantId);
    const modState = effective.modules[moduleId];
    return res.json({
      ok: true,
      service: manifest.id,
      blueprintNumber: manifest.blueprintNumber || null,
      name: manifest.name,
      domain: manifest.category,
      serviceBasePath: manifest.serviceBasePath,
      ownsResponsibility: manifest.ownsResponsibility,
      tenantId,
      agencyId: effective.agencyId,
      clientId: effective.clientId,
      enabledSubmoduleCount: modState.enabledSubmoduleCount,
      totalSubmoduleCount: modState.totalSubmoduleCount,
      submodules: Object.values(modState.submodules),
    });
  });

  // Submodule-level status & 403 probe
  router.get('/submodules/:subSlug/status', (req, res, next) => {
    const subSlug = String(req.params.subSlug || '').trim();
    const matchedSub = manifest.submodules.find(
      (s) => s.id === subSlug || s.id.endsWith(`.${subSlug}`)
    );
    if (!matchedSub) {
      return res.status(404).json({ error: `Unknown submodule '${subSlug}' for service '${moduleId}'.` });
    }
    return requireModuleEntitlement(moduleId, matchedSub.id)(req, res, () => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      return res.json({
        ok: true,
        service: manifest.id,
        submoduleId: matchedSub.id,
        label: matchedSub.label,
        tenantId,
      });
    });
  });

  // Full persistent workspace payload (records, KPIs, ownership boundaries, events, approvals)
  router.get('/workspace', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const snapshot = getBlueprintWorkspaceSnapshot(tenantId, moduleId);
    return res.json({
      ok: true,
      tenantId,
      ...snapshot,
    });
  });

  // Create persistent domain record + trigger reactive cross-module sync if status crosses an ownership boundary
  router.post('/records', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const body = req.body || {};
    const result = createBlueprintModuleRecord({
      tenantId,
      moduleId,
      submoduleId: typeof body.submoduleId === 'string' ? body.submoduleId : undefined,
      title: String(body.title || ''),
      subtitle: typeof body.subtitle === 'string' ? body.subtitle : undefined,
      status: typeof body.status === 'string' ? body.status : undefined,
      priority: body.priority,
      owner: typeof body.owner === 'string' ? body.owner : undefined,
      amount:
        typeof body.amount === 'number'
          ? body.amount
          : Number.isFinite(Number(body.amount)) && body.amount !== '' && body.amount !== undefined
            ? Number(body.amount)
            : undefined,
      currency: typeof body.currency === 'string' ? body.currency : undefined,
      metrics: body.metrics && typeof body.metrics === 'object' ? body.metrics : undefined,
      customFields:
        body.customFields && typeof body.customFields === 'object' ? body.customFields : undefined,
      environment: body.environment,
      actorUid,
    });

    if (!result.ok) {
      return res.status(result.httpStatus).json({
        error: result.error,
        code: result.code,
      });
    }

    const reactiveSyncResults = await crossModuleEventBus.syncRecordChange({
      record: result.record,
      actorUid,
      isUpdate: false,
    });

    return res.status(201).json({
      ...result,
      reactiveSync: reactiveSyncResults.map((r) => ({
        ok: r.ok,
        httpStatus: r.httpStatus,
        eventType: r.event.eventType,
        targetModule: r.event.targetModule,
        correlationId: r.event.correlationId,
        syncAction: r.ok ? r.syncAction : undefined,
        code: r.ok ? undefined : r.code,
      })),
    });
  });

  // Update / transition domain record + reactively propagate state across split ownership domains
  router.patch('/records/:recordId', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const recordId = String(req.params.recordId || '');
    const previous = persistence.getInTenant<BlueprintModuleRecord>(
      'blueprintModuleRecords',
      tenantId,
      recordId
    );
    const updated = updateBlueprintModuleRecord({
      tenantId,
      moduleId,
      recordId,
      patch: req.body || {},
      actorUid,
    });
    if (!updated) {
      return res.status(404).json({ error: 'Record not found.' });
    }

    const reactiveSyncResults = await crossModuleEventBus.syncRecordChange({
      record: updated,
      actorUid,
      previousStatus: previous?.status,
      isUpdate: true,
    });

    return res.json({
      ok: true,
      record: updated,
      reactiveSync: reactiveSyncResults.map((r) => ({
        ok: r.ok,
        httpStatus: r.httpStatus,
        eventType: r.event.eventType,
        targetModule: r.event.targetModule,
        correlationId: r.event.correlationId,
        syncAction: r.ok ? r.syncAction : undefined,
        code: r.ok ? undefined : r.code,
      })),
    });
  });

  // Delete domain record (respects seed-data production hard block)
  router.delete('/records/:recordId', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const envParam =
      typeof req.query.environment === 'string' ? (req.query.environment as any) : undefined;
    const result = deleteBlueprintModuleRecord({
      tenantId,
      moduleId,
      recordId: String(req.params.recordId || ''),
      environment: envParam,
    });
    if (!result.ok) {
      return res.status(result.httpStatus).json({
        error: result.error,
        code: result.code,
      });
    }
    return res.json({ ok: true });
  });

  // Governed cross-module handoff routed through centralized CrossModuleEventBus
  router.post('/handoff', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const { targetModule, eventType, summary, payload, idempotencyKey } = req.body || {};
    if (!targetModule || !eventType || !summary) {
      return res.status(400).json({ error: 'targetModule, eventType, and summary are required.' });
    }
    const result = await crossModuleEventBus.publish({
      tenantId,
      sourceModule: moduleId,
      targetModule: targetModule as ModuleServiceId,
      eventType: String(eventType),
      summary: String(summary),
      payload: payload && typeof payload === 'object' ? payload : undefined,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      actorUid: req.auth?.email || req.auth?.uid || 'operator',
    });
    if (!result.ok) {
      return res.status(result.httpStatus).json({
        error: result.error,
        code: result.code,
        event: result.event,
        deliveries: result.deliveries,
      });
    }
    return res.status(result.httpStatus).json(result);
  });

  // Per-Module Deep Customization API (available uniformly across all 32 Blueprint Modules + 7 Add-Ons)
  router.get('/customization', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    return res.json({
      ok: true,
      moduleId,
      customization: getModuleCustomization(tenantId, moduleId),
    });
  });

  router.put('/customization', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const customization = saveModuleCustomization({
      tenantId,
      moduleId,
      patch: req.body || {},
      actorUid,
    });
    return res.json({
      ok: true,
      moduleId,
      customization,
    });
  });

  router.post('/customization/reset', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const customization = resetModuleCustomization(tenantId, moduleId, actorUid);
    return res.json({
      ok: true,
      moduleId,
      customization,
    });
  });

  // Attach isolated domain-specific microservice routes for CRM (`#02`), Sales (`#03`), Ecommerce (`#04`), Booking (`#05`) & GBP (`#10`)
  if (moduleId === 'crm') {
    attachCrmMicroserviceRoutes(router);
  }
  if (moduleId === 'sales') {
    attachSalesMicroserviceRoutes(router);
  }
  if (moduleId === 'ecommerce') {
    attachEcommerceMicroserviceRoutes(router);
  }
  if (moduleId === 'booking') {
    attachBookingMicroserviceRoutes(router);
  }
  if (moduleId === 'gbp') {
    attachGbpMicroserviceRoutes(router);
  }
  if (moduleId === 'cms') {
    attachCmsMicroserviceRoutes(router);
  }
  if (moduleId === 'landing-cms') {
    attachLandingCmsMicroserviceRoutes(router);
  }
  if (moduleId === 'customization') {
    attachCustomizationMicroserviceRoutes(router);
  }
  if (moduleId === 'surveys') {
    attachSurveysMicroserviceRoutes(router);
  }
  if (moduleId === 'iot') {
    attachIotMicroserviceRoutes(router);
  }
  if (moduleId === 'education') {
    attachEducationMicroserviceRoutes(router);
  }
  if (moduleId === 'healthcare') {
    attachHealthcareMicroserviceRoutes(router);
  }
  if (moduleId === 'integration-hub') {
    attachIntegrationHubMicroserviceRoutes(router);
  }
  if (moduleId === 'analytics') {
    attachAnalyticsMicroserviceRoutes(router);
  }
  if (moduleId === 'ai-service') {
    attachAiServiceMicroserviceRoutes(router);
  }
  if (moduleId === 'multi-agent') {
    attachMultiAgentMicroserviceRoutes(router);
  }
  if (moduleId === 'hr-hcm') {
    attachHrHcmMicroserviceRoutes(router);
  }
  if (moduleId === 'onboarding') {
    attachOnboardingMicroserviceRoutes(router);
  }
  if (moduleId === 'communication-hub') {
    attachCommunicationHubMicroserviceRoutes(router);
  }

  return router;
}

/**
 * Microservices-in-Monolith API Gateway mounted at `/api/services/*`.
 * Exposes 39 isolated modular service sub-routers (32 Blueprint + 7 Add-Ons)
 * plus canonical event stream & maker-checker approval gate endpoints.
 */
export function buildMicroservicesGatewayRouter(): Router {
  const gateway = Router();

  gateway.get('/health', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const effective = resolveEffectiveEntitlementsForTenant(tenantId);
    return res.json({
      ok: true,
      architecture: 'microservices-in-monolith',
      blueprintVersion: '32-modules-5-domains+addons',
      tenantId,
      agencyName: effective.agencyName,
      clientName: effective.clientName,
      enabledServices: effective.enabledModuleCount,
      totalServices: effective.totalModuleCount,
      services: MODULE_SERVICE_CATALOG.map((m) => ({
        id: m.id,
        blueprintNumber: m.blueprintNumber || null,
        domain: m.category,
        basePath: m.serviceBasePath,
        enabled: effective.modules[m.id]?.effectiveEnabled ?? false,
        enabledSubmodules: effective.modules[m.id]?.enabledSubmoduleCount ?? 0,
        totalSubmodules: m.submodules.length,
      })),
    });
  });

  // Live Production Readiness & Cross-Module Health Audit across all 32 Blueprint Modules + 7 Add-Ons
  gateway.get('/platform/readiness-audit', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const effective = resolveEffectiveEntitlementsForTenant(tenantId);
    const busMetrics = crossModuleEventBus.getMetrics(tenantId);

    const moduleChecks = MODULE_SERVICE_CATALOG.map((m) => {
      const records = listBlueprintModuleRecords(tenantId, m.id);
      const eff = effective.modules[m.id];
      const outboundRoutes = SPLIT_OWNERSHIP_EVENT_ROUTES.filter((r) => r.sourceModule === m.id);
      const inboundRoutes = SPLIT_OWNERSHIP_EVENT_ROUTES.filter((r) => r.targetModule === m.id);
      return {
        id: m.id,
        blueprintNumber: m.blueprintNumber || null,
        name: m.shortName,
        domain: m.category,
        isBlueprintCore: m.isBlueprintCore,
        enabled: eff?.effectiveEnabled ?? false,
        enabledSubmodules: eff?.enabledSubmoduleCount ?? 0,
        totalSubmodules: m.submodules.length,
        persistedRecordCount: records.length,
        outboundRouteCount: outboundRoutes.length,
        inboundRouteCount: inboundRoutes.length,
        status:
          !(eff?.effectiveEnabled ?? false)
            ? 'entitlement_gated'
            : records.length > 0
              ? 'production_ready'
              : 'ready_empty',
      };
    });

    const routeChecks = SPLIT_OWNERSHIP_EVENT_ROUTES.map((r) => {
      const srcEnabled = effective.modules[r.sourceModule]?.effectiveEnabled ?? false;
      const tgtEnabled = effective.modules[r.targetModule]?.effectiveEnabled ?? false;
      return {
        boundaryId: r.boundaryId,
        pairLabel: r.pairLabel,
        sourceModule: r.sourceModule,
        targetModule: r.targetModule,
        canonicalEventType: r.canonicalEventType,
        active: srcEnabled && tgtEnabled,
        gateStatus: srcEnabled && tgtEnabled ? 'open' : 'blocked_403_entitlement',
      };
    });

    const readyCount = moduleChecks.filter((m) => m.status === 'production_ready').length;
    const gatedCount = moduleChecks.filter((m) => m.status === 'entitlement_gated').length;

    return res.json({
      ok: true,
      auditedAt: new Date().toISOString(),
      tenantId,
      summary: {
        totalModules: moduleChecks.length,
        blueprintModules: moduleChecks.filter((m) => m.isBlueprintCore).length,
        addonModules: moduleChecks.filter((m) => !m.isBlueprintCore).length,
        productionReadyModules: readyCount,
        entitlementGatedModules: gatedCount,
        ownershipSplitsEnforced: MODULE_OWNERSHIP_BOUNDARIES.length,
        crossModuleRoutesConfigured: routeChecks.length,
        crossModuleRoutesActive: routeChecks.filter((r) => r.active).length,
        registeredBusSubscribers: busMetrics.registeredSubscribers,
        deliveredEvents: busMetrics.deliveredCount,
        blocked403Events: busMetrics.blocked403Count,
        deadLetterCount: busMetrics.deadLetterCount,
      },
      modules: moduleChecks,
      routes: routeChecks,
    });
  });

  // Canonical Cross-Module Event Stream & Centralized Event Bus Telemetry
  gateway.get('/platform/events', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const moduleId =
      typeof req.query.moduleId === 'string' ? (req.query.moduleId as ModuleServiceId) : undefined;
    return res.json({
      ok: true,
      events: listCanonicalEvents(tenantId, moduleId),
    });
  });

  gateway.get('/platform/event-bus/metrics', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    return res.json({
      ok: true,
      metrics: crossModuleEventBus.getMetrics(tenantId),
      routes: SPLIT_OWNERSHIP_EVENT_ROUTES,
      subscribers: crossModuleEventBus.listSubscribers(),
    });
  });

  // Real-time Server-Sent Events (SSE) stream for reactive cross-module synchronization
  gateway.get('/platform/event-bus/stream', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const moduleFilter =
      typeof req.query.moduleId === 'string' && req.query.moduleId.trim()
        ? (req.query.moduleId.trim() as ModuleServiceId)
        : undefined;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof (res as any).flushHeaders === 'function') {
      (res as any).flushHeaders();
    }

    const writeSse = (eventName: string, data: unknown) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    // Initial state synchronization snapshot
    writeSse('init', {
      ok: true,
      tenantId,
      moduleId: moduleFilter || null,
      metrics: crossModuleEventBus.getMetrics(tenantId),
      timestamp: new Date().toISOString(),
    });

    const unsubscribe = crossModuleEventBus.observe(
      {
        tenantId,
        moduleId: moduleFilter,
      },
      (packet) => {
        writeSse('bus_event', packet);
      }
    );

    const heartbeat = setInterval(() => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`: heartbeat ${Date.now()}\n\n`);
    }, 20000);

    const cleanup = () => {
      clearInterval(heartbeat);
      unsubscribe();
    };

    req.on('close', cleanup);
    res.on('close', cleanup);
  });

  gateway.post('/platform/event-bus/dispatch', requireAuth, async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const { sourceModule, targetModule, eventType, summary, payload, idempotencyKey } = req.body || {};
    if (!sourceModule || !targetModule || !eventType || !summary) {
      return res
        .status(400)
        .json({ error: 'sourceModule, targetModule, eventType, and summary are required.' });
    }
    const result = await crossModuleEventBus.publish({
      tenantId,
      sourceModule: sourceModule as ModuleServiceId,
      targetModule: targetModule as ModuleServiceId,
      eventType: String(eventType),
      summary: String(summary),
      payload: payload && typeof payload === 'object' ? payload : undefined,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      actorUid: req.auth?.email || req.auth?.uid || 'operator',
    });
    if (!result.ok) {
      return res.status(result.httpStatus).json({
        error: result.error,
        code: result.code,
        event: result.event,
        deliveries: result.deliveries,
      });
    }
    return res.status(result.httpStatus).json(result);
  });

  gateway.post(
    '/platform/event-bus/replay/:eventId',
    requireAuth,
    requireRole(['superadmin', 'admin']),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const result = await crossModuleEventBus.replayDeadLetterEvent(
        tenantId,
        String(req.params.eventId || ''),
        req.auth?.email || req.auth?.uid || 'superadmin'
      );
      if (!result.ok) {
        return res.status(result.httpStatus).json({
          error: result.error,
          code: result.code,
        });
      }
      return res.status(result.httpStatus).json(result);
    }
  );

  // Maker-Checker Approval Gates
  gateway.get('/platform/approvals', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const moduleId =
      typeof req.query.moduleId === 'string' ? (req.query.moduleId as ModuleServiceId) : undefined;
    return res.json({
      ok: true,
      approvals: listApprovalGates(tenantId, moduleId),
    });
  });

  gateway.post(
    '/platform/approvals/:gateId/resolve',
    requireAuth,
    requireRole(['superadmin', 'admin']),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const decision = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
      const resolved = resolveApprovalGate({
        tenantId,
        gateId: String(req.params.gateId || ''),
        decision,
        reviewerUid: req.auth?.email || req.auth?.uid || 'superadmin',
        resolutionNote: typeof req.body?.resolutionNote === 'string' ? req.body.resolutionNote : undefined,
      });
      if (!resolved) {
        return res.status(404).json({ error: 'Approval gate not found.' });
      }
      return res.json({ ok: true, approval: resolved });
    }
  );

  // Section 8 — Enterprise Blueprint Architecture, Delivery Sequence, DoD & Feature Matrix API
  gateway.get('/platform/blueprint-architecture', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    return res.json({
      ok: true,
      ...getBlueprintArchitectureSummary(tenantId),
    });
  });

  gateway.patch('/platform/blueprint-architecture/dod', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const itemId = String(req.body?.itemId || '').trim();
    if (!itemId) {
      return res.status(400).json({ error: 'itemId is required.' });
    }
    const state = toggleBlueprintDodItem({
      tenantId,
      itemId,
      completed: Boolean(req.body?.completed),
      actorUid: req.auth?.email || req.auth?.uid || 'operator',
    });
    return res.json({ ok: true, state, summary: getBlueprintArchitectureSummary(tenantId) });
  });

  gateway.patch('/platform/blueprint-architecture/delivery-stage', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const stageId = String(req.body?.stageId || '').trim();
    const rawStatus = String(req.body?.status || '').trim();
    const status: DeliveryStageStatus =
      rawStatus === 'completed' || rawStatus === 'in_progress' || rawStatus === 'not_started'
        ? rawStatus
        : 'in_progress';
    if (!stageId) {
      return res.status(400).json({ error: 'stageId is required.' });
    }
    const state = updateBlueprintDeliveryStage({
      tenantId,
      stageId,
      status,
      actorUid: req.auth?.email || req.auth?.uid || 'operator',
    });
    return res.json({ ok: true, state, summary: getBlueprintArchitectureSummary(tenantId) });
  });

  gateway.patch('/platform/blueprint-architecture/module-feature', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const moduleId = String(req.body?.moduleId || '').trim() as ModuleServiceId;
    const featureKey = String(req.body?.featureKey || '').trim();
    if (!moduleId || !featureKey) {
      return res.status(400).json({ error: 'moduleId and featureKey are required.' });
    }
    const state = toggleBlueprintModuleFeature({
      tenantId,
      moduleId,
      featureKey,
      enabled: Boolean(req.body?.enabled),
      actorUid: req.auth?.email || req.auth?.uid || 'operator',
    });
    return res.json({ ok: true, state });
  });

  // Platform-wide 32+7 Module Customization Registry Snapshot
  gateway.get('/platform/customizations', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const customizations = listAllModuleCustomizations(tenantId);
    return res.json({
      ok: true,
      tenantId,
      totalModules: Object.keys(customizations).length,
      customizations,
    });
  });

  // =========================================================================
  // CROSS-FUNCTIONAL SAGA ORCHESTRATION HUB (/api/services/platform/flows/*)
  // End-to-End Lead-to-Cash, Procure-to-Pay, Hire-to-Pay & Omnichannel Flows
  // =========================================================================

  gateway.get('/platform/flows/overview', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    return res.json(getCrossFunctionalFlowOverview(tenantId));
  });

  gateway.get('/platform/flows/state', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    return res.json({
      ok: true,
      state: computeCrossFunctionalStateSnapshot(tenantId),
    });
  });

  gateway.get('/platform/flows/microservices-health', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    let telemetry = getMicroservicesTelemetrySnapshot(tenantId);
    if (telemetry.services.every((s) => s.traffic.totalRequests === 0)) {
      telemetry = runMicroserviceHealthProbe(tenantId);
    }
    return res.json({
      ok: true,
      telemetry,
    });
  });

  gateway.post('/platform/flows/microservices-health/probe', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const telemetry = runMicroserviceHealthProbe(tenantId);
    return res.json({
      ok: true,
      telemetry,
    });
  });

  // Real-time Server-Sent Events (SSE) stream for live Procure-to-Pay, Hire-to-Pay & Microservice Telemetry
  gateway.get('/platform/flows/stream', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof (res as any).flushHeaders === 'function') {
      (res as any).flushHeaders();
    }

    const writeSse = (eventName: string, data: unknown) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const unsubscribe = crossFunctionalFlowStream.observe(tenantId, (eventPacket) => {
      writeSse('flow_state_update', eventPacket);
    });

    const unsubscribeTelemetry = observeMicroserviceTelemetry(tenantId, (telemetrySnapshot) => {
      writeSse('telemetry_snapshot', {
        ok: true,
        tenantId,
        telemetry: telemetrySnapshot,
        timestamp: telemetrySnapshot.generatedAt,
      });
    });

    // Authoritative initial state & telemetry snapshots immediately upon subscription
    writeSse('state_snapshot', {
      ok: true,
      tenantId,
      state: computeCrossFunctionalStateSnapshot(tenantId),
      timestamp: new Date().toISOString(),
    });

    let initialTelemetry = getMicroservicesTelemetrySnapshot(tenantId);
    if (initialTelemetry.services.every((s) => s.traffic.totalRequests === 0)) {
      initialTelemetry = runMicroserviceHealthProbe(tenantId);
    }
    writeSse('telemetry_snapshot', {
      ok: true,
      tenantId,
      telemetry: initialTelemetry,
      timestamp: initialTelemetry.generatedAt,
    });

    const telemetryInterval = setInterval(() => {
      if (res.writableEnded || res.destroyed) return;
      const snap = getMicroservicesTelemetrySnapshot(tenantId);
      writeSse('telemetry_snapshot', {
        ok: true,
        tenantId,
        telemetry: snap,
        timestamp: snap.generatedAt,
      });
    }, 5000);

    const heartbeat = setInterval(() => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`: heartbeat ${Date.now()}\n\n`);
    }, 20000);

    const cleanup = () => {
      clearInterval(telemetryInterval);
      clearInterval(heartbeat);
      unsubscribe();
      unsubscribeTelemetry();
    };

    req.on('close', cleanup);
    res.on('close', cleanup);
  });

  gateway.get('/platform/flows/customer-360', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;
    return res.json(getUnifiedCustomer360({ tenantId, query }));
  });

  gateway.post('/platform/flows/lead-to-cash', requireAuth, async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const body = req.body || {};
    const result = await executeLeadToCashSaga({
      tenantId,
      actorUid,
      idempotencyKey:
        typeof body.idempotencyKey === 'string'
          ? body.idempotencyKey
          : typeof req.headers['idempotency-key'] === 'string'
          ? req.headers['idempotency-key']
          : undefined,
      customerName: String(body.customerName || ''),
      customerEmail: String(body.customerEmail || ''),
      customerPhone: typeof body.customerPhone === 'string' ? body.customerPhone : undefined,
      company: typeof body.company === 'string' ? body.company : undefined,
      dealTitle: String(body.dealTitle || 'Enterprise Order'),
      items: Array.isArray(body.items) ? body.items : [],
      discountPercent: body.discountPercent !== undefined ? Number(body.discountPercent) : 0,
      maxAutoApproveDiscountPercent:
        body.maxAutoApproveDiscountPercent !== undefined
          ? Number(body.maxAutoApproveDiscountPercent)
          : 15,
      collectImmediatePayment: Boolean(body.collectImmediatePayment),
      paymentMethod: body.paymentMethod,
    });
    return res.status(result.httpStatus).json(result);
  });

  gateway.post('/platform/flows/dunning/sweep', requireAuth, async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const result = await runArDunningSweep({
      tenantId,
      actorUid,
      asOfDateIso: typeof req.body?.asOfDateIso === 'string' ? req.body.asOfDateIso : undefined,
      includeUnpaidDemoFallback: Boolean(req.body?.includeUnpaidDemoFallback),
    });
    return res.status(result.httpStatus).json(result);
  });

  gateway.post('/platform/flows/procure-to-pay', requireAuth, async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const body = req.body || {};
    const result = await executeProcureToPaySaga({
      tenantId,
      actorUid,
      idempotencyKey:
        typeof body.idempotencyKey === 'string'
          ? body.idempotencyKey
          : typeof req.headers['idempotency-key'] === 'string'
          ? req.headers['idempotency-key']
          : undefined,
      vendorName: String(body.vendorName || 'Apex Strategic Supply Partners'),
      skuOrProductId: typeof body.skuOrProductId === 'string' ? body.skuOrProductId : undefined,
      orderedQty: Number(body.orderedQty ?? 10),
      poUnitCostINR: Number(body.poUnitCostINR ?? 1200),
      grnAcceptedQty: body.grnAcceptedQty !== undefined ? Number(body.grnAcceptedQty) : undefined,
      billedQty: body.billedQty !== undefined ? Number(body.billedQty) : undefined,
      billedUnitCostINR:
        body.billedUnitCostINR !== undefined ? Number(body.billedUnitCostINR) : undefined,
      tolerancePercent: body.tolerancePercent !== undefined ? Number(body.tolerancePercent) : 2,
      tdsSection: body.tdsSection,
    });
    return res.status(result.httpStatus).json(result);
  });

  gateway.post('/platform/flows/inventory/auto-reorder', requireAuth, async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const result = await scanLowStockAutoReorder({
      tenantId,
      actorUid,
      reorderThreshold:
        req.body?.reorderThreshold !== undefined ? Number(req.body.reorderThreshold) : 12,
      targetStockLevel:
        req.body?.targetStockLevel !== undefined ? Number(req.body.targetStockLevel) : 30,
      preferredVendorName:
        typeof req.body?.preferredVendorName === 'string'
          ? req.body.preferredVendorName
          : undefined,
    });
    return res.status(result.httpStatus).json(result);
  });

  gateway.post('/platform/flows/inventory/transfers', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const body = req.body || {};
    const result = createStockTransferOrder({
      tenantId,
      actorUid,
      sourceWarehouse: String(body.sourceWarehouse || 'Mumbai BKC Central Vault'),
      destinationWarehouse: String(body.destinationWarehouse || 'Bengaluru Regional Hub'),
      items: Array.isArray(body.items) ? body.items : [],
      notes: typeof body.notes === 'string' ? body.notes : undefined,
    });
    return res.status(result.httpStatus).json(result);
  });

  gateway.post('/platform/flows/inventory/transfers/:id/receive', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const result = receiveStockTransferOrder({
      tenantId,
      actorUid,
      transferId: String(req.params.id || ''),
      receivedQuantities: req.body?.receivedQuantities,
      discrepancyReason:
        typeof req.body?.discrepancyReason === 'string' ? req.body.discrepancyReason : undefined,
    });
    return res.status(result.httpStatus).json(result);
  });

  gateway.post('/platform/flows/hire-to-pay', requireAuth, async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const body = req.body || {};
    const result = await executeHireToPaySaga({
      tenantId,
      actorUid,
      idempotencyKey:
        typeof body.idempotencyKey === 'string'
          ? body.idempotencyKey
          : typeof req.headers['idempotency-key'] === 'string'
          ? req.headers['idempotency-key']
          : undefined,
      candidateName: String(body.candidateName || ''),
      candidateEmail: String(body.candidateEmail || ''),
      department: typeof body.department === 'string' ? body.department : undefined,
      designation: typeof body.designation === 'string' ? body.designation : undefined,
      monthlyBasicINR: Number(body.monthlyBasicINR ?? 45000),
      monthlyHraINR: body.monthlyHraINR !== undefined ? Number(body.monthlyHraINR) : undefined,
      monthlySpecialAllowanceINR:
        body.monthlySpecialAllowanceINR !== undefined
          ? Number(body.monthlySpecialAllowanceINR)
          : undefined,
      payrollPeriod: typeof body.payrollPeriod === 'string' ? body.payrollPeriod : undefined,
      verifiedPresentDays:
        body.verifiedPresentDays !== undefined ? Number(body.verifiedPresentDays) : undefined,
      approvedLeaveDays:
        body.approvedLeaveDays !== undefined ? Number(body.approvedLeaveDays) : undefined,
      lossOfPayDays: body.lossOfPayDays !== undefined ? Number(body.lossOfPayDays) : 0,
      approvedExpenseReimbursementINR:
        body.approvedExpenseReimbursementINR !== undefined
          ? Number(body.approvedExpenseReimbursementINR)
          : undefined,
      assignQrAssetTag: body.assignQrAssetTag !== false,
    });
    return res.status(result.httpStatus).json(result);
  });

  gateway.post('/platform/flows/hire-to-pay/offboard', requireAuth, (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const result = executeOffboardingClearance({
      tenantId,
      actorUid,
      employeeId: String(req.body?.employeeId || ''),
      unusedLeaveEncashmentDays:
        req.body?.unusedLeaveEncashmentDays !== undefined
          ? Number(req.body.unusedLeaveEncashmentDays)
          : 5,
      exitReason: typeof req.body?.exitReason === 'string' ? req.body.exitReason : undefined,
    });
    return res.status(result.httpStatus).json(result);
  });

  gateway.post('/platform/flows/commerce-omnichannel', requireAuth, async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const body = req.body || {};
    const result = await executeCommerceOmnichannelSaga({
      tenantId,
      actorUid,
      idempotencyKey:
        typeof body.idempotencyKey === 'string'
          ? body.idempotencyKey
          : typeof req.headers['idempotency-key'] === 'string'
          ? req.headers['idempotency-key']
          : undefined,
      sourceType:
        body.sourceType === 'booking_appointment' ? 'booking_appointment' : 'commerce_order',
      customerName: String(body.customerName || ''),
      customerEmail: String(body.customerEmail || ''),
      referenceNumber: typeof body.referenceNumber === 'string' ? body.referenceNumber : undefined,
      skuOrProductId: typeof body.skuOrProductId === 'string' ? body.skuOrProductId : undefined,
      quantity: body.quantity !== undefined ? Number(body.quantity) : 1,
      refundAmountINR: Number(body.refundAmountINR ?? 4500),
      reason: String(body.reason || 'Customer requested return & refund'),
      resellableRestock: body.resellableRestock !== false,
      replyChannel: body.replyChannel,
    });
    return res.status(result.httpStatus).json(result);
  });

  gateway.post('/platform/flows/booking-complete', requireAuth, async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const body = req.body || {};
    const result = await completeBookingToInvoiceSaga({
      tenantId,
      actorUid,
      bookingId: typeof body.bookingId === 'string' ? body.bookingId : undefined,
      clientName: String(body.clientName || ''),
      clientEmail: String(body.clientEmail || ''),
      serviceTitle: String(body.serviceTitle || 'Scheduled Consultation'),
      feeINR: Number(body.feeINR ?? 2500),
      gstRatePercent: body.gstRatePercent !== undefined ? Number(body.gstRatePercent) : 18,
    });
    return res.status(result.httpStatus).json(result);
  });

  gateway.post(
    '/platform/flows/sagas/:sagaId/approve',
    requireAuth,
    requireRole(['superadmin', 'admin', 'agency']),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const actorUid = req.auth?.email || req.auth?.uid || 'finance-admin';
      const result = await approveHeldSaga({
        tenantId,
        actorUid,
        sagaId: String(req.params.sagaId || ''),
        approvalNote: typeof req.body?.approvalNote === 'string' ? req.body.approvalNote : undefined,
      });
      return res.status(result.httpStatus).json(result);
    }
  );

  gateway.post(
    '/platform/flows/sagas/:sagaId/reverse-voucher',
    requireAuth,
    requireRole(['superadmin', 'admin', 'agency']),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const actorUid = req.auth?.email || req.auth?.uid || 'finance-admin';
      const result = reverseSagaJournalVoucher({
        tenantId,
        actorUid,
        sagaId: String(req.params.sagaId || ''),
        voucherId: typeof req.body?.voucherId === 'string' ? req.body.voucherId : undefined,
        reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      });
      return res.status(result.httpStatus).json(result);
    }
  );

  // Mount all 39 isolated modular service sub-routers
  for (const manifest of MODULE_SERVICE_CATALOG) {
    gateway.use(`/${manifest.id}`, buildIsolatedModuleServiceRouter(manifest.id));
  }

  // Backwards-compatible alias `/api/services/hrms` -> `hr-hcm`
  gateway.use('/hrms', buildIsolatedModuleServiceRouter('hr-hcm'));

  return gateway;
}
