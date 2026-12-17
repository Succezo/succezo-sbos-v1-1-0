import { auth } from '../firebase/config';
import {
  SecurityHeaderVerificationError,
  getSecurityHeaderVerificationSummary,
  isMicroserviceApiTarget,
  parseCspDirectives,
  verifyMicroserviceSecurityHeaders,
  type CspVerificationDetail,
  type HstsVerificationDetail,
  type SecurityHeaderCheckResult,
  type SecurityHeaderVerificationOptions,
  type SecurityHeaderVerificationSummary,
} from './securityHeaderVerifier';

export {
  SecurityHeaderVerificationError,
  getSecurityHeaderVerificationSummary,
  isMicroserviceApiTarget,
  parseCspDirectives,
  verifyMicroserviceSecurityHeaders,
  type CspVerificationDetail,
  type HstsVerificationDetail,
  type SecurityHeaderCheckResult,
  type SecurityHeaderVerificationOptions,
  type SecurityHeaderVerificationSummary,
};

export interface AuthorizedFetchInit extends RequestInit {
  /** Strict HSTS & CSP response header verification options (strict enforcement enabled by default for /api/*). */
  securityHeaders?: SecurityHeaderVerificationOptions;
}

const ACTIVE_TENANT_KEY = 'succezo_active_tenant_id';

export function getActiveTenantId(): string {
  try {
    return localStorage.getItem(ACTIVE_TENANT_KEY) || 'default-workspace';
  } catch {
    return 'default-workspace';
  }
}

export function setActiveTenantId(tenantId: string): void {
  try {
    localStorage.setItem(ACTIVE_TENANT_KEY, tenantId || 'default-workspace');
  } catch {
    // ignore storage failures
  }
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-Tenant-ID': getActiveTenantId(),
  };
  try {
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    } else if (typeof window !== 'undefined' && typeof (window as any).__E2E_BEARER_TOKEN__ === 'string') {
      headers['Authorization'] = `Bearer ${(window as any).__E2E_BEARER_TOKEN__}`;
    }
  } catch (err) {
    console.warn('Unable to acquire Firebase ID token:', err);
  }
  return headers;
}

function createUiCorrelationId(): string {
  return `ui-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeGatewayUrl(input: RequestInfo | URL): RequestInfo | URL {
  if (typeof input === 'string' && input.startsWith('/api/') && !input.startsWith('/api/v1/')) {
    return input.replace(/^\/api\//, '/api/v1/');
  }
  return input;
}

export async function authorizedFetch(
  input: RequestInfo | URL,
  init: AuthorizedFetchInit = {}
): Promise<Response> {
  const { securityHeaders: securityHeaderOptions, ...fetchInit } = init;
  const headers = new Headers(fetchInit.headers || {});
  if (!headers.has('Content-Type') && fetchInit.body && !(fetchInit.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('x-tenant-id')) {
    headers.set('X-Tenant-ID', getActiveTenantId());
  }
  if (!headers.has('x-correlation-id')) {
    headers.set('X-Correlation-Id', createUiCorrelationId());
  }

  try {
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } else if (typeof window !== 'undefined' && typeof (window as any).__E2E_BEARER_TOKEN__ === 'string') {
      headers.set('Authorization', `Bearer ${(window as any).__E2E_BEARER_TOKEN__}`);
    }
  } catch (err) {
    console.warn('Unable to acquire Firebase ID token:', err);
  }

  const normalizedTarget = normalizeGatewayUrl(input);
  const response = await fetch(normalizedTarget, {
    ...fetchInit,
    headers,
  });

  // Strict security header verification (HSTS + Content-Security-Policy) on all internal microservice responses
  if (
    isMicroserviceApiTarget(normalizedTarget) &&
    response.type !== 'opaque' &&
    response.status > 0
  ) {
    const urlLabel =
      typeof normalizedTarget === 'string'
        ? normalizedTarget
        : normalizedTarget instanceof URL
          ? normalizedTarget.toString()
          : normalizedTarget.url;

    const checkResult = verifyMicroserviceSecurityHeaders(
      response,
      urlLabel,
      securityHeaderOptions
    );

    if (!checkResult.ok && (securityHeaderOptions?.strict ?? true)) {
      throw new SecurityHeaderVerificationError(checkResult);
    }
  }

  return response;
}

const tenantCacheCleaners = new Set<() => void>();

export function registerTenantCacheCleaner(cleaner: () => void): () => void {
  tenantCacheCleaners.add(cleaner);
  return () => {
    tenantCacheCleaners.delete(cleaner);
  };
}

export function clearTenantScopedClientCaches(): void {
  tenantCacheCleaners.forEach((cleaner) => {
    try {
      cleaner();
    } catch {
      // ignore cleaner errors
    }
  });
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith('sest_') ||
        k.startsWith('succezo_') ||
        k.startsWith('maison_sest_')
      ) {
        // Keep only non-sensitive UI theme preference
        if (k !== 'sest_theme_mode_v1') {
          keysToRemove.push(k);
        }
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
  try {
    const sessionKeysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith('sest_') ||
        k.startsWith('succezo_') ||
        k.startsWith('maison_sest_')
      ) {
        sessionKeysToRemove.push(k);
      }
    }
    sessionKeysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore
  }
}
