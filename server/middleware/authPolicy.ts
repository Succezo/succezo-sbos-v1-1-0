import type { NextFunction, Request, Response } from 'express';
import { verifyServiceToken } from '../infrastructure/serviceAuth';
import { createRateLimiter, requireAuth, requireRole } from '../security';

export const publicRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
  bucketPrefix: 'api-pub',
});

export const aiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
  bucketPrefix: 'api-ai',
});

export const registryMutationRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  bucketPrefix: 'api-reg',
});

export const authenticatedRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 240,
  bucketPrefix: 'api-auth',
});

/**
 * Normalized public API routes (applies identically to `/api/*` and versioned `/api/v1/*`).
 */
export const PUBLIC_API_ROUTES = new Set([
  'GET /api/health',
  'GET /api/ready',
  'GET /api/gateway/health',
  'GET /api/registry/catalog',
  'GET /api/platform/modules/catalog',
  'GET /api/gemini/status',
  'GET /api/ai/gateway/status',
  'GET /api/domains/tls-ask',
  'POST /api/gemini/chat',
  'POST /api/ai/gateway/chat',
  'POST /api/gemini/lms-assist',
  'POST /api/logistics/calculate-rate',
  'GET /api/social/feeds',
  'POST /api/orders/checkout',
  'POST /api/webhooks/razorpay',
  'POST /api/webhooks/listener',
  'POST /api/hrms/terminals/webhook',
  // Public Landing Page, Ecommerce Storefront & Booking Experience read/conversion endpoints
  'GET /api/landing/config',
  'POST /api/landing/lead-capture',
  'GET /api/ecommerce/config',
  'GET /api/ecommerce/catalog',
  'POST /api/ecommerce/coupons/validate',
  'GET /api/booking/config',
  'GET /api/booking/availability',
  'POST /api/booking/public/reserve',
]);

/**
 * Strips optional `/v1` prefix so auth policies apply identically to `/api/v1/*` and `/api/*`.
 */
export function normalizeApiPolicyPath(reqPath: string): string {
  const clean = reqPath.toLowerCase().replace(/\/+$/, '');
  if (clean === '/v1') return '';
  if (clean.startsWith('/v1/')) {
    return clean.slice(3);
  }
  return clean;
}

/**
 * Centralized API Auth, RBAC, and Rate-Limiting Policy Gate mounted before the API Gateway.
 */
export function createApiAuthPolicyMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    const authorizeRole = () => {
      const adminPath = /^\/(admin|registry|hrms|procurement|finance|platform|rag|integrations|persistence)(\/|$)/.test(normalizedSubPath) ||
        /^\/services\/(payroll|hr-hcm|hrms|finance|accounting|billing|integration-hub|healthcare)(\/|$)/.test(normalizedSubPath) ||
        normalizedSubPath.startsWith('/ai/approvals') ||
        (req.method !== 'GET' && /\/review$/.test(normalizedSubPath));
      return requireRole(adminPath ? ['superadmin', 'admin'] : ['superadmin', 'admin', 'staff'])(req, res, next);
    };
    const normalizedSubPath = normalizeApiPolicyPath(req.path);
    const routeSig = `${req.method.toUpperCase()} /api${normalizedSubPath}`;

    if (
      PUBLIC_API_ROUTES.has(routeSig) ||
      (req.method.toUpperCase() === 'GET' && normalizedSubPath.startsWith('/public/staff-vcards/'))
    ) {
      return publicRateLimiter(req, res, next);
    }

    // Verified Service-to-Service (S2S) HMAC-SHA256 authentication for inter-microservice calls
    const serviceToken = String(req.headers['x-service-token'] || '').trim();
    if (serviceToken) {
      try {
        const claims = verifyServiceToken(serviceToken);
        const operation = ['GET', 'HEAD'].includes(req.method) ? 'read' : 'write';
        if (!claims.scopes.some((scope) => ['*', 'admin:*', operation, claims.aud + ':' + operation].includes(scope))) {
          throw new Error('Service token lacks permission for this HTTP operation.');
        }
        if (/^\/(registry|gateway)(\/|$)/.test(normalizedSubPath) && !['*', 'core-platform'].includes(claims.aud)) {
          throw new Error('Service token is addressed to a different module.');
        }
        req.serviceAuth = claims;
        req.tenantId = claims.tenantId;
        req.auth = {
          uid: claims.sub,
          email: `${claims.iss}@service.internal`,
          emailVerified: true,
          role: claims.scopes.includes('admin:*') || claims.scopes.includes('*') ? 'superadmin' : 'staff',
          tenantId: claims.tenantId,
          name: `Service:${claims.iss}`,
        };
        if (req.get('X-Tenant-Id') && req.get('X-Tenant-Id') !== claims.tenantId) throw new Error('Workspace mismatch');
        return authorizeRole();
      } catch (err: any) {
        return res.status(403).json({
          ok: false,
          code: 'SERVICE_AUTH_INVALID',
          error: err?.message || 'Invalid service-to-service authentication token.',
          correlationId: req.correlationId,
        });
      }
    }

    return authenticatedRateLimiter(req, res, () => {
      if (
        routeSig === 'GET /api/auth/session' ||
        routeSig === 'GET /api/platform/modules/effective' ||
        routeSig === 'POST /api/payments/indian-gateway/init'
      ) {
        return requireAuth(req, res, next);
      }

      if (
        normalizedSubPath.startsWith('/admin/') ||
        (normalizedSubPath.startsWith('/registry/') && req.method.toUpperCase() !== 'GET')
      ) {
        return requireRole(['superadmin', 'admin'])(req, res, next);
      }

      return authorizeRole();
    });
  };
}
