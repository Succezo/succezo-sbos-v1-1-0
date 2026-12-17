import { Router } from "express";
import { persistence } from "../../persistence";
import { CAPABILITY_REGISTRY } from "../../capabilities";
import { getAiGatewayStatus } from "../../aiGateway";
import { checkAllIntegrationsHealth } from "../../integrations";
import { getDeploymentProfile } from "../../platformEngine";
import { snapshotService } from "../../infrastructure";
import { requireRole } from "../../security";
import { buildSitemapXml } from "../../../src/utils/sitemapGenerator";
import { getRuntimeBaseUrl } from "../_shared/runtimeHelpers";
import type { ModuleRuntimeContext } from "../../platform/registry/types";
import { createCorePlatformService } from "./service";
import {
  AVAILABLE_STRESS_WORKLOAD_IDS,
  buildPlatformHealthReport,
  formatAuditReportMarkdown,
  runFullModulesHealthProbeAndLog,
  runPlatformStressAudit,
  type StressAuditScale,
} from "../../services/platformAuditReportService";

export function createCorePlatformRootController(ctx: ModuleRuntimeContext): Router {
  const rootRouter = Router();
  const service = createCorePlatformService(ctx);
  rootRouter.use((_req, res, next) => {
    res.setHeader('X-Service-Layer', service.moduleId);
    return next();
  });
rootRouter.get('/robots.txt', (req, res) => {
  const baseUrl = getRuntimeBaseUrl(req);
  res.setHeader('Content-Type', 'text/plain; charset=UTF-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /admin',
      'Disallow: /auth/',
      `Sitemap: ${baseUrl}/sitemap.xml`,
      '',
    ].join('\n')
  );
});

rootRouter.get('/sitemap.xml', (req, res) => {
  try {
    const baseUrl = getRuntimeBaseUrl(req);
    const xml = buildSitemapXml(undefined, baseUrl);
    res.setHeader('Content-Type', 'application/xml; charset=UTF-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(xml);
  } catch {
    return res.status(500).send('Unable to build sitemap');
  }
});

  return rootRouter;
}

export function createCorePlatformController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createCorePlatformService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });
router.get('/health', (_req, res) => {
  return res.json({
    ok: true,
    service: 'succezo-business-os',
    dbProvider: persistence.getMode(),
    timestamp: new Date().toISOString(),
  });
});

router.get('/ready', async (_req, res) => {
  const dbHealth = await persistence.getHealth();
  const deployment = await getDeploymentProfile('default-workspace');
  return res.status(dbHealth.ready ? 200 : 503).json({
    ready: dbHealth.ready,
    db: { configuredProvider: dbHealth.configuredProvider, activeEngine: dbHealth.activeEngine, singleWritableAuthority: dbHealth.singleWritableAuthority },
    snapshots: snapshotService.getStatus(),
    ai: getAiGatewayStatus(),
    deployment,
    timestamp: new Date().toISOString(),
  });
});

router.get('/auth/session', (req, res) => {
  return res.json({
    authenticated: true,
    user: req.auth,
  });
});

router.get('/persistence/health', async (_req, res) => {
  const db = await persistence.getHealth();
  return res.json({
    ...db,
    snapshots: snapshotService.getStatus(),
  });
});

router.get('/persistence/snapshots', (req, res) => {
  const rawLimit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 50;
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, rawLimit)) : 50;
  const snapshots = snapshotService.listSnapshots(limit);
  return res.json({
    ok: true,
    status: snapshotService.getStatus(),
    total: snapshots.length,
    snapshots,
  });
});

router.post(
  '/persistence/snapshots/trigger',
  requireRole(['superadmin', 'admin']),
  async (req, res) => {
    try {
      const reason =
        typeof req.body?.reason === 'string' && req.body.reason.trim().length > 0
          ? req.body.reason.trim().slice(0, 120)
          : 'manual-admin-safety-trigger';
      const entry = await snapshotService.triggerSnapshot({
        trigger: 'manual',
        actorUid: req.auth?.uid,
        reason,
      });
      return res.status(201).json({
        ok: true,
        snapshot: entry,
        status: snapshotService.getStatus(),
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to capture safety snapshot.',
      });
    }
  }
);

router.get('/persistence/snapshots/:snapshotId/verify', async (req, res) => {
  const snapshotId = String(req.params.snapshotId || '').trim();
  if (!/^snap-[a-z0-9-]+$/i.test(snapshotId)) {
    return res.status(400).json({
      ok: false,
      error: 'Invalid snapshot identifier format.',
    });
  }
  const result = await snapshotService.verifySnapshot(snapshotId);
  if (!result) {
    return res.status(404).json({
      ok: false,
      error: 'Snapshot not found in index.',
    });
  }
  return res.json(result);
});

router.get('/capabilities', (_req, res) => {
  return res.json({
    total: Object.keys(CAPABILITY_REGISTRY).length,
    capabilities: Object.values(CAPABILITY_REGISTRY),
  });
});

router.get('/integrations/health', async (_req, res) => {
  try {
    const snapshot = await checkAllIntegrationsHealth();
    return res.json(snapshot);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Integration probe failed.' });
  }
});

router.get('/platform/health-report', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const report = await buildPlatformHealthReport(tenantId);
    return res.json({ ok: true, report });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Failed to build platform health audit report.',
    });
  }
});

router.get('/platform/health-report/markdown', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const safeTenant = String(tenantId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'workspace';
    const report = await buildPlatformHealthReport(tenantId);
    const markdown = formatAuditReportMarkdown(report);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('X-Report-Checksum', report.reportChecksum);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="production-health-audit-${safeTenant}.md"`
    );
    return res.send(markdown);
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'Failed to export Markdown audit report.',
    });
  }
});

router.post(
  '/platform/modules-health-probe',
  requireRole(['superadmin', 'admin']),
  async (req, res) => {
    try {
      const tenantId = req.tenantId || 'default-workspace';
      const probe = await runFullModulesHealthProbeAndLog(tenantId);
      const report = await buildPlatformHealthReport(tenantId);
      return res.json({ ok: true, probe, report });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to execute all-module fleet health probe.',
      });
    }
  }
);

router.post(
  '/platform/stress-audit',
  requireRole(['superadmin', 'admin']),
  async (req, res) => {
    try {
      const tenantId = req.tenantId || 'default-workspace';
      const rawScale = req.body?.scale;
      const scale: StressAuditScale =
        rawScale === 'soak' ? 'soak' : rawScale === 'intensive' ? 'intensive' : 'standard';
      const rawWorkloads = Array.isArray(req.body?.workloadIds) ? req.body.workloadIds : undefined;
      const allowedSet = new Set<string>(AVAILABLE_STRESS_WORKLOAD_IDS);
      const workloadIds = rawWorkloads
        ? rawWorkloads
            .filter((id: unknown): id is string => typeof id === 'string' && allowedSet.has(id))
            .slice(0, AVAILABLE_STRESS_WORKLOAD_IDS.length)
        : undefined;
      const stressRun = await runPlatformStressAudit(tenantId, { scale, workloadIds });
      const report = await buildPlatformHealthReport(tenantId);
      return res.json({ ok: true, stressRun, report });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to execute platform stress audit.',
      });
    }
  }
);

// Signed Payment Gateway Webhook Verification (Idempotent Replay Guard)
  return router;
}
