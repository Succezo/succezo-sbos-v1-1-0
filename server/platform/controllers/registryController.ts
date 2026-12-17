import { Router } from 'express';
import { registryMutationRateLimiter } from '../../middleware/authPolicy';
import { requireAuth, requireRole } from '../../security';
import { CentralModuleRegistry, centralModuleRegistry } from '../registry/ModuleRegistry';

/**
 * REST Controller for the Centralized Module Registry & Lifecycle Management API.
 * Mounted at `/api/v1/registry` and `/api/registry`.
 */
export function createModuleRegistryRouter(
  registry: CentralModuleRegistry = centralModuleRegistry
): Router {
  const router = Router();

  // Public discovery catalog (safe metadata only, no secrets)
  router.get('/catalog', (_req, res) => {
    const modules = registry.list();
    return res.json({
      ok: true,
      platformVersion: registry.getPlatformVersion(),
      totalModules: modules.length,
      activeModules: modules.filter((m) => m.state === 'active').length,
      modules,
    });
  });

  // Aggregated live health across all registered microservices
  router.get('/health', requireAuth, async (_req, res) => {
    const health = await registry.checkAllHealth();
    return res.status(health.healthy ? 200 : 503).json({
      ok: health.healthy,
      ...health,
    });
  });

  // Dependency graph & permission matrix
  router.get('/graph', requireAuth, (_req, res) => {
    return res.json({
      ok: true,
      platformVersion: registry.getPlatformVersion(),
      graph: registry.getDependencyGraph(),
      permissions: registry.getPermissionsMap(),
    });
  });

  // Immutable lifecycle audit trail
  router.get('/audit-logs', requireAuth, (req, res) => {
    const moduleId = typeof req.query.moduleId === 'string' ? req.query.moduleId.trim() : undefined;
    return res.json({
      ok: true,
      logs: registry.getAuditLogs(moduleId || undefined),
    });
  });

  // Single module inspection & live health check
  router.get('/modules/:moduleId', requireAuth, async (req, res) => {
    const moduleId = String(req.params.moduleId || '').trim();
    const mod = registry.get(moduleId);
    if (!mod) {
      return res.status(404).json({ ok: false, error: `Module '${moduleId}' not found.` });
    }
    const health = await registry.checkModuleHealth(moduleId);
    return res.json({
      ok: true,
      module: mod,
      health,
      auditLogs: registry.getAuditLogs(moduleId).slice(0, 20),
    });
  });

  // Lifecycle mutations (SuperAdmin / Admin only + rate limited)
  router.post(
    '/modules/:moduleId/install',
    registryMutationRateLimiter,
    requireAuth,
    requireRole(['superadmin', 'admin']),
    async (req, res) => {
      try {
        const snapshot = await registry.install(
          String(req.params.moduleId || ''),
          req.auth?.email || req.auth?.uid || 'admin'
        );
        return res.json({ ok: true, module: snapshot });
      } catch (err: any) {
        return res.status(409).json({ ok: false, error: err?.message || 'Install failed.' });
      }
    }
  );

  router.post(
    '/modules/:moduleId/activate',
    registryMutationRateLimiter,
    requireAuth,
    requireRole(['superadmin', 'admin']),
    async (req, res) => {
      try {
        const snapshot = await registry.activate(
          String(req.params.moduleId || ''),
          req.auth?.email || req.auth?.uid || 'admin'
        );
        return res.json({ ok: true, module: snapshot });
      } catch (err: any) {
        return res.status(409).json({ ok: false, error: err?.message || 'Activation failed.' });
      }
    }
  );

  router.post(
    '/modules/:moduleId/deactivate',
    registryMutationRateLimiter,
    requireAuth,
    requireRole(['superadmin', 'admin']),
    async (req, res) => {
      try {
        const snapshot = await registry.deactivate(
          String(req.params.moduleId || ''),
          req.auth?.email || req.auth?.uid || 'admin',
          { force: Boolean(req.body?.force) }
        );
        return res.json({ ok: true, module: snapshot });
      } catch (err: any) {
        return res.status(409).json({ ok: false, error: err?.message || 'Deactivation blocked.' });
      }
    }
  );

  router.post(
    '/modules/:moduleId/uninstall',
    registryMutationRateLimiter,
    requireAuth,
    requireRole(['superadmin', 'admin']),
    async (req, res) => {
      try {
        const snapshot = await registry.uninstall(
          String(req.params.moduleId || ''),
          req.auth?.email || req.auth?.uid || 'admin',
          { force: Boolean(req.body?.force) }
        );
        return res.json({ ok: true, module: snapshot });
      } catch (err: any) {
        return res.status(409).json({ ok: false, error: err?.message || 'Uninstall blocked.' });
      }
    }
  );

  router.post(
    '/modules/:moduleId/rollback',
    registryMutationRateLimiter,
    requireAuth,
    requireRole(['superadmin', 'admin']),
    async (req, res) => {
      try {
        const snapshot = await registry.rollback(
          String(req.params.moduleId || ''),
          req.auth?.email || req.auth?.uid || 'admin'
        );
        return res.json({ ok: true, module: snapshot });
      } catch (err: any) {
        return res.status(409).json({ ok: false, error: err?.message || 'Rollback failed.' });
      }
    }
  );

  router.patch(
    '/modules/:moduleId/config',
    registryMutationRateLimiter,
    requireAuth,
    requireRole(['superadmin', 'admin']),
    (req, res) => {
      try {
        const snapshot = registry.updateConfig(
          String(req.params.moduleId || ''),
          req.body?.config && typeof req.body.config === 'object' ? req.body.config : req.body || {},
          req.auth?.email || req.auth?.uid || 'admin'
        );
        return res.json({ ok: true, module: snapshot });
      } catch (err: any) {
        return res.status(400).json({ ok: false, error: err?.message || 'Invalid module config.' });
      }
    }
  );

  return router;
}
