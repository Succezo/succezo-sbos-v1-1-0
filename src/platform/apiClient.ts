import { auth } from '../firebase/config';
import { getActiveTenantId } from '../utils/apiClient';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly correlationId?: string;
  public readonly payload?: unknown;

  constructor(params: {
    message: string;
    status: number;
    code?: string;
    correlationId?: string;
    payload?: unknown;
  }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.status = params.status;
    this.code = params.code || 'API_ERROR';
    this.correlationId = params.correlationId;
    this.payload = params.payload;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  tenantId?: string;
  apiVersion?: 'v1' | 'legacy';
  timeoutMs?: number;
  headers?: Record<string, string>;
}

function generateCorrelationId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `ui-${Date.now().toString(36)}-${rand}`;
}

async function resolveBearerToken(): Promise<string | null> {
  try {
    const user = auth?.currentUser;
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

/**
 * Centralized Frontend API Client Layer.
 * Decouples UI presentation components from transport, authentication headers,
 * tenant context propagation, distributed correlation tracing, and error normalization.
 */
export async function apiRequest<T = unknown>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const versionPrefix = options.apiVersion === 'legacy' ? '/api' : '/api/v1';
  const normalizedPath = endpoint.startsWith('/api/')
    ? endpoint
    : `${versionPrefix}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const correlationId = generateCorrelationId();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Correlation-Id': correlationId,
    'X-Requested-With': 'SuccezoApiClient',
    ...(options.headers || {}),
  };

  headers['X-Tenant-Id'] = options.tenantId || getActiveTenantId();

  const token = await resolveBearerToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let bodyPayload: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyPayload = JSON.stringify(options.body);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 20_000);

  try {
    const response = await fetch(normalizedPath, {
      method: options.method || 'GET',
      headers,
      body: bodyPayload,
      signal: controller.signal,
      credentials: 'same-origin',
    });

    const respCorrelationId = response.headers.get('x-correlation-id') || correlationId;
    const isJson = (response.headers.get('content-type') || '').includes('application/json');
    const data = isJson ? await response.json().catch(() => null) : await response.text().catch(() => null);

    if (!response.ok) {
      const errObj = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
      throw new ApiClientError({
        message:
          (typeof errObj?.error === 'string' && errObj.error) ||
          `Request failed with status ${response.status}`,
        status: response.status,
        code: typeof errObj?.code === 'string' ? errObj.code : `HTTP_${response.status}`,
        correlationId: respCorrelationId,
        payload: data,
      });
    }

    return data as T;
  } catch (err: any) {
    if (err instanceof ApiClientError) throw err;
    if (err?.name === 'AbortError') {
      throw new ApiClientError({
        message: 'API request timed out.',
        status: 408,
        code: 'REQUEST_TIMEOUT',
        correlationId,
      });
    }
    throw new ApiClientError({
      message: err?.message || 'Network error while communicating with API Gateway.',
      status: 0,
      code: 'NETWORK_ERROR',
      correlationId,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export const apiClient = {
  get: <T = unknown>(endpoint: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'GET' }),
  post: <T = unknown>(endpoint: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'POST', body }),
  put: <T = unknown>(endpoint: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'PUT', body }),
  patch: <T = unknown>(endpoint: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'PATCH', body }),
  delete: <T = unknown>(endpoint: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'DELETE' }),
};
