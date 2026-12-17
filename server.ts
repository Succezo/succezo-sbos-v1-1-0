import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import { platformEnv, validateProductionReadiness } from './server/config/env';
import { infrastructure } from './server/infrastructure';
import {
  createApiAuthPolicyMiddleware,
  createCorrelationMiddleware,
  createInputSanitizerMiddleware,
  createSecurityAndCorsMiddleware,
  createStandardErrorHandler,
  createTenantContextMiddleware,
  createWafIngressMiddleware,
} from './server/middleware';
import { bootstrapMicroservicesRegistry, centralModuleRegistry } from './server/platform/registry/bootstrapRegistry';
import { buildApiGatewayRouter } from './server/gateway/ApiGateway';
import { createLegacyRouteEntitlementGuard } from './server/services/moduleEntitlementService';
import { hrHcmOverviewCache } from './server/services/hrHcmCache';
import { payrollRosterCache } from './server/services/microserviceTelemetry';
import { persistence } from './server/persistence';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Constructs the layered Express application:
 *  1. Middleware Layer (Correlation Tracing, Security/CORS, Body Parsing, Input Sanitization, Tenant Context)
 *  2. Centralized Module Registry Bootstrap (15 independent domain microservices)
 *  3. Centralized API Gateway (Versioned `/api/v1/*` + Backwards-Compatible `/api/*` + Public Root Mounts)
 *  4. Standardized JSON 404 & Error Handling Layer
 */
export async function createPlatformApp(): Promise<express.Express> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', process.env.TRUSTED_PROXY_CIDRS?.split(',').map((value) => value.trim()).filter(Boolean) || false);

  // 1. Cross-Cutting Middleware Layer
  app.use(createCorrelationMiddleware());
  app.use(createSecurityAndCorsMiddleware());

  // Strict body size limits (prevents memory DoS) & raw body capture for exact webhook HMAC
  app.use(
    express.json({
      limit: platformEnv.maxJsonBodyLimit,
      verify: (req, _res, buf) => {
        (req as any).rawBody = Buffer.from(buf);
      },
    })
  );
  app.use(express.urlencoded({ extended: false, limit: platformEnv.maxUrlEncodedLimit }));
  app.use(createInputSanitizerMiddleware());
  app.use(createWafIngressMiddleware());

  // 2. Register, install, and activate all independent domain microservices
  await bootstrapMicroservicesRegistry(centralModuleRegistry);

  // 3. Build Centralized API Gateway (live module lifecycle gating + hot-swappable routing)
  const { apiRouter, rootRouter } = buildApiGatewayRouter(centralModuleRegistry);

  // Public root routes owned by modules (e.g., /robots.txt, /sitemap.xml, /auth/callback)
  app.use(rootRouter);

  // Centralized Auth, RBAC, Tenant Context & Entitlement Policy Gate for all API versions
  app.use('/api', createApiAuthPolicyMiddleware());
  app.use('/api', createTenantContextMiddleware());
  app.use('/api', (req, res, next) => {
    const endpoint = req.path.toLowerCase().replace(/^\/v1(?=\/|$)/, '').replace(/\/+$/, '');
    if (persistence.getMode() !== 'hybrid' && !['/health', '/ready', '/gateway/health'].includes(endpoint)) {
      return res.status(503).json({
        error: 'Module persistence is not implemented for this provider. Configure DB_PROVIDER=hybrid for the single-process local pilot.',
      });
    }
    return next();
  });
  app.use('/api', createLegacyRouteEntitlementGuard());

  // Mount Versioned API Gateway (`/api/v1/*`) and Backwards-Compatible Gateway (`/api/*`)
  app.use(`/api/${platformEnv.apiVersion}`, apiRouter);
  app.use('/api', apiRouter);

  // Return strict JSON 404 for unknown /api routes instead of falling through to SPA HTML
  app.use('/api', (req, res) => {
    return res.status(404).json({
      ok: false,
      code: 'API_NOT_FOUND',
      error: 'API endpoint not found.',
      correlationId: req.correlationId,
    });
  });

  // Global Standardized Error Handling Layer
  app.use(createStandardErrorHandler());

  return app;
}

async function startServer() {
  const app = await createPlatformApp();
  const httpServer = http.createServer(app);
  // Prevent proxy 502 resets behind Cloud Run / ALB load balancers (60s idle timeout)
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  let viteServer: { close: () => Promise<void> } | null = null;

  if (!platformEnv.isProduction) {
    const { createServer } = await import('vite');
    const disableHmr =
      process.env.DISABLE_HMR === 'true' ||
      Boolean(process.env.K_SERVICE) ||
      process.env.ENABLE_HMR !== 'true';
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : undefined,
      },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const candidateDistDirs = [
      path.resolve(__dirname, 'dist'),
      path.resolve(__dirname, '..', 'dist'),
      path.resolve(process.cwd(), 'dist'),
    ];
    const distDir =
      candidateDistDirs.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) ||
      path.resolve(process.cwd(), 'dist');

    if (!fs.existsSync(path.join(distDir, 'index.html'))) throw new Error('Production frontend is missing. Run npm run build.');
    app.use(express.static(distDir, { index: false, setHeaders: (res, file) => {
      res.setHeader('Cache-Control', /-[A-Za-z0-9_-]+\.(js|css)$/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache');
    } }));
    app.get('/{*page}', (req, res) => {
      if (path.extname(req.path) || !req.accepts('html')) return res.sendStatus(404);
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(platformEnv.port, process.env.HOST || '0.0.0.0', () => {
    const readiness = validateProductionReadiness(platformEnv);
    for (const warning of readiness.warnings) {
      infrastructure.logger.warn('Production readiness check', { warning });
    }
    infrastructure.snapshots.start();
    infrastructure.logger.info('Succezo Modular Microservices Platform started', {
      port: (httpServer.address() as import('net').AddressInfo).port,
      platformVersion: platformEnv.platformVersion,
      apiVersion: platformEnv.apiVersion,
      dbProvider: persistence.getMode(),
      activeModules: centralModuleRegistry.list().filter((m) => m.state === 'active').length,
      productionConfigReady: readiness.ready,
    });
  });

  const gracefulShutdown = async (signal: string) => {
    infrastructure.logger.info(`Received ${signal}; shutting down platform cleanly`);
    infrastructure.snapshots.stop();
    hrHcmOverviewCache.stopTtlReaper();
    payrollRosterCache.stopTtlReaper();
    if (viteServer) {
      await viteServer.close().catch(() => undefined);
    }
    httpServer.close(async () => {
      await persistence.shutdown();
      process.exit(0);
    });
    setTimeout(async () => {
      await persistence.shutdown();
      process.exit(0);
    }, 8000).unref();
  };

  process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => void gracefulShutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    infrastructure.logger.error('Unhandled promise rejection captured', {
      error: reason instanceof Error ? reason.message : String(reason),
    });
  });
}

const isDirectEntry =
  process.argv[1] &&
  (path.resolve(process.argv[1]) === path.resolve(__filename) ||
    path.basename(process.argv[1]) === 'server.ts' ||
    path.basename(process.argv[1]) === 'server.mjs' ||
    path.basename(process.argv[1]) === 'app.cjs');

if (isDirectEntry && process.env.SUCCEZO_DISABLE_AUTO_LISTEN !== 'true') {
  void startServer().catch((error) => { console.error('Startup failed:', error); process.exitCode = 1; });
}
