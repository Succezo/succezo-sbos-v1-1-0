import {
  pgTable,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// ============================================================================
// 1. Identity, Multi-Tenancy & Governance Control Plane
// ============================================================================

export const tenants = pgTable('tenants', {
  id: text('id').primaryKey(),
  businessName: text('business_name').notNull(),
  tradeName: text('trade_name'),
  industryPack: text('industry_pack').notNull().default('solo_consultant'),
  operatingMode: text('operating_mode').notNull().default('solo_founder'),
  defaultLocale: text('default_locale').notNull().default('en'),
  defaultCurrency: text('default_currency').notNull().default('INR'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  financialYearStartMonth: integer('financial_year_start_month').notNull().default(4),
  gstin: text('gstin'),
  pan: text('pan'),
  udyamNumber: text('udyam_number'),
  upiVpa: text('upi_vpa'),
  stateCode: text('state_code').default('29'),
  aiPrivacyPolicy: text('ai_privacy_policy').notNull().default('hybrid_anonymized'),
  enabledModules: jsonb('enabled_modules').$type<string[]>().notNull().default([]),
  brandingConfig: jsonb('branding_config').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const branches = pgTable(
  'branches',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    code: text('code').notNull(),
    stateCode: text('state_code').notNull().default('29'),
    address: text('address'),
    isWarehouse: boolean('is_warehouse').notNull().default(false),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('branches_tenant_code_idx').on(t.tenantId, t.code)]
);

export const tenantMemberships = pgTable(
  'tenant_memberships',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    userId: text('user_id').notNull(),
    email: text('email').notNull(),
    displayName: text('display_name'),
    role: text('role').notNull().default('client'),
    branchScope: jsonb('branch_scope').$type<string[]>().notNull().default([]),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('membership_tenant_user_idx').on(t.tenantId, t.userId)]
);

export const encryptedCredentials = pgTable(
  'encrypted_credentials',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    provider: text('provider').notNull(),
    ciphertext: text('ciphertext').notNull(),
    scopes: jsonb('scopes').$type<string[]>().notNull().default([]),
    status: text('status').notNull().default('connected'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('cred_tenant_provider_idx').on(t.tenantId, t.provider)]
);

export const oauthSessions = pgTable('oauth_sessions', {
  nonce: text('nonce').primaryKey(),
  provider: text('provider').notNull(),
  uid: text('uid').notNull(),
  tenantId: text('tenant_id').notNull(),
  origin: text('origin').notNull(),
  redirectUri: text('redirect_uri').notNull(),
  codeVerifier: text('code_verifier').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    operation: text('operation').notNull(),
    requestHash: text('request_hash').notNull(),
    responseStatus: integer('response_status').notNull(),
    responseBody: jsonb('response_body').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('idem_tenant_op_key_idx').on(t.tenantId, t.operation, t.id)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    actorUid: text('actor_uid').notNull(),
    actorRole: text('actor_role').notNull(),
    actorType: text('actor_type').notNull().default('human'), // human | ai | workflow | system
    capabilityId: text('capability_id').notNull(),
    riskTier: text('risk_tier').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id'),
    outcome: text('outcome').notNull(), // allowed | denied | pending_approval | failed
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('audit_tenant_created_idx').on(t.tenantId, t.createdAt)]
);

// ============================================================================
// 2. Canonical CRM, Catalogue, Orders & Inventory Ledger
// ============================================================================

export const customers = pgTable(
  'customers',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').default(''),
    company: text('company').default(''),
    gstin: text('gstin'),
    tier: text('tier').notNull().default('Prospect'),
    stage: text('stage').notNull().default('lead'),
    lifetimeValue: numeric('lifetime_value', { precision: 14, scale: 2 }).notNull().default('0'),
    assignedStaff: text('assigned_staff').default('Founder'),
    notes: text('notes').default(''),
    consentMarketing: boolean('consent_marketing').notNull().default(false),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    customFields: jsonb('custom_fields').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('customers_tenant_email_idx').on(t.tenantId, t.email),
    index('customers_tenant_phone_idx').on(t.tenantId, t.phone),
    index('customers_tenant_company_idx').on(t.tenantId, t.company),
    index('customers_tenant_stage_idx').on(t.tenantId, t.stage),
    index('customers_tenant_tier_idx').on(t.tenantId, t.tier),
    index('customers_tenant_gstin_idx').on(t.tenantId, t.gstin),
    index('customers_tenant_assigned_staff_idx').on(t.tenantId, t.assignedStaff),
  ]
);

export const crmTimelineEvents = pgTable(
  'crm_timeline_events',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    customerId: text('customer_id').notNull(),
    eventType: text('event_type').notNull(),
    title: text('title').notNull(),
    detail: text('detail').notNull(),
    actor: text('actor').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('timeline_tenant_customer_idx').on(t.tenantId, t.customerId)]
);

export const catalogItems = pgTable(
  'catalog_items',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    sku: text('sku').notNull(),
    title: text('title').notNull(),
    itemKind: text('item_kind').notNull().default('physical'), // physical | digital | subscription | service
    hsnSacCode: text('hsn_sac_code').default('998314'),
    gstRatePercent: numeric('gst_rate_percent', { precision: 5, scale: 2 }).notNull().default('18'),
    unitPriceINR: numeric('unit_price_inr', { precision: 14, scale: 2 }).notNull(),
    stockOnHand: integer('stock_on_hand').notNull().default(0),
    active: boolean('active').notNull().default(true),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('catalog_tenant_sku_idx').on(t.tenantId, t.sku)]
);

export const orders = pgTable(
  'orders',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    orderNumber: text('order_number').notNull(),
    customerId: text('customer_id'),
    clientName: text('client_name').notNull(),
    clientEmail: text('client_email').notNull(),
    subtotalINR: numeric('subtotal_inr', { precision: 14, scale: 2 }).notNull(),
    taxINR: numeric('tax_inr', { precision: 14, scale: 2 }).notNull().default('0'),
    totalINR: numeric('total_inr', { precision: 14, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('pending'),
    paymentMethod: text('payment_method').notNull().default('upi_qr'),
    paymentGatewayRef: text('payment_gateway_ref'),
    itemsSnapshot: jsonb('items_snapshot').$type<Array<Record<string, unknown>>>().notNull(),
    shippingAddress: text('shipping_address').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('orders_tenant_number_idx').on(t.tenantId, t.orderNumber),
    index('orders_tenant_email_idx').on(t.tenantId, t.clientEmail),
    index('orders_tenant_customer_idx').on(t.tenantId, t.customerId),
  ]
);

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    branchId: text('branch_id').notNull().default('hq'),
    itemId: text('item_id').notNull(),
    sku: text('sku').notNull(),
    deltaQuantity: integer('delta_quantity').notNull(), // +in / -out
    movementType: text('movement_type').notNull(), // purchase_grn | sale_reservation | adjustment | transfer | return
    sourceRefId: text('source_ref_id').notNull(),
    actorUid: text('actor_uid').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('stock_tenant_item_idx').on(t.tenantId, t.itemId)]
);

// ============================================================================
// 3. Double-Entry Ledger, Operations & Transactional Outbox
// ============================================================================

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    entryNumber: text('entry_number').notNull(),
    entryDate: text('entry_date').notNull(),
    memo: text('memo').notNull(),
    status: text('status').notNull().default('posted'), // posted | reversed
    reversedByEntryId: text('reversed_by_entry_id'),
    sourceType: text('source_type').notNull(),
    sourceId: text('source_id'),
    totalDebitINR: numeric('total_debit_inr', { precision: 14, scale: 2 }).notNull(),
    totalCreditINR: numeric('total_credit_inr', { precision: 14, scale: 2 }).notNull(),
    lines: jsonb('lines').$type<Array<Record<string, unknown>>>().notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('journal_tenant_number_idx').on(t.tenantId, t.entryNumber)]
);

export const appointments = pgTable(
  'appointments',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    branchId: text('branch_id').notNull().default('hq'),
    resourceId: text('resource_id').notNull().default('founder'),
    serviceTitle: text('service_title').notNull(),
    clientName: text('client_name').notNull(),
    clientEmail: text('client_email').notNull(),
    slotIso: text('slot_iso').notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(45),
    status: text('status').notNull().default('confirmed'), // confirmed | completed | cancelled
    meetingLink: text('meeting_link'),
    externalCalendarEventId: text('external_calendar_event_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('appt_tenant_resource_slot_idx').on(t.tenantId, t.resourceId, t.slotIso),
    index('appt_tenant_email_idx').on(t.tenantId, t.clientEmail),
  ]
);

export const projectTasks = pgTable(
  'project_tasks',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    title: text('title').notNull(),
    projectName: text('project_name').default('General Operations'),
    assignee: text('assignee').default('Founder'),
    status: text('status').notNull().default('todo'),
    priority: text('priority').notNull().default('medium'),
    dueDate: text('due_date'),
    billableHours: numeric('billable_hours', { precision: 8, scale: 2 }).notNull().default('0'),
    hourlyRateINR: numeric('hourly_rate_inr', { precision: 10, scale: 2 }).notNull().default('0'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('tasks_tenant_status_idx').on(t.tenantId, t.status)]
);

export const supportTickets = pgTable(
  'support_tickets',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    ticketNumber: text('ticket_number').notNull(),
    customerName: text('customer_name').notNull(),
    customerEmail: text('customer_email').notNull(),
    subject: text('subject').notNull(),
    description: text('description').default(''),
    priority: text('priority').notNull().default('medium'),
    status: text('status').notNull().default('open'),
    slaDueAt: text('sla_due_at'),
    assignedAgent: text('assigned_agent').default('Founder Desk'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('tickets_tenant_num_idx').on(t.tenantId, t.ticketNumber),
    index('tickets_tenant_email_idx').on(t.tenantId, t.customerEmail),
  ]
);

export const workflowRuns = pgTable(
  'workflow_runs',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    workflowId: text('workflow_id').notNull(),
    triggerEvent: text('trigger_event').notNull(),
    status: text('status').notNull().default('queued'), // queued | completed | failed | dead_letter
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    result: jsonb('result').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('wfrun_tenant_idx').on(t.tenantId, t.createdAt)]
);

export const domainOutboxEvents = pgTable(
  'domain_outbox_events',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    eventType: text('event_type').notNull(),
    aggregateType: text('aggregate_type').notNull(),
    aggregateId: text('aggregate_id').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    publishedToProjector: boolean('published_to_projector').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('outbox_pending_idx').on(t.publishedToProjector, t.createdAt)]
);

export const aiUsageLedger = pgTable(
  'ai_usage_ledger',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    provider: text('provider').notNull(), // gemini | ollama | deterministic_fallback
    modelId: text('model_id').notNull(),
    taskType: text('task_type').notNull(),
    estimatedTokens: integer('estimated_tokens').notNull().default(0),
    latencyMs: integer('latency_ms').notNull().default(0),
    status: text('status').notNull().default('success'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_usage_tenant_idx').on(t.tenantId, t.createdAt)]
);

// ============================================================================
// 4. Central RAG Knowledge Base, AI Approvals & Universal Deployment Layer
// ============================================================================

export const knowledgeDocuments = pgTable(
  'knowledge_documents',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    title: text('title').notNull(),
    sourceModule: text('source_module').notNull().default('sop'), // sop | catalog | crm | compliance | custom
    mimeType: text('mime_type').notNull().default('text/plain'),
    byteSize: integer('byte_size').notNull().default(0),
    chunkCount: integer('chunk_count').notNull().default(0),
    ragEngine: text('rag_engine').notNull().default('sql_fts'), // sql_fts | pgvector
    sha256: text('sha256').notNull(),
    createdBy: text('created_by').notNull().default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('kdoc_tenant_module_idx').on(t.tenantId, t.sourceModule)]
);

export const knowledgeChunks = pgTable(
  'knowledge_chunks',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    documentId: text('document_id').notNull(),
    documentTitle: text('document_title').notNull(),
    chunkIndex: integer('chunk_index').notNull().default(0),
    content: text('content').notNull(),
    tokens: jsonb('tokens').$type<string[]>().notNull().default([]),
    embeddingVector: jsonb('embedding_vector').$type<number[] | null>().default(null),
    sourceModule: text('source_module').notNull().default('sop'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('kchunk_tenant_doc_idx').on(t.tenantId, t.documentId)]
);

export const agentApprovals = pgTable(
  'agent_approvals',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    capabilityId: text('capability_id').notNull(),
    riskTier: text('risk_tier').notNull(),
    toolName: text('tool_name').notNull(),
    toolArgs: jsonb('tool_args').$type<Record<string, unknown>>().notNull().default({}),
    impactSummary: text('impact_summary').notNull(),
    requestedByUid: text('requested_by_uid').notNull(),
    status: text('status').notNull().default('pending'), // pending | approved | rejected | executed | failed
    reviewerUid: text('reviewer_uid'),
    rejectionReason: text('rejection_reason'),
    executionResult: jsonb('execution_result').$type<Record<string, unknown> | null>().default(null),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (t) => [index('agent_appr_tenant_status_idx').on(t.tenantId, t.status)]
);

export const customDomains = pgTable(
  'custom_domains',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    hostname: text('hostname').notNull(),
    verificationToken: text('verification_token').notNull(),
    dnsStatus: text('dns_status').notNull().default('pending'), // pending | verified | failed
    tlsStatus: text('tls_status').notNull().default('awaiting_dns'), // awaiting_dns | active | self_signed
    isPrimary: boolean('is_primary').notNull().default(false),
    lastCheckedAt: text('last_checked_at'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('domains_hostname_idx').on(t.hostname)]
);

export const storedObjects = pgTable(
  'stored_objects',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    objectKey: text('object_key').notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: integer('byte_size').notNull().default(0),
    sha256: text('sha256').notNull(),
    storageEngine: text('storage_engine').notNull().default('local_quota_disk'), // local_quota_disk | s3_minio
    linkedEntityType: text('linked_entity_type').default('general'),
    linkedEntityId: text('linked_entity_id'),
    createdBy: text('created_by').notNull().default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('objects_tenant_idx').on(t.tenantId, t.createdAt)]
);

export const backupSnapshots = pgTable(
  'backup_snapshots',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    scope: text('scope').notNull().default('tenant'), // tenant | full_cluster
    storageEngine: text('storage_engine').notNull().default('local_quota_disk'),
    byteSize: integer('byte_size').notNull().default(0),
    sha256: text('sha256').notNull(),
    objectKey: text('object_key').notNull(),
    status: text('status').notNull().default('completed'),
    createdBy: text('created_by').notNull().default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('backups_tenant_idx').on(t.tenantId, t.createdAt)]
);

