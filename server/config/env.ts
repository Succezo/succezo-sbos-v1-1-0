import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

export interface PlatformEnvironmentConfig {
  readonly nodeEnv: 'development' | 'production' | 'test';
  readonly isProduction: boolean;
  readonly port: number;
  readonly appUrl: string;
  readonly platformVersion: string;
  readonly apiVersion: string;
  readonly dbProvider: 'postgres' | 'firestore' | 'hybrid';
  readonly corsAllowedOrigins: readonly string[];
  readonly logLevel: 'debug' | 'info' | 'warn' | 'error';
  readonly serviceAuthSecret: string;
  readonly serviceAuthSecretPersistent: boolean;
  readonly maxJsonBodyLimit: string;
  readonly maxUrlEncodedLimit: string;
}

let cachedServiceAuthSecret: string | null = null;

function resolveServiceAuthSecret(): { secret: string; persistent: boolean } {
  const configured = (process.env.SERVICE_AUTH_SECRET || process.env.TOKEN_ENCRYPTION_KEY || '').trim();
  if (configured.length >= 16) {
    return { secret: configured, persistent: true };
  }
  if (!cachedServiceAuthSecret) {
    cachedServiceAuthSecret = crypto.randomBytes(32).toString('hex');
  }
  return { secret: cachedServiceAuthSecret, persistent: false };
}

function resolveNodeEnv(): 'development' | 'production' | 'test' {
  const raw = String(process.env.NODE_ENV || 'development').trim().toLowerCase();
  if (raw === 'production' || raw === 'test') return raw;
  return 'development';
}

function resolveLogLevel(): 'debug' | 'info' | 'warn' | 'error' {
  const raw = String(process.env.LOG_LEVEL || 'info').trim().toLowerCase();
  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error') return raw;
  return 'info';
}

function resolveDbProvider(): 'postgres' | 'firestore' | 'hybrid' {
  const raw = String(process.env.DB_PROVIDER || '').trim().toLowerCase();
  if (raw === 'postgres' || raw === 'firestore' || raw === 'hybrid') return raw;
  if (process.env.SQL_HOST || process.env.POSTGRES_HOST) return 'postgres';
  return 'hybrid';
}

function parseCorsAllowedOrigins(): string[] {
  const raw = String(process.env.CORS_ALLOWED_ORIGINS || '').trim();
  const list = raw
    ? raw
        .split(',')
        .map((s) => s.trim().replace(/\/+$/, ''))
        .filter((s) => s.length > 0 && s !== '*')
    : [];

  if (process.env.APP_URL) {
    const normalizedAppUrl = process.env.APP_URL.trim().replace(/\/+$/, '');
    if (normalizedAppUrl && !list.includes(normalizedAppUrl)) {
      list.push(normalizedAppUrl);
    }
  }
  return list;
}

export function loadPlatformEnv(): PlatformEnvironmentConfig {
  const nodeEnv = resolveNodeEnv();
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer from 0 to 65535.');
  const { secret, persistent } = resolveServiceAuthSecret();

  return Object.freeze({
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port,
    appUrl: String(process.env.APP_URL || '').trim().replace(/\/+$/, ''),
    platformVersion: '2.0.0',
    apiVersion: 'v1',
    dbProvider: resolveDbProvider(),
    corsAllowedOrigins: Object.freeze(parseCorsAllowedOrigins()),
    logLevel: resolveLogLevel(),
    serviceAuthSecret: secret,
    serviceAuthSecretPersistent: persistent,
    maxJsonBodyLimit: process.env.MAX_JSON_BODY_LIMIT || '3mb',
    maxUrlEncodedLimit: process.env.MAX_URLENCODED_LIMIT || '256kb',
  });
}

export const platformEnv: PlatformEnvironmentConfig = loadPlatformEnv();

/**
 * Audits production environment readiness at startup and returns actionable warnings
 * without exposing secret values.
 */
export function validateProductionReadiness(
  env: PlatformEnvironmentConfig = platformEnv
): { ready: boolean; warnings: string[] } {
  const warnings: string[] = [];
  if (env.isProduction) {
    if (!env.serviceAuthSecretPersistent) {
      warnings.push(
        'SERVICE_AUTH_SECRET (or TOKEN_ENCRYPTION_KEY >= 16 chars) is not set; using ephemeral per-process S2S key.'
      );
    }
    if (!(process.env.TOKEN_ENCRYPTION_KEY || '').trim()) {
      warnings.push(
        'TOKEN_ENCRYPTION_KEY is not configured; encrypted OAuth vault secrets will not survive container restarts.'
      );
    }
    if (!env.appUrl) {
      warnings.push(
        'APP_URL is not configured; explicit canonical origin is recommended for OAuth callbacks and CORS.'
      );
    }
  }
  return { ready: warnings.length === 0, warnings };
}
