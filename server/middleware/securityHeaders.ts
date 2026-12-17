import type { NextFunction, Request, Response } from 'express';
import { platformEnv } from '../config/env';

const STRICT_API_CSP =
  "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

const APP_DOCUMENT_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https: wss:; media-src 'self' blob: data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self' https://*.google.com https://*.googleusercontent.com https://*.run.app";

const STRICT_HSTS_VALUE = 'max-age=31536000; includeSubDomains; preload';

/**
 * Security headers, strict non-wildcard CORS policy, and SEO canonical lowercase path redirects.
 * Never emits wildcard Access-Control-Allow-Origin: * on authenticated API routes.
 */
export function createSecurityAndCorsMiddleware() {
  const allowedOriginSet = new Set(platformEnv.corsAllowedOrigins);

  return (req: Request, res: Response, next: NextFunction) => {
    const isApiRoute = req.path.startsWith('/api');
    const forwardedProto =
      (req.protocol || 'https')
        .split(',')[0]
        .trim()
        .toLowerCase();

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('X-API-Version', platformEnv.apiVersion);
    res.setHeader('Content-Security-Policy', isApiRoute ? STRICT_API_CSP : APP_DOCUMENT_CSP);

    if (isApiRoute) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      // Always advertise HSTS on microservice API responses (RFC 6797: browsers safely ignore over plain HTTP localhost)
      res.setHeader('Strict-Transport-Security', STRICT_HSTS_VALUE);
    } else if (platformEnv.isProduction || forwardedProto === 'https' || req.secure) {
      res.setHeader('Strict-Transport-Security', STRICT_HSTS_VALUE);
    }

    // Strict origin-checked CORS (never wildcard '*' on authenticated endpoints)
    const origin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
    const host = req.get('host') || '';
    const sameOriginUrl = host ? `${forwardedProto}://${host}` : '';

    if (origin && (origin === sameOriginUrl || allowedOriginSet.has(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, PATCH, DELETE, OPTIONS'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-Tenant-Id, X-Correlation-Id, X-Service-Token, X-Requested-With, Idempotency-Key'
      );
      res.setHeader(
        'Access-Control-Expose-Headers',
        'Strict-Transport-Security, Content-Security-Policy, X-WAF-Engine, X-WAF-Status, X-Correlation-Id, ETag'
      );
    }

    if (req.method.toUpperCase() === 'OPTIONS' && isApiRoute) {
      return res.status(204).end();
    }

    // SEO canonical lowercase redirect for public non-API paths
    if (!req.path.startsWith('/api') && !req.path.startsWith('/@') && !req.path.includes('.')) {
      const lowercasePath = req.path.toLowerCase();
      if (req.path !== lowercasePath) {
        const query = req.url.slice(req.path.length);
        return res.redirect(301, lowercasePath + query);
      }
    }

    return next();
  };
}
