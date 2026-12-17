/**
 * 32-Module Enterprise Blueprint + 7 Specialized Add-Ons Registry
 * & Deterministic Multi-Tenant Entitlement Engine.
 *
 * Isomorphic module shared by Express backend microservices routers, capability
 * governance, canonical event bus, SuperAdmin control panels, and the client
 * Business OS Workspace.
 *
 * Inheritance Rule (Agency Ceiling with Per-Client Overrides):
 *   effectiveModule    = agencyModuleEnabled && clientModuleOverride (defaults to true)
 *   effectiveSubmodule = effectiveModule && agencySubEnabled && clientSubOverride (defaults to true)
 */

export type ModuleDomainCategory =
  | 'commercial_cx'
  | 'enterprise_ops'
  | 'content_growth'
  | 'platform_data'
  | 'industry_solutions'
  | 'specialized_addons';

export type BlueprintModuleId =
  // 1. Commercial & Customer Experience (10)
  | 'commerce'
  | 'crm'
  | 'sales'
  | 'ecommerce'
  | 'booking'
  | 'dine'
  | 'food-restaurant'
  | 'hospitality'
  | 'reviews'
  | 'gbp'
  // 2. Enterprise Operations (6)
  | 'projects'
  | 'accounting'
  | 'finance'
  | 'inventory'
  | 'hr-hcm'
  | 'onboarding'
  // 3. Content, Engagement & Growth (6)
  | 'notifications'
  | 'communication-hub'
  | 'cms'
  | 'landing-cms'
  | 'customization'
  | 'surveys'
  // 4. Platform, Data & Intelligence (8)
  | 'ai-service'
  | 'multi-agent'
  | 'analytics'
  | 'integration-hub'
  | 'database'
  | 'storage'
  | 'seed-data'
  | 'iot'
  // 5. Industry Solutions (2)
  | 'education'
  | 'healthcare';

export type SpecializedAddonModuleId =
  | 'pos'
  | 'billing'
  | 'compliance'
  | 'payroll'
  | 'social'
  | 'support'
  | 'verticals';

export type ModuleServiceId = BlueprintModuleId | SpecializedAddonModuleId;

export interface SubmoduleDefinition {
  id: string;
  label: string;
  description: string;
  apiPrefixes: string[];
  workspaceTabs?: string[];
}

export interface ModuleOwnershipBoundary {
  id: string;
  pairLabel: string;
  leftModuleId: ModuleServiceId;
  rightModuleId: ModuleServiceId;
  leftOwns: string;
  rightOwns: string;
  handoffEvent: string;
}

export interface ModuleServiceManifest {
  id: ModuleServiceId;
  blueprintNumber?: string; // '01'..'32' for canonical blueprint modules
  isBlueprintCore: boolean;
  name: string;
  shortName: string;
  category: ModuleDomainCategory;
  description: string;
  ownsResponsibility: string;
  delegatesTo?: string;
  serviceBasePath: string;
  apiPrefixes: string[];
  workspaceTabs: string[];
  capabilityIds: string[];
  defaultEnabled: boolean;
  submodules: SubmoduleDefinition[];
}

export interface AgencyRecord {
  id: string;
  name: string;
  slug: string;
  planTier: 'starter' | 'growth' | 'enterprise';
  status: 'active' | 'suspended';
  contactEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgencyClientRecord {
  id: string;
  agencyId: string;
  tenantId: string;
  name: string;
  industryPackId: string;
  status: 'active' | 'paused';
  createdAt: string;
  updatedAt: string;
}

export interface ModuleToggleState {
  enabled: boolean;
  submodules: Record<string, boolean>;
}

export interface SparseModuleOverride {
  enabled?: boolean;
  submodules?: Record<string, boolean>;
}

export interface AgencyModulePolicy {
  id: string;
  agencyId: string;
  modules: Record<ModuleServiceId, ModuleToggleState>;
  version: number;
  updatedBy: string;
  updatedAt: string;
}

export interface ClientModuleOverride {
  id: string;
  clientId: string;
  tenantId: string;
  agencyId: string;
  modules: Partial<Record<ModuleServiceId, SparseModuleOverride>>;
  version: number;
  updatedBy: string;
  updatedAt: string;
}

export type EntitlementSource =
  | 'agency_default'
  | 'client_override'
  | 'blocked_by_agency_ceiling';

export interface EffectiveSubmoduleState {
  id: string;
  label: string;
  agencyAllowed: boolean;
  clientOverride?: boolean;
  effectiveEnabled: boolean;
  source: EntitlementSource;
}

export interface EffectiveModuleState {
  moduleId: ModuleServiceId;
  name: string;
  category: ModuleDomainCategory;
  agencyAllowed: boolean;
  clientOverride?: boolean;
  effectiveEnabled: boolean;
  source: EntitlementSource;
  enabledSubmoduleCount: number;
  totalSubmoduleCount: number;
  submodules: Record<string, EffectiveSubmoduleState>;
}

export interface EffectiveEntitlementsSnapshot {
  agencyId: string;
  agencyName: string;
  clientId: string;
  clientName: string;
  tenantId: string;
  resolvedAt: string;
  agencyPolicyVersion: number;
  clientOverrideVersion: number;
  enabledModuleCount: number;
  totalModuleCount: number;
  modules: Record<ModuleServiceId, EffectiveModuleState>;
}

export interface ModuleBundlePreset {
  id: string;
  name: string;
  description: string;
  enabledModules: Partial<Record<ModuleServiceId, boolean | string[]>>;
}

export interface ModuleDomainMeta {
  id: ModuleDomainCategory;
  label: string;
  shortLabel: string;
  description: string;
  isBlueprintDomain: boolean;
}

export const MODULE_DOMAIN_ORDER: ModuleDomainCategory[] = [
  'commercial_cx',
  'enterprise_ops',
  'content_growth',
  'platform_data',
  'industry_solutions',
  'specialized_addons',
];

export const MODULE_DOMAIN_META: Record<ModuleDomainCategory, ModuleDomainMeta> = {
  commercial_cx: {
    id: 'commercial_cx',
    label: 'Commercial & Customer Experience',
    shortLabel: 'Commercial & CX',
    description: 'Commerce, CRM, Sales, Ecommerce, Booking, Dine, Food-Restaurant, Hospitality, Reviews, and GBP.',
    isBlueprintDomain: true,
  },
  enterprise_ops: {
    id: 'enterprise_ops',
    label: 'Enterprise Operations',
    shortLabel: 'Enterprise Ops',
    description: 'Projects, Accounting, Finance (FP&A), Inventory, HR/HCM, and Onboarding orchestration.',
    isBlueprintDomain: true,
  },
  content_growth: {
    id: 'content_growth',
    label: 'Content, Engagement & Growth',
    shortLabel: 'Content & Growth',
    description: 'Notifications, Communication-Hub, CMS, Landing-CMS, Customization, and Surveys.',
    isBlueprintDomain: true,
  },
  platform_data: {
    id: 'platform_data',
    label: 'Platform, Data & Intelligence',
    shortLabel: 'Platform & Data',
    description: 'AI-Service, Multi-Agent, Analytics, Integration-Hub, Database, Storage, Seed-Data, and IoT.',
    isBlueprintDomain: true,
  },
  industry_solutions: {
    id: 'industry_solutions',
    label: 'Industry Solutions',
    shortLabel: 'Industry Solutions',
    description: 'Education LMS/Academic Campus and Healthcare Patient & Clinical Coordination suites.',
    isBlueprintDomain: true,
  },
  specialized_addons: {
    id: 'specialized_addons',
    label: 'Specialized Add-Ons',
    shortLabel: 'Add-Ons',
    description: 'Dedicated retail POS, GST Billing, Statutory Compliance, Indian Payroll, Social, Helpdesk & Verticals.',
    isBlueprintDomain: false,
  },
};

export const MODULE_CATEGORY_LABELS: Record<ModuleDomainCategory, string> = {
  commercial_cx: MODULE_DOMAIN_META.commercial_cx.label,
  enterprise_ops: MODULE_DOMAIN_META.enterprise_ops.label,
  content_growth: MODULE_DOMAIN_META.content_growth.label,
  platform_data: MODULE_DOMAIN_META.platform_data.label,
  industry_solutions: MODULE_DOMAIN_META.industry_solutions.label,
  specialized_addons: MODULE_DOMAIN_META.specialized_addons.label,
};

/**
 * Section 7 — Explicit 12 Cross-Module Ownership Splits
 * Prevents duplicate sources of truth across modular boundaries.
 */
export const MODULE_OWNERSHIP_BOUNDARIES: ModuleOwnershipBoundary[] = [
  {
    id: 'crm-vs-sales',
    pairLabel: 'CRM vs Sales',
    leftModuleId: 'crm',
    rightModuleId: 'sales',
    leftOwns: 'Customer relationships, accounts, contacts, Customer 360, consent, and service cases.',
    rightOwns: 'Sales pipelines, deal opportunities, versioned proposals, quotas, and revenue forecasting.',
    handoffEvent: 'crm.lead.qualified -> sales.opportunity.created',
  },
  {
    id: 'commerce-vs-ecommerce',
    pairLabel: 'Commerce vs Ecommerce',
    leftModuleId: 'commerce',
    rightModuleId: 'ecommerce',
    leftOwns: 'Authoritative pricing rules, promotions, unified carts, order state machine, and returns.',
    rightOwns: 'Digital storefront presentation, faceted search, wishlists, saved carts, and self-service portal.',
    handoffEvent: 'ecommerce.checkout.submitted -> commerce.order.created',
  },
  {
    id: 'dine-vs-food-restaurant',
    pairLabel: 'Dine vs Food-Restaurant',
    leftModuleId: 'dine',
    rightModuleId: 'food-restaurant',
    leftOwns: 'Guest-facing digital menus, allergens, table QR ordering, waitlist, and dining feedback.',
    rightOwns: 'Restaurant POS, kitchen display system (KDS), recipe/BOM consumption, cash drawers, and EOD close.',
    handoffEvent: 'dine.qr_order.placed -> food-restaurant.kds_ticket.queued',
  },
  {
    id: 'booking-vs-hospitality',
    pairLabel: 'Booking vs Hospitality',
    leftModuleId: 'booking',
    rightModuleId: 'hospitality',
    leftOwns: 'Reusable availability search, resource calendars, slot holds, waitlists, and cancellation rules.',
    rightOwns: 'Multi-property rooms, check-in/out, housekeeping SLAs, maintenance, and guest folios.',
    handoffEvent: 'booking.reservation.confirmed -> hospitality.room_assignment.requested',
  },
  {
    id: 'accounting-vs-finance',
    pairLabel: 'Accounting vs Finance',
    leftModuleId: 'accounting',
    rightModuleId: 'finance',
    leftOwns: 'Authoritative Chart of Accounts, double-entry journals, bank reconciliation, period locks, and statements.',
    rightOwns: 'Budgets, rolling & cash-flow forecasts, expense policies, treasury liquidity, and payment run planning.',
    handoffEvent: 'finance.payment_run.approved -> accounting.journal.posted',
  },
  {
    id: 'inventory-vs-commerce',
    pairLabel: 'Inventory vs Commerce',
    leftModuleId: 'inventory',
    rightModuleId: 'commerce',
    leftOwns: 'Stock quantities (on-hand, reserved, ATP), warehouses/bins, movements, batches, and expiry.',
    rightOwns: 'Commercial availability requests, order allocation orchestration, and returns initiation.',
    handoffEvent: 'commerce.order.allocated -> inventory.stock.reserved',
  },
  {
    id: 'notifications-vs-communication-hub',
    pairLabel: 'Notifications vs Communication-Hub',
    leftModuleId: 'notifications',
    rightModuleId: 'communication-hub',
    leftOwns: 'Outbound transactional templates, quiet hours, preference checks, retries, and provider failover.',
    rightOwns: 'Two-way unified agent inbox, queues, agent presence, internal notes, SLA timers, and CSAT.',
    handoffEvent: 'communication-hub.sla.breached -> notifications.alert.dispatched',
  },
  {
    id: 'cms-vs-landing-cms',
    pairLabel: 'CMS vs Landing-CMS',
    leftModuleId: 'cms',
    rightModuleId: 'landing-cms',
    leftOwns: 'Reusable content models, articles, help docs, taxonomy, localization, and editorial approvals.',
    rightOwns: 'Marketing campaign pages, UTM lead-capture forms, conversion goals, and A/B experiments.',
    handoffEvent: 'landing-cms.lead_form.submitted -> crm.lead.captured',
  },
  {
    id: 'ai-service-vs-multi-agent',
    pairLabel: 'AI-Service vs Multi-Agent',
    leftModuleId: 'ai-service',
    rightModuleId: 'multi-agent',
    leftOwns: 'Model registry, local/cloud routing, prompt versioning, RAG embeddings, and token/PII guardrails.',
    rightOwns: 'Multi-agent role definitions, workflow graphs, checkpoints, tool registry, and human approvals.',
    handoffEvent: 'multi-agent.step.invoked -> ai-service.inference.completed',
  },
  {
    id: 'database-vs-storage',
    pairLabel: 'Database vs Storage',
    leftModuleId: 'database',
    rightModuleId: 'storage',
    leftOwns: 'Structured schemas, versioned migrations, tenant RLS isolation, and PITR backups.',
    rightOwns: 'Binary files, signed URLs, multipart uploads, file versions, malware quarantine, and legal holds.',
    handoffEvent: 'storage.object.quarantined -> database.audit_ref.recorded',
  },
  {
    id: 'reviews-vs-gbp',
    pairLabel: 'Reviews vs GBP',
    leftModuleId: 'reviews',
    rightModuleId: 'gbp',
    leftOwns: 'Unified review inbox, moderation, sentiment/theme tagging, response approvals, and recovery cases.',
    rightOwns: 'Business location directory, NAP/hours consistency, attributes, local posts, and provider sync.',
    handoffEvent: 'gbp.location_review.synced -> reviews.inbox_item.ingested',
  },
  {
    id: 'analytics-vs-domain-modules',
    pairLabel: 'Analytics vs Domain Modules',
    leftModuleId: 'analytics',
    rightModuleId: 'accounting',
    leftOwns: 'Certified metric catalogue, semantic datasets, funnels, cohorts, anomalies, and scheduled reports.',
    rightOwns: 'Authoritative operational & financial source records that feed certified reporting pipelines.',
    handoffEvent: 'accounting.period.closed -> analytics.dataset.reconciled',
  },
];

/**
 * Section 8 — Canonical Cross-Module Event Catalogue
 */
export const CANONICAL_EVENT_CATALOG: Array<{
  eventType: string;
  domain: string;
  sourceModule: ModuleServiceId;
  targetModule: ModuleServiceId;
  description: string;
}> = [
  { eventType: 'crm.lead.qualified', domain: 'Customer', sourceModule: 'crm', targetModule: 'sales', description: 'Hands off qualified lead with score & consent to Sales pipeline.' },
  { eventType: 'sales.proposal.accepted', domain: 'Commercial', sourceModule: 'sales', targetModule: 'commerce', description: 'Converts approved sales quotation into authoritative Commerce order.' },
  { eventType: 'ecommerce.checkout.submitted', domain: 'Commercial', sourceModule: 'ecommerce', targetModule: 'commerce', description: 'Submits storefront checkout session to Commerce pricing & order engine.' },
  { eventType: 'commerce.order.allocated', domain: 'Inventory', sourceModule: 'commerce', targetModule: 'inventory', description: 'Reserves SKU ATP stock across warehouses for order fulfilment.' },
  { eventType: 'commerce.invoice.handoff', domain: 'Finance', sourceModule: 'commerce', targetModule: 'accounting', description: 'Posts approved commercial order revenue to Accounting general ledger.' },
  { eventType: 'dine.qr_order.placed', domain: 'Restaurant', sourceModule: 'dine', targetModule: 'food-restaurant', description: 'Routes guest QR table order directly to Kitchen Display System.' },
  { eventType: 'booking.reservation.confirmed', domain: 'Booking', sourceModule: 'booking', targetModule: 'hospitality', description: 'Triggers room assignment & housekeeping readiness on stay confirmation.' },
  { eventType: 'reviews.complaint.escalated', domain: 'Customer', sourceModule: 'reviews', targetModule: 'crm', description: 'Creates tracked customer recovery case from negative review.' },
  { eventType: 'gbp.location.published', domain: 'Content', sourceModule: 'gbp', targetModule: 'reviews', description: 'Syncs location updates and pulls newly posted local reviews.' },
  { eventType: 'finance.payment_run.approved', domain: 'Finance', sourceModule: 'finance', targetModule: 'accounting', description: 'Posts maker-checker approved payment batch to Accounting subledger.' },
  { eventType: 'onboarding.checklist.completed', domain: 'People', sourceModule: 'onboarding', targetModule: 'hr-hcm', description: 'Activates onboarded employee/vendor record in HR/HCM master.' },
  { eventType: 'surveys.detractor.flagged', domain: 'Customer', sourceModule: 'surveys', targetModule: 'communication-hub', description: 'Opens priority two-way recovery thread in Communication-Hub.' },
  { eventType: 'landing-cms.lead.captured', domain: 'Content', sourceModule: 'landing-cms', targetModule: 'crm', description: 'Ingests UTM-attributed campaign form submission into CRM.' },
  { eventType: 'multi-agent.workflow.completed', domain: 'AI', sourceModule: 'multi-agent', targetModule: 'notifications', description: 'Dispatches completion summary via governed outbound Notifications.' },
  { eventType: 'iot.threshold.breached', domain: 'IoT', sourceModule: 'iot', targetModule: 'projects', description: 'Auto-creates preventive maintenance work item from sensor alert.' },
  { eventType: 'healthcare.encounter.billed', domain: 'Industry', sourceModule: 'healthcare', targetModule: 'billing', description: 'Hands off clinical administrative encounter items to Billing.' },
  { eventType: 'education.fee_schedule.issued', domain: 'Industry', sourceModule: 'education', targetModule: 'accounting', description: 'Records learner cohort tuition fee reference in Accounting.' },
];

/**
 * Core system tabs that can NEVER be disabled via module toggles so
 * SuperAdmins and tenant owners cannot lock themselves out.
 */
export const SYSTEM_REQUIRED_TABS = new Set<string>([
  'setup',
  'platform_governance',
  'blueprint_architecture',
  'cross_functional_flows',
]);

/**
 * Canonical catalog of all 32 Blueprint Modules + 7 Specialized Add-Ons (39 Services).
 * Every module defines 3–5 granular submodules (strictly within 2–5).
 */
export const MODULE_SERVICE_CATALOG: ModuleServiceManifest[] = [
  // =========================================================================
  // DOMAIN 1: COMMERCIAL & CUSTOMER EXPERIENCE (10 Blueprint Modules)
  // =========================================================================
  {
    id: 'commerce',
    blueprintNumber: '01',
    isBlueprintCore: true,
    name: 'Commerce Engine',
    shortName: 'Commerce',
    category: 'commercial_cx',
    description: 'Central commercial transaction engine for unified carts, dynamic pricing, promotions, quotations, and order orchestration.',
    ownsResponsibility: 'Authoritative carts, pricing rules, promotions, order lifecycle state machine, and returns/refunds.',
    delegatesTo: 'Ecommerce owns storefront UX; Inventory owns stock quantities; Accounting owns financial ledger.',
    serviceBasePath: '/api/services/commerce',
    apiPrefixes: ['/api/services/commerce'],
    workspaceTabs: ['commerce'],
    capabilityIds: ['erp.order.create'],
    defaultEnabled: true,
    submodules: [
      { id: 'commerce.carts_orders', label: 'Unified Carts & Order State Machine', description: 'Draft-to-fulfilled order lifecycle with idempotent processing and partial shipments.', apiPrefixes: ['/api/services/commerce/orders'] },
      { id: 'commerce.dynamic_pricing', label: 'Dynamic Pricing & Margin Protection', description: 'Segment/channel/contract pricing rules, price simulator, and below-floor approvals.', apiPrefixes: ['/api/services/commerce/pricing'] },
      { id: 'commerce.promotions', label: 'Discounts, Coupons & Bundles', description: 'Deterministic stacking priority, loyalty benefits, and promotion abuse detection.', apiPrefixes: ['/api/services/commerce/promotions'] },
      { id: 'commerce.quotations_returns', label: 'Quotations, Amendments & Refunds', description: 'Approved quote conversion, order amendments, tax/shipping estimates, and invoice handoff.', apiPrefixes: ['/api/services/commerce/quotations'] },
    ],
  },
  {
    id: 'crm',
    blueprintNumber: '02',
    isBlueprintCore: true,
    name: 'CRM — Customer Relationship Management',
    shortName: 'CRM 360',
    category: 'commercial_cx',
    description: 'Central relationship system for prospects, accounts, contacts, deduplication, Customer 360, consent, and service cases.',
    ownsResponsibility: 'Customer relationships, accounts, contacts, lead deduplication/scoring, consent, and Customer 360.',
    delegatesTo: 'Sales owns opportunity pipelines, proposals, quotas, and revenue forecasts.',
    serviceBasePath: '/api/services/crm',
    apiPrefixes: ['/api/services/crm', '/api/crm'],
    workspaceTabs: ['crm', 'staff_vcards'],
    capabilityIds: ['crm.customer.upsert', 'crm.lead.manage'],
    defaultEnabled: true,
    submodules: [
      { id: 'crm.leads_scoring', label: 'Lead Capture, Deduplication & Scoring', description: 'Entity resolution with match confidence, merge preview, and transparent scoring.', apiPrefixes: ['/api/services/crm/leads', '/api/crm/leads'] },
      { id: 'crm.customer_360', label: 'Accounts, Contacts & Customer 360', description: 'Unified timeline across orders, bookings, invoices, health score, and churn risk.', apiPrefixes: ['/api/services/crm/accounts', '/api/crm/customers'] },
      { id: 'crm.segmentation_cases', label: 'Segmentation, Cases & Consent', description: 'Lifecycle segments, campaign membership, territory rules, and case escalations.', apiPrefixes: ['/api/services/crm/segments'] },
      { id: 'crm.vcards', label: 'Staff vCards & QR Lead Scan', description: 'Digital business cards, QR lead capture, and instant contact import.', apiPrefixes: ['/api/services/crm/vcards', '/api/vcards'], workspaceTabs: ['staff_vcards'] },
    ],
  },
  {
    id: 'sales',
    blueprintNumber: '03',
    isBlueprintCore: true,
    name: 'Sales Execution & Forecasting',
    shortName: 'Sales',
    category: 'commercial_cx',
    description: 'Dedicated revenue opportunity pipeline, deal progression, versioned proposals, quotas, territories, and sales forecasting.',
    ownsResponsibility: 'Opportunity pipelines, stage-exit validation, proposals, sales forecasts, and quota attainment.',
    delegatesTo: 'CRM owns customer master records; Commerce owns authoritative pricing & order settlement.',
    serviceBasePath: '/api/services/sales',
    apiPrefixes: ['/api/services/sales'],
    workspaceTabs: ['sales'],
    capabilityIds: ['sales.opportunity.manage'],
    defaultEnabled: true,
    submodules: [
      { id: 'sales.pipeline', label: 'Pipeline, Stages & Deal Qualification', description: 'Stage-exit validation, stalled-deal detection, and loss-reason capture.', apiPrefixes: ['/api/services/sales/pipeline'] },
      { id: 'sales.proposals', label: 'Versioned Quotations & Approvals', description: 'Proposal revisions, discount approval gates, and non-standard term review.', apiPrefixes: ['/api/services/sales/proposals'] },
      { id: 'sales.forecasting', label: 'Forecasting, Quotas & Territories', description: 'Scenario forecasts, deal slippage analysis, targets, and commission inputs.', apiPrefixes: ['/api/services/sales/forecasts'] },
      { id: 'sales.playbooks_renewals', label: 'Playbooks, Competitors & Renewals', description: 'Competitor battlecards, pipeline hygiene assistant, and expansion tracking.', apiPrefixes: ['/api/services/sales/renewals'] },
    ],
  },
  {
    id: 'ecommerce',
    blueprintNumber: '04',
    isBlueprintCore: true,
    name: 'Ecommerce Storefront',
    shortName: 'Ecommerce',
    category: 'commercial_cx',
    description: 'Self-service digital storefront with catalog display, faceted search, wishlists, checkout experience, and subscriptions.',
    ownsResponsibility: 'Storefront builder, product discovery, faceted navigation, wishlists, saved carts, and customer portal.',
    delegatesTo: 'Commerce owns authoritative cart pricing, promotions, and order orchestration.',
    serviceBasePath: '/api/services/ecommerce',
    apiPrefixes: ['/api/services/ecommerce'],
    workspaceTabs: ['ecommerce'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'ecommerce.storefront', label: 'Storefront, Catalog & Merchandising', description: 'Responsive catalog layout, navigation, merchandising rules, and product comparison.', apiPrefixes: ['/api/services/ecommerce/storefront'] },
      { id: 'ecommerce.discovery', label: 'Faceted Search, Wishlists & Saved Carts', description: 'Synonym search relevance, consent-aware recommendations, and cart recovery.', apiPrefixes: ['/api/services/ecommerce/discovery'] },
      { id: 'ecommerce.checkout_portal', label: 'Checkout, Address Validation & Portal', description: 'Delivery/pickup options, checkout error diagnostics, and customer order portal.', apiPrefixes: ['/api/services/ecommerce/checkout'] },
      { id: 'ecommerce.subscriptions', label: 'Subscriptions, SEO & Localization', description: 'Recurring orders, retry policies, multi-currency localization, and structured SEO.', apiPrefixes: ['/api/services/ecommerce/subscriptions'] },
    ],
  },
  {
    id: 'booking',
    blueprintNumber: '05',
    isBlueprintCore: true,
    name: 'Booking & Availability Engine',
    shortName: 'Booking',
    category: 'commercial_cx',
    description: 'Reusable appointment, reservation, and constraint-based resource scheduling engine with waitlists, holds, and deposits.',
    ownsResponsibility: 'Availability search, resource calendars, booking lifecycle, waitlist auto-fill, and concurrency holds.',
    delegatesTo: 'Hospitality owns property rooms, housekeeping, and guest folios.',
    serviceBasePath: '/api/services/booking',
    apiPrefixes: ['/api/services/booking', '/api/appointments'],
    workspaceTabs: ['bookings'],
    capabilityIds: ['appointments.slot.book'],
    defaultEnabled: true,
    submodules: [
      { id: 'booking.availability', label: 'Availability Search & Resource Calendars', description: 'Staff/room/equipment schedules, opening hours, blackout dates, and skill matching.', apiPrefixes: ['/api/services/booking/availability'] },
      { id: 'booking.lifecycle', label: 'Reservations, Rescheduling & Holds', description: 'Concurrency-safe temporary holds, recurring slots, deposits, and cancellations.', apiPrefixes: ['/api/services/booking/reservations', '/api/appointments'] },
      { id: 'booking.waitlist_checkin', label: 'Waitlist Auto-Fill, Check-In & No-Shows', description: 'Automated waitlist fills, arrival check-in, reminders, and cancellation risk alerts.', apiPrefixes: ['/api/services/booking/waitlist'] },
      { id: 'booking.public_widgets', label: 'Public Booking Pages & Calendar Sync', description: 'Embeddable booking widgets and two-way external calendar conflict resolution.', apiPrefixes: ['/api/services/booking/widgets'] },
    ],
  },
  {
    id: 'dine',
    blueprintNumber: '06',
    isBlueprintCore: true,
    name: 'Dine — Guest Dining Experience',
    shortName: 'Dine',
    category: 'commercial_cx',
    description: 'Customer-facing restaurant experience with versioned digital menus, allergen warnings, table QR ordering, and live order tracking.',
    ownsResponsibility: 'Digital menus, dietary/allergen labels, table QR sessions, queue/waitlist, and guest feedback.',
    delegatesTo: 'Food-Restaurant owns POS checkout, kitchen display tickets, recipes, and cash drawers.',
    serviceBasePath: '/api/services/dine',
    apiPrefixes: ['/api/services/dine'],
    workspaceTabs: ['dine'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'dine.menus', label: 'Digital Menus, Versioning & Modifiers', description: 'Location/service-period menus, combos, low-stock fallback, and multilingual items.', apiPrefixes: ['/api/services/dine/menus'] },
      { id: 'dine.allergens', label: 'Dietary Labels & Allergen Governance', description: 'Verified allergen ownership, review tracking, and guest dietary filters.', apiPrefixes: ['/api/services/dine/allergens'] },
      { id: 'dine.qr_ordering', label: 'Table QR Ordering, Waitlist & Bill Split', description: 'Expiring table QR sessions, waiting-time estimates, live tracker, and bill requests.', apiPrefixes: ['/api/services/dine/qr-orders'] },
      { id: 'dine.feedback_loyalty', label: 'Guest Feedback & Dining Loyalty', description: 'Post-meal feedback, menu conversion analytics, upsells, and CRM loyalty sync.', apiPrefixes: ['/api/services/dine/feedback'] },
    ],
  },
  {
    id: 'food-restaurant',
    blueprintNumber: '07',
    isBlueprintCore: true,
    name: 'Food & Restaurant Operations',
    shortName: 'Food-Restaurant',
    category: 'commercial_cx',
    description: 'End-to-end restaurant POS, table management, Kitchen Display System (KDS), recipe BOM costing, waste tracking, and shift close.',
    ownsResponsibility: 'Restaurant POS, KDS kitchen routing, recipe/ingredient consumption, wastage, and EOD reconciliation.',
    delegatesTo: 'Dine owns customer-facing menus & QR sessions; Inventory owns warehouse master stock.',
    serviceBasePath: '/api/services/food-restaurant',
    apiPrefixes: ['/api/services/food-restaurant'],
    workspaceTabs: ['food_restaurant'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'food.pos_tables', label: 'Restaurant POS, Tables & Split Bills', description: 'Offline-tolerant dine-in/takeaway/delivery POS, table transfers, and bill splits.', apiPrefixes: ['/api/services/food-restaurant/pos'] },
      { id: 'food.kds_timers', label: 'Kitchen Display System & Load Balancing', description: 'Station routing, prep timers, order throttling, and delayed-order alerts.', apiPrefixes: ['/api/services/food-restaurant/kds'] },
      { id: 'food.recipes_waste', label: 'Recipe BOM, Cost Variance & Wastage', description: 'Actual vs. theoretical ingredient usage, yield tracking, and menu margins.', apiPrefixes: ['/api/services/food-restaurant/recipes'] },
      { id: 'food.shifts_eod', label: 'Shifts, Cash Drawer & Void Audits', description: 'Cashier/manager separation, anomaly void alerts, and immutable EOD snapshots.', apiPrefixes: ['/api/services/food-restaurant/shifts'] },
    ],
  },
  {
    id: 'hospitality',
    blueprintNumber: '08',
    isBlueprintCore: true,
    name: 'Hospitality & Property Operations',
    shortName: 'Hospitality',
    category: 'commercial_cx',
    description: 'Multi-property hotel, resort, and venue management covering rooms, rate plans, check-in/out, housekeeping SLAs, and guest folios.',
    ownsResponsibility: 'Properties, rooms/units, guest stays, housekeeping readiness, maintenance, and folios.',
    delegatesTo: 'Booking owns base availability calendars; Accounting owns financial posting.',
    serviceBasePath: '/api/services/hospitality',
    apiPrefixes: ['/api/services/hospitality'],
    workspaceTabs: ['hospitality_ops'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'hospitality.properties_rates', label: 'Properties, Rooms & Yield Rate Plans', description: 'Multi-property room inventory, guarded rate approvals, and overbooking caps.', apiPrefixes: ['/api/services/hospitality/properties'] },
      { id: 'hospitality.frontdesk', label: 'Check-In/Out, Room Assignment & Folios', description: 'Guest arrivals/departures, minibar charges, payment references, and occupancy.', apiPrefixes: ['/api/services/hospitality/frontdesk'] },
      { id: 'hospitality.housekeeping', label: 'Housekeeping SLAs, Maintenance & Lost/Found', description: 'Room readiness queues, SLA prioritization, maintenance tickets, and lost items.', apiPrefixes: ['/api/services/hospitality/housekeeping'] },
      { id: 'hospitality.pms_locks', label: 'PMS Connectors, Smart Locks & Recovery', description: 'Electronic key integrations, guest issue triage, and post-stay sentiment.', apiPrefixes: ['/api/services/hospitality/pms'] },
    ],
  },
  {
    id: 'reviews',
    blueprintNumber: '09',
    isBlueprintCore: true,
    name: 'Reviews & Reputation Management',
    shortName: 'Reviews',
    category: 'commercial_cx',
    description: 'Unified review inbox, spam/fraud moderation, sentiment tagging, human-approved response workflows, and recovery tasks.',
    ownsResponsibility: 'Review aggregation, moderation, sentiment/theme classification, reply approvals, and recovery cases.',
    delegatesTo: 'GBP owns Google Business Profile location metadata and publishing.',
    serviceBasePath: '/api/services/reviews',
    apiPrefixes: ['/api/services/reviews'],
    workspaceTabs: ['reviews'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'reviews.inbox', label: 'Unified Inbox, Filters & Assignment', description: 'Multi-source review aggregation, deduplication, and owner routing.', apiPrefixes: ['/api/services/reviews/inbox'] },
      { id: 'reviews.moderation', label: 'Moderation, Spam & Fraud Signals', description: 'First-party moderation, authenticity scoring, and abuse escalation.', apiPrefixes: ['/api/services/reviews/moderation'] },
      { id: 'reviews.responses', label: 'AI Response Drafts & Human Approval', description: 'Brand-grounded reply templates with mandatory human approval gate.', apiPrefixes: ['/api/services/reviews/responses'] },
      { id: 'reviews.sentiment_recovery', label: 'Sentiment Clustering & Recovery Tasks', description: 'Theme detection, trend alerts, review request campaigns, and CRM handoff.', apiPrefixes: ['/api/services/reviews/sentiment'] },
    ],
  },
  {
    id: 'gbp',
    blueprintNumber: '10',
    isBlueprintCore: true,
    name: 'GBP — Google Business Profile',
    shortName: 'GBP Local',
    category: 'commercial_cx',
    description: 'Multi-location Google Business Profile administration, NAP consistency checks, operating hours, staged rollouts, and local SEO.',
    ownsResponsibility: 'Business location profiles, hours, categories, attributes, local posts, and provider reconciliation.',
    delegatesTo: 'Reviews owns unified review inbox and response workflows.',
    serviceBasePath: '/api/services/gbp',
    apiPrefixes: ['/api/services/gbp', '/api/growth'],
    workspaceTabs: ['growth', 'reputation_management', 'seo_manager', 'qr_collateral'],
    capabilityIds: ['comms.campaign.dispatch'],
    defaultEnabled: true,
    submodules: [
      { id: 'gbp.locations', label: 'Location Directory & NAP Consistency', description: 'Multi-location profiles, duplicate detection, categories, and service areas.', apiPrefixes: ['/api/services/gbp/locations', '/api/growth/gbp'], workspaceTabs: ['growth', 'reputation_management'] },
      { id: 'gbp.hours_rollout', label: 'Hours, Change Requests & Bulk Rollout', description: 'Special hours, preview/diff campaigns, staged rollout, and quota tracking.', apiPrefixes: ['/api/services/gbp/rollouts'] },
      { id: 'gbp.posts_seo', label: 'Local Posts, Events & Local SEO', description: 'Location updates, website/booking links, and local SEO measurement.', apiPrefixes: ['/api/services/gbp/seo'], workspaceTabs: ['seo_manager'] },
      { id: 'gbp.qr_collateral', label: 'QR Review & Local Collateral', description: 'Print-ready location QR standees and review handoff links.', apiPrefixes: ['/api/services/gbp/qr'], workspaceTabs: ['qr_collateral'] },
    ],
  },

  // =========================================================================
  // DOMAIN 2: ENTERPRISE OPERATIONS (6 Blueprint Modules)
  // =========================================================================
  {
    id: 'projects',
    blueprintNumber: '11',
    isBlueprintCore: true,
    name: 'Projects & Portfolio Delivery',
    shortName: 'Projects',
    category: 'enterprise_ops',
    description: 'Project portfolio, Kanban/Calendar/Gantt planning, milestones, dependencies, risk register, change requests, and time tracking.',
    ownsResponsibility: 'Project plans, tasks, dependencies, critical path, risks, decisions, and resource capacity.',
    delegatesTo: 'Accounting owns billing/gl posting; HR/HCM owns employee master & leave balances.',
    serviceBasePath: '/api/services/projects',
    apiPrefixes: ['/api/services/projects', '/api/tasks', '/api/workflows'],
    workspaceTabs: ['tasks', 'workflows'],
    capabilityIds: ['tasks.workitem.manage', 'workflows.rule.manage', 'workflows.rule.execute'],
    defaultEnabled: true,
    submodules: [
      { id: 'projects.portfolio', label: 'Portfolio, Planning & Milestones', description: 'Scope ownership, baseline comparison, critical path, and schedule variance.', apiPrefixes: ['/api/services/projects/portfolio'] },
      { id: 'projects.tasks_views', label: 'Tasks, Kanban, Calendar & Gantt', description: 'Subtasks, dependencies, templates, recurring work, and acceptance checklists.', apiPrefixes: ['/api/services/projects/tasks', '/api/tasks'], workspaceTabs: ['tasks'] },
      { id: 'projects.risks_changes', label: 'Risk Register, Change Requests & Decisions', description: 'Risk scoring, decision logs, approval gates, and meeting actions.', apiPrefixes: ['/api/services/projects/risks'] },
      { id: 'projects.time_workflows', label: 'Time Tracking, Capacity & Automations', description: 'Skill-based workload planning, SLA escalations, and workflow automation.', apiPrefixes: ['/api/services/projects/workflows', '/api/workflows'], workspaceTabs: ['workflows'] },
    ],
  },
  {
    id: 'accounting',
    blueprintNumber: '12',
    isBlueprintCore: true,
    name: 'Accounting & Financial Close',
    shortName: 'Accounting',
    category: 'enterprise_ops',
    description: 'Authoritative double-entry books: Chart of Accounts, journals, AR/AP subledgers, bank reconciliation, period locks, and statements.',
    ownsResponsibility: 'Authoritative financial books, double-entry validation, subledger reconciliation, and period close.',
    delegatesTo: 'Finance owns budgets, rolling forecasts, liquidity planning, and payment run orchestration.',
    serviceBasePath: '/api/services/accounting',
    apiPrefixes: ['/api/services/accounting', '/api/finance'],
    workspaceTabs: ['finance'],
    capabilityIds: ['finance.journal.post', 'finance.ledger.read'],
    defaultEnabled: true,
    submodules: [
      { id: 'accounting.coa_journals', label: 'Chart of Accounts & Double-Entry Journals', description: 'Balanced debit/credit journals, approvals, reversals, and accruals.', apiPrefixes: ['/api/services/accounting/journals', '/api/finance/journals'] },
      { id: 'accounting.ar_ap', label: 'AR/AP Subledgers, Aging & Allocations', description: 'Receivable/payable aging, credit notes, payment allocation, and lineage.', apiPrefixes: ['/api/services/accounting/ar-ap'] },
      { id: 'accounting.reconciliation', label: 'Bank Reconciliation & Period Locking', description: 'Statement matching, unmatched detection, close checklists, and restatements.', apiPrefixes: ['/api/services/accounting/reconciliation'] },
      { id: 'accounting.statements', label: 'Statements, Multi-Entity & Cost Centres', description: 'Trial Balance, P&L, Balance Sheet, Cash Flow, and intercompany consolidation.', apiPrefixes: ['/api/services/accounting/statements', '/api/finance/statements'] },
    ],
  },
  {
    id: 'finance',
    blueprintNumber: '13',
    isBlueprintCore: true,
    name: 'Finance — FP&A, Budgets & Treasury',
    shortName: 'Finance FP&A',
    category: 'enterprise_ops',
    description: 'Financial planning and operational money management: budgets, actual-vs-budget variance, rolling forecasts, expenses, and treasury.',
    ownsResponsibility: 'Budgets, rolling/cash-flow forecasts, spend policies, treasury liquidity, and maker-checker payment runs.',
    delegatesTo: 'Accounting owns the authoritative double-entry general ledger.',
    serviceBasePath: '/api/services/finance',
    apiPrefixes: ['/api/services/finance'],
    workspaceTabs: ['finance_fpa', 'field_expenses'],
    capabilityIds: ['finance.budget.manage'],
    defaultEnabled: true,
    submodules: [
      { id: 'finance.budgets', label: 'Budgets, Allocations & Actual vs. Budget', description: 'Department/unit budgets, versioned revisions, and variance explanations.', apiPrefixes: ['/api/services/finance/budgets'] },
      { id: 'finance.forecasting', label: 'Rolling & Cash-Flow Scenarios', description: 'Driver-based what-if forecasts, sensitivity bands, and cash runway alerts.', apiPrefixes: ['/api/services/finance/forecasts'] },
      { id: 'finance.expenses', label: 'Expense Policy, Receipts & Reimbursements', description: 'Spend-limit engine, duplicate expense detection, and field claims.', apiPrefixes: ['/api/services/finance/expenses'], workspaceTabs: ['field_expenses'] },
      { id: 'finance.treasury_runs', label: 'Treasury Liquidity & Payment Runs', description: 'Cash position monitoring, payee verification, and maker-checker payment batches.', apiPrefixes: ['/api/services/finance/treasury'] },
    ],
  },
  {
    id: 'inventory',
    blueprintNumber: '14',
    isBlueprintCore: true,
    name: 'Inventory & Warehouse',
    shortName: 'Inventory',
    category: 'enterprise_ops',
    description: 'Multi-warehouse stock visibility (on-hand, reserved, ATP), receiving, put-away, pick/pack, transfers, cycle counts, batches, and FEFO.',
    ownsResponsibility: 'Stock quantities, warehouse/bin topology, movements, ATP reservations, batches, and expiry.',
    delegatesTo: 'Commerce requests availability and allocation; Accounting owns GL inventory valuation.',
    serviceBasePath: '/api/services/inventory',
    apiPrefixes: ['/api/services/inventory', '/api/erp/inventory', '/api/erp/purchase-orders', '/api/erp/damage-returns'],
    workspaceTabs: ['inventory', 'returns_damages', 'qr_asset_engine'],
    capabilityIds: ['inventory.stock.adjust', 'procurement.po.manage', 'procurement.grn.receive'],
    defaultEnabled: true,
    submodules: [
      { id: 'inventory.stock', label: 'SKUs, Warehouses & ATP Stock Matrix', description: 'On-hand, reserved, allocated, in-transit, damaged stock and ABC/XYZ analysis.', apiPrefixes: ['/api/services/inventory/stock', '/api/erp/inventory'] },
      { id: 'inventory.movements', label: 'Receiving, Put-Away, Pick/Pack & Transfers', description: 'Immutable movement ledger, bin transfers, cycle counts, and QR/RFID scans.', apiPrefixes: ['/api/services/inventory/movements'], workspaceTabs: ['qr_asset_engine'] },
      { id: 'inventory.fefo_alerts', label: 'Batches, Serials, Expiry & Safety Stock', description: 'Lot/batch traceability, FEFO expiry alerts, and demand reorder suggestions.', apiPrefixes: ['/api/services/inventory/alerts'] },
      { id: 'inventory.rma', label: 'Returns, Damages & Quarantine', description: 'Damaged stock write-offs, quarantine inspection, and RMA stock reconciliation.', apiPrefixes: ['/api/services/inventory/rma', '/api/erp/damage-returns'], workspaceTabs: ['returns_damages'] },
      { id: 'inventory.procurement', label: 'Replenishment POs & Supplier Lead Times', description: 'Automated purchase suggestions, supplier lead-time tracking, and GRN intake.', apiPrefixes: ['/api/services/inventory/procurement', '/api/erp/purchase-orders'] },
    ],
  },
  {
    id: 'hr-hcm',
    blueprintNumber: '15',
    isBlueprintCore: true,
    name: 'HR / HCM — Human Capital',
    shortName: 'HR / HCM',
    category: 'enterprise_ops',
    description: 'Employee lifecycle management: employee master, org chart, attendance, shifts, leaves, performance, skills, and workforce planning.',
    ownsResponsibility: 'Employee master records, org hierarchy, attendance/shifts, leaves, performance cycles, and skills.',
    delegatesTo: 'Onboarding orchestrates cross-entity checklists; Payroll add-on handles statutory payruns.',
    serviceBasePath: '/api/services/hr-hcm',
    apiPrefixes: ['/api/services/hr-hcm', '/api/services/hrms', '/api/hrms'],
    workspaceTabs: ['hrms'],
    capabilityIds: ['hrms.attendance.punch', 'hrms.employee.manage'],
    defaultEnabled: true,
    submodules: [
      { id: 'hrms.roster', label: 'Employee Master, Org Chart & Positions', description: 'Profiles, departments, manager hierarchy, employment status, and policy sign-offs.', apiPrefixes: ['/api/services/hr-hcm/employees', '/api/hrms/employees'] },
      { id: 'hrms.attendance', label: 'Attendance, Shifts, Overtime & Biometrics', description: 'Shift fairness, anomaly checks, WebAuthn biometrics, and geofenced punches.', apiPrefixes: ['/api/services/hr-hcm/attendance', '/api/hrms/security', '/api/hrms/biometric'] },
      { id: 'hrms.leaves', label: 'Leave Management & Holiday Calendars', description: 'L1/L2 leave approvals, balance reconciliation, and regional holiday calendars.', apiPrefixes: ['/api/services/hr-hcm/leaves', '/api/hrms/leaves'] },
      { id: 'hrms.performance_skills', label: 'Performance, Training & Workforce Planning', description: 'Goals, calibration reviews, skills matrix, succession, and headcount scenarios.', apiPrefixes: ['/api/services/hr-hcm/performance'] },
      { id: 'hrms.field_ops', label: 'Field Visits & Self-Service', description: 'Camera-verified field check-ins, supervisor alerts, and employee self-service.', apiPrefixes: ['/api/services/hr-hcm/field-ops'] },
    ],
  },
  {
    id: 'onboarding',
    blueprintNumber: '16',
    isBlueprintCore: true,
    name: 'Onboarding Orchestration',
    shortName: 'Onboarding',
    category: 'enterprise_ops',
    description: 'Reusable rules-driven onboarding engine for employees, customers, vendors, partners, and tenants with evidence & e-signatures.',
    ownsResponsibility: 'Onboarding checklists, task dependencies, document evidence, external portal invites, and recertification.',
    delegatesTo: 'HR/HCM, CRM, and Procurement own underlying master records once onboarding completes.',
    serviceBasePath: '/api/services/onboarding',
    apiPrefixes: ['/api/services/onboarding'],
    workspaceTabs: ['onboarding'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'onboarding.templates', label: 'Versioned Checklists & Multi-Entity Paths', description: 'Employee, customer, vendor, partner, and tenant onboarding rules.', apiPrefixes: ['/api/services/onboarding/templates'] },
      { id: 'onboarding.tasks_sla', label: 'Dependency Queues, Reminders & Escalations', description: 'Prerequisite task sequencing, SLA timers, pause/reopen, and bulk launch.', apiPrefixes: ['/api/services/onboarding/cases'] },
      { id: 'onboarding.evidence', label: 'Document Evidence, E-Sign & KYC Status', description: 'Secure self-service portal, verification checks, and expiry recertification.', apiPrefixes: ['/api/services/onboarding/evidence'] },
      { id: 'onboarding.handoff', label: 'Approvals, Exceptions & Master Handoff', description: 'Risk-based review, manual override accountability, and downstream activation.', apiPrefixes: ['/api/services/onboarding/handoffs'] },
    ],
  },

  // =========================================================================
  // DOMAIN 3: CONTENT, ENGAGEMENT & GROWTH (6 Blueprint Modules)
  // =========================================================================
  {
    id: 'notifications',
    blueprintNumber: '17',
    isBlueprintCore: true,
    name: 'Notifications Delivery Service',
    shortName: 'Notifications',
    category: 'content_growth',
    description: 'Centralized outbound transactional & operational messaging across Email, SMS, Push, and In-App with quiet hours and failover.',
    ownsResponsibility: 'Outbound templates, variable linting, opt-out/quiet-hour enforcement, retries, and delivery logs.',
    delegatesTo: 'Communication-Hub owns two-way agent/customer conversations and queues.',
    serviceBasePath: '/api/services/notifications',
    apiPrefixes: ['/api/services/notifications'],
    workspaceTabs: ['notifications'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'notifications.templates', label: 'Versioned Templates, Localization & Preview', description: 'Multilingual templates, variable validation, link safety, and test sends.', apiPrefixes: ['/api/services/notifications/templates'] },
      { id: 'notifications.routing', label: 'Channel Routing, Quiet Hours & Preferences', description: 'Opt-out checks, provider failover, throttling, and deduplication keys.', apiPrefixes: ['/api/services/notifications/routing'] },
      { id: 'notifications.delivery_logs', label: 'Delivery Logs, Retries & Bounce Control', description: 'Correlation-ID observability, complaint suppression, and anomaly alerts.', apiPrefixes: ['/api/services/notifications/logs'] },
      { id: 'notifications.bulk_approvals', label: 'Event Triggers & Bulk-Send Approvals', description: 'Order/invoice/security triggers with campaign caps and approval gates.', apiPrefixes: ['/api/services/notifications/triggers'] },
    ],
  },
  {
    id: 'communication-hub',
    blueprintNumber: '18',
    isBlueprintCore: true,
    name: 'Communication-Hub (2-Way Inbox)',
    shortName: 'Comm Hub',
    category: 'content_growth',
    description: 'Unified two-way customer and agent conversation workspace across email, web chat, messaging, social, and voice with SLAs.',
    ownsResponsibility: 'Two-way conversation threads, team queues, agent presence, transfers, SLAs, and CSAT capture.',
    delegatesTo: 'Notifications owns outbound transactional dispatch; CRM owns master customer records.',
    serviceBasePath: '/api/services/communication-hub',
    apiPrefixes: ['/api/services/communication-hub'],
    workspaceTabs: ['communication_hub'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'commhub.inbox', label: 'Unified 2-Way Inbox & Omnichannel Identity', description: 'Email, chat, social, and voice threads with identity merge/unmerge.', apiPrefixes: ['/api/services/communication-hub/inbox'] },
      { id: 'commhub.queues_presence', label: 'Queues, Assignment, Presence & Transfers', description: 'Agent workloads, business hours, away messages, and supervisor monitoring.', apiPrefixes: ['/api/services/communication-hub/queues'] },
      { id: 'commhub.collab_ai', label: 'Internal Notes, Canned Replies & AI Assist', description: 'Grounded reply suggestions, conversation summaries, and intent routing.', apiPrefixes: ['/api/services/communication-hub/assist'] },
      { id: 'commhub.sla_csat', label: 'SLAs, Escalations, CSAT & Redaction', description: 'Response/resolution targets, CRM/case/order linking, and retention controls.', apiPrefixes: ['/api/services/communication-hub/sla'] },
    ],
  },
  {
    id: 'cms',
    blueprintNumber: '19',
    isBlueprintCore: true,
    name: 'CMS — Content Management System',
    shortName: 'CMS',
    category: 'content_growth',
    description: 'Headless & composable content management for structured content types, articles, help centres, localization, and editorial approvals.',
    ownsResponsibility: 'Reusable content models, entries, taxonomy, localization, media metadata, and editorial governance.',
    delegatesTo: 'Landing-CMS owns campaign conversion pages, lead forms, and A/B experiments.',
    serviceBasePath: '/api/services/cms',
    apiPrefixes: ['/api/services/cms'],
    workspaceTabs: ['cms'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'cms.models_entries', label: 'Content Types, Block Editor & Components', description: 'Reusable schemas, structured rich-text blocks, and version restore.', apiPrefixes: ['/api/services/cms/entries'] },
      { id: 'cms.editorial', label: 'Editorial Review, Approvals & Scheduling', description: 'Draft/review/publish lifecycle, staged publishing, and archiving.', apiPrefixes: ['/api/services/cms/editorial'] },
      { id: 'cms.taxonomy_i18n', label: 'Taxonomy, Navigation & Localization', description: 'Categories, tags, multilingual gap checks, and search indexing.', apiPrefixes: ['/api/services/cms/taxonomy'] },
      { id: 'cms.quality_apis', label: 'Content Health, SEO & Headless APIs', description: 'Broken-link, duplicate-slug, empty alt-text scans, and cache invalidation.', apiPrefixes: ['/api/services/cms/health'] },
    ],
  },
  {
    id: 'landing-cms',
    blueprintNumber: '20',
    isBlueprintCore: true,
    name: 'Landing-CMS & Conversion Studio',
    shortName: 'Landing-CMS',
    category: 'content_growth',
    description: 'Campaign landing-page builder with reusable page blocks, UTM lead forms, consent controls, A/B experiments, and CRM handoff.',
    ownsResponsibility: 'Campaign landing pages, conversion forms, UTM attribution, A/B tests, and lead capture handoff.',
    delegatesTo: 'CMS owns general-purpose editorial content; CRM owns captured lead master records.',
    serviceBasePath: '/api/services/landing-cms',
    apiPrefixes: ['/api/services/landing-cms'],
    workspaceTabs: ['landing_cms'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'landing.builder', label: 'Page Builder, Templates & Version Snapshots', description: 'Reusable landing blocks, responsive previews, and URL routing.', apiPrefixes: ['/api/services/landing-cms/pages'] },
      { id: 'landing.forms_utm', label: 'Lead Forms, Consent & UTM Attribution', description: 'Progressive profiling, bot/spam protection, and CRM/Sales handoff.', apiPrefixes: ['/api/services/landing-cms/forms'] },
      { id: 'landing.experiments', label: 'A/B & Multivariate Experiments', description: 'Conversion goals, sample stopping rules, and funnel telemetry.', apiPrefixes: ['/api/services/landing-cms/experiments'] },
      { id: 'landing.seo_perf', label: 'SEO/Social Preview & Broken-Link Checks', description: 'OpenGraph cards, lazy-loaded media optimization, and publish approval.', apiPrefixes: ['/api/services/landing-cms/seo'] },
    ],
  },
  {
    id: 'customization',
    blueprintNumber: '21',
    isBlueprintCore: true,
    name: 'Customization & Tenant Extensions',
    shortName: 'Customization',
    category: 'content_growth',
    description: 'Controlled tenant configuration layer for branding, design tokens, custom fields, conditional rules, feature flags, and rollbacks.',
    ownsResponsibility: 'Tenant branding, terminology, metadata custom fields, feature flags, and versioned config diffs.',
    delegatesTo: 'Core domain modules consume validated extension schemas without code forks.',
    serviceBasePath: '/api/services/customization',
    apiPrefixes: ['/api/services/customization'],
    workspaceTabs: ['customization'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'custom.branding_theme', label: 'Branding, Themes & Terminology', description: 'Logo, 1–3 color tokens, localization settings, and domain terminology.', apiPrefixes: ['/api/services/customization/branding'] },
      { id: 'custom.fields_rules', label: 'Metadata Custom Fields & Validation Rules', description: 'Conditional visibility, required fields, and sandboxed dry-run rules.', apiPrefixes: ['/api/services/customization/fields'] },
      { id: 'custom.flags_rollout', label: 'Feature Flags, Cohorts & Kill Switches', description: 'Staged tenant rollout, cohort targeting, and instant kill switches.', apiPrefixes: ['/api/services/customization/flags'] },
      { id: 'custom.diff_rollback', label: 'Config Diff, Import/Export & Rollback', description: 'Schema validation, drift detection, version history, and safe rollback.', apiPrefixes: ['/api/services/customization/versions'] },
    ],
  },
  {
    id: 'surveys',
    blueprintNumber: '22',
    isBlueprintCore: true,
    name: 'Surveys & Closed-Loop Feedback',
    shortName: 'Surveys',
    category: 'content_growth',
    description: 'Customer, employee, and event survey builder with skip logic, NPS/CSAT/CES analytics, sentiment themes, and detractor recovery.',
    ownsResponsibility: 'Survey definitions, skip logic, anonymous/identified collection, NPS/CSAT scoring, and closed-loop triggers.',
    delegatesTo: 'CRM & Communication-Hub own resulting recovery cases and conversations.',
    serviceBasePath: '/api/services/surveys',
    apiPrefixes: ['/api/services/surveys'],
    workspaceTabs: ['surveys'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'surveys.builder', label: 'Survey Builder, Question Bank & Skip Logic', description: 'Branching rules, randomization, validation, and multilingual forms.', apiPrefixes: ['/api/services/surveys/definitions'] },
      { id: 'surveys.distribution', label: 'Distribution, Caps, Expiry & Anti-Bot', description: 'Anonymous/identified links, reminders, duplicate checks, and privacy masking.', apiPrefixes: ['/api/services/surveys/invitations'] },
      { id: 'surveys.analytics', label: 'NPS, CSAT, CES & Sentiment Trends', description: 'Longitudinal trends, theme extraction, human validation, and exports.', apiPrefixes: ['/api/services/surveys/analytics'] },
      { id: 'surveys.closed_loop', label: 'Detractor Escalations & Case Handoff', description: 'Automated follow-up actions converting low scores into CRM/HR cases.', apiPrefixes: ['/api/services/surveys/actions'] },
    ],
  },

  // =========================================================================
  // DOMAIN 4: PLATFORM, DATA & INTELLIGENCE (8 Blueprint Modules)
  // =========================================================================
  {
    id: 'ai-service',
    blueprintNumber: '23',
    isBlueprintCore: true,
    name: 'AI-Service Gateway & RAG',
    shortName: 'AI-Service',
    category: 'platform_data',
    description: 'Central AI capability gateway for model registry, local/cloud routing, versioned prompts, RAG embeddings, evals, and PII guardrails.',
    ownsResponsibility: 'Model registry, hybrid routing, prompt versioning, RAG retrieval pipeline, evaluations, and quotas.',
    delegatesTo: 'Multi-Agent owns multi-step agent planning, workflow graphs, and tool orchestration.',
    serviceBasePath: '/api/services/ai-service',
    apiPrefixes: ['/api/services/ai-service', '/api/ai', '/api/gemini'],
    workspaceTabs: ['ai_service'],
    capabilityIds: ['ai.copilot.assist'],
    defaultEnabled: true,
    submodules: [
      { id: 'ai.models_routing', label: 'Model Registry & Local/Cloud Routing', description: 'Quality/latency/privacy routing, Ollama local fallback, and version pinning.', apiPrefixes: ['/api/services/ai-service/models', '/api/ai/gateway'] },
      { id: 'ai.prompts_json', label: 'Prompt Versioning & Structured Output', description: 'Managed prompt templates, JSON schema validation, and tool-call safety.', apiPrefixes: ['/api/services/ai-service/prompts'] },
      { id: 'ai.rag_pipeline', label: 'RAG Ingestion, Embeddings & Citations', description: 'Chunking, reranking, freshness tracking, and deletion propagation.', apiPrefixes: ['/api/services/ai-service/rag'] },
      { id: 'ai.evals_guardrails', label: 'Evals, PII Redaction & Budget Quotas', description: 'Factuality harness, prompt-injection shields, residency, and tenant caps.', apiPrefixes: ['/api/services/ai-service/evals'] },
    ],
  },
  {
    id: 'multi-agent',
    blueprintNumber: '24',
    isBlueprintCore: true,
    name: 'Multi-Agent Orchestration',
    shortName: 'Multi-Agent',
    category: 'platform_data',
    description: 'Bounded multi-agent workflow engine with agent roles, planner-executor-critic graphs, tool registry, checkpoints, and human approvals.',
    ownsResponsibility: 'Agent definitions, permissions, workflow graphs, checkpoints, run history, and human approval gates.',
    delegatesTo: 'AI-Service owns model inference, prompt management, and RAG retrieval.',
    serviceBasePath: '/api/services/multi-agent',
    apiPrefixes: ['/api/services/multi-agent'],
    workspaceTabs: ['multi_agent'],
    capabilityIds: ['platform.agent.approve'],
    defaultEnabled: true,
    submodules: [
      { id: 'agents.definitions', label: 'Agent Definitions, Permissions & Sandbox', description: 'Role scopes, context boundaries, scoped credentials, and egress limits.', apiPrefixes: ['/api/services/multi-agent/agents'] },
      { id: 'agents.workflows', label: 'Workflow Graphs, Delegation & Checkpoints', description: 'Planner-executor-critic patterns, shared state, pause/resume, and loop guards.', apiPrefixes: ['/api/services/multi-agent/workflows'] },
      { id: 'agents.tools', label: 'Typed Tool Registry & Artifact Handoff', description: 'Validated tool I/O contracts, provenance tracking, and compensations.', apiPrefixes: ['/api/services/multi-agent/tools'] },
      { id: 'agents.approvals', label: 'Human Approval Gates & Run Budgets', description: 'Explicit confirmation before impactful actions, cost-per-run, and overrides.', apiPrefixes: ['/api/services/multi-agent/approvals'] },
    ],
  },
  {
    id: 'analytics',
    blueprintNumber: '25',
    isBlueprintCore: true,
    name: 'Analytics & Semantic BI',
    shortName: 'Analytics',
    category: 'platform_data',
    description: 'Centralized role-aware dashboards, certified metric catalogue, cohort/funnel/retention analysis, data-quality gates, and reconciliation.',
    ownsResponsibility: 'Certified enterprise KPI definitions, semantic datasets, lineage, anomaly alerts, and scheduled reports.',
    delegatesTo: 'Domain modules own operational source records.',
    serviceBasePath: '/api/services/analytics',
    apiPrefixes: ['/api/services/analytics'],
    workspaceTabs: ['cockpit', 'industry_intelligence', 'analytics_dashboard'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'analytics.cockpit', label: 'Founder Cockpit & Operational Dashboards', description: 'Role-aware KPIs, interactive filters, drill-through, and live alerts.', apiPrefixes: ['/api/services/analytics/cockpit'], workspaceTabs: ['cockpit'] },
      { id: 'analytics.catalogue', label: 'Certified Metric Catalogue & Lineage', description: 'Metric owners, formulas, grain, freshness SLAs, and reconciliation totals.', apiPrefixes: ['/api/services/analytics/catalogue'] },
      { id: 'analytics.industry', label: 'Industry Intelligence & Cohort/Funnel BI', description: 'Sector benchmarks, retention/funnel analysis, and anomaly detection.', apiPrefixes: ['/api/services/analytics/industry'], workspaceTabs: ['industry_intelligence'] },
      { id: 'analytics.executive', label: 'Executive Reports, Exports & Quality Gates', description: 'Scheduled distribution, completeness checks, and PDF/CSV exports.', apiPrefixes: ['/api/services/analytics/executive'], workspaceTabs: ['analytics_dashboard'] },
    ],
  },
  {
    id: 'integration-hub',
    blueprintNumber: '26',
    isBlueprintCore: true,
    name: 'Integration-Hub & Connectors',
    shortName: 'Integration-Hub',
    category: 'platform_data',
    description: 'External SaaS connectivity layer for connectors, signed webhooks, field mapping, circuit breakers, and dead-letter queue repair.',
    ownsResponsibility: 'Connector registry, webhook verification, payload transforms, backoff/circuit breakers, and DLQ repair.',
    delegatesTo: 'Domain modules own internal business logic triggered by mapped events.',
    serviceBasePath: '/api/services/integration-hub',
    apiPrefixes: ['/api/services/integration-hub', '/api/integrations'],
    workspaceTabs: ['integrations', 'workspace_suite'],
    capabilityIds: ['platform.integration.manage'],
    defaultEnabled: true,
    submodules: [
      { id: 'integrations.connectors', label: 'Connector Registry & Credential Vault Refs', description: 'REST/GraphQL/File/Queue adapters with least-privilege vault references.', apiPrefixes: ['/api/services/integration-hub/connectors', '/api/integrations'], workspaceTabs: ['integrations'] },
      { id: 'integrations.webhooks', label: 'Webhooks, Signatures & Replay Protection', description: 'HMAC signature checks, idempotency keys, and payload redaction.', apiPrefixes: ['/api/services/integration-hub/webhooks'] },
      { id: 'integrations.flows', label: 'Field Mapping, Dry-Run & Drift Detection', description: 'Typed schema transforms, contract tests, staged deploy, and rollback.', apiPrefixes: ['/api/services/integration-hub/flows'] },
      { id: 'integrations.dlq_workspace', label: 'Dead-Letter Repair & Workspace Bridge', description: 'Failed-job replay, circuit breakers, and Google Workspace bridge.', apiPrefixes: ['/api/services/integration-hub/dlq'], workspaceTabs: ['workspace_suite'] },
    ],
  },
  {
    id: 'database',
    blueprintNumber: '27',
    isBlueprintCore: true,
    name: 'Database Governance & Migrations',
    shortName: 'Database',
    category: 'platform_data',
    description: 'Structured data foundation governing schema dictionary, versioned migrations, tenant RLS isolation, query profiling, and PITR backups.',
    ownsResponsibility: 'Structured schemas, migrations, relational integrity, tenant isolation, and point-in-time recovery.',
    delegatesTo: 'Storage owns binary files, media assets, and object lifecycle.',
    serviceBasePath: '/api/services/database',
    apiPrefixes: ['/api/services/database'],
    workspaceTabs: ['database'],
    capabilityIds: ['platform.backup.manage'],
    defaultEnabled: true,
    submodules: [
      { id: 'database.schema_migrations', label: 'Schema Dictionary & Versioned Migrations', description: 'Expand-migrate-contract plans, dry-run checks, and lock impact analysis.', apiPrefixes: ['/api/services/database/migrations'] },
      { id: 'database.isolation_rls', label: 'Tenant Isolation, RLS & Classification', description: 'Row-level security posture, data classification tags, and legal holds.', apiPrefixes: ['/api/services/database/isolation'] },
      { id: 'database.performance', label: 'Query Profiling, Pools & Index Health', description: 'Slow-query monitoring, connection pools, and capacity forecasting.', apiPrefixes: ['/api/services/database/performance'] },
      { id: 'database.backups_pitr', label: 'Automated Backups, PITR & Restore Tests', description: 'Checksummed snapshots, restore verification drills, and retention policies.', apiPrefixes: ['/api/services/database/backups'] },
    ],
  },
  {
    id: 'storage',
    blueprintNumber: '28',
    isBlueprintCore: true,
    name: 'Storage & Binary Object Lifecycle',
    shortName: 'Storage',
    category: 'platform_data',
    description: 'Centralized object storage abstraction with signed URLs, versioning, checksums, malware quarantine, retention, and RAG hooks.',
    ownsResponsibility: 'Binary file upload/download, signed links, file versions, quarantine scanning, and tenant quotas.',
    delegatesTo: 'Database owns structured domain records and business relationships.',
    serviceBasePath: '/api/services/storage',
    apiPrefixes: ['/api/services/storage'],
    workspaceTabs: ['storage'],
    capabilityIds: ['platform.storage.manage'],
    defaultEnabled: true,
    submodules: [
      { id: 'storage.objects', label: 'Object Explorer, Folders & Versioning', description: 'Multipart/resumable uploads, SHA-256 checksum deduplication, and versions.', apiPrefixes: ['/api/services/storage/objects'] },
      { id: 'storage.access_links', label: 'Signed URLs, Grants & Access Logs', description: 'Short-lived download links, revocation, and parent-record access checks.', apiPrefixes: ['/api/services/storage/links'] },
      { id: 'storage.security_dlp', label: 'Malware Quarantine, DLP & Legal Hold', description: 'Upload scanning, quarantine isolation, classification, and retention locks.', apiPrefixes: ['/api/services/storage/security'] },
      { id: 'storage.quotas_rag', label: 'Tenant Quotas, Media Derivatives & RAG Hooks', description: 'Storage consumption caps, thumbnails, and vector deletion propagation.', apiPrefixes: ['/api/services/storage/quotas'] },
    ],
  },
  {
    id: 'seed-data',
    blueprintNumber: '29',
    isBlueprintCore: true,
    name: 'Seed-Data & Scenario Sandboxing',
    shortName: 'Seed-Data',
    category: 'platform_data',
    description: 'Deterministic synthetic dataset generator for demo, QA, training, and golden regression tests with a hard production block.',
    ownsResponsibility: 'Versioned seed packs, dry-run previews, idempotent upserts, cleanup/reset, and production guards.',
    delegatesTo: 'Database enforces schema compatibility and tenant namespace isolation.',
    serviceBasePath: '/api/services/seed-data',
    apiPrefixes: ['/api/services/seed-data'],
    workspaceTabs: ['seed_data'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'seed.packs', label: 'Seed Packs & Named Scenarios', description: 'Deterministic retail, restaurant, accounting-close, and outage datasets.', apiPrefixes: ['/api/services/seed-data/packs'] },
      { id: 'seed.execution', label: 'Dry-Run Preview & Idempotent Loading', description: 'Dependency-ordered loading, relationship integrity, and run reports.', apiPrefixes: ['/api/services/seed-data/runs'] },
      { id: 'seed.safety', label: 'Production Hard-Block & Safe Cleanup', description: 'Environment validation, PII-free synthetic mode, TTL, and destructive confirmation.', apiPrefixes: ['/api/services/seed-data/safety'] },
      { id: 'seed.golden', label: 'Golden Datasets & Regression Baselines', description: 'Expected analytics reconciliation totals and CI pipeline verification.', apiPrefixes: ['/api/services/seed-data/golden'] },
    ],
  },
  {
    id: 'iot',
    blueprintNumber: '30',
    isBlueprintCore: true,
    name: 'IoT — Devices, Telemetry & Edge',
    shortName: 'IoT Fleet',
    category: 'platform_data',
    description: 'Connected device registry, certificate rotation, normalized telemetry ingestion, threshold alerts, firmware rollout rings, and commands.',
    ownsResponsibility: 'Device identity/provisioning, time-series telemetry, threshold rules, firmware rings, and commands.',
    delegatesTo: 'Projects & Support receive auto-created maintenance cases on threshold breaches.',
    serviceBasePath: '/api/services/iot',
    apiPrefixes: ['/api/services/iot'],
    workspaceTabs: ['iot'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'iot.registry', label: 'Device Registry, Provisioning & Certs', description: 'Site mapping, identity lifecycle, certificate rotation, and decommissioning.', apiPrefixes: ['/api/services/iot/devices'] },
      { id: 'iot.telemetry', label: 'Telemetry Ingestion & Anomaly Detection', description: 'Normalized timestamps/units, edge buffering, clock-skew, and quality flags.', apiPrefixes: ['/api/services/iot/telemetry'] },
      { id: 'iot.alerts_maintenance', label: 'Thresholds, Alerts & Predictive Maintenance', description: 'Rule-based alerts, confidence scores, and operator-confirmed maintenance tickets.', apiPrefixes: ['/api/services/iot/alerts'] },
      { id: 'iot.firmware_commands', label: 'Signed Firmware Rings & Safe Commands', description: 'Staged OTA rollout, fleet health gating, rollback, and digital twin sync.', apiPrefixes: ['/api/services/iot/firmware'] },
    ],
  },

  // =========================================================================
  // DOMAIN 5: INDUSTRY SOLUTIONS (2 Blueprint Modules)
  // =========================================================================
  {
    id: 'education',
    blueprintNumber: '31',
    isBlueprintCore: true,
    name: 'Education & Learning Platform',
    shortName: 'Education',
    category: 'industry_solutions',
    description: 'Academic and corporate learning platform covering institutions, admissions, cohorts, timetables, assessments, gradebooks, and credentials.',
    ownsResponsibility: 'Institutions, learners/guardians, admissions, cohorts, timetables, rubrics, gradebooks, and credentials.',
    delegatesTo: 'Accounting & Billing handle fee accounting; Storage stores course media artifacts.',
    serviceBasePath: '/api/services/education',
    apiPrefixes: ['/api/services/education', '/api/lms'],
    workspaceTabs: ['education', 'lms'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'education.campus_admissions', label: 'Institutions, Learners, Guardians & Admissions', description: 'Campus records, applications, enrolments, and cohort/term setup.', apiPrefixes: ['/api/services/education/admissions'] },
      { id: 'education.courses_lms', label: 'Courses, Timetables & Academy LMS', description: 'Instructor assignment, lessons, learning paths, and SCORM/LTI delivery.', apiPrefixes: ['/api/services/education/courses', '/api/lms'], workspaceTabs: ['lms'] },
      { id: 'education.assessments', label: 'Assessments, Rubrics, Attendance & Gradebook', description: 'Attendance tracking, retake policies, grade moderation, and remediation.', apiPrefixes: ['/api/services/education/gradebook'] },
      { id: 'education.credentials_fees', label: 'Credentials, Fees & Early-Support Signals', description: 'Evidence-backed certificates, fee references, and transparent support alerts.', apiPrefixes: ['/api/services/education/credentials'] },
    ],
  },
  {
    id: 'healthcare',
    blueprintNumber: '32',
    isBlueprintCore: true,
    name: 'Healthcare & Care Coordination',
    shortName: 'Healthcare',
    category: 'industry_solutions',
    description: 'Controlled clinical administration covering patient registration, duplicate resolution, provider queues, intake, referrals, and break-glass audit.',
    ownsResponsibility: 'Patient profiles/consent, duplicate matching, intake questionnaires, queues, referrals, and break-glass logs.',
    delegatesTo: 'Booking owns base slot locks; Billing owns claims/invoice collection.',
    serviceBasePath: '/api/services/healthcare',
    apiPrefixes: ['/api/services/healthcare'],
    workspaceTabs: ['healthcare_pharma'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'healthcare.patients', label: 'Patient Registration, Consent & Duplicate Review', description: 'Identity matching with human review, guardians, and contact preferences.', apiPrefixes: ['/api/services/healthcare/patients'] },
      { id: 'healthcare.scheduling_queue', label: 'Provider Schedules, Check-In & Clinic Queue', description: 'Waitlists, clinic capacity, arrival queues, reminders, and no-show tracking.', apiPrefixes: ['/api/services/healthcare/queue'] },
      { id: 'healthcare.intake_referrals', label: 'Intake, Referrals & Care Coordination', description: 'Digital intake questionnaires, clinician triage worklists, and follow-ups.', apiPrefixes: ['/api/services/healthcare/referrals'] },
      { id: 'healthcare.records_breakglass', label: 'Document Provenance, Billing Handoff & Break-Glass', description: 'Versioned clinical docs, insurer references, and audited emergency access.', apiPrefixes: ['/api/services/healthcare/records'] },
    ],
  },

  // =========================================================================
  // DOMAIN 6: SPECIALIZED ADD-ONS (7 Retained India / Sector Platform Modules)
  // =========================================================================
  {
    id: 'pos',
    isBlueprintCore: false,
    name: 'POS Terminal (Retail Counter)',
    shortName: 'POS Terminal',
    category: 'specialized_addons',
    description: 'Dedicated counter checkout, cash-register shifts, barcode/HID scanner, and thermal receipts strictly separated from Inventory.',
    ownsResponsibility: 'Retail counter checkout, shift drawer reconciliation, and barcode receipt printing.',
    delegatesTo: 'Inventory owns warehouse stock & transfers; Commerce owns unified cross-channel pricing.',
    serviceBasePath: '/api/services/pos',
    apiPrefixes: ['/api/services/pos', '/api/erp/pos'],
    workspaceTabs: ['pos'],
    capabilityIds: ['pos.sale.complete', 'pos.shift.manage'],
    defaultEnabled: true,
    submodules: [
      { id: 'pos.checkout', label: 'Checkout & Cart Settlement', description: 'Fast retail counter billing, UPI/card/cash tender, and instant cart settlement.', apiPrefixes: ['/api/services/pos/checkout', '/api/erp/pos/sales'] },
      { id: 'pos.shifts', label: 'Shift & Cash Register Control', description: 'Open/close register shifts, float tracking, and cashier reconciliation.', apiPrefixes: ['/api/services/pos/shifts', '/api/erp/pos/shifts'] },
      { id: 'pos.scanner', label: 'Barcode & QR HID Scanner', description: 'Hardware barcode/EAN-13/QR quick-scan lookup at the counter.', apiPrefixes: ['/api/services/pos/scanner'] },
      { id: 'pos.receipts', label: 'Thermal Receipts & Refunds', description: 'GST thermal receipt printouts, exchanges, and counter refund vouchers.', apiPrefixes: ['/api/services/pos/receipts'] },
    ],
  },
  {
    id: 'billing',
    isBlueprintCore: false,
    name: 'GST Billing, Invoicing & Contracts',
    shortName: 'GST Billing',
    category: 'specialized_addons',
    description: 'GST-compliant B2B/B2C tax invoices, credit notes, UPI QR collections, proposals, and recurring retainers.',
    ownsResponsibility: 'Indian GST invoicing, e-way/credit notes, UPI collection links, and retainer schedules.',
    delegatesTo: 'Accounting owns general ledger posting; Finance owns cash-flow forecasting.',
    serviceBasePath: '/api/services/billing',
    apiPrefixes: ['/api/services/billing', '/api/erp/invoices'],
    workspaceTabs: ['billing', 'contracts'],
    capabilityIds: ['billing.invoice.issue', 'billing.payment.allocate', 'agreements.drm.manage'],
    defaultEnabled: true,
    submodules: [
      { id: 'billing.invoices', label: 'GST Tax Invoicing', description: 'CGST/SGST/IGST place-of-supply invoicing and PDF generation.', apiPrefixes: ['/api/services/billing/invoices', '/api/erp/invoices'], workspaceTabs: ['billing'] },
      { id: 'billing.payments', label: 'Payments, UPI QR & Credit Notes', description: 'Payment allocation, partial settlements, and credit-note issuance.', apiPrefixes: ['/api/services/billing/payments'] },
      { id: 'billing.contracts', label: 'Proposals, DRM & Retainers', description: 'Client proposals, recurring retainer schedules, and cryptographic DRM.', apiPrefixes: ['/api/services/billing/contracts'], workspaceTabs: ['contracts'] },
    ],
  },
  {
    id: 'compliance',
    isBlueprintCore: false,
    name: 'Statutory Compliance & Filing',
    shortName: 'Compliance',
    category: 'specialized_addons',
    description: 'India statutory compliance calendar (GST, TDS, ROC, PF/ESI), deadline alerts, priority matrix, and CSV audit exports.',
    ownsResponsibility: 'Statutory filing calendars, deadline severity tracking, and evidence logs.',
    serviceBasePath: '/api/services/compliance',
    apiPrefixes: ['/api/services/compliance'],
    workspaceTabs: ['compliance'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'compliance.calendar', label: 'Statutory Deadline Calendar', description: 'Entity-aware GSTR-1/3B, TDS, ROC, and license renewal tracking.', apiPrefixes: ['/api/services/compliance/calendar'] },
      { id: 'compliance.exports', label: 'Status Analytics & CSV Exports', description: 'Pending/completed donut breakdown and auditor-ready CSV reports.', apiPrefixes: ['/api/services/compliance/exports'] },
      { id: 'compliance.sops', label: 'Sector Regulatory Checklists', description: 'Industry-specific compliance SOPs and hallmarking/regulatory gates.', apiPrefixes: ['/api/services/compliance/sops'] },
    ],
  },
  {
    id: 'payroll',
    isBlueprintCore: false,
    name: 'Payroll & Statutory Tax',
    shortName: 'Payroll',
    category: 'specialized_addons',
    description: 'Dedicated Indian statutory payroll engine (EPF, ESI, PT, TDS), monthly payruns, and downloadable PDF payslips.',
    ownsResponsibility: 'Gross-to-net salary cycles, EPF/ESI/PT/TDS withholding, and payslip generation.',
    delegatesTo: 'HR/HCM owns employee master, attendance, and leave balances.',
    serviceBasePath: '/api/services/payroll',
    apiPrefixes: ['/api/services/payroll', '/api/hrms/payruns'],
    workspaceTabs: ['payroll'],
    capabilityIds: ['hrms.payroll.calculate'],
    defaultEnabled: true,
    submodules: [
      { id: 'payroll.runs', label: 'Monthly Payrun Calculation', description: 'Automated gross-to-net salary cycles with pro-rata attendance sync.', apiPrefixes: ['/api/services/payroll/runs', '/api/hrms/payruns'] },
      { id: 'payroll.statutory', label: 'EPF, ESI, PT & TDS Engine', description: 'Effective-dated Indian statutory deductions and employer contributions.', apiPrefixes: ['/api/services/payroll/statutory'] },
      { id: 'payroll.payslips', label: 'PDF Payslips & Tax Reports', description: 'Instant downloadable employee payslips and withholding summaries.', apiPrefixes: ['/api/services/payroll/payslips'] },
    ],
  },
  {
    id: 'social',
    isBlueprintCore: false,
    name: 'Omnichannel Social Suite',
    shortName: 'Social Suite',
    category: 'specialized_addons',
    description: 'Cross-platform social publishing, campaign scheduling, engagement inbox, and social lead capture.',
    ownsResponsibility: 'Social channel feeds, scheduled posts, and inbound social lead capture.',
    delegatesTo: 'Communication-Hub owns agent SLA inbox; CRM owns converted leads.',
    serviceBasePath: '/api/services/social',
    apiPrefixes: ['/api/services/social', '/api/social'],
    workspaceTabs: ['social'],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'social.publisher', label: 'Multi-Channel Post Publisher', description: 'Schedule and publish posts across Instagram, LinkedIn, X, and Facebook.', apiPrefixes: ['/api/services/social/publisher', '/api/social/posts'] },
      { id: 'social.inbox', label: 'Social Inbox & Lead Capture', description: 'Convert inbound social comments and DMs directly into CRM leads.', apiPrefixes: ['/api/services/social/inbox'] },
      { id: 'social.analytics', label: 'Campaign Reach & Engagement', description: 'Channel engagement trends and content performance attribution.', apiPrefixes: ['/api/services/social/analytics'] },
    ],
  },
  {
    id: 'support',
    isBlueprintCore: false,
    name: 'Support Helpdesk & RAG KB',
    shortName: 'Support Desk',
    category: 'specialized_addons',
    description: 'SLA helpdesk ticketing, RAG knowledge base search/export, and 5-tone AI reply draft generator.',
    ownsResponsibility: 'Support tickets, SLA triage, RAG knowledge sidebar, and tone-adjusted draft replies.',
    delegatesTo: 'AI-Service owns vector embeddings & LLM inference.',
    serviceBasePath: '/api/services/support',
    apiPrefixes: ['/api/services/support', '/api/support'],
    workspaceTabs: ['support'],
    capabilityIds: ['support.ticket.manage'],
    defaultEnabled: true,
    submodules: [
      { id: 'support.tickets', label: 'SLA Helpdesk & Triage', description: 'Urgency/topic auto-tagging, SLA timers, and ticket resolution.', apiPrefixes: ['/api/services/support/tickets', '/api/support/tickets'] },
      { id: 'support.rag_kb', label: 'RAG Knowledge Base & Export', description: 'Vector-indexed knowledge sidebar with feedback and JSON export.', apiPrefixes: ['/api/services/support/kb'] },
      { id: 'support.ai_drafts', label: 'AI Drafts & Tone Adjuster', description: 'RAG-grounded reply generation with 5 adjustable tone presets.', apiPrefixes: ['/api/services/support/drafts'] },
    ],
  },
  {
    id: 'verticals',
    isBlueprintCore: false,
    name: 'Industry Verticals Pack (28+)',
    shortName: 'Verticals',
    category: 'specialized_addons',
    description: 'Specialized vertical suites for Manufacturing BoM, Real Estate BOQ, Jewellery HUID, Salon/Spa, Agro/Dairy, Auto AMC, and Fleet.',
    ownsResponsibility: 'Sector-specific operational trackers and specialized vertical ledger handoffs.',
    serviceBasePath: '/api/services/verticals',
    apiPrefixes: ['/api/services/verticals', '/api/verticals'],
    workspaceTabs: [
      'verticals_hub',
      'manufacturing_bom',
      'real_estate_boq',
      'jewellery_bullion',
      'salon_studio',
      'agro_dairy',
      'auto_electronics',
      'institution_logistics',
    ],
    capabilityIds: [],
    defaultEnabled: true,
    submodules: [
      { id: 'verticals.manufacturing', label: 'Manufacturing BoM & Floor', description: 'Bill of Materials, work orders, and shop-floor utilization.', apiPrefixes: ['/api/services/verticals/manufacturing'], workspaceTabs: ['verticals_hub', 'manufacturing_bom'] },
      { id: 'verticals.real_estate', label: 'Real Estate & Construction BOQ', description: 'Project BOQ estimates, site progress milestones, and contractor billing.', apiPrefixes: ['/api/services/verticals/real-estate'], workspaceTabs: ['verticals_hub', 'real_estate_boq'] },
      { id: 'verticals.jewellery_salon', label: 'Jewellery HUID & Salon/Spa', description: 'Bullion rates, karigar ledgers, HUID tracking, and salon memberships.', apiPrefixes: ['/api/services/verticals/jewellery-salon'], workspaceTabs: ['verticals_hub', 'jewellery_bullion', 'salon_studio'] },
      { id: 'verticals.agro_auto_fleet', label: 'Agro, Auto Service & Fleet', description: 'Dairy/agro cold-chain, auto AMC job cards, and fleet/institution suites.', apiPrefixes: ['/api/services/verticals/agro-auto-fleet'], workspaceTabs: ['verticals_hub', 'agro_dairy', 'auto_electronics', 'institution_logistics'] },
    ],
  },
];

export const MODULE_MANIFEST_BY_ID: Record<ModuleServiceId, ModuleServiceManifest> =
  MODULE_SERVICE_CATALOG.reduce((acc, mod) => {
    acc[mod.id] = mod;
    return acc;
  }, {} as Record<ModuleServiceId, ModuleServiceManifest>);

export const ALL_MODULE_IDS: ModuleServiceId[] = MODULE_SERVICE_CATALOG.map((m) => m.id);

export const BLUEPRINT_32_MODULES: ModuleServiceManifest[] = MODULE_SERVICE_CATALOG.filter(
  (m) => m.isBlueprintCore
);

export const SPECIALIZED_ADDON_MODULES: ModuleServiceManifest[] = MODULE_SERVICE_CATALOG.filter(
  (m) => !m.isBlueprintCore
);

export function getModulesByDomain(domain: ModuleDomainCategory): ModuleServiceManifest[] {
  return MODULE_SERVICE_CATALOG.filter((m) => m.category === domain);
}

/**
 * Capability ID -> { moduleId, submoduleId? } binding used by executeGovernedCapability
 */
export const CAPABILITY_TO_MODULE_MAP: Record<
  string,
  { moduleId: ModuleServiceId; submoduleId?: string }
> = {
  'erp.order.create': { moduleId: 'commerce', submoduleId: 'commerce.carts_orders' },
  'pos.sale.complete': { moduleId: 'pos', submoduleId: 'pos.checkout' },
  'pos.shift.manage': { moduleId: 'pos', submoduleId: 'pos.shifts' },
  'inventory.stock.adjust': { moduleId: 'inventory', submoduleId: 'inventory.stock' },
  'procurement.po.manage': { moduleId: 'inventory', submoduleId: 'inventory.procurement' },
  'procurement.grn.receive': { moduleId: 'inventory', submoduleId: 'inventory.procurement' },
  'finance.journal.post': { moduleId: 'accounting', submoduleId: 'accounting.coa_journals' },
  'finance.ledger.read': { moduleId: 'accounting', submoduleId: 'accounting.statements' },
  'finance.budget.manage': { moduleId: 'finance', submoduleId: 'finance.budgets' },
  'billing.invoice.issue': { moduleId: 'billing', submoduleId: 'billing.invoices' },
  'billing.payment.allocate': { moduleId: 'billing', submoduleId: 'billing.payments' },
  'agreements.drm.manage': { moduleId: 'billing', submoduleId: 'billing.contracts' },
  'crm.customer.upsert': { moduleId: 'crm', submoduleId: 'crm.customer_360' },
  'crm.lead.manage': { moduleId: 'crm', submoduleId: 'crm.leads_scoring' },
  'sales.opportunity.manage': { moduleId: 'sales', submoduleId: 'sales.pipeline' },
  'comms.campaign.dispatch': { moduleId: 'gbp', submoduleId: 'gbp.posts_seo' },
  'hrms.attendance.punch': { moduleId: 'hr-hcm', submoduleId: 'hrms.attendance' },
  'hrms.employee.manage': { moduleId: 'hr-hcm', submoduleId: 'hrms.roster' },
  'hrms.payroll.calculate': { moduleId: 'payroll', submoduleId: 'payroll.runs' },
  'tasks.workitem.manage': { moduleId: 'projects', submoduleId: 'projects.tasks_views' },
  'appointments.slot.book': { moduleId: 'booking', submoduleId: 'booking.lifecycle' },
  'workflows.rule.manage': { moduleId: 'projects', submoduleId: 'projects.time_workflows' },
  'workflows.rule.execute': { moduleId: 'projects', submoduleId: 'projects.time_workflows' },
  'support.ticket.manage': { moduleId: 'support', submoduleId: 'support.tickets' },
  'ai.copilot.assist': { moduleId: 'ai-service', submoduleId: 'ai.models_routing' },
  'platform.agent.approve': { moduleId: 'multi-agent', submoduleId: 'agents.approvals' },
  'platform.backup.manage': { moduleId: 'database', submoduleId: 'database.backups_pitr' },
  'platform.storage.manage': { moduleId: 'storage', submoduleId: 'storage.objects' },
  'platform.integration.manage': { moduleId: 'integration-hub', submoduleId: 'integrations.connectors' },
};

/**
 * Curated Agency / Client Bundle Presets covering the 5 Blueprint Domains + Add-Ons.
 */
export const MODULE_BUNDLE_PRESETS: ModuleBundlePreset[] = [
  {
    id: 'full_enterprise',
    name: 'Full 32-Module Enterprise + Add-Ons',
    description: 'Enables all 32 blueprint modules across 5 domains plus all 7 specialized add-ons.',
    enabledModules: ALL_MODULE_IDS.reduce((acc, id) => {
      acc[id] = true;
      return acc;
    }, {} as Record<ModuleServiceId, boolean>),
  },
  {
    id: 'retail_pos_inventory',
    name: 'Retail, Commerce & Warehouse',
    description: 'Commerce, Ecommerce, Inventory, POS, GST Billing, Accounting, CRM, Reviews, and Analytics.',
    enabledModules: {
      commerce: true,
      ecommerce: true,
      inventory: true,
      pos: true,
      billing: true,
      accounting: true,
      finance: true,
      crm: true,
      reviews: true,
      gbp: true,
      notifications: true,
      analytics: true,
      database: true,
      storage: true,
    },
  },
  {
    id: 'restaurant_hospitality',
    name: 'Dine, Restaurant & Hospitality Suite',
    description: 'Dine QR menus, Food-Restaurant KDS/POS, Hospitality properties, Booking, Inventory, Reviews, GBP, and Finance.',
    enabledModules: {
      dine: true,
      'food-restaurant': true,
      hospitality: true,
      booking: true,
      inventory: true,
      reviews: true,
      gbp: true,
      accounting: true,
      finance: true,
      'hr-hcm': true,
      notifications: true,
      surveys: true,
      analytics: true,
    },
  },
  {
    id: 'digital_service_agency',
    name: 'B2B Revenue, Content & Agency Ops',
    description: 'CRM, Sales, Projects, Onboarding, CMS, Landing-CMS, Comm-Hub, AI-Service, Multi-Agent, and Analytics.',
    enabledModules: {
      crm: true,
      sales: true,
      projects: true,
      onboarding: true,
      cms: true,
      'landing-cms': true,
      customization: true,
      'communication-hub': true,
      notifications: true,
      surveys: true,
      'ai-service': true,
      'multi-agent': true,
      analytics: true,
      'integration-hub': true,
      accounting: true,
      finance: true,
      billing: true,
      social: true,
    },
  },
  {
    id: 'campus_healthcare',
    name: 'Education & Healthcare Solutions',
    description: 'Education campus, Healthcare clinical workflows, Booking, Onboarding, HR/HCM, Compliance, Storage, and Analytics.',
    enabledModules: {
      education: true,
      healthcare: true,
      booking: true,
      onboarding: true,
      'hr-hcm': true,
      payroll: true,
      accounting: true,
      billing: true,
      compliance: true,
      notifications: true,
      'communication-hub': true,
      surveys: true,
      storage: true,
      database: true,
      analytics: true,
    },
  },
];

export function buildDefaultAgencyModulesMap(enabledByDefault = true): Record<ModuleServiceId, ModuleToggleState> {
  const result = {} as Record<ModuleServiceId, ModuleToggleState>;
  for (const mod of MODULE_SERVICE_CATALOG) {
    const submodules: Record<string, boolean> = {};
    for (const sub of mod.submodules) {
      submodules[sub.id] = enabledByDefault ? mod.defaultEnabled : false;
    }
    result[mod.id] = {
      enabled: enabledByDefault ? mod.defaultEnabled : false,
      submodules,
    };
  }
  return result;
}

export function buildModuleMapFromPreset(
  preset: ModuleBundlePreset
): Record<ModuleServiceId, ModuleToggleState> {
  const result = {} as Record<ModuleServiceId, ModuleToggleState>;
  for (const mod of MODULE_SERVICE_CATALOG) {
    const rule = preset.enabledModules[mod.id];
    const modEnabled = Array.isArray(rule) ? rule.length > 0 : Boolean(rule);
    const submodules: Record<string, boolean> = {};
    for (const sub of mod.submodules) {
      if (Array.isArray(rule)) {
        submodules[sub.id] = rule.includes(sub.id);
      } else {
        submodules[sub.id] = modEnabled;
      }
    }
    result[mod.id] = { enabled: modEnabled, submodules };
  }
  return result;
}

export function buildDefaultAgencyModulePolicy(
  agencyId: string,
  updatedBy = 'system'
): AgencyModulePolicy {
  return {
    id: `agency-policy:${agencyId}`,
    agencyId,
    modules: buildDefaultAgencyModulesMap(true),
    version: 1,
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
}

export function buildEmptyClientModuleOverride(
  client: Pick<AgencyClientRecord, 'id' | 'agencyId' | 'tenantId'>,
  updatedBy = 'system'
): ClientModuleOverride {
  return {
    id: `client-override:${client.id}`,
    clientId: client.id,
    tenantId: client.tenantId,
    agencyId: client.agencyId,
    modules: {},
    version: 1,
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Pure helper: bulk-toggle every module + submodule within a single domain on an Agency policy.
 */
export function applyDomainBulkToggleToPolicy(
  currentModules: Record<ModuleServiceId, ModuleToggleState>,
  domain: ModuleDomainCategory,
  enabled: boolean
): Record<ModuleServiceId, ModuleToggleState> {
  const next = { ...currentModules };
  for (const mod of getModulesByDomain(domain)) {
    const submodules: Record<string, boolean> = {};
    for (const sub of mod.submodules) {
      submodules[sub.id] = enabled;
    }
    next[mod.id] = { enabled, submodules };
  }
  return next;
}

/**
 * Pure helper: bulk-toggle every module + submodule within a single domain on a Client override map,
 * respecting the Agency ceiling (only writes overrides for modules allowed by the Agency).
 */
export function applyDomainBulkToggleToOverride(
  currentOverrides: Partial<Record<ModuleServiceId, SparseModuleOverride>>,
  agencyModules: Record<ModuleServiceId, ModuleToggleState>,
  domain: ModuleDomainCategory,
  enabled: boolean
): Partial<Record<ModuleServiceId, SparseModuleOverride>> {
  const next = { ...currentOverrides };
  for (const mod of getModulesByDomain(domain)) {
    const agencyMod = agencyModules[mod.id];
    if (!agencyMod?.enabled) continue;
    const submodules: Record<string, boolean> = {};
    for (const sub of mod.submodules) {
      if (agencyMod.submodules?.[sub.id] !== false) {
        submodules[sub.id] = enabled;
      }
    }
    next[mod.id] = { enabled, submodules };
  }
  return next;
}

/**
 * Deterministic entitlement resolver enforcing:
 *   Agency Ceiling + Per-Client Overrides
 *
 * - If Agency disables a module or submodule -> effective is ALWAYS false (locked by ceiling),
 *   while preserving any saved client override so re-enabling at Agency level restores client intent.
 * - If Agency allows a module -> effective = clientOverride ?? true.
 */
export function resolveEffectiveModuleEntitlements(params: {
  agency: Pick<AgencyRecord, 'id' | 'name'>;
  client: Pick<AgencyClientRecord, 'id' | 'name' | 'tenantId'>;
  agencyPolicy: AgencyModulePolicy;
  clientOverride?: ClientModuleOverride | null;
}): EffectiveEntitlementsSnapshot {
  const { agency, client, agencyPolicy, clientOverride } = params;
  const resolvedModules = {} as Record<ModuleServiceId, EffectiveModuleState>;
  let enabledModuleCount = 0;

  for (const manifest of MODULE_SERVICE_CATALOG) {
    const agencyMod = agencyPolicy.modules?.[manifest.id];
    const agencyAllowed = agencyMod ? Boolean(agencyMod.enabled) : manifest.defaultEnabled;
    const clientMod = clientOverride?.modules?.[manifest.id];
    const clientModOverride =
      typeof clientMod?.enabled === 'boolean' ? clientMod.enabled : undefined;

    let effectiveEnabled: boolean;
    let source: EntitlementSource;
    if (!agencyAllowed) {
      effectiveEnabled = false;
      source = 'blocked_by_agency_ceiling';
    } else if (clientModOverride !== undefined) {
      effectiveEnabled = clientModOverride;
      source = 'client_override';
    } else {
      effectiveEnabled = true;
      source = 'agency_default';
    }

    if (effectiveEnabled) enabledModuleCount += 1;

    const resolvedSubs: Record<string, EffectiveSubmoduleState> = {};
    let enabledSubCount = 0;

    for (const sub of manifest.submodules) {
      const agencySubAllowed =
        agencyAllowed &&
        (agencyMod?.submodules?.[sub.id] !== undefined
          ? Boolean(agencyMod.submodules[sub.id])
          : true);

      const clientSubOverride =
        typeof clientMod?.submodules?.[sub.id] === 'boolean'
          ? clientMod.submodules[sub.id]
          : undefined;

      let subEffective: boolean;
      let subSource: EntitlementSource;

      if (!agencySubAllowed) {
        subEffective = false;
        subSource = 'blocked_by_agency_ceiling';
      } else if (!effectiveEnabled) {
        subEffective = false;
        subSource = 'client_override';
      } else if (clientSubOverride !== undefined) {
        subEffective = clientSubOverride;
        subSource = 'client_override';
      } else {
        subEffective = true;
        subSource = 'agency_default';
      }

      if (subEffective) enabledSubCount += 1;

      resolvedSubs[sub.id] = {
        id: sub.id,
        label: sub.label,
        agencyAllowed: agencySubAllowed,
        clientOverride: clientSubOverride,
        effectiveEnabled: subEffective,
        source: subSource,
      };
    }

    resolvedModules[manifest.id] = {
      moduleId: manifest.id,
      name: manifest.name,
      category: manifest.category,
      agencyAllowed,
      clientOverride: clientModOverride,
      effectiveEnabled,
      source,
      enabledSubmoduleCount: enabledSubCount,
      totalSubmoduleCount: manifest.submodules.length,
      submodules: resolvedSubs,
    };
  }

  return {
    agencyId: agency.id,
    agencyName: agency.name,
    clientId: client.id,
    clientName: client.name,
    tenantId: client.tenantId,
    resolvedAt: new Date().toISOString(),
    agencyPolicyVersion: agencyPolicy.version || 1,
    clientOverrideVersion: clientOverride?.version || 0,
    enabledModuleCount,
    totalModuleCount: MODULE_SERVICE_CATALOG.length,
    modules: resolvedModules,
  };
}

/**
 * Checks whether a specific module (and optional submodule) is enabled in a resolved snapshot.
 */
export function checkModuleEntitlement(
  snapshot: EffectiveEntitlementsSnapshot,
  moduleId: ModuleServiceId,
  submoduleId?: string
): {
  allowed: boolean;
  reason?: string;
  blockedBy?: 'agency_ceiling' | 'client_override';
} {
  const mod = snapshot.modules[moduleId];
  if (!mod) {
    return { allowed: false, reason: `Unknown module '${moduleId}'.` };
  }

  if (!mod.effectiveEnabled) {
    const blockedBy = !mod.agencyAllowed ? 'agency_ceiling' : 'client_override';
    return {
      allowed: false,
      blockedBy,
      reason:
        blockedBy === 'agency_ceiling'
          ? `Module '${mod.name}' is disabled at the Agency level (${snapshot.agencyName}).`
          : `Module '${mod.name}' is disabled for client workspace '${snapshot.clientName}'.`,
    };
  }

  if (submoduleId) {
    const sub = mod.submodules[submoduleId];
    if (!sub) {
      return {
        allowed: false,
        reason: `Unknown submodule '${submoduleId}' under module '${moduleId}'.`,
      };
    }
    if (!sub.effectiveEnabled) {
      const blockedBy = !sub.agencyAllowed ? 'agency_ceiling' : 'client_override';
      return {
        allowed: false,
        blockedBy,
        reason:
          blockedBy === 'agency_ceiling'
            ? `Submodule '${sub.label}' is disabled at the Agency level (${snapshot.agencyName}).`
            : `Submodule '${sub.label}' is disabled for client workspace '${snapshot.clientName}'.`,
      };
    }
  }

  return { allowed: true };
}

/**
 * Maps a BusinessOsTabId to its owning module and (if applicable) specific submodule.
 */
export function getModuleBindingForWorkspaceTab(
  tabId: string
): { moduleId: ModuleServiceId; submoduleId?: string } | null {
  if (SYSTEM_REQUIRED_TABS.has(tabId)) return null;

  for (const mod of MODULE_SERVICE_CATALOG) {
    for (const sub of mod.submodules) {
      if (sub.workspaceTabs?.includes(tabId)) {
        return { moduleId: mod.id, submoduleId: sub.id };
      }
    }
    if (mod.workspaceTabs.includes(tabId)) {
      return { moduleId: mod.id };
    }
  }
  return null;
}

/**
 * Returns true if a given workspace tab should be visible & accessible under the snapshot.
 */
export function isWorkspaceTabEntitled(
  tabId: string,
  snapshot: EffectiveEntitlementsSnapshot | null | undefined
): boolean {
  if (SYSTEM_REQUIRED_TABS.has(tabId)) return true;
  if (!snapshot) return true;
  const binding = getModuleBindingForWorkspaceTab(tabId);
  if (!binding) return true;
  return checkModuleEntitlement(snapshot, binding.moduleId, binding.submoduleId).allowed;
}

/**
 * Returns the list of enabled submodule IDs for a given module.
 */
export function getEnabledSubmoduleIds(
  moduleId: ModuleServiceId,
  snapshot: EffectiveEntitlementsSnapshot | null | undefined
): string[] {
  const manifest = MODULE_MANIFEST_BY_ID[moduleId];
  if (!manifest) return [];
  if (!snapshot) return manifest.submodules.map((s) => s.id);
  const mod = snapshot.modules[moduleId];
  if (!mod || !mod.effectiveEnabled) return [];
  return Object.values(mod.submodules)
    .filter((s) => s.effectiveEnabled)
    .map((s) => s.id);
}
