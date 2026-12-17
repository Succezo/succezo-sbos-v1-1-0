import crypto from 'crypto';

// ============================================================================
// Integration-Hub (#26) — Pure Engine: HMAC Signatures, Replay Protection,
// Egress Allowlists, Typed Mapping, Conditional Routing, Schema Drift,
// Payload Redaction, Exponential Backoff + Jitter & Circuit Breakers
// ============================================================================

export type IntegrationAdapterKind = 'rest' | 'graphql' | 'file' | 'queue';
export type IntegrationDeployStage = 'draft' | 'staging' | 'pending_prod_approval' | 'production';
export type CircuitBreakerState = 'closed' | 'open' | 'half_open';

export interface IntegrationConnector {
  id: string;
  tenantId: string;
  kind: 'connector';
  name: string;
  providerKey: string;
  adapterKind: IntegrationAdapterKind;
  baseUrl: string;
  egressAllowlist: string[];
  credentialVaultRef: string;
  authMode: 'oauth2_pkce' | 'api_key_vault' | 'mtls_cert' | 'service_token';
  leastPrivilegeScopes: string[];
  sandboxed: boolean;
  paginationStrategy: 'cursor' | 'offset' | 'link_header' | 'none';
  rateLimitPerMin: number;
  quotaMonthlyLimit: number;
  quotaMonthlyUsed: number;
  circuitBreaker: {
    state: CircuitBreakerState;
    failureCount: number;
    failureThreshold: number;
    openedAt?: string;
    cooldownSeconds: number;
  };
  pollingSchedule?: {
    enabled: boolean;
    cronOrInterval: string;
    lastPolledAt?: string;
  };
  reconciliationStatus: {
    status: 'synced' | 'drift_detected' | 'pending';
    providerRecordCount: number;
    localRecordCount: number;
    lastReconciledAt: string;
  };
  status: 'active' | 'paused' | 'degraded';
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface IntegrationWebhookEndpoint {
  id: string;
  tenantId: string;
  kind: 'webhook_endpoint';
  name: string;
  connectorId: string;
  direction: 'inbound' | 'outbound';
  targetUrl?: string;
  signingSecretRef: string;
  signatureHeader: string;
  replayWindowSeconds: number;
  redactedFields: string[];
  subscribedEvents: string[];
  active: boolean;
  receivedCount: number;
  rejectedCount: number;
  seenIdempotencyKeys: string[];
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface TypedFieldMapping {
  sourcePath: string;
  targetPath: string;
  expectedType: 'string' | 'number' | 'boolean' | 'iso_date';
  transform?: 'none' | 'trim' | 'uppercase' | 'lowercase' | 'cents_to_decimal' | 'decimal_to_cents';
  required?: boolean;
  defaultValue?: string | number | boolean;
}

export interface ConditionalRouteRule {
  id: string;
  fieldPath: string;
  operator: 'eq' | 'neq' | 'gt' | 'lt' | 'contains' | 'exists';
  value?: string | number | boolean;
  targetChannel: string;
}

export interface IntegrationFlowVersionSnapshot {
  version: number;
  mappings: TypedFieldMapping[];
  routes: ConditionalRouteRule[];
  expectedSchema: Record<string, 'string' | 'number' | 'boolean'>;
  savedAt: string;
  savedBy: string;
}

export interface IntegrationFlow {
  id: string;
  tenantId: string;
  kind: 'flow';
  name: string;
  connectorId: string;
  sourceModule: string;
  targetModule: string;
  nodes: Array<{ id: string; type: 'trigger' | 'transform' | 'condition' | 'action'; label: string }>;
  mappings: TypedFieldMapping[];
  routes: ConditionalRouteRule[];
  expectedSchema: Record<string, 'string' | 'number' | 'boolean'>;
  version: number;
  versionHistory: IntegrationFlowVersionSnapshot[];
  stage: IntegrationDeployStage;
  prodApproval?: {
    status: 'not_requested' | 'pending' | 'approved' | 'rejected';
    requestedBy?: string;
    reviewedBy?: string;
    reviewedAt?: string;
    note?: string;
  };
  lastContractTestPassed?: boolean;
  lastSchemaDriftCount: number;
  updatedAt: string;
  [key: string]: unknown;
}

export interface IntegrationJobRun {
  id: string;
  tenantId: string;
  kind: 'job_run';
  connectorId: string;
  flowId?: string;
  jobType: 'poll_sync' | 'webhook_delivery' | 'backfill' | 'file_import' | 'queue_consume' | 'dry_run';
  idempotencyKey: string;
  status: 'succeeded' | 'retrying' | 'dead_lettered' | 'dry_run_ok';
  recordsProcessed: number;
  pagesFetched: number;
  attemptCount: number;
  nextBackoffMs?: number;
  redactedSamplePayload?: Record<string, unknown>;
  errorMessage?: string;
  startedAt: string;
  completedAt: string;
  [key: string]: unknown;
}

export interface IntegrationDlqEntry {
  id: string;
  tenantId: string;
  kind: 'dlq_entry';
  connectorId: string;
  flowId?: string;
  eventKey: string;
  reason: string;
  payload: Record<string, unknown>;
  repairedPayload?: Record<string, unknown>;
  attemptCount: number;
  status: 'pending_repair' | 'replayed' | 'discarded';
  replayedAt?: string;
  repairedBy?: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface IntegrationBackfillJob {
  id: string;
  tenantId: string;
  kind: 'backfill_job';
  connectorId: string;
  flowId?: string;
  fromDate: string;
  toDate: string;
  pageSize: number;
  pagesCompleted: number;
  totalEstimatedPages: number;
  recordsSynced: number;
  status: 'queued' | 'running' | 'completed';
  createdAt: string;
  [key: string]: unknown;
}

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^\[::1\]$/,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /\.internal$/i,
  /\.local$/i,
];

export function validateSafeEgressUrl(
  rawUrl: string,
  egressAllowlist?: string[]
): { ok: boolean; hostname?: string; error?: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'Malformed URL.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Only http and https URLs are permitted.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_HOST_PATTERNS.some((rx) => rx.test(host))) {
    return {
      ok: false,
      error: `Blocked private, loopback, or metadata network host "${host}".`,
    };
  }
  if (Array.isArray(egressAllowlist) && egressAllowlist.length > 0) {
    const allowed = egressAllowlist.some((pattern) => {
      const p = pattern.trim().toLowerCase();
      if (!p) return false;
      if (p.startsWith('*.')) {
        const suffix = p.slice(1);
        return host.endsWith(suffix) && host.length > suffix.length;
      }
      return host === p;
    });
    if (!allowed) {
      return {
        ok: false,
        error: `Host "${host}" is not permitted by connector egress allowlist (${egressAllowlist.join(', ')}).`,
      };
    }
  }
  return { ok: true, hostname: host };
}

export function computeWebhookHmacSignature(
  secretRef: string,
  timestampSec: number,
  payloadString: string
): string {
  const signingSeed = process.env.INTEGRATION_WEBHOOK_MASTER_KEY || 'succezo-integration-hmac-v1';
  const derivedKey = crypto.createHmac('sha256', signingSeed).update(secretRef).digest();
  return crypto
    .createHmac('sha256', derivedKey)
    .update(`${timestampSec}.${payloadString}`)
    .digest('hex');
}

export function verifyWebhookSignatureAndReplay(params: {
  secretRef: string;
  timestampSec: number;
  signature: string;
  payloadString: string;
  replayWindowSeconds: number;
  nowSec?: number;
}): { valid: boolean; reason?: string; skewSeconds: number } {
  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const skewSeconds = Math.abs(nowSec - params.timestampSec);
  if (!Number.isFinite(params.timestampSec) || skewSeconds > params.replayWindowSeconds) {
    return {
      valid: false,
      reason: `Replay window exceeded (${skewSeconds}s > ${params.replayWindowSeconds}s).`,
      skewSeconds,
    };
  }
  const expected = computeWebhookHmacSignature(
    params.secretRef,
    params.timestampSec,
    params.payloadString
  );
  const provided = String(params.signature || '').replace(/^sha256=/i, '').trim();
  if (!provided || provided.length !== expected.length) {
    return { valid: false, reason: 'Webhook HMAC signature mismatch.', skewSeconds };
  }
  try {
    const eq = crypto.timingSafeEqual(Buffer.from(provided, 'utf8'), Buffer.from(expected, 'utf8'));
    return eq
      ? { valid: true, skewSeconds }
      : { valid: false, reason: 'Webhook HMAC signature mismatch.', skewSeconds };
  } catch {
    return { valid: false, reason: 'Webhook signature comparison failed.', skewSeconds };
  }
}

export function redactSensitivePayload(
  payload: Record<string, unknown>,
  extraRedactedFields: string[] = []
): Record<string, unknown> {
  const defaultSensitive = new Set([
    'password',
    'secret',
    'token',
    'apikey',
    'api_key',
    'authorization',
    'cardnumber',
    'card_number',
    'cvv',
    'ssn',
    'access_token',
    'refresh_token',
  ]);
  for (const f of extraRedactedFields) {
    defaultSensitive.add(String(f).trim().toLowerCase());
  }

  const walk = (val: unknown): unknown => {
    if (Array.isArray(val)) return val.map(walk);
    if (val && typeof val === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (defaultSensitive.has(k.toLowerCase())) {
          out[k] = '[REDACTED]';
        } else {
          out[k] = walk(v);
        }
      }
      return out;
    }
    return val;
  };
  return walk(payload) as Record<string, unknown>;
}

function getNestedValue(obj: Record<string, unknown>, dotPath: string): unknown {
  return dotPath.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, obj);
}

export function executeTypedFieldMappings(
  input: Record<string, unknown>,
  mappings: TypedFieldMapping[],
  routes: ConditionalRouteRule[]
): {
  output: Record<string, unknown>;
  validationErrors: string[];
  matchedRoutes: string[];
} {
  const output: Record<string, unknown> = {};
  const validationErrors: string[] = [];

  for (const m of mappings) {
    let val = getNestedValue(input, m.sourcePath);
    if (val === undefined || val === null || val === '') {
      if (m.defaultValue !== undefined) {
        val = m.defaultValue;
      } else if (m.required) {
        validationErrors.push(`Missing required source field "${m.sourcePath}".`);
        continue;
      } else {
        continue;
      }
    }

    if (m.expectedType === 'number') {
      const n = Number(val);
      if (!Number.isFinite(n)) {
        validationErrors.push(`Field "${m.sourcePath}" expected number, received "${String(val)}".`);
        continue;
      }
      val = m.transform === 'cents_to_decimal' ? Math.round(n) / 100 : m.transform === 'decimal_to_cents' ? Math.round(n * 100) : n;
    } else if (m.expectedType === 'boolean') {
      val = val === true || val === 'true' || val === 1;
    } else if (m.expectedType === 'iso_date') {
      const parsed = Date.parse(String(val));
      if (!Number.isFinite(parsed)) {
        validationErrors.push(`Field "${m.sourcePath}" is not a valid date.`);
        continue;
      }
      val = new Date(parsed).toISOString();
    } else {
      let s = String(val);
      if (m.transform === 'trim') s = s.trim();
      if (m.transform === 'uppercase') s = s.toUpperCase();
      if (m.transform === 'lowercase') s = s.toLowerCase();
      val = s;
    }

    output[m.targetPath] = val;
  }

  const matchedRoutes: string[] = [];
  for (const r of routes) {
    const candidate = output[r.fieldPath] !== undefined ? output[r.fieldPath] : getNestedValue(input, r.fieldPath);
    let matched = false;
    switch (r.operator) {
      case 'exists':
        matched = candidate !== undefined && candidate !== null && candidate !== '';
        break;
      case 'eq':
        matched = String(candidate) === String(r.value);
        break;
      case 'neq':
        matched = String(candidate) !== String(r.value);
        break;
      case 'gt':
        matched = Number(candidate) > Number(r.value);
        break;
      case 'lt':
        matched = Number(candidate) < Number(r.value);
        break;
      case 'contains':
        matched = String(candidate || '').toLowerCase().includes(String(r.value || '').toLowerCase());
        break;
    }
    if (matched) matchedRoutes.push(r.targetChannel);
  }

  return { output, validationErrors, matchedRoutes };
}

export function detectSchemaDrift(
  expectedSchema: Record<string, 'string' | 'number' | 'boolean'>,
  samplePayload: Record<string, unknown>
): {
  hasDrift: boolean;
  missingFields: string[];
  unexpectedFields: string[];
  typeMismatches: Array<{ field: string; expected: string; actual: string }>;
} {
  const missingFields: string[] = [];
  const unexpectedFields: string[] = [];
  const typeMismatches: Array<{ field: string; expected: string; actual: string }> = [];

  for (const [field, expectedType] of Object.entries(expectedSchema)) {
    if (!(field in samplePayload)) {
      missingFields.push(field);
    } else {
      const actualType = typeof samplePayload[field];
      if (actualType !== expectedType) {
        typeMismatches.push({ field, expected: expectedType, actual: actualType });
      }
    }
  }
  for (const field of Object.keys(samplePayload)) {
    if (!(field in expectedSchema)) {
      unexpectedFields.push(field);
    }
  }

  const hasDrift =
    missingFields.length > 0 || unexpectedFields.length > 0 || typeMismatches.length > 0;
  return { hasDrift, missingFields, unexpectedFields, typeMismatches };
}

export function computeExponentialBackoffWithJitterMs(
  attempt: number,
  baseMs = 500,
  maxMs = 30_000
): number {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempt - 1)));
  const jitter = Math.floor(Math.random() * Math.min(500, exp * 0.25));
  return Math.min(maxMs, exp + jitter);
}

export function generateIntegrationId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}
