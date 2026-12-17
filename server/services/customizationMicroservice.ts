import crypto from 'crypto';
import { Router } from 'express';
import { persistence } from '../persistence';
import {
  requireModuleEntitlement,
  resolveEffectiveEntitlementsForTenant,
} from './moduleEntitlementService';
import { listAllModuleCustomizations } from './blueprintDomainService';
import {
  checkUpgradeCompatibility,
  computeConfigDiff,
  ConfigAuditEntry,
  ConfigVersionSnapshot,
  CustomFieldDefinition,
  detectConfigDrift,
  evaluateFeatureFlag,
  executeSandboxedRules,
  ExtensionPointConfig,
  FeatureFlagConfig,
  isSafeWebhookUrl,
  MigrationPlanRecord,
  SandboxedBusinessRule,
  sanitizeImportedObject,
  TenantCustomizationConfig,
  validateCustomizationSchema,
} from './customizationIntelligenceEngine';

// ============================================================================
// Customization (#21) — Isolated Microservice Router (`/api/services/customization/*`)
// Single-owner bucket: `customizationData` (owned by `landing-experience` manifest)
// ============================================================================

function listCustomKind<T extends { id: string; tenantId: string; kind: string }>(
  tenantId: string,
  kind: string
): T[] {
  return persistence
    .listByTenant<T>('customizationData', tenantId)
    .filter((r) => r.kind === kind);
}

function buildBaselineCustomizationConfig(tenantId: string): TenantCustomizationConfig {
  const nowIso = new Date().toISOString();
  return {
    id: `cust-live-${tenantId}`,
    tenantId,
    kind: 'live_config',
    schemaVersion: '2.1.0',
    configVersion: 1,
    branding: {
      brandName: 'Succezo Enterprise Workspace',
      logoUrl: '/assets/brand-logo.svg',
      faviconUrl: '/assets/favicon.ico',
      supportEmail: 'support@workspace.local',
      legalFooter: '© 2026 Enterprise Operations Platform. All rights reserved.',
    },
    theme: {
      primaryHex: '#2563EB',
      secondaryHex: '#0D9488',
      accentHex: '#F97316',
      defaultMode: 'dark',
      density: 'comfortable',
      borderRadiusPx: 10,
    },
    localization: {
      language: 'en-US',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      dateFormat: 'YYYY-MM-DD',
    },
    terminology: {
      customer: 'Client Account',
      deal: 'Opportunity',
      booking: 'Reservation',
      ticket: 'Support Case',
    },
    layouts: {
      formSections: {
        opportunity: ['Core Details', 'Qualification & MEDDIC', 'Commercial Terms'],
        customer: ['Account Identity', 'Billing & Tax', 'Contacts'],
      },
      tableColumns: {
        opportunities: ['title', 'stage', 'amount', 'owner', 'closeDate'],
        customers: ['name', 'segment', 'lifetimeValue', 'status'],
      },
      navigationOrder: ['overview', 'crm', 'sales', 'ecommerce', 'bookings', 'cms', 'landing_cms', 'customization', 'surveys'],
      hiddenNavItems: [],
      dashboardWidgets: ['revenue_pipeline', 'active_bookings', 'nps_score', 'content_health'],
      dashboardRefreshSec: 60,
    },
    customFields: [
      {
        id: 'cf-gstin',
        entity: 'customer',
        key: 'tax_registration_id',
        label: 'Tax Registration / GSTIN',
        type: 'text',
        required: false,
        validationRule: { minLength: 8, maxLength: 20, errorMessage: 'Tax ID must be 8–20 alphanumeric characters.' },
        visibilityCondition: { field: 'account_type', operator: 'eq', value: 'enterprise' },
      },
      {
        id: 'cf-deal-tier',
        entity: 'opportunity',
        key: 'approval_tier',
        label: 'Commercial Approval Tier',
        type: 'select',
        required: true,
        options: ['Standard', 'Director', 'CFO'],
      },
      {
        id: 'cf-discount',
        entity: 'opportunity',
        key: 'requested_discount_pct',
        label: 'Requested Discount (%)',
        type: 'number',
        required: false,
        validationRule: { min: 0, max: 50, errorMessage: 'Discount cannot exceed 50%.' },
      },
    ],
    rules: [
      {
        id: 'rule-high-discount',
        name: 'Require CFO Sign-off Above 20% Discount',
        entity: 'opportunity',
        enabled: true,
        priority: 1,
        logic: 'all',
        conditions: [{ field: 'requested_discount_pct', operator: 'gt', value: 20 }],
        action: {
          type: 'require_field',
          targetField: 'cfo_justification',
          message: 'Discounts above 20% require CFO justification.',
        },
      },
      {
        id: 'rule-block-excessive',
        name: 'Block Unapproved Discount Over 40%',
        entity: 'opportunity',
        enabled: true,
        priority: 2,
        logic: 'all',
        conditions: [{ field: 'requested_discount_pct', operator: 'gt', value: 40 }],
        action: {
          type: 'block_save',
          targetField: 'requested_discount_pct',
          message: 'Discounts exceeding 40% are blocked by tenant commercial policy.',
        },
      },
    ],
    featureFlags: [
      {
        id: 'ff-ai-copilot',
        key: 'ai_pipeline_hygiene',
        name: 'AI Pipeline Hygiene Recommendations',
        description: 'Enables proactive deal risk nudges across sales workspaces.',
        enabled: true,
        killSwitchActive: false,
        rolloutPercent: 50,
        targetCohorts: ['enterprise_early_access', 'internal_qa'],
        updatedAt: nowIso,
      },
      {
        id: 'ff-headless-edge',
        key: 'cms_edge_personalization',
        name: 'CMS Edge Segment Personalization',
        description: 'Serves approved-segment overrides directly at headless CDN edge.',
        enabled: true,
        killSwitchActive: false,
        rolloutPercent: 25,
        targetCohorts: ['enterprise_early_access'],
        updatedAt: nowIso,
      },
    ],
    cohorts: [
      { key: 'enterprise_early_access', name: 'Enterprise Early Access', criteria: 'Plan = Enterprise & opted into beta ring', memberTenants: [tenantId, 'acme-global'] },
      { key: 'internal_qa', name: 'Internal QA Ring', criteria: 'Staff operator preview accounts', memberTenants: [tenantId] },
      { key: 'apac_pilot', name: 'APAC Regional Pilot', criteria: 'Timezone in Asia/* & currency INR/SGD', memberTenants: [tenantId] },
    ],
    extensionPoints: [
      {
        id: 'ext-crm-sync',
        name: 'Approved ERP Order Webhook',
        type: 'webhook',
        triggerEvent: 'commerce.order.confirmed',
        endpointUrl: 'https://hooks.enterprise-partner.example/v1/orders',
        payloadTemplate: '{"event":"{{eventType}}","tenantId":"{{tenantId}}","orderId":"{{orderId}}"}',
        approved: true,
        enabled: true,
        updatedAt: nowIso,
      },
      {
        id: 'ext-quote-tpl',
        name: 'Branded Executive Quote Template',
        type: 'template',
        triggerEvent: 'sales.proposal.generated',
        payloadTemplate: 'Proposal {{proposalNumber}} prepared for {{customerName}}',
        approved: true,
        enabled: true,
        updatedAt: nowIso,
      },
    ],
    executionLimits: {
      maxRulesPerEval: 25,
      maxConditionsPerRule: 10,
      maxExecutionMs: 50,
    },
    updatedBy: 'platform-bootstrap',
    updatedAt: nowIso,
  };
}

function ensureSeededCustomizationData(tenantId: string): TenantCustomizationConfig {
  const existing = persistence.getInTenant<TenantCustomizationConfig>(
    'customizationData',
    tenantId,
    `cust-live-${tenantId}`
  );
  if (existing && existing.tenantId === tenantId) return existing;

  const base = buildBaselineCustomizationConfig(tenantId);
  persistence.upsertInTenant('customizationData', base);

  const v1: ConfigVersionSnapshot = {
    id: `cust-ver-${tenantId}-1`,
    tenantId,
    kind: 'config_version',
    version: 1,
    schemaVersion: base.schemaVersion,
    label: 'v1 Initial Tenant Baseline',
    savedBy: 'platform-bootstrap',
    savedAt: base.updatedAt,
    snapshot: JSON.parse(JSON.stringify(base)),
  };
  persistence.upsertInTenant('customizationData', v1);

  const plan: MigrationPlanRecord = {
    id: `cust-mig-${tenantId}-210-220`,
    tenantId,
    kind: 'migration_plan',
    fromSchemaVersion: '2.1.0',
    toSchemaVersion: '2.2.0',
    status: 'planned',
    steps: [
      { order: 1, operation: 'validate_hex_tokens', targetPath: 'theme.*', reversible: true },
      { order: 2, operation: 'backfill_rule_priority', targetPath: 'rules[].priority', reversible: true },
      { order: 3, operation: 'upgrade_schema_marker', targetPath: 'schemaVersion', reversible: true },
    ],
    createdAt: base.updatedAt,
  };
  persistence.upsertInTenant('customizationData', plan);

  const audit: ConfigAuditEntry = {
    id: `cust-aud-${crypto.randomBytes(4).toString('hex')}`,
    tenantId,
    kind: 'config_audit',
    action: 'config.initialized',
    actor: 'platform-bootstrap',
    summary: 'Initialized governed tenant customization baseline v1',
    diffCount: 0,
    timestamp: base.updatedAt,
  };
  persistence.upsertInTenant('customizationData', audit);
  return base;
}

function commitConfigVersion(
  tenantId: string,
  prev: TenantCustomizationConfig,
  next: TenantCustomizationConfig,
  actor: string,
  action: string,
  label: string
): { saved: TenantCustomizationConfig; versionRecord: ConfigVersionSnapshot; diffCount: number } {
  const nowIso = new Date().toISOString();
  const diffs = computeConfigDiff(prev as Record<string, unknown>, next as Record<string, unknown>);
  const nextVerNum = (prev.configVersion || 1) + 1;
  const saved: TenantCustomizationConfig = {
    ...next,
    id: `cust-live-${tenantId}`,
    tenantId,
    kind: 'live_config',
    configVersion: nextVerNum,
    updatedBy: actor,
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('customizationData', saved);

  const versionRecord: ConfigVersionSnapshot = {
    id: `cust-ver-${tenantId}-${nextVerNum}`,
    tenantId,
    kind: 'config_version',
    version: nextVerNum,
    schemaVersion: saved.schemaVersion,
    label,
    savedBy: actor,
    savedAt: nowIso,
    snapshot: JSON.parse(JSON.stringify(saved)),
  };
  persistence.upsertInTenant('customizationData', versionRecord);

  const audit: ConfigAuditEntry = {
    id: `cust-aud-${crypto.randomBytes(4).toString('hex')}`,
    tenantId,
    kind: 'config_audit',
    action,
    actor,
    summary: `${label} (${diffs.length} field change${diffs.length === 1 ? '' : 's'})`,
    diffCount: diffs.length,
    timestamp: nowIso,
  };
  persistence.upsertInTenant('customizationData', audit);

  return { saved, versionRecord, diffCount: diffs.length };
}

export function attachCustomizationMicroserviceRoutes(router: Router): void {
  // Unified Overview
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const live = ensureSeededCustomizationData(tenantId);
    const baseline = buildBaselineCustomizationConfig(tenantId);
    const versions = listCustomKind<ConfigVersionSnapshot>(tenantId, 'config_version').sort(
      (a, b) => b.version - a.version
    );
    const auditLogs = listCustomKind<ConfigAuditEntry>(tenantId, 'config_audit')
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 40);
    const migrationPlans = listCustomKind<MigrationPlanRecord>(tenantId, 'migration_plan');
    const entitlements = resolveEffectiveEntitlementsForTenant(tenantId);
    const perModuleCustomizations = listAllModuleCustomizations(tenantId);
    const drift = detectConfigDrift(live, baseline);
    const schemaCheck = validateCustomizationSchema(live);
    const upgradeCheck = checkUpgradeCompatibility(live, '2.5.0');

    return res.json({
      ok: true,
      tenantId,
      config: live,
      versions,
      auditLogs,
      migrationPlans,
      entitlements,
      perModuleCustomizationCount: Object.keys(perModuleCustomizations).length,
      drift,
      schemaCheck,
      upgradeCheck,
    });
  });

  // ==========================================================================
  // SUBMODULE 1: `custom.branding_theme` — Branding, Theme, Localization, Terminology, Layouts
  // ==========================================================================

  router.put(
    '/branding',
    requireModuleEntitlement('customization', 'custom.branding_theme'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const body = sanitizeImportedObject(req.body || {}) as Record<string, any>;

      const candidate: TenantCustomizationConfig = {
        ...current,
        branding: body.branding ? { ...current.branding, ...body.branding } : current.branding,
        theme: body.theme ? { ...current.theme, ...body.theme } : current.theme,
        localization: body.localization ? { ...current.localization, ...body.localization } : current.localization,
        terminology: body.terminology && typeof body.terminology === 'object'
          ? { ...current.terminology, ...body.terminology }
          : current.terminology,
        layouts: body.layouts ? { ...current.layouts, ...body.layouts } : current.layouts,
      };

      const validation = validateCustomizationSchema(candidate);
      if (!validation.valid) {
        return res.status(422).json({
          code: 'SCHEMA_VALIDATION_FAILED',
          error: validation.errors[0].message,
          errors: validation.errors,
        });
      }

      const actor = req.auth?.email || req.auth?.uid || 'tenant-admin';
      const committed = commitConfigVersion(
        tenantId,
        current,
        candidate,
        actor,
        'branding.updated',
        String(body.changeLabel || 'Updated branding, theme, terminology & layouts')
      );
      return res.json({ ok: true, config: committed.saved, version: committed.versionRecord });
    }
  );

  // Live Form, Table, Navigation & Dashboard Layout Studio
  router.put(
    '/layouts',
    requireModuleEntitlement('customization', 'custom.branding_theme'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const body = sanitizeImportedObject(req.body || {}) as Record<string, any>;

      const nextLayouts = {
        ...current.layouts,
        formSections:
          body.formSections && typeof body.formSections === 'object'
            ? { ...current.layouts.formSections, ...body.formSections }
            : current.layouts.formSections,
        tableColumns:
          body.tableColumns && typeof body.tableColumns === 'object'
            ? { ...current.layouts.tableColumns, ...body.tableColumns }
            : current.layouts.tableColumns,
        navigationOrder: Array.isArray(body.navigationOrder)
          ? body.navigationOrder.map(String)
          : current.layouts.navigationOrder,
        hiddenNavItems: Array.isArray(body.hiddenNavItems)
          ? body.hiddenNavItems.map(String)
          : current.layouts.hiddenNavItems,
        dashboardWidgets: Array.isArray(body.dashboardWidgets)
          ? body.dashboardWidgets.map(String)
          : current.layouts.dashboardWidgets,
        dashboardRefreshSec:
          body.dashboardRefreshSec !== undefined
            ? Math.max(10, Math.min(3600, Number(body.dashboardRefreshSec)))
            : current.layouts.dashboardRefreshSec,
      };

      const candidate: TenantCustomizationConfig = {
        ...current,
        layouts: nextLayouts,
      };
      const validation = validateCustomizationSchema(candidate);
      if (!validation.valid) {
        return res.status(422).json({
          code: 'LAYOUT_SCHEMA_INVALID',
          error: validation.errors[0].message,
          errors: validation.errors,
        });
      }

      const actor = req.auth?.email || req.auth?.uid || 'layout-admin';
      const committed = commitConfigVersion(
        tenantId,
        current,
        candidate,
        actor,
        'layouts.updated',
        String(body.changeLabel || 'Updated Form, Table, Navigation & Dashboard layouts')
      );
      return res.json({ ok: true, layouts: committed.saved.layouts, config: committed.saved, version: committed.versionRecord });
    }
  );

  // ==========================================================================
  // SUBMODULE 2: `custom.fields_rules` — Custom Fields, Conditional Visibility, Validation Rules, Sandboxed Dry-Run & Extension Points
  // ==========================================================================

  router.post(
    '/fields',
    requireModuleEntitlement('customization', 'custom.fields_rules'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const body = sanitizeImportedObject(req.body || {}) as Record<string, any>;

      const field: CustomFieldDefinition = {
        id: `cf-${crypto.randomBytes(4).toString('hex')}`,
        entity: String(body.entity || 'customer').trim().toLowerCase(),
        key: String(body.key || '').trim().toLowerCase(),
        label: String(body.label || '').trim(),
        type: body.type || 'text',
        required: Boolean(body.required),
        options: Array.isArray(body.options) ? body.options.map(String) : undefined,
        validationRule: body.validationRule && typeof body.validationRule === 'object' ? body.validationRule : undefined,
        visibilityCondition: body.visibilityCondition && typeof body.visibilityCondition === 'object'
          ? body.visibilityCondition
          : undefined,
      };

      const candidate: TenantCustomizationConfig = {
        ...current,
        customFields: [...current.customFields, field],
      };
      const validation = validateCustomizationSchema(candidate);
      if (!validation.valid) {
        return res.status(422).json({
          code: 'SCHEMA_VALIDATION_FAILED',
          error: validation.errors[0].message,
          errors: validation.errors,
        });
      }
      const actor = req.auth?.email || req.auth?.uid || 'tenant-admin';
      const committed = commitConfigVersion(
        tenantId,
        current,
        candidate,
        actor,
        'custom_field.created',
        `Added custom field ${field.entity}.${field.key}`
      );
      return res.status(201).json({ ok: true, field, config: committed.saved });
    }
  );

  router.post(
    '/fields/rules',
    requireModuleEntitlement('customization', 'custom.fields_rules'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const body = sanitizeImportedObject(req.body || {}) as Record<string, any>;

      const rule: SandboxedBusinessRule = {
        id: `rule-${crypto.randomBytes(4).toString('hex')}`,
        name: String(body.name || 'Custom Rule').trim(),
        entity: String(body.entity || 'opportunity').trim().toLowerCase(),
        enabled: body.enabled !== false,
        priority: Number(body.priority || current.rules.length + 1),
        logic: body.logic === 'any' ? 'any' : 'all',
        conditions: Array.isArray(body.conditions) ? body.conditions : [],
        action: body.action || { type: 'require_field', targetField: 'notes' },
      };

      const candidate: TenantCustomizationConfig = {
        ...current,
        rules: [...current.rules, rule],
      };
      const validation = validateCustomizationSchema(candidate);
      if (!validation.valid) {
        return res.status(422).json({
          code: 'SCHEMA_VALIDATION_FAILED',
          error: validation.errors[0].message,
          errors: validation.errors,
        });
      }
      const actor = req.auth?.email || req.auth?.uid || 'tenant-admin';
      const committed = commitConfigVersion(
        tenantId,
        current,
        candidate,
        actor,
        'rule.created',
        `Added sandboxed rule "${rule.name}"`
      );
      return res.status(201).json({ ok: true, rule, config: committed.saved });
    }
  );

  // Sandboxed Rule Execution & Dry-Run Testing with Explainable Outcomes
  router.post(
    '/fields/rules/dry-run',
    requireModuleEntitlement('customization', 'custom.fields_rules'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const entity = String(req.body?.entity || 'opportunity').trim().toLowerCase();
      const payload =
        req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {};
      const customLimits = req.body?.limits || current.executionLimits;

      const result = executeSandboxedRules({
        entity,
        payload,
        customFields: current.customFields,
        rules: current.rules,
        limits: customLimits,
      });
      return res.json({ ok: true, dryRun: true, result });
    }
  );

  // Extension Points (Webhooks with SSRF protection, Actions, Templates)
  router.post(
    '/fields/extensions',
    requireModuleEntitlement('customization', 'custom.fields_rules'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const body = sanitizeImportedObject(req.body || {}) as Record<string, any>;
      const type = ['webhook', 'action', 'template'].includes(body.type) ? body.type : 'webhook';

      if (type === 'webhook') {
        const urlCheck = isSafeWebhookUrl(body.endpointUrl);
        if (!urlCheck.safe) {
          return res.status(422).json({
            code: 'UNSAFE_WEBHOOK_URL',
            error: urlCheck.reason || 'Webhook URL rejected by security policy.',
          });
        }
      }

      const ext: ExtensionPointConfig = {
        id: `ext-${crypto.randomBytes(4).toString('hex')}`,
        name: String(body.name || 'Custom Extension').trim(),
        type,
        triggerEvent: String(body.triggerEvent || 'crm.lead.created').trim(),
        endpointUrl: type === 'webhook' ? String(body.endpointUrl).trim() : undefined,
        payloadTemplate: typeof body.payloadTemplate === 'string' ? body.payloadTemplate : undefined,
        approved: body.approved !== false,
        enabled: body.enabled !== false,
        updatedAt: new Date().toISOString(),
      };

      const candidate: TenantCustomizationConfig = {
        ...current,
        extensionPoints: [...current.extensionPoints, ext],
      };
      const actor = req.auth?.email || req.auth?.uid || 'tenant-admin';
      const committed = commitConfigVersion(
        tenantId,
        current,
        candidate,
        actor,
        'extension.created',
        `Registered extension "${ext.name}" (${ext.type})`
      );
      return res.status(201).json({ ok: true, extension: ext, config: committed.saved });
    }
  );

  // ==========================================================================
  // SUBMODULE 3: `custom.flags_rollout` — Feature Flags, Staged Rollout, Cohorts & Instant Kill Switches
  // ==========================================================================

  router.post(
    '/flags',
    requireModuleEntitlement('customization', 'custom.flags_rollout'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const body = sanitizeImportedObject(req.body || {}) as Record<string, any>;
      const key = String(body.key || '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
      if (!key) return res.status(400).json({ error: 'Feature flag key is required.' });

      const nowIso = new Date().toISOString();
      const existingIdx = current.featureFlags.findIndex((f) => f.key === key);
      const flag: FeatureFlagConfig = {
        id: existingIdx >= 0 ? current.featureFlags[existingIdx].id : `ff-${crypto.randomBytes(4).toString('hex')}`,
        key,
        name: String(body.name || key).trim(),
        description: String(body.description || '').trim(),
        enabled: body.enabled !== false,
        killSwitchActive: Boolean(body.killSwitchActive),
        killSwitchReason: typeof body.killSwitchReason === 'string' ? body.killSwitchReason : undefined,
        rolloutPercent: Math.max(0, Math.min(100, Number(body.rolloutPercent ?? 100))),
        targetCohorts: Array.isArray(body.targetCohorts) ? body.targetCohorts.map(String) : [],
        updatedAt: nowIso,
      };

      const nextFlags = [...current.featureFlags];
      if (existingIdx >= 0) nextFlags[existingIdx] = flag;
      else nextFlags.push(flag);

      const actor = req.auth?.email || req.auth?.uid || 'release-admin';
      const committed = commitConfigVersion(
        tenantId,
        current,
        { ...current, featureFlags: nextFlags },
        actor,
        'feature_flag.saved',
        `Configured feature flag "${flag.key}" (${flag.rolloutPercent}% rollout)`
      );
      return res.status(existingIdx >= 0 ? 200 : 201).json({ ok: true, flag, config: committed.saved });
    }
  );

  // Instant Kill Switch Toggle
  router.post(
    '/flags/:flagKey/kill-switch',
    requireModuleEntitlement('customization', 'custom.flags_rollout'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const flagKey = String(req.params.flagKey || '');
      const idx = current.featureFlags.findIndex((f) => f.key === flagKey);
      if (idx < 0) return res.status(404).json({ error: `Feature flag "${flagKey}" not found.` });

      const active = Boolean(req.body?.active);
      const reason = String(req.body?.reason || (active ? 'Emergency kill switch engaged' : 'Kill switch cleared'));
      const nextFlags = current.featureFlags.map((f, i) =>
        i === idx
          ? { ...f, killSwitchActive: active, killSwitchReason: active ? reason : undefined, updatedAt: new Date().toISOString() }
          : f
      );

      const actor = req.auth?.email || req.auth?.uid || 'incident-commander';
      const committed = commitConfigVersion(
        tenantId,
        current,
        { ...current, featureFlags: nextFlags },
        actor,
        active ? 'kill_switch.engaged' : 'kill_switch.cleared',
        `${active ? 'Engaged' : 'Cleared'} kill switch on "${flagKey}": ${reason}`
      );
      return res.json({ ok: true, flag: nextFlags[idx], config: committed.saved });
    }
  );

  // Evaluate Feature Flag for Subject / Cohort
  router.post(
    '/flags/:flagKey/evaluate',
    requireModuleEntitlement('customization', 'custom.flags_rollout'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const flag = current.featureFlags.find((f) => f.key === String(req.params.flagKey || ''));
      if (!flag) return res.status(404).json({ error: 'Feature flag not found.' });

      const subjectKey = String(req.body?.subjectKey || req.auth?.uid || tenantId);
      const subjectCohorts = Array.isArray(req.body?.cohorts) ? req.body.cohorts.map(String) : [];
      const evaluation = evaluateFeatureFlag({ flag, tenantId, subjectKey, subjectCohorts });
      return res.json({ ok: true, flagKey: flag.key, subjectKey, evaluation });
    }
  );

  // ==========================================================================
  // SUBMODULE 4: `custom.diff_rollback` — Import/Export, Diff & Preview, Rollback, Drift, Migration Plans & Upgrade Compatibility
  // ==========================================================================

  router.get(
    '/versions/export',
    requireModuleEntitlement('customization', 'custom.diff_rollback'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const live = ensureSeededCustomizationData(tenantId);
      return res.json({
        ok: true,
        exportedAt: new Date().toISOString(),
        schemaVersion: live.schemaVersion,
        configVersion: live.configVersion,
        bundle: live,
      });
    }
  );

  router.post(
    '/versions/diff-preview',
    requireModuleEntitlement('customization', 'custom.diff_rollback'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const live = ensureSeededCustomizationData(tenantId);
      const compareVersion = Number(req.body?.compareVersion);

      if (!Number.isNaN(compareVersion) && compareVersion > 0) {
        const snap = listCustomKind<ConfigVersionSnapshot>(tenantId, 'config_version').find(
          (v) => v.version === compareVersion
        );
        if (!snap) return res.status(404).json({ error: `Version v${compareVersion} not found.` });
        const diffs = computeConfigDiff(
          snap.snapshot as Record<string, unknown>,
          live as Record<string, unknown>
        );
        return res.json({ ok: true, fromVersion: compareVersion, toVersion: live.configVersion, diffCount: diffs.length, diffs });
      }

      const candidate = sanitizeImportedObject(req.body?.candidate || {}) as Partial<TenantCustomizationConfig>;
      const merged = { ...live, ...candidate };
      const schemaCheck = validateCustomizationSchema(merged);
      const diffs = computeConfigDiff(live as Record<string, unknown>, merged as Record<string, unknown>);
      return res.json({ ok: true, schemaCheck, diffCount: diffs.length, diffs });
    }
  );

  router.post(
    '/versions/import',
    requireModuleEntitlement('customization', 'custom.diff_rollback'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const rawBundle = sanitizeImportedObject(req.body?.bundle || req.body || {}) as Partial<TenantCustomizationConfig>;

      const candidate: TenantCustomizationConfig = {
        ...current,
        branding: rawBundle.branding ? { ...current.branding, ...rawBundle.branding } : current.branding,
        theme: rawBundle.theme ? { ...current.theme, ...rawBundle.theme } : current.theme,
        localization: rawBundle.localization ? { ...current.localization, ...rawBundle.localization } : current.localization,
        terminology: rawBundle.terminology ? { ...current.terminology, ...rawBundle.terminology } : current.terminology,
        layouts: rawBundle.layouts ? { ...current.layouts, ...rawBundle.layouts } : current.layouts,
        customFields: Array.isArray(rawBundle.customFields) ? rawBundle.customFields : current.customFields,
        rules: Array.isArray(rawBundle.rules) ? rawBundle.rules : current.rules,
        featureFlags: Array.isArray(rawBundle.featureFlags) ? rawBundle.featureFlags : current.featureFlags,
        extensionPoints: Array.isArray(rawBundle.extensionPoints) ? rawBundle.extensionPoints : current.extensionPoints,
      };

      const validation = validateCustomizationSchema(candidate);
      if (!validation.valid) {
        return res.status(422).json({
          code: 'IMPORT_SCHEMA_INVALID',
          error: validation.errors[0].message,
          errors: validation.errors,
        });
      }

      const actor = req.auth?.email || req.auth?.uid || 'config-importer';
      const committed = commitConfigVersion(
        tenantId,
        current,
        candidate,
        actor,
        'config.imported',
        String(req.body?.label || 'Imported validated configuration bundle')
      );
      return res.json({ ok: true, config: committed.saved, version: committed.versionRecord, diffCount: committed.diffCount });
    }
  );

  router.post(
    '/versions/rollback',
    requireModuleEntitlement('customization', 'custom.diff_rollback'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const current = ensureSeededCustomizationData(tenantId);
      const targetVersion = Number(req.body?.version);
      const snap = listCustomKind<ConfigVersionSnapshot>(tenantId, 'config_version').find(
        (v) => v.version === targetVersion
      );
      if (!snap) return res.status(404).json({ error: `Configuration version v${targetVersion} not found.` });

      const actor = req.auth?.email || req.auth?.uid || 'release-admin';
      const committed = commitConfigVersion(
        tenantId,
        current,
        JSON.parse(JSON.stringify(snap.snapshot)),
        actor,
        'config.rolled_back',
        `Rolled back to version v${targetVersion}`
      );
      return res.json({ ok: true, rolledBackTo: targetVersion, config: committed.saved, version: committed.versionRecord });
    }
  );

  router.get(
    '/versions/upgrade-check',
    requireModuleEntitlement('customization', 'custom.diff_rollback'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const live = ensureSeededCustomizationData(tenantId);
      const baseline = buildBaselineCustomizationConfig(tenantId);
      const targetVersion = String(req.query.targetVersion || '2.5.0');
      return res.json({
        ok: true,
        drift: detectConfigDrift(live, baseline),
        compatibility: checkUpgradeCompatibility(live, targetVersion),
      });
    }
  );

  // Generate & Dry-Run Executable Configuration Migration Plan
  router.post(
    '/versions/migration-plans',
    requireModuleEntitlement('customization', 'custom.diff_rollback'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const live = ensureSeededCustomizationData(tenantId);
      const toSchemaVersion = String(req.body?.toSchemaVersion || '2.3.0').trim();
      const compat = checkUpgradeCompatibility(live, toSchemaVersion);
      const nowIso = new Date().toISOString();

      const plan: MigrationPlanRecord = {
        id: `cust-mig-${tenantId}-${crypto.randomBytes(3).toString('hex')}`,
        tenantId,
        kind: 'migration_plan',
        fromSchemaVersion: live.schemaVersion,
        toSchemaVersion,
        status: 'planned',
        steps: [
          { order: 1, operation: 'snapshot_pre_migration_backup', targetPath: 'configVersion', reversible: true },
          { order: 2, operation: 'validate_custom_fields_and_rules', targetPath: 'customFields[],rules[]', reversible: true },
          { order: 3, operation: 'verify_layout_navigation_tokens', targetPath: 'layouts.*', reversible: true },
          { order: 4, operation: 'advance_schema_version_marker', targetPath: 'schemaVersion', reversible: true },
        ],
        createdAt: nowIso,
      };
      persistence.upsertInTenant('customizationData', plan);
      return res.status(201).json({ ok: true, plan, dryRunCompatibility: compat });
    }
  );

  // Execute / Apply Configuration Migration Plan
  router.post(
    '/versions/migration-plans/:planId/apply',
    requireModuleEntitlement('customization', 'custom.diff_rollback'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const live = ensureSeededCustomizationData(tenantId);
      const planId = String(req.params.planId || '');
      const plan = listCustomKind<MigrationPlanRecord>(tenantId, 'migration_plan').find(
        (p) => p.id === planId
      );
      if (!plan) return res.status(404).json({ error: 'Migration plan not found.' });

      const actor = req.auth?.email || req.auth?.uid || 'migration-admin';
      const committed = commitConfigVersion(
        tenantId,
        live,
        { ...live, schemaVersion: plan.toSchemaVersion },
        actor,
        'config.migration_applied',
        `Applied migration plan ${plan.fromSchemaVersion} -> ${plan.toSchemaVersion}`
      );
      const appliedPlan: MigrationPlanRecord = {
        ...plan,
        status: 'applied',
      };
      persistence.upsertInTenant('customizationData', appliedPlan);

      return res.json({
        ok: true,
        plan: appliedPlan,
        config: committed.saved,
        version: committed.versionRecord,
      });
    }
  );
}
