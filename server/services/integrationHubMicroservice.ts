import type { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  computeExponentialBackoffWithJitterMs,
  computeWebhookHmacSignature,
  detectSchemaDrift,
  executeTypedFieldMappings,
  generateIntegrationId,
  redactSensitivePayload,
  validateSafeEgressUrl,
  verifyWebhookSignatureAndReplay,
  type IntegrationBackfillJob,
  type IntegrationConnector,
  type IntegrationDlqEntry,
  type IntegrationFlow,
  type IntegrationJobRun,
  type IntegrationWebhookEndpoint,
} from './integrationHubIntelligenceEngine';

function listIntKind<T extends { id: string; tenantId: string; kind?: string }>(tenantId: string, kind: string): T[] {
  return persistence
    .listByTenant<T>('integrationHubData', tenantId)
    .filter((r) => r.kind === kind);
}

function getIntRecord<T extends { id: string; tenantId: string }>(tenantId: string, id: string): T | null {
  return persistence.getInTenant<T>('integrationHubData', tenantId, id);
}

function ensureSeededIntegrationHubData(tenantId: string): void {
  if (listIntKind<IntegrationConnector>(tenantId, 'connector').length > 0) return;
  const nowIso = new Date().toISOString();

  const stripeConn: IntegrationConnector = {
    id: `intconn-${tenantId}-stripe`,
    tenantId,
    kind: 'connector',
    name: 'Stripe Payments REST Adapter',
    providerKey: 'stripe',
    adapterKind: 'rest',
    baseUrl: 'https://api.stripe.com/v1',
    egressAllowlist: ['api.stripe.com', '*.stripe.com'],
    credentialVaultRef: 'vault://prod/payments/stripe_restricted_key_v3',
    authMode: 'api_key_vault',
    leastPrivilegeScopes: ['charges:read', 'invoices:read', 'webhooks:verify'],
    sandboxed: true,
    paginationStrategy: 'cursor',
    rateLimitPerMin: 120,
    quotaMonthlyLimit: 250000,
    quotaMonthlyUsed: 42810,
    circuitBreaker: {
      state: 'closed',
      failureCount: 0,
      failureThreshold: 5,
      cooldownSeconds: 60,
    },
    pollingSchedule: {
      enabled: true,
      cronOrInterval: '*/15 * * * *',
      lastPolledAt: nowIso,
    },
    reconciliationStatus: {
      status: 'synced',
      providerRecordCount: 1420,
      localRecordCount: 1420,
      lastReconciledAt: nowIso,
    },
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const shopifyGql: IntegrationConnector = {
    id: `intconn-${tenantId}-gql`,
    tenantId,
    kind: 'connector',
    name: 'Partner ERP GraphQL Sync',
    providerKey: 'partner_erp_graphql',
    adapterKind: 'graphql',
    baseUrl: 'https://erp-partner.example.org/graphql',
    egressAllowlist: ['erp-partner.example.org'],
    credentialVaultRef: 'vault://prod/erp/oauth2_least_priv_token',
    authMode: 'oauth2_pkce',
    leastPrivilegeScopes: ['orders:read', 'inventory:sync'],
    sandboxed: true,
    paginationStrategy: 'cursor',
    rateLimitPerMin: 60,
    quotaMonthlyLimit: 100000,
    quotaMonthlyUsed: 18400,
    circuitBreaker: {
      state: 'closed',
      failureCount: 1,
      failureThreshold: 4,
      cooldownSeconds: 90,
    },
    pollingSchedule: {
      enabled: true,
      cronOrInterval: '0 * * * *',
      lastPolledAt: nowIso,
    },
    reconciliationStatus: {
      status: 'drift_detected',
      providerRecordCount: 512,
      localRecordCount: 509,
      lastReconciledAt: nowIso,
    },
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const sftpFile: IntegrationConnector = {
    id: `intconn-${tenantId}-file`,
    tenantId,
    kind: 'connector',
    name: 'Bank Settlement CSV / File Adapter',
    providerKey: 'bank_file_drop',
    adapterKind: 'file',
    baseUrl: 'https://files.settlement-partner.example.org/exports',
    egressAllowlist: ['files.settlement-partner.example.org'],
    credentialVaultRef: 'vault://prod/finance/mtls_bank_cert_2026',
    authMode: 'mtls_cert',
    leastPrivilegeScopes: ['settlement_files:read'],
    sandboxed: true,
    paginationStrategy: 'none',
    rateLimitPerMin: 20,
    quotaMonthlyLimit: 15000,
    quotaMonthlyUsed: 940,
    circuitBreaker: {
      state: 'closed',
      failureCount: 0,
      failureThreshold: 3,
      cooldownSeconds: 120,
    },
    reconciliationStatus: {
      status: 'synced',
      providerRecordCount: 92,
      localRecordCount: 92,
      lastReconciledAt: nowIso,
    },
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const queueAdapter: IntegrationConnector = {
    id: `intconn-${tenantId}-queue`,
    tenantId,
    kind: 'connector',
    name: 'Event Queue Broker Adapter',
    providerKey: 'cloud_queue',
    adapterKind: 'queue',
    baseUrl: 'https://queues.partner-bus.example.org/v1',
    egressAllowlist: ['queues.partner-bus.example.org'],
    credentialVaultRef: 'vault://prod/queues/scoped_consumer_token',
    authMode: 'service_token',
    leastPrivilegeScopes: ['queue:consume', 'queue:ack'],
    sandboxed: true,
    paginationStrategy: 'offset',
    rateLimitPerMin: 300,
    quotaMonthlyLimit: 1000000,
    quotaMonthlyUsed: 124900,
    circuitBreaker: {
      state: 'closed',
      failureCount: 0,
      failureThreshold: 5,
      cooldownSeconds: 45,
    },
    reconciliationStatus: {
      status: 'synced',
      providerRecordCount: 8420,
      localRecordCount: 8420,
      lastReconciledAt: nowIso,
    },
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  [stripeConn, shopifyGql, sftpFile, queueAdapter].forEach((c) =>
    persistence.upsertInTenant('integrationHubData', c)
  );

  const wh1: IntegrationWebhookEndpoint = {
    id: `intwh-${tenantId}-stripe-in`,
    tenantId,
    kind: 'webhook_endpoint',
    name: 'Stripe Payment & Dispute Inbound Webhook',
    connectorId: stripeConn.id,
    direction: 'inbound',
    signingSecretRef: 'vault://prod/webhooks/stripe_whsec_01',
    signatureHeader: 'x-hub-signature-256',
    replayWindowSeconds: 300,
    redactedFields: ['cardNumber', 'customerEmail', 'bankAccount'],
    subscribedEvents: ['payment_intent.succeeded', 'invoice.payment_failed'],
    active: true,
    receivedCount: 418,
    rejectedCount: 3,
    seenIdempotencyKeys: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('integrationHubData', wh1);

  const flow1: IntegrationFlow = {
    id: `intflow-${tenantId}-pay-ledger`,
    tenantId,
    kind: 'flow',
    name: 'Payment Settled → Billing & Accounting Ledger',
    connectorId: stripeConn.id,
    sourceModule: 'integration-hub',
    targetModule: 'accounting',
    nodes: [
      { id: 'n1', type: 'trigger', label: 'Inbound Webhook: payment_intent.succeeded' },
      { id: 'n2', type: 'transform', label: 'Typed Currency & ISO Timestamp Mapping' },
      { id: 'n3', type: 'condition', label: 'Route High-Value (> 50,000) to Treasury Alert' },
      { id: 'n4', type: 'action', label: 'Dispatch Canonical Event → Accounting' },
    ],
    mappings: [
      { sourcePath: 'payment_id', targetPath: 'externalReference', expectedType: 'string', transform: 'trim', required: true },
      { sourcePath: 'amount_cents', targetPath: 'settledAmount', expectedType: 'number', transform: 'cents_to_decimal', required: true },
      { sourcePath: 'currency', targetPath: 'currencyCode', expectedType: 'string', transform: 'uppercase', defaultValue: 'INR' },
      { sourcePath: 'settled_at', targetPath: 'settledAtIso', expectedType: 'iso_date', required: true },
    ],
    routes: [
      { id: 'r1', fieldPath: 'settledAmount', operator: 'gt', value: 50000, targetChannel: 'treasury_high_value' },
      { id: 'r2', fieldPath: 'currencyCode', operator: 'eq', value: 'INR', targetChannel: 'domestic_gst_ledger' },
    ],
    expectedSchema: {
      payment_id: 'string',
      amount_cents: 'number',
      currency: 'string',
      settled_at: 'string',
    },
    version: 1,
    versionHistory: [
      {
        version: 1,
        mappings: [
          { sourcePath: 'payment_id', targetPath: 'externalReference', expectedType: 'string', transform: 'trim', required: true },
          { sourcePath: 'amount_cents', targetPath: 'settledAmount', expectedType: 'number', transform: 'cents_to_decimal', required: true },
        ],
        routes: [{ id: 'r1', fieldPath: 'settledAmount', operator: 'gt', value: 50000, targetChannel: 'treasury_high_value' }],
        expectedSchema: { payment_id: 'string', amount_cents: 'number', currency: 'string', settled_at: 'string' },
        savedAt: nowIso,
        savedBy: 'system-seed',
      },
    ],
    stage: 'production',
    prodApproval: {
      status: 'approved',
      requestedBy: 'integrations-lead@workspace.local',
      reviewedBy: 'platform-admin@workspace.local',
      reviewedAt: nowIso,
      note: 'Contract tests & egress allowlist verified.',
    },
    lastContractTestPassed: true,
    lastSchemaDriftCount: 0,
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('integrationHubData', flow1);

  const job1: IntegrationJobRun = {
    id: `intjob-${tenantId}-1`,
    tenantId,
    kind: 'job_run',
    connectorId: stripeConn.id,
    flowId: flow1.id,
    jobType: 'poll_sync',
    idempotencyKey: `poll-${tenantId}-initial`,
    status: 'succeeded',
    recordsProcessed: 128,
    pagesFetched: 4,
    attemptCount: 1,
    redactedSamplePayload: { payment_id: 'pi_3Q901', amount_cents: 450000, cardNumber: '[REDACTED]' },
    startedAt: nowIso,
    completedAt: nowIso,
  };
  persistence.upsertInTenant('integrationHubData', job1);

  const dlq1: IntegrationDlqEntry = {
    id: `intdlq-${tenantId}-1`,
    tenantId,
    kind: 'dlq_entry',
    connectorId: shopifyGql.id,
    flowId: flow1.id,
    eventKey: `evt-erp-${tenantId}-904`,
    reason: 'Schema validation error: amount_cents received string "12500" instead of number.',
    payload: {
      payment_id: 'erp_ord_904',
      amount_cents: '12500',
      currency: 'inr',
      settled_at: nowIso,
      apiKey: '[REDACTED]',
    },
    attemptCount: 3,
    status: 'pending_repair',
    createdAt: nowIso,
  };
  persistence.upsertInTenant('integrationHubData', dlq1);
}

export function attachIntegrationHubMicroserviceRoutes(router: Router): void {
  // Overview snapshot
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededIntegrationHubData(tenantId);

    const connectors = listIntKind<IntegrationConnector>(tenantId, 'connector');
    const webhooks = listIntKind<IntegrationWebhookEndpoint>(tenantId, 'webhook_endpoint');
    const flows = listIntKind<IntegrationFlow>(tenantId, 'flow');
    const jobs = listIntKind<IntegrationJobRun>(tenantId, 'job_run').sort((a, b) =>
      b.startedAt.localeCompare(a.startedAt)
    );
    const dlqEntries = listIntKind<IntegrationDlqEntry>(tenantId, 'dlq_entry').sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const backfills = listIntKind<IntegrationBackfillJob>(tenantId, 'backfill_job').sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );

    const totalQuotaUsed = connectors.reduce((s, c) => s + (c.quotaMonthlyUsed || 0), 0);
    const totalQuotaLimit = connectors.reduce((s, c) => s + (c.quotaMonthlyLimit || 0), 0);

    return res.json({
      ok: true,
      tenantId,
      connectors,
      webhooks,
      flows,
      jobs: jobs.slice(0, 50),
      dlqEntries,
      backfills,
      summary: {
        totalConnectors: connectors.length,
        activeConnectors: connectors.filter((c) => c.status === 'active').length,
        openCircuitBreakers: connectors.filter((c) => c.circuitBreaker.state === 'open').length,
        activeWebhooks: webhooks.filter((w) => w.active).length,
        productionFlows: flows.filter((f) => f.stage === 'production').length,
        pendingProdApprovals: flows.filter((f) => f.stage === 'pending_prod_approval').length,
        pendingDlqCount: dlqEntries.filter((d) => d.status === 'pending_repair').length,
        quotaUtilizationPercent:
          totalQuotaLimit > 0 ? Math.round((totalQuotaUsed / totalQuotaLimit) * 1000) / 10 : 0,
      },
    });
  });

  // ==========================================================================
  // SUBMODULE 1: `integrations.connectors` — Registry, Vault Refs, Egress Allowlists, Quota, Polling & Reconciliation
  // ==========================================================================
  router.post(
    '/connectors',
    requireModuleEntitlement('integration-hub', 'integrations.connectors'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const baseUrl = String(body.baseUrl || '').trim();
      const credentialVaultRef = String(body.credentialVaultRef || '').trim();
      if (!name || !baseUrl || !credentialVaultRef) {
        return res.status(400).json({ error: 'name, baseUrl, and credentialVaultRef are required.' });
      }
      if (!credentialVaultRef.startsWith('vault://')) {
        return res.status(422).json({
          code: 'VAULT_REFERENCE_REQUIRED',
          error: 'Credentials must be stored as secrets vault references (vault://...), never raw secrets.',
        });
      }

      const egressAllowlist: string[] = Array.isArray(body.egressAllowlist)
        ? body.egressAllowlist.map((h: unknown) => String(h).trim()).filter(Boolean)
        : [];
      const egressCheck = validateSafeEgressUrl(baseUrl, egressAllowlist);
      if (!egressCheck.ok) {
        return res.status(422).json({
          code: 'EGRESS_POLICY_BLOCKED',
          error: egressCheck.error,
        });
      }

      const nowIso = new Date().toISOString();
      const connector: IntegrationConnector = {
        id: generateIntegrationId('intconn'),
        tenantId,
        kind: 'connector',
        name,
        providerKey: String(body.providerKey || name.toLowerCase().replace(/[^a-z0-9]+/g, '_')),
        adapterKind: ['rest', 'graphql', 'file', 'queue'].includes(body.adapterKind)
          ? body.adapterKind
          : 'rest',
        baseUrl,
        egressAllowlist: egressAllowlist.length > 0 ? egressAllowlist : [egressCheck.hostname!],
        credentialVaultRef,
        authMode: ['oauth2_pkce', 'api_key_vault', 'mtls_cert', 'service_token'].includes(body.authMode)
          ? body.authMode
          : 'api_key_vault',
        leastPrivilegeScopes:
          Array.isArray(body.leastPrivilegeScopes) && body.leastPrivilegeScopes.length > 0
            ? body.leastPrivilegeScopes.map(String)
            : ['records:read'],
        sandboxed: body.sandboxed !== false,
        paginationStrategy: ['cursor', 'offset', 'link_header', 'none'].includes(body.paginationStrategy)
          ? body.paginationStrategy
          : 'cursor',
        rateLimitPerMin: Math.max(1, Number(body.rateLimitPerMin || 60)),
        quotaMonthlyLimit: Math.max(100, Number(body.quotaMonthlyLimit || 50000)),
        quotaMonthlyUsed: 0,
        circuitBreaker: {
          state: 'closed',
          failureCount: 0,
          failureThreshold: Math.max(2, Number(body.failureThreshold || 5)),
          cooldownSeconds: Math.max(15, Number(body.cooldownSeconds || 60)),
        },
        pollingSchedule: body.pollingCron
          ? { enabled: true, cronOrInterval: String(body.pollingCron), lastPolledAt: nowIso }
          : undefined,
        reconciliationStatus: {
          status: 'pending',
          providerRecordCount: 0,
          localRecordCount: 0,
          lastReconciledAt: nowIso,
        },
        status: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', connector);
      return res.status(201).json({ ok: true, connector });
    }
  );

  // Run polling sync / provider-state reconciliation / circuit breaker control
  router.post(
    '/connectors/:connectorId/sync',
    requireModuleEntitlement('integration-hub', 'integrations.connectors'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const conn = getIntRecord<IntegrationConnector>(tenantId, String(req.params.connectorId || ''));
      if (!conn || conn.kind !== 'connector') return res.status(404).json({ error: 'Connector not found.' });

      if (conn.circuitBreaker.state === 'open') {
        return res.status(503).json({
          code: 'CIRCUIT_BREAKER_OPEN',
          error: `Circuit breaker is OPEN for "${conn.name}". Reset or wait for cooldown before syncing.`,
        });
      }
      if (conn.quotaMonthlyUsed >= conn.quotaMonthlyLimit) {
        return res.status(429).json({
          code: 'API_QUOTA_EXCEEDED',
          error: `Monthly API quota budget (${conn.quotaMonthlyLimit}) reached for "${conn.name}".`,
        });
      }

      const simulateFailure = Boolean(req.body?.simulateFailure);
      const nowIso = new Date().toISOString();
      if (simulateFailure) {
        const nextFailures = conn.circuitBreaker.failureCount + 1;
        const tripped = nextFailures >= conn.circuitBreaker.failureThreshold;
        const backoffMs = computeExponentialBackoffWithJitterMs(nextFailures);
        const updatedConn: IntegrationConnector = {
          ...conn,
          status: tripped ? 'degraded' : conn.status,
          circuitBreaker: {
            ...conn.circuitBreaker,
            failureCount: nextFailures,
            state: tripped ? 'open' : conn.circuitBreaker.state,
            openedAt: tripped ? nowIso : conn.circuitBreaker.openedAt,
          },
          updatedAt: nowIso,
        };
        persistence.upsertInTenant('integrationHubData', updatedConn);

        const dlqEntry: IntegrationDlqEntry = {
          id: generateIntegrationId('intdlq'),
          tenantId,
          kind: 'dlq_entry',
          connectorId: conn.id,
          eventKey: `sync-fail-${Date.now()}`,
          reason: `Upstream sync failure #${nextFailures} (backoff ${backoffMs}ms${tripped ? ', circuit breaker OPENED' : ''}).`,
          payload: { connector: conn.name, adapterKind: conn.adapterKind, attempt: nextFailures },
          attemptCount: nextFailures,
          status: 'pending_repair',
          createdAt: nowIso,
        };
        persistence.upsertInTenant('integrationHubData', dlqEntry);
        return res.status(502).json({
          ok: false,
          code: tripped ? 'CIRCUIT_BREAKER_OPENED' : 'UPSTREAM_TRANSIENT_FAILURE',
          nextBackoffMs: backoffMs,
          connector: updatedConn,
          dlqEntry,
        });
      }

      const pagesFetched = Math.max(1, Number(req.body?.pages || 3));
      const recordsProcessed = pagesFetched * 25;
      const updatedConn: IntegrationConnector = {
        ...conn,
        quotaMonthlyUsed: conn.quotaMonthlyUsed + pagesFetched,
        circuitBreaker: { ...conn.circuitBreaker, state: 'closed', failureCount: 0, openedAt: undefined },
        pollingSchedule: conn.pollingSchedule
          ? { ...conn.pollingSchedule, lastPolledAt: nowIso }
          : { enabled: true, cronOrInterval: '*/15 * * * *', lastPolledAt: nowIso },
        reconciliationStatus: {
          status: 'synced',
          providerRecordCount: conn.reconciliationStatus.providerRecordCount + recordsProcessed,
          localRecordCount: conn.reconciliationStatus.providerRecordCount + recordsProcessed,
          lastReconciledAt: nowIso,
        },
        status: 'active',
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', updatedConn);

      const job: IntegrationJobRun = {
        id: generateIntegrationId('intjob'),
        tenantId,
        kind: 'job_run',
        connectorId: conn.id,
        jobType: conn.adapterKind === 'file' ? 'file_import' : conn.adapterKind === 'queue' ? 'queue_consume' : 'poll_sync',
        idempotencyKey: String(req.body?.idempotencyKey || `sync-${conn.id}-${Date.now()}`),
        status: 'succeeded',
        recordsProcessed,
        pagesFetched,
        attemptCount: 1,
        startedAt: nowIso,
        completedAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', job);
      return res.status(200).json({ ok: true, connector: updatedConn, job });
    }
  );

  router.post(
    '/connectors/:connectorId/circuit-breaker',
    requireModuleEntitlement('integration-hub', 'integrations.connectors'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const conn = getIntRecord<IntegrationConnector>(tenantId, String(req.params.connectorId || ''));
      if (!conn || conn.kind !== 'connector') return res.status(404).json({ error: 'Connector not found.' });
      const action = String(req.body?.action || 'reset');
      const nowIso = new Date().toISOString();
      const updated: IntegrationConnector = {
        ...conn,
        status: action === 'trip' ? 'degraded' : 'active',
        circuitBreaker: {
          ...conn.circuitBreaker,
          state: action === 'trip' ? 'open' : action === 'half_open' ? 'half_open' : 'closed',
          failureCount: action === 'trip' ? conn.circuitBreaker.failureThreshold : 0,
          openedAt: action === 'trip' ? nowIso : undefined,
        },
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', updated);
      return res.json({ ok: true, connector: updated });
    }
  );

  // ==========================================================================
  // SUBMODULE 2: `integrations.webhooks` — Signed Webhooks, Replay Protection, Idempotency & Payload Redaction
  // ==========================================================================
  router.post(
    '/webhooks',
    requireModuleEntitlement('integration-hub', 'integrations.webhooks'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const connectorId = String(body.connectorId || '').trim();
      if (!name || !connectorId) return res.status(400).json({ error: 'name and connectorId are required.' });
      const direction = body.direction === 'outbound' ? 'outbound' : 'inbound';
      if (direction === 'outbound') {
        const targetUrl = String(body.targetUrl || '').trim();
        const check = validateSafeEgressUrl(targetUrl);
        if (!check.ok) {
          return res.status(422).json({ code: 'EGRESS_POLICY_BLOCKED', error: check.error });
        }
      }
      const nowIso = new Date().toISOString();
      const wh: IntegrationWebhookEndpoint = {
        id: generateIntegrationId('intwh'),
        tenantId,
        kind: 'webhook_endpoint',
        name,
        connectorId,
        direction,
        targetUrl: direction === 'outbound' ? String(body.targetUrl) : undefined,
        signingSecretRef: String(body.signingSecretRef || `vault://prod/webhooks/${Date.now()}`),
        signatureHeader: String(body.signatureHeader || 'x-hub-signature-256'),
        replayWindowSeconds: Math.max(30, Number(body.replayWindowSeconds || 300)),
        redactedFields: Array.isArray(body.redactedFields) ? body.redactedFields.map(String) : ['cardNumber', 'apiKey', 'token'],
        subscribedEvents: Array.isArray(body.subscribedEvents) ? body.subscribedEvents.map(String) : ['record.updated'],
        active: true,
        receivedCount: 0,
        rejectedCount: 0,
        seenIdempotencyKeys: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', wh);
      return res.status(201).json({ ok: true, webhook: wh });
    }
  );

  // Helper to sign a test webhook payload using the endpoint's server-side vault secret reference
  router.post(
    '/webhooks/:webhookId/sign-test',
    requireModuleEntitlement('integration-hub', 'integrations.webhooks'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const wh = getIntRecord<IntegrationWebhookEndpoint>(tenantId, String(req.params.webhookId || ''));
      if (!wh || wh.kind !== 'webhook_endpoint') return res.status(404).json({ error: 'Webhook not found.' });
      const timestampSec = Number(req.body?.timestampSec || Math.floor(Date.now() / 1000));
      const payload = req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {};
      const signature = computeWebhookHmacSignature(wh.signingSecretRef, timestampSec, JSON.stringify(payload));
      return res.json({ ok: true, timestampSec, signature });
    }
  );

  // Inbound webhook processor: validates HMAC signature, timestamp replay window, idempotency, and redacts sensitive fields
  router.post(
    '/webhooks/:webhookId/receive',
    requireModuleEntitlement('integration-hub', 'integrations.webhooks'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const wh = getIntRecord<IntegrationWebhookEndpoint>(tenantId, String(req.params.webhookId || ''));
      if (!wh || wh.kind !== 'webhook_endpoint') return res.status(404).json({ error: 'Webhook not found.' });

      const body = req.body || {};
      const payload =
        body.payload && typeof body.payload === 'object'
          ? (body.payload as Record<string, unknown>)
          : (body as Record<string, unknown>);
      const timestampSec = Number(body.timestampSec ?? req.headers['x-webhook-timestamp']);
      const signature = String(body.signature || req.headers['x-webhook-signature'] || '');
      const idempotencyKey = String(body.idempotencyKey || req.headers['idempotency-key'] || '').trim();

      const verify = verifyWebhookSignatureAndReplay({
        secretRef: wh.signingSecretRef,
        timestampSec,
        signature,
        payloadString: JSON.stringify(payload),
        replayWindowSeconds: wh.replayWindowSeconds,
      });

      if (!verify.valid) {
        persistence.upsertInTenant('integrationHubData', {
          ...wh,
          rejectedCount: wh.rejectedCount + 1,
          updatedAt: new Date().toISOString(),
        });
        const isReplay = verify.reason?.includes('Replay window');
        return res.status(isReplay ? 409 : 401).json({
          code: isReplay ? 'WEBHOOK_REPLAY_REJECTED' : 'INVALID_WEBHOOK_SIGNATURE',
          error: verify.reason,
        });
      }

      if (idempotencyKey && wh.seenIdempotencyKeys.includes(idempotencyKey)) {
        return res.status(200).json({
          ok: true,
          deduplicated: true,
          code: 'IDEMPOTENT_DUPLICATE_IGNORED',
          idempotencyKey,
        });
      }

      const redactedPayload = redactSensitivePayload(payload, wh.redactedFields);
      const nowIso = new Date().toISOString();
      const updatedWh: IntegrationWebhookEndpoint = {
        ...wh,
        receivedCount: wh.receivedCount + 1,
        seenIdempotencyKeys: idempotencyKey
          ? [...wh.seenIdempotencyKeys.slice(-99), idempotencyKey]
          : wh.seenIdempotencyKeys,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', updatedWh);

      const job: IntegrationJobRun = {
        id: generateIntegrationId('intjob'),
        tenantId,
        kind: 'job_run',
        connectorId: wh.connectorId,
        jobType: 'webhook_delivery',
        idempotencyKey: idempotencyKey || `wh-${Date.now()}`,
        status: 'succeeded',
        recordsProcessed: 1,
        pagesFetched: 1,
        attemptCount: 1,
        redactedSamplePayload: redactedPayload,
        startedAt: nowIso,
        completedAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', job);

      return res.status(201).json({ ok: true, deduplicated: false, redactedPayload, job });
    }
  );

  // ==========================================================================
  // SUBMODULE 3: `integrations.flows` — Visual Flow Builder, Typed Mapping, Dry-Run, Drift, Contract Test, Staged Approval & Rollback
  // ==========================================================================
  router.post(
    '/flows',
    requireModuleEntitlement('integration-hub', 'integrations.flows'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const connectorId = String(body.connectorId || '').trim();
      if (!name || !connectorId) return res.status(400).json({ error: 'name and connectorId are required.' });
      const nowIso = new Date().toISOString();
      const mappings = Array.isArray(body.mappings) ? body.mappings : [];
      const routes = Array.isArray(body.routes) ? body.routes : [];
      const expectedSchema = body.expectedSchema && typeof body.expectedSchema === 'object' ? body.expectedSchema : {};
      const flow: IntegrationFlow = {
        id: generateIntegrationId('intflow'),
        tenantId,
        kind: 'flow',
        name,
        connectorId,
        sourceModule: String(body.sourceModule || 'integration-hub'),
        targetModule: String(body.targetModule || 'crm'),
        nodes: Array.isArray(body.nodes) && body.nodes.length > 0
          ? body.nodes
          : [
              { id: 'n1', type: 'trigger', label: 'Connector Trigger' },
              { id: 'n2', type: 'transform', label: 'Typed Field Mapping' },
              { id: 'n3', type: 'condition', label: 'Conditional Router' },
              { id: 'n4', type: 'action', label: 'Target Module Handoff' },
            ],
        mappings,
        routes,
        expectedSchema,
        version: 1,
        versionHistory: [
          {
            version: 1,
            mappings,
            routes,
            expectedSchema,
            savedAt: nowIso,
            savedBy: req.auth?.email || req.auth?.uid || 'operator',
          },
        ],
        stage: 'draft',
        prodApproval: { status: 'not_requested' },
        lastSchemaDriftCount: 0,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', flow);
      return res.status(201).json({ ok: true, flow });
    }
  );

  // Dry-run execution + Contract test + Schema drift detection
  router.post(
    '/flows/:flowId/dry-run',
    requireModuleEntitlement('integration-hub', 'integrations.flows'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const flow = getIntRecord<IntegrationFlow>(tenantId, String(req.params.flowId || ''));
      if (!flow || flow.kind !== 'flow') return res.status(404).json({ error: 'Integration flow not found.' });

      const samplePayload =
        req.body?.samplePayload && typeof req.body.samplePayload === 'object'
          ? (req.body.samplePayload as Record<string, unknown>)
          : {};
      const drift = detectSchemaDrift(flow.expectedSchema, samplePayload);
      const execution = executeTypedFieldMappings(samplePayload, flow.mappings, flow.routes);
      const contractPassed = execution.validationErrors.length === 0 && !drift.hasDrift;
      const driftCount =
        drift.missingFields.length + drift.unexpectedFields.length + drift.typeMismatches.length;

      const updated: IntegrationFlow = {
        ...flow,
        lastContractTestPassed: contractPassed,
        lastSchemaDriftCount: driftCount,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('integrationHubData', updated);

      return res.json({
        ok: true,
        contractPassed,
        drift,
        transformedOutput: execution.output,
        validationErrors: execution.validationErrors,
        matchedRoutes: execution.matchedRoutes,
        redactedInput: redactSensitivePayload(samplePayload),
      });
    }
  );

  // Staged deployment + Production Activation Approval + Version Save / Rollback
  router.post(
    '/flows/:flowId/promote',
    requireModuleEntitlement('integration-hub', 'integrations.flows'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const flow = getIntRecord<IntegrationFlow>(tenantId, String(req.params.flowId || ''));
      if (!flow || flow.kind !== 'flow') return res.status(404).json({ error: 'Integration flow not found.' });

      const targetStage = String(req.body?.targetStage || '').trim();
      const actor = req.auth?.email || req.auth?.uid || 'integrations-operator';
      const nowIso = new Date().toISOString();

      if (targetStage === 'staging') {
        const nextVersion = flow.version + 1;
        const nextMappings = Array.isArray(req.body?.mappings) ? req.body.mappings : flow.mappings;
        const updated: IntegrationFlow = {
          ...flow,
          mappings: nextMappings,
          version: nextVersion,
          versionHistory: [
            ...flow.versionHistory,
            {
              version: nextVersion,
              mappings: nextMappings,
              routes: flow.routes,
              expectedSchema: flow.expectedSchema,
              savedAt: nowIso,
              savedBy: actor,
            },
          ],
          stage: 'staging',
          updatedAt: nowIso,
        };
        persistence.upsertInTenant('integrationHubData', updated);
        return res.json({ ok: true, flow: updated });
      }

      if (targetStage === 'request_prod_approval' || targetStage === 'pending_prod_approval') {
        const updated: IntegrationFlow = {
          ...flow,
          stage: 'pending_prod_approval',
          prodApproval: { status: 'pending', requestedBy: actor },
          updatedAt: nowIso,
        };
        persistence.upsertInTenant('integrationHubData', updated);
        return res.json({ ok: true, flow: updated });
      }

      if (targetStage === 'production') {
        if (flow.stage !== 'pending_prod_approval' || req.body?.approved !== true) {
          return res.status(409).json({
            code: 'PROD_ACTIVATION_APPROVAL_REQUIRED',
            error: 'Production activation requires pending approval state and explicit approved: true review.',
          });
        }
        const updated: IntegrationFlow = {
          ...flow,
          stage: 'production',
          prodApproval: {
            status: 'approved',
            requestedBy: flow.prodApproval?.requestedBy || actor,
            reviewedBy: actor,
            reviewedAt: nowIso,
            note: String(req.body?.note || 'Production activation approved.'),
          },
          updatedAt: nowIso,
        };
        persistence.upsertInTenant('integrationHubData', updated);

        await crossModuleEventBus.publish({
          tenantId,
          sourceModule: 'integration-hub',
          targetModule: 'notifications',
          eventType: 'integration.flow.activated',
          summary: `Integration flow "${flow.name}" v${flow.version} activated in production.`,
          payload: { flowId: flow.id, version: flow.version, approvedBy: actor },
          idempotencyKey: `flow-prod-${flow.id}-v${flow.version}`,
          actorUid: actor,
        });
        return res.json({ ok: true, flow: updated });
      }

      return res.status(400).json({ error: 'Unsupported targetStage.' });
    }
  );

  router.post(
    '/flows/:flowId/rollback',
    requireModuleEntitlement('integration-hub', 'integrations.flows'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const flow = getIntRecord<IntegrationFlow>(tenantId, String(req.params.flowId || ''));
      if (!flow || flow.kind !== 'flow') return res.status(404).json({ error: 'Integration flow not found.' });
      const targetVersion = Number(req.body?.version || 1);
      const snap = flow.versionHistory.find((v) => v.version === targetVersion);
      if (!snap) return res.status(404).json({ error: `Version ${targetVersion} snapshot not found.` });

      const updated: IntegrationFlow = {
        ...flow,
        mappings: snap.mappings,
        routes: snap.routes,
        expectedSchema: snap.expectedSchema,
        version: snap.version,
        stage: 'staging',
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('integrationHubData', updated);
      return res.json({ ok: true, flow: updated });
    }
  );

  // ==========================================================================
  // SUBMODULE 4: `integrations.dlq_workspace` — Backfills, Dead-Letter Repair & Event Replay with Deduplication
  // ==========================================================================
  router.post(
    '/dlq/backfills',
    requireModuleEntitlement('integration-hub', 'integrations.dlq_workspace'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const body = req.body || {};
      const connectorId = String(body.connectorId || '').trim();
      if (!connectorId) return res.status(400).json({ error: 'connectorId is required.' });
      const pageSize = Math.max(10, Math.min(500, Number(body.pageSize || 100)));
      const totalEstimatedPages = Math.max(1, Number(body.estimatedPages || 5));
      const nowIso = new Date().toISOString();
      const backfill: IntegrationBackfillJob = {
        id: generateIntegrationId('intbf'),
        tenantId,
        kind: 'backfill_job',
        connectorId,
        flowId: typeof body.flowId === 'string' ? body.flowId : undefined,
        fromDate: String(body.fromDate || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)),
        toDate: String(body.toDate || nowIso.slice(0, 10)),
        pageSize,
        pagesCompleted: totalEstimatedPages,
        totalEstimatedPages,
        recordsSynced: pageSize * totalEstimatedPages,
        status: 'completed',
        createdAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', backfill);

      const job: IntegrationJobRun = {
        id: generateIntegrationId('intjob'),
        tenantId,
        kind: 'job_run',
        connectorId,
        flowId: backfill.flowId,
        jobType: 'backfill',
        idempotencyKey: `backfill-${backfill.id}`,
        status: 'succeeded',
        recordsProcessed: backfill.recordsSynced,
        pagesFetched: totalEstimatedPages,
        attemptCount: 1,
        startedAt: nowIso,
        completedAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', job);
      return res.status(201).json({ ok: true, backfill, job });
    }
  );

  router.post(
    '/dlq/:dlqId/replay',
    requireModuleEntitlement('integration-hub', 'integrations.dlq_workspace'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIntegrationHubData(tenantId);
      const entry = getIntRecord<IntegrationDlqEntry>(tenantId, String(req.params.dlqId || ''));
      if (!entry || entry.kind !== 'dlq_entry') return res.status(404).json({ error: 'DLQ entry not found.' });

      if (entry.status === 'replayed') {
        return res.status(409).json({
          code: 'DLQ_ALREADY_REPLAYED',
          error: `DLQ event "${entry.eventKey}" was already replayed (deduplication active).`,
        });
      }

      const repairedPayload =
        req.body?.repairedPayload && typeof req.body.repairedPayload === 'object'
          ? (req.body.repairedPayload as Record<string, unknown>)
          : entry.payload;
      const nowIso = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'dlq-operator';

      const updated: IntegrationDlqEntry = {
        ...entry,
        repairedPayload: redactSensitivePayload(repairedPayload),
        attemptCount: entry.attemptCount + 1,
        status: 'replayed',
        replayedAt: nowIso,
        repairedBy: actor,
      };
      persistence.upsertInTenant('integrationHubData', updated);

      const job: IntegrationJobRun = {
        id: generateIntegrationId('intjob'),
        tenantId,
        kind: 'job_run',
        connectorId: entry.connectorId,
        flowId: entry.flowId,
        jobType: 'webhook_delivery',
        idempotencyKey: `dlq-replay-${entry.eventKey}`,
        status: 'succeeded',
        recordsProcessed: 1,
        pagesFetched: 1,
        attemptCount: updated.attemptCount,
        redactedSamplePayload: updated.repairedPayload,
        startedAt: nowIso,
        completedAt: nowIso,
      };
      persistence.upsertInTenant('integrationHubData', job);
      return res.json({ ok: true, dlqEntry: updated, job });
    }
  );
}
