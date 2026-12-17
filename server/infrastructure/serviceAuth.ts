import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { platformEnv } from '../config/env';

export interface ServiceAuthClaims {
  iss: string; // Caller microservice module ID
  aud: string; // Target microservice module ID (or '*')
  sub: string; // Actor or tenant scope
  tenantId: string;
  scopes: string[];
  jti: string;
  iat: number;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      serviceAuth?: ServiceAuthClaims;
    }
  }
}

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function fromBase64UrlJson<T>(segment: string): T {
  const raw = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(raw) as T;
}

function signSegment(data: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

/**
 * Issues a short-lived HMAC-SHA256 signed Service-to-Service authentication token
 * for verified inter-microservice API calls.
 */
export function issueServiceToken(
  params: {
    callerModuleId: string;
    targetModuleId: string;
    tenantId: string;
    scopes: string[];
    subject?: string;
    ttlSeconds?: number;
  },
  secretOverride?: string
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = Math.max(5, Math.min(300, params.ttlSeconds ?? 60));

  const header = { alg: 'HS256', typ: 'S2S' };
  const payload: ServiceAuthClaims = {
    iss: params.callerModuleId,
    aud: params.targetModuleId,
    sub: params.subject || `service:${params.callerModuleId}`,
    tenantId: params.tenantId,
    scopes: [...params.scopes],
    jti: crypto.randomBytes(12).toString('hex'),
    iat: nowSec,
    exp: nowSec + ttl,
  };

  const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(payload))}`;
  const sig = signSegment(signingInput, secretOverride || platformEnv.serviceAuthSecret);
  return `${signingInput}.${sig}`;
}

/**
 * Cryptographically verifies a Service-to-Service token using constant-time HMAC comparison,
 * checking expiry, target audience, and required scopes.
 */
export function verifyServiceToken(
  token: string,
  options: {
    expectedAudience?: string;
    requiredScopes?: string[];
    nowSeconds?: number;
    secretOverride?: string;
  } = {}
): ServiceAuthClaims {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed service-to-service token');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = fromBase64UrlJson<{ alg?: string; typ?: string }>(headerB64);
  if (header.alg !== 'HS256' || header.typ !== 'S2S') {
    throw new Error('Invalid service token header');
  }

  const expectedSig = signSegment(
    `${headerB64}.${payloadB64}`,
    options.secretOverride || platformEnv.serviceAuthSecret
  );
  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(sigB64, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('Invalid service-to-service token signature');
  }

  const claims = fromBase64UrlJson<ServiceAuthClaims>(payloadB64);
  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(claims.exp) || !Number.isFinite(claims.iat) || claims.iat > nowSec + 30 || claims.exp - claims.iat > 300 || claims.exp <= nowSec) {
    throw new Error('Service-to-service token expired');
  }
  if (!claims.iss || !claims.aud || !claims.sub || !/^[a-zA-Z0-9_-]{1,64}$/.test(claims.tenantId) || !Array.isArray(claims.scopes) || !claims.scopes.every((scope) => typeof scope === 'string')) {
    throw new Error('Service-to-service token missing required claims');
  }
  if (
    options.expectedAudience &&
    claims.aud !== '*' &&
    claims.aud !== options.expectedAudience
  ) {
    throw new Error(
      `Service token audience mismatch: expected '${options.expectedAudience}', received '${claims.aud}'`
    );
  }
  if (options.requiredScopes && options.requiredScopes.length > 0) {
    const scopeSet = new Set(claims.scopes || []);
    const missing = options.requiredScopes.filter((s) => !scopeSet.has(s) && !scopeSet.has('*'));
    if (missing.length > 0) {
      throw new Error(`Service token missing required scopes: ${missing.join(', ')}`);
    }
  }

  return claims;
}

/**
 * Express middleware guarding internal inter-service endpoints with signed S2S tokens.
 */
export function requireServiceAuth(options: {
  expectedAudience: string;
  requiredScopes?: string[];
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const token = String(req.headers['x-service-token'] || '').trim();
    if (!token) {
      return res.status(401).json({
        ok: false,
        code: 'SERVICE_AUTH_REQUIRED',
        error: 'Signed X-Service-Token header is required for inter-service invocation.',
      });
    }
    try {
      const claims = verifyServiceToken(token, options);
      req.serviceAuth = claims;
      req.tenantId = claims.tenantId;
      return next();
    } catch (err: any) {
      return res.status(403).json({
        ok: false,
        code: 'SERVICE_AUTH_INVALID',
        error: err?.message || 'Service-to-service authentication failed.',
      });
    }
  };
}
