import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';

import { persistence } from './persistence';

export type ServerUserRole = 'superadmin' | 'admin' | 'agency' | 'staff' | 'client';

export interface VerifiedAuthContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: ServerUserRole;
  tenantId: string;
  name?: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: VerifiedAuthContext;
      tenantId?: string;
    }
  }
}

interface FirebaseAppletConfig {
  projectId: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedAppletConfig: FirebaseAppletConfig | null = null;
export function getFirebaseAppletConfig(): FirebaseAppletConfig {
  if (cachedAppletConfig) return cachedAppletConfig;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf-8');
    cachedAppletConfig = JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    cachedAppletConfig = {
      projectId: process.env.FIREBASE_PROJECT_ID || 'peta-reef-rxq1s',
      firestoreDatabaseId: process.env.FIRESTORE_DATABASE_ID || '(default)',
    };
  }
  return cachedAppletConfig;
}

// ---------------------------------------------------------------------------
// Sliding-Window In-Memory Rate Limiter (DoS & Brute-Force Protection)
// ---------------------------------------------------------------------------
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const MAX_RATE_BUCKETS = 5000;

function pruneRateBuckets(now: number): void {
  if (rateBuckets.size <= MAX_RATE_BUCKETS) return;
  for (const [k, v] of rateBuckets.entries()) {
    if (v.resetAt <= now) {
      rateBuckets.delete(k);
    }
  }
  while (rateBuckets.size > MAX_RATE_BUCKETS) {
    const oldestKey = rateBuckets.keys().next().value;
    if (!oldestKey) break;
    rateBuckets.delete(oldestKey);
  }
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  bucketPrefix: string;
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const clientIp =
      req.ip ||
      'unknown';
    const key = `${options.bucketPrefix}:${clientIp}`;
    const now = Date.now();
    pruneRateBuckets(now);
    const existing = rateBuckets.get(key);

    if (!existing || existing.resetAt <= now) {
      const resetAt = now + options.windowMs;
      rateBuckets.set(key, { count: 1, resetAt });
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - 1)));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(resetAt / 1000)));
      return next();
    }

    if (existing.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(existing.resetAt / 1000)));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT_EXCEEDED',
        error: 'Rate limit exceeded. Please retry shortly.',
        retryAfterSeconds: retryAfterSec,
        correlationId: req.correlationId,
      });
    }

    existing.count += 1;
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - existing.count)));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(existing.resetAt / 1000)));
    return next();
  };
}

/**
 * Strips non-whitelisted fields and prototype-pollution keys (__proto__, constructor, prototype)
 * before merging into tenant records on PATCH/PUT routes.
 */
export function pickAllowedFields<T extends Record<string, unknown>>(
  raw: unknown,
  allowedKeys: readonly string[]
): Partial<T> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const source = raw as Record<string, unknown>;
  const safe: Record<string, unknown> = {};
  const allowedSet = new Set(allowedKeys);
  for (const key of Object.keys(source)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    if (allowedSet.has(key) && source[key] !== undefined) {
      safe[key] = source[key];
    }
  }
  return safe as Partial<T>;
}

// ---------------------------------------------------------------------------
// Google SecureToken x509 Certificate Cache & Firebase JWT Verifier
// ---------------------------------------------------------------------------
let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }

  const resp = await fetch(FIREBASE_CERTS_URL, {
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${resp.status})`);
  }

  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  certCache = { certs, expiresAt: now + Math.min(ttlMs, 6 * 3600 * 1000) };
  return certs;
}

function decodeBase64UrlJson<T = any>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
}

export interface VerifyJwtOptions {
  projectId: string;
  certsByKid: Record<string, string>;
  nowSeconds?: number;
}

/**
 * Pure cryptographic Firebase ID Token verifier (RS256 against Google x509 cert).
 * Separated cleanly so automated security unit tests can also exercise verification invariants.
 */
export function verifyFirebaseJwtWithCerts(
  idToken: string,
  options: VerifyJwtOptions
): { uid: string; email: string; emailVerified: boolean; claimRole?: ServerUserRole; tenantId: string; name?: string } {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed bearer token');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    role?: string;
    tenant_id?: string;
    name?: string;
  }>(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid JWT signing algorithm or missing key ID');
  }

  const pem = options.certsByKid[header.kid];
  if (!pem) {
    throw new Error('Unknown Firebase signing key ID');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const sigNorm = sigB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigBuf = Buffer.from(sigNorm, 'base64');
  const signatureValid = verifier.verify(pem, sigBuf);
  if (!signatureValid) {
    throw new Error('Invalid Firebase ID token signature');
  }

  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Firebase ID token expired');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Firebase ID token issued-at timestamp invalid');
  }
  if (payload.aud !== options.projectId) {
    throw new Error('Firebase ID token audience mismatch');
  }
  const expectedIssuer = `https://securetoken.google.com/${options.projectId}`;
  if (payload.iss !== expectedIssuer) {
    throw new Error('Firebase ID token issuer mismatch');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Firebase ID token missing subject');
  }

  const validRoles: ServerUserRole[] = ['superadmin', 'admin', 'agency', 'staff', 'client'];
  const claimRole = validRoles.includes(payload.role as ServerUserRole)
    ? (payload.role as ServerUserRole)
    : undefined;

  return {
    uid: payload.sub,
    email: String(payload.email || ''),
    emailVerified: payload.email_verified === true,
    claimRole,
    tenantId: sanitizeTenantId(payload.tenant_id),
    name: payload.name,
  };
}

// Resolve user role securely from Firestore REST API using caller's verified bearer token
async function resolveFirestoreRole(
  uid: string,
  email: string,
  emailVerified: boolean,
  idToken: string
): Promise<ServerUserRole> {
  const cfg = getFirebaseAppletConfig();
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(uid)}`;

  try {
    const resp = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      const json = (await resp.json()) as {
        fields?: { role?: { stringValue?: string } };
      };
      const roleVal = json?.fields?.role?.stringValue as ServerUserRole | undefined;
      if (roleVal && ['superadmin', 'admin', 'agency', 'staff', 'client'].includes(roleVal)) {
        return roleVal;
      }
    }
  } catch {
    // Non-fatal fallback to lowest-privilege 'client' role
  }

  return 'client';
}

export function sanitizeTenantId(raw: unknown): string {
  const s = String(raw || 'default-workspace').trim();
  if (!s || !/^[a-zA-Z0-9_-]{1,64}$/.test(s)) {
    return 'default-workspace';
  }
  return s;
}

export async function verifyRequestAuth(req: Request): Promise<VerifiedAuthContext | null> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return null;
  }

  const idToken = header.slice(7).trim();
  if (!idToken) return null;

  // Strictly test-mode-only E2E bearer authentication (inactive outside NODE_ENV=test)
  const e2eSecret = process.env.PLAYWRIGHT_E2E_AUTH_TOKEN || '';
  if (
    process.env.NODE_ENV === 'test' &&
    e2eSecret.length >= 16 &&
    idToken.length === e2eSecret.length &&
    crypto.timingSafeEqual(Buffer.from(idToken, 'utf8'), Buffer.from(e2eSecret, 'utf8'))
  ) {
    const tenantId = sanitizeTenantId(req.headers['x-tenant-id']);
    return {
      uid: 'playwright-e2e-runner',
      email: 'e2e-runner@succezo.test',
      emailVerified: true,
      role: 'superadmin',
      tenantId,
      name: 'Playwright E2E Runner',
    };
  }

  const cfg = getFirebaseAppletConfig();
  const certsByKid = await getGooglePublicCerts();
  const verified = verifyFirebaseJwtWithCerts(idToken, {
    projectId: cfg.projectId,
    certsByKid,
  });

  const role =
    verified.claimRole ||
    (await resolveFirestoreRole(verified.uid, verified.email, verified.emailVerified, idToken));

  const tenantId = verified.tenantId;
  if (req.get('X-Tenant-Id') && req.get('X-Tenant-Id') !== tenantId) {
    throw new Error('Workspace header does not match the authenticated workspace.');
  }
  return {
    uid: verified.uid,
    email: verified.email,
    emailVerified: verified.emailVerified,
    role,
    tenantId,
    name: verified.name,
  };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    if (req.auth && req.serviceAuth) return next();
    const ctx = await verifyRequestAuth(req);
    if (!ctx) {
      return res.status(401).json({
        error: 'Authentication required. Provide a verified Firebase Bearer ID token.',
      });
    }
    if (!ctx.emailVerified) {
      return res.status(403).json({
        error: 'Verified email required before accessing Business OS APIs.',
      });
    }
    req.auth = ctx;
    req.tenantId = ctx.tenantId;
    return next();
  } catch (err: any) {
    return res.status(401).json({
      error: err?.message || 'Invalid or expired authentication token.',
    });
  }
}

export function requireRole(allowedRoles: ServerUserRole[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const runRoleCheck = () => {
      if (!req.auth) {
        return res.status(401).json({ error: 'Authentication required.' });
      }
      if (!allowedRoles.includes(req.auth.role)) {
        return res.status(403).json({
          error: `Insufficient role clearance (${req.auth.role}). Required: ${allowedRoles.join(', ')}.`,
        });
      }
      return next();
    };

    if (!req.auth) {
      return requireAuth(req, res, runRoleCheck);
    }
    return runRoleCheck();
  };
}

// ---------------------------------------------------------------------------
// AES-256-GCM Encrypted Server Token Vault + Persistent OAuth PKCE Store
// ---------------------------------------------------------------------------
let cachedVaultKey: Buffer | null = null;
function getVaultSecretKey(): { key: Buffer; persistent: boolean } {
  const configured = process.env.TOKEN_ENCRYPTION_KEY || '';
  if (configured) {
    return {
      key: crypto.createHash('sha256').update(configured).digest(),
      persistent: true,
    };
  }
  if (!cachedVaultKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('TOKEN_ENCRYPTION_KEY must be set in production to encrypt credentials.');
    }
    cachedVaultKey = crypto.randomBytes(32);
  }
  return { key: cachedVaultKey, persistent: false };
}

export function encryptSecret(plaintext: string): string {
  const { key } = getVaultSecretKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

export function decryptSecret(ciphertextB64: string): string {
  const { key } = getVaultSecretKey();
  const raw = Buffer.from(ciphertextB64, 'base64url');
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const payload = raw.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(payload), decipher.final()]).toString('utf8');
}

export interface PendingOAuthSession {
  nonce: string;
  provider: string;
  uid: string;
  tenantId: string;
  origin: string;
  redirectUri: string;
  codeVerifier: string;
  createdAt: number;
  expiresAt: number;
}

export function createOAuthPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function createOAuthStateSession(params: {
  provider: string;
  uid: string;
  tenantId: string;
  origin: string;
  redirectUri: string;
}): { state: string; codeChallenge: string; expiresAt: number } {
  const now = Date.now();
  const nonce = crypto.randomBytes(24).toString('base64url');
  const { codeVerifier, codeChallenge } = createOAuthPkcePair();
  const expiresAt = now + 10 * 60 * 1000;

  persistence.saveOAuthSession({
    nonce,
    provider: params.provider,
    uid: params.uid,
    tenantId: params.tenantId,
    origin: params.origin,
    redirectUri: params.redirectUri,
    codeVerifier,
    createdAt: now,
    expiresAt,
  });

  return { state: nonce, codeChallenge, expiresAt };
}

export function consumeOAuthStateSession(nonce: string): PendingOAuthSession | null {
  return persistence.consumeOAuthSession(nonce);
}

export function storeEncryptedOAuthToken(
  tenantId: string,
  provider: string,
  tokenPayload: Record<string, unknown>,
  scopes: string[] = []
): void {
  persistence.saveEncryptedCredential({
    tenantId,
    provider,
    ciphertext: encryptSecret(JSON.stringify(tokenPayload)),
    scopes,
    updatedAt: new Date().toISOString(),
  });
}

export function getOAuthConnectionStatus(tenantId: string, provider: string): boolean {
  return persistence.hasEncryptedCredential(tenantId, provider);
}

export function verifyHmacSha256Signature(
  rawPayload: string,
  providedSignature: string,
  webhookSecret: string,
  encoding: 'hex' | 'base64' = 'hex'
): boolean {
  if (!rawPayload || !providedSignature || !webhookSecret) return false;
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawPayload).digest(encoding);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(providedSignature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
