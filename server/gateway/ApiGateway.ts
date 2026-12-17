import { Router, type NextFunction, type Request, type Response } from 'express';
import { platformEnv } from '../config/env';
import { infrastructure } from '../infrastructure';
import { createModuleRegistryRouter } from '../platform/controllers/registryController';
import { CentralModuleRegistry, centralModuleRegistry } from '../platform/registry/ModuleRegistry';
import {
  ARCHITECTURE_STANDARD_VERSION,
  validateMicroservicesArchitecture,
} from '../microservices/_shared/architectureValidator';

/**
 * Checks whether a request path matches one of a microservice's declared mount prefixes.
 */
function matchesPrefix(reqPath: string, prefix: string): boolean {
  if (prefix === '/') return true;
  return reqPath === prefix || reqPath.startsWith(`${prefix}/`);
}

/**
 * Builds a dynamic hot-swappable Express dispatcher for a registered microservice.
 *
 * - Evaluates the module's LIVE lifecycle state on every request (`active` vs `inactive`/`uninstalled`).
 * - Immediately enforces HTTP `503 MODULE_INACTIVE` when a module is deactivated.
 * - Delegates to the Registry's current router reference so hot upgrades & replacements take effect
 *   with zero downtime and zero Express re-mounting.
 */
function createLiveModuleProxyMiddleware(
  registry: CentralModuleRegistry,
  moduleId: string,
  mountPrefixes: readonly string[],
  useRootRouter = false
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const matched = mountPrefixes.some((prefix) => matchesPrefix(req.path, prefix));
    if (!matched) {
      return next();
    }

    const live = registry.getLiveRouter(moduleId);
    if (!live) {
      return next();
    }

    if (req.serviceAuth) {
      const claims = req.serviceAuth;
      const operation = ['GET', 'HEAD'].includes(req.method) ? 'read' : 'write';
      if ((claims.aud !== '*' && claims.aud !== moduleId) ||
          !claims.scopes.some((scope) => ['*', 'admin:*', operation, moduleId + ':' + operation].includes(scope))) {
        return res.status(403).json({ error: 'Service token audience or scope does not permit this operation.' });
      }
    }
    if (live.state !== 'active') {
      return res.status(503).json({
        ok: false,
        code: 'MODULE_INACTIVE',
        moduleId,
        state: live.state,
        error: `Microservice module '${moduleId}' is currently ${live.state}. Activate it via the Module Registry to restore service.`,
        correlationId: req.correlationId,
      });
    }

    const targetRouter = useRootRouter ? live.rootRouter : live.router;
    if (!targetRouter) {
      return next();
    }

    res.setHeader('X-Module-Id', moduleId);
    res.setHeader('X-Module-Version', live.version);
    res.setHeader('X-Contract-Version', `${live.apiVersion}/${live.contractVersion}`);
    return targetRouter(req, res, next);
  };
}

/**
 * Centralized API Gateway Layer.
 *
 * Responsibilities:
 * - Service discovery (`/gateway/routes`, `/gateway/health`)
 * - Versioned API routing (`/api/v1/*`) + backwards-compatible `/api/*` mount
 * - Live module lifecycle enforcement & contract headers
 * - Mounts the Centralized Module Registry control plane (`/registry/*`)
 */
export function buildApiGatewayRouter(
  registry: CentralModuleRegistry = centralModuleRegistry
): { apiRouter: Router; rootRouter: Router } {
  const apiRouter = Router();
  const rootRouter = Router();

  // Gateway health & infrastructure readiness summary
  apiRouter.get('/gateway/health', async (_req, res) => {
    const [moduleHealth, infraHealth] = await Promise.all([
      registry.checkAllHealth(),
      infrastructure.getHealthSnapshot(),
    ]);
    return res.status(moduleHealth.healthy && infraHealth.healthy ? 200 : 503).json({
      ok: moduleHealth.healthy && infraHealth.healthy,
      gateway: 'succezo-api-gateway',
      architectureStandard: `succezo-microservices-v${ARCHITECTURE_STANDARD_VERSION}`,
      apiVersion: platformEnv.apiVersion,
      platformVersion: registry.getPlatformVersion(),
      modules: {
        total: moduleHealth.totalModules,
        active: moduleHealth.activeModules,
        unhealthy: moduleHealth.unhealthyModules,
      },
      infrastructure: infraHealth,
      timestamp: new Date().toISOString(),
    });
  });

  // Live microservices architecture conformance & boundary audit report
  apiRouter.get('/gateway/architecture', (_req, res) => {
    const report = validateMicroservicesArchitecture(registry);
    return res.status(report.compliant ? 200 : 503).json({
      ok: report.compliant,
      ...report,
    });
  });

  // Service discovery route table
  apiRouter.get('/gateway/routes', (_req, res) => {
    const modules = registry.list();
    return res.json({
      ok: true,
      architectureStandard: `succezo-microservices-v${ARCHITECTURE_STANDARD_VERSION}`,
      apiVersion: platformEnv.apiVersion,
      versionedBasePath: `/api/${platformEnv.apiVersion}`,
      legacyBasePath: '/api',
      services: modules.map((m) => ({
        moduleId: m.id,
        name: m.name,
        version: m.version,
        state: m.state,
        domain: m.domain,
        contractVersion: m.contract.contractVersion,
        mountPrefixes: m.contract.mountPrefixes,
        rootMounts: m.contract.rootMounts || [],
        ownedBuckets: m.ownedBuckets,
      })),
    });
  });

  // Mount Centralized Module Registry control plane
  apiRouter.use('/registry', createModuleRegistryRouter(registry));

  // Mount every registered microservice dynamically through the live proxy
  for (const mod of registry.list()) {
    if (mod.contract.mountPrefixes.length > 0) {
      apiRouter.use(
        createLiveModuleProxyMiddleware(registry, mod.id, mod.contract.mountPrefixes, false)
      );
    }
    if (mod.contract.rootMounts && mod.contract.rootMounts.length > 0) {
      rootRouter.use(
        createLiveModuleProxyMiddleware(registry, mod.id, mod.contract.rootMounts, true)
      );
    }
  }

  return { apiRouter, rootRouter };
}
