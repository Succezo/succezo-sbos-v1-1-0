import crypto from 'crypto';

// ============================================================================
// Customization (#21) — Schema Validation, Sandboxed Rules, Rollout & Drift Engine
// ============================================================================

export type RuleOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'in'
  | 'starts_with'
  | 'is_empty'
  | 'not_empty';

export interface CustomFieldCondition {
  field: string;
  operator: RuleOperator;
  value?: string | number | boolean | string[];
}

export interface CustomFieldDefinition {
  id: string;
  entity: string;
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'boolean' | 'date' | 'email' | 'currency';
  required: boolean;
  options?: string[];
  validationRule?: {
    min?: number;
    max?: number;
    minLength?: number;
    maxLength?: number;
    regex?: string;
    errorMessage?: string;
  };
  visibilityCondition?: CustomFieldCondition;
}

export interface SandboxedBusinessRule {
  id: string;
  name: string;
  entity: string;
  enabled: boolean;
  priority: number;
  logic: 'all' | 'any';
  conditions: CustomFieldCondition[];
  action: {
    type: 'show_field' | 'hide_field' | 'require_field' | 'block_save' | 'set_default';
    targetField: string;
    value?: string | number | boolean;
    message?: string;
  };
}

export interface FeatureFlagConfig {
  id: string;
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  killSwitchActive: boolean;
  killSwitchReason?: string;
  rolloutPercent: number;
  targetCohorts: string[];
  updatedAt: string;
}

export interface ExtensionPointConfig {
  id: string;
  name: string;
  type: 'webhook' | 'action' | 'template';
  triggerEvent: string;
  endpointUrl?: string;
  payloadTemplate?: string;
  approved: boolean;
  enabled: boolean;
  updatedAt: string;
}

export interface TenantCustomizationConfig {
  id: string;
  tenantId: string;
  kind: 'live_config';
  schemaVersion: string;
  configVersion: number;
  branding: {
    brandName: string;
    logoUrl: string;
    faviconUrl: string;
    supportEmail: string;
    legalFooter: string;
  };
  theme: {
    primaryHex: string;
    secondaryHex: string;
    accentHex: string;
    defaultMode: 'light' | 'dark';
    density: 'compact' | 'comfortable';
    borderRadiusPx: number;
  };
  localization: {
    language: string;
    timezone: string;
    currency: string;
    dateFormat: string;
  };
  terminology: Record<string, string>;
  layouts: {
    formSections: Record<string, string[]>;
    tableColumns: Record<string, string[]>;
    navigationOrder: string[];
    hiddenNavItems: string[];
    dashboardWidgets: string[];
    dashboardRefreshSec: number;
  };
  customFields: CustomFieldDefinition[];
  rules: SandboxedBusinessRule[];
  featureFlags: FeatureFlagConfig[];
  cohorts: Array<{ key: string; name: string; criteria: string; memberTenants: string[] }>;
  extensionPoints: ExtensionPointConfig[];
  executionLimits: {
    maxRulesPerEval: number;
    maxConditionsPerRule: number;
    maxExecutionMs: number;
  };
  updatedBy: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface ConfigVersionSnapshot {
  id: string;
  tenantId: string;
  kind: 'config_version';
  version: number;
  schemaVersion: string;
  label: string;
  savedBy: string;
  savedAt: string;
  snapshot: TenantCustomizationConfig;
  [key: string]: unknown;
}

export interface ConfigAuditEntry {
  id: string;
  tenantId: string;
  kind: 'config_audit';
  action: string;
  actor: string;
  summary: string;
  diffCount: number;
  timestamp: string;
  [key: string]: unknown;
}

export interface MigrationPlanRecord {
  id: string;
  tenantId: string;
  kind: 'migration_plan';
  fromSchemaVersion: string;
  toSchemaVersion: string;
  status: 'planned' | 'dry_run_passed' | 'applied';
  steps: Array<{ order: number; operation: string; targetPath: string; reversible: boolean }>;
  createdAt: string;
  [key: string]: unknown;
}

// ============================================================================
// Security Validators (SSRF Guard, Hex Guard, Prototype Sanitizer)
// ============================================================================

const ALLOWED_OPERATORS = new Set<RuleOperator>([
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'in',
  'starts_with',
  'is_empty',
  'not_empty',
]);

export function isValidHexColor(val: string | undefined): boolean {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

export function isSafeWebhookUrl(raw: string | undefined): { safe: boolean; reason?: string } {
  if (!raw || !raw.trim()) return { safe: false, reason: 'Webhook URL is required.' };
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') {
      return { safe: false, reason: 'Webhook extension URLs must use https://.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return { safe: false, reason: 'Private, loopback, and metadata network hosts are blocked.' };
    }
    return { safe: true };
  } catch {
    return { safe: false, reason: 'Malformed webhook URL.' };
  }
}

export function isSafeAssetUrl(raw: string | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  const s = raw.trim();
  if (s.startsWith('/')) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeImportedObject(input: unknown, depth = 0): unknown {
  if (depth > 10 || input === null || input === undefined) return input;
  if (typeof input !== 'object') return input;
  if (Array.isArray(input)) return input.map((item) => sanitizeImportedObject(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = sanitizeImportedObject(v, depth + 1);
  }
  return out;
}

// ============================================================================
// Configuration Schema Validation
// ============================================================================

export function validateCustomizationSchema(
  config: Partial<TenantCustomizationConfig>
): { valid: boolean; errors: Array<{ path: string; message: string }> } {
  const errors: Array<{ path: string; message: string }> = [];

  if (config.theme) {
    if (config.theme.primaryHex && !isValidHexColor(config.theme.primaryHex)) {
      errors.push({ path: 'theme.primaryHex', message: 'Must be a 6-digit hex color (e.g. #2563EB).' });
    }
    if (config.theme.secondaryHex && !isValidHexColor(config.theme.secondaryHex)) {
      errors.push({ path: 'theme.secondaryHex', message: 'Must be a 6-digit hex color.' });
    }
    if (config.theme.accentHex && !isValidHexColor(config.theme.accentHex)) {
      errors.push({ path: 'theme.accentHex', message: 'Must be a 6-digit hex color.' });
    }
    if (
      config.theme.borderRadiusPx !== undefined &&
      (config.theme.borderRadiusPx < 0 || config.theme.borderRadiusPx > 24)
    ) {
      errors.push({ path: 'theme.borderRadiusPx', message: 'Border radius must be between 0 and 24 px.' });
    }
  }

  if (config.branding) {
    if (config.branding.logoUrl && !isSafeAssetUrl(config.branding.logoUrl)) {
      errors.push({ path: 'branding.logoUrl', message: 'Logo URL must be relative or http(s).' });
    }
    if (config.branding.faviconUrl && !isSafeAssetUrl(config.branding.faviconUrl)) {
      errors.push({ path: 'branding.faviconUrl', message: 'Favicon URL must be relative or http(s).' });
    }
  }

  if (Array.isArray(config.customFields)) {
    const seen = new Set<string>();
    for (let i = 0; i < config.customFields.length; i++) {
      const f = config.customFields[i];
      const dupKey = `${f.entity}:${f.key}`;
      if (!/^[a-z][a-z0-9_]{1,40}$/.test(f.key || '')) {
        errors.push({ path: `customFields[${i}].key`, message: `Invalid field key "${f.key}". Use snake_case.` });
      }
      if (seen.has(dupKey)) {
        errors.push({ path: `customFields[${i}].key`, message: `Duplicate custom field "${dupKey}".` });
      }
      seen.add(dupKey);
      if (f.visibilityCondition && !ALLOWED_OPERATORS.has(f.visibilityCondition.operator)) {
        errors.push({ path: `customFields[${i}].visibilityCondition.operator`, message: 'Unsupported rule operator.' });
      }
    }
  }

  if (Array.isArray(config.rules)) {
    for (let i = 0; i < config.rules.length; i++) {
      const r = config.rules[i];
      for (let j = 0; j < (r.conditions || []).length; j++) {
        if (!ALLOWED_OPERATORS.has(r.conditions[j].operator)) {
          errors.push({
            path: `rules[${i}].conditions[${j}].operator`,
            message: `Operator "${r.conditions[j].operator}" is not allowed in constrained sandbox.`,
          });
        }
      }
    }
  }

  if (Array.isArray(config.extensionPoints)) {
    for (let i = 0; i < config.extensionPoints.length; i++) {
      const ext = config.extensionPoints[i];
      if (ext.type === 'webhook') {
        const check = isSafeWebhookUrl(ext.endpointUrl);
        if (!check.safe) {
          errors.push({
            path: `extensionPoints[${i}].endpointUrl`,
            message: check.reason || 'Unsafe webhook URL.',
          });
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

// ============================================================================
// Constrained Sandboxed Rules Engine (Zero eval, Strict Limits, Explainable)
// ============================================================================

function evaluateCondition(
  cond: CustomFieldCondition,
  payload: Record<string, unknown>
): { matched: boolean; actualValue: unknown; explanation: string } {
  const actual = payload[cond.field];
  const expected = cond.value;

  let matched = false;
  switch (cond.operator) {
    case 'eq':
      matched = actual === expected || String(actual ?? '') === String(expected ?? '');
      break;
    case 'neq':
      matched = actual !== expected && String(actual ?? '') !== String(expected ?? '');
      break;
    case 'gt':
      matched = Number(actual) > Number(expected);
      break;
    case 'gte':
      matched = Number(actual) >= Number(expected);
      break;
    case 'lt':
      matched = Number(actual) < Number(expected);
      break;
    case 'lte':
      matched = Number(actual) <= Number(expected);
      break;
    case 'contains':
      matched = String(actual ?? '').toLowerCase().includes(String(expected ?? '').toLowerCase());
      break;
    case 'starts_with':
      matched = String(actual ?? '').toLowerCase().startsWith(String(expected ?? '').toLowerCase());
      break;
    case 'in':
      matched = Array.isArray(expected)
        ? expected.map(String).includes(String(actual ?? ''))
        : String(expected ?? '')
            .split(',')
            .map((s) => s.trim())
            .includes(String(actual ?? ''));
      break;
    case 'is_empty':
      matched = actual === undefined || actual === null || String(actual).trim() === '';
      break;
    case 'not_empty':
      matched = actual !== undefined && actual !== null && String(actual).trim() !== '';
      break;
  }

  return {
    matched,
    actualValue: actual,
    explanation: `${cond.field} (${JSON.stringify(actual)}) ${cond.operator} ${JSON.stringify(expected)} => ${matched}`,
  };
}

export function executeSandboxedRules(params: {
  entity: string;
  payload: Record<string, unknown>;
  customFields: CustomFieldDefinition[];
  rules: SandboxedBusinessRule[];
  limits: { maxRulesPerEval: number; maxConditionsPerRule: number; maxExecutionMs: number };
}): {
  entity: string;
  executionMs: number;
  limitsEnforced: { maxRulesPerEval: number; maxConditionsPerRule: number; maxExecutionMs: number; truncated: boolean };
  visibleFields: string[];
  hiddenFields: string[];
  requiredFields: string[];
  validationErrors: Array<{ field: string; message: string }>;
  appliedDefaults: Record<string, unknown>;
  blockedSave: boolean;
  ruleTraces: Array<{
    ruleId: string;
    ruleName: string;
    triggered: boolean;
    conditionTraces: Array<{ field: string; operator: RuleOperator; actualValue: unknown; expectedValue: unknown; matched: boolean; explanation: string }>;
    outcome: string;
  }>;
} {
  const start = Date.now();
  const entityFields = params.customFields.filter((f) => f.entity === params.entity);
  const visibleSet = new Set<string>(entityFields.map((f) => f.key));
  const hiddenSet = new Set<string>();
  const requiredSet = new Set<string>(entityFields.filter((f) => f.required).map((f) => f.key));
  const validationErrors: Array<{ field: string; message: string }> = [];
  const appliedDefaults: Record<string, unknown> = {};
  let blockedSave = false;

  // Evaluate field-level conditional visibility & built-in validation rules
  for (const field of entityFields) {
    if (field.visibilityCondition) {
      const res = evaluateCondition(field.visibilityCondition, params.payload);
      if (!res.matched) {
        visibleSet.delete(field.key);
        hiddenSet.add(field.key);
      }
    }
    const val = params.payload[field.key];
    const strVal = val === undefined || val === null ? '' : String(val).trim();
    if (visibleSet.has(field.key) && field.validationRule && strVal) {
      const vr = field.validationRule;
      if (vr.min !== undefined && Number(val) < vr.min) {
        validationErrors.push({ field: field.key, message: vr.errorMessage || `${field.label} must be >= ${vr.min}.` });
      }
      if (vr.max !== undefined && Number(val) > vr.max) {
        validationErrors.push({ field: field.key, message: vr.errorMessage || `${field.label} must be <= ${vr.max}.` });
      }
      if (vr.minLength !== undefined && strVal.length < vr.minLength) {
        validationErrors.push({ field: field.key, message: vr.errorMessage || `${field.label} must be at least ${vr.minLength} characters.` });
      }
      if (vr.regex) {
        try {
          if (vr.regex.length <= 120 && !new RegExp(vr.regex).test(strVal)) {
            validationErrors.push({ field: field.key, message: vr.errorMessage || `${field.label} format is invalid.` });
          }
        } catch {
          // ignore malformed regex safely
        }
      }
    }
  }

  // Evaluate constrained sandboxed rules with strict limits
  const eligibleRules = params.rules
    .filter((r) => r.enabled && r.entity === params.entity)
    .sort((a, b) => a.priority - b.priority);

  let truncated = false;
  const maxRules = Math.max(1, Math.min(50, params.limits.maxRulesPerEval || 25));
  const maxConds = Math.max(1, Math.min(20, params.limits.maxConditionsPerRule || 10));
  const maxMs = Math.max(5, Math.min(500, params.limits.maxExecutionMs || 50));

  const ruleTraces: Array<{
    ruleId: string;
    ruleName: string;
    triggered: boolean;
    conditionTraces: Array<{ field: string; operator: RuleOperator; actualValue: unknown; expectedValue: unknown; matched: boolean; explanation: string }>;
    outcome: string;
  }> = [];

  for (let idx = 0; idx < eligibleRules.length; idx++) {
    if (idx >= maxRules || Date.now() - start > maxMs) {
      truncated = true;
      break;
    }
    const rule = eligibleRules[idx];
    const slicedConds = (rule.conditions || []).slice(0, maxConds);
    if ((rule.conditions || []).length > maxConds) truncated = true;

    const conditionTraces = slicedConds.map((c) => {
      const res = evaluateCondition(c, params.payload);
      return {
        field: c.field,
        operator: c.operator,
        actualValue: res.actualValue,
        expectedValue: c.value,
        matched: res.matched,
        explanation: res.explanation,
      };
    });

    const triggered =
      conditionTraces.length > 0 &&
      (rule.logic === 'all'
        ? conditionTraces.every((t) => t.matched)
        : conditionTraces.some((t) => t.matched));

    let outcome = 'No action (conditions not met)';
    if (triggered) {
      switch (rule.action.type) {
        case 'show_field':
          visibleSet.add(rule.action.targetField);
          hiddenSet.delete(rule.action.targetField);
          outcome = `Shown field "${rule.action.targetField}"`;
          break;
        case 'hide_field':
          visibleSet.delete(rule.action.targetField);
          hiddenSet.add(rule.action.targetField);
          outcome = `Hidden field "${rule.action.targetField}"`;
          break;
        case 'require_field':
          requiredSet.add(rule.action.targetField);
          outcome = `Marked "${rule.action.targetField}" as required`;
          break;
        case 'block_save':
          blockedSave = true;
          validationErrors.push({
            field: rule.action.targetField,
            message: rule.action.message || `Blocked by rule "${rule.name}".`,
          });
          outcome = `Blocked save on "${rule.action.targetField}": ${rule.action.message || rule.name}`;
          break;
        case 'set_default':
          appliedDefaults[rule.action.targetField] = rule.action.value;
          outcome = `Set default for "${rule.action.targetField}" = ${JSON.stringify(rule.action.value)}`;
          break;
      }
    }

    ruleTraces.push({
      ruleId: rule.id,
      ruleName: rule.name,
      triggered,
      conditionTraces,
      outcome,
    });
  }

  // Re-check required fields that are visible
  for (const reqKey of requiredSet) {
    if (hiddenSet.has(reqKey)) continue;
    const v = params.payload[reqKey];
    if (v === undefined || v === null || String(v).trim() === '') {
      if (!validationErrors.some((e) => e.field === reqKey)) {
        validationErrors.push({ field: reqKey, message: `Field "${reqKey}" is required.` });
      }
    }
  }

  return {
    entity: params.entity,
    executionMs: Math.max(1, Date.now() - start),
    limitsEnforced: { maxRulesPerEval: maxRules, maxConditionsPerRule: maxConds, maxExecutionMs: maxMs, truncated },
    visibleFields: Array.from(visibleSet),
    hiddenFields: Array.from(hiddenSet),
    requiredFields: Array.from(requiredSet),
    validationErrors,
    appliedDefaults,
    blockedSave,
    ruleTraces,
  };
}

// ============================================================================
// Feature Flag Staged Rollout, Cohort Targeting & Kill Switch Evaluator
// ============================================================================

export function evaluateFeatureFlag(params: {
  flag: FeatureFlagConfig;
  tenantId: string;
  subjectKey: string;
  subjectCohorts: string[];
}): {
  enabled: boolean;
  reason: string;
  bucketPercent: number;
  killSwitchEngaged: boolean;
} {
  const { flag, tenantId, subjectKey, subjectCohorts } = params;
  const hash = crypto
    .createHash('sha256')
    .update(`${tenantId}:${flag.key}:${subjectKey}`)
    .digest();
  const bucketPercent = hash.readUInt16BE(0) % 100;

  if (flag.killSwitchActive) {
    return {
      enabled: false,
      reason: `Kill switch active${flag.killSwitchReason ? `: ${flag.killSwitchReason}` : ''}`,
      bucketPercent,
      killSwitchEngaged: true,
    };
  }
  if (!flag.enabled) {
    return { enabled: false, reason: 'Flag is globally disabled.', bucketPercent, killSwitchEngaged: false };
  }
  if (flag.targetCohorts.length > 0) {
    const matchedCohort = flag.targetCohorts.find((c) => subjectCohorts.includes(c));
    if (matchedCohort) {
      return {
        enabled: true,
        reason: `Enabled via cohort membership "${matchedCohort}".`,
        bucketPercent,
        killSwitchEngaged: false,
      };
    }
  }
  if (bucketPercent < flag.rolloutPercent) {
    return {
      enabled: true,
      reason: `Enabled via staged rollout (bucket ${bucketPercent} < ${flag.rolloutPercent}%).`,
      bucketPercent,
      killSwitchEngaged: false,
    };
  }
  return {
    enabled: false,
    reason: `Outside staged rollout (bucket ${bucketPercent} >= ${flag.rolloutPercent}%) and not in target cohorts.`,
    bucketPercent,
    killSwitchEngaged: false,
  };
}

// ============================================================================
// Configuration Diff, Drift Detection & Upgrade Compatibility
// ============================================================================

function flattenObj(obj: unknown, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  if (obj === null || obj === undefined || typeof obj !== 'object' || Array.isArray(obj)) {
    if (prefix) out[prefix] = obj;
    return out;
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (k === 'updatedAt' || k === 'updatedBy' || k === 'configVersion' || k === 'id') continue;
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      flattenObj(v, next, out);
    } else {
      out[next] = v;
    }
  }
  return out;
}

export function computeConfigDiff(
  baseline: Record<string, unknown>,
  candidate: Record<string, unknown>
): Array<{ path: string; changeType: 'added' | 'modified' | 'removed'; before: unknown; after: unknown }> {
  const flatA = flattenObj(baseline);
  const flatB = flattenObj(candidate);
  const keys = new Set([...Object.keys(flatA), ...Object.keys(flatB)]);
  const diffs: Array<{ path: string; changeType: 'added' | 'modified' | 'removed'; before: unknown; after: unknown }> = [];

  for (const key of Array.from(keys).sort()) {
    const inA = key in flatA;
    const inB = key in flatB;
    if (!inA && inB) {
      diffs.push({ path: key, changeType: 'added', before: undefined, after: flatB[key] });
    } else if (inA && !inB) {
      diffs.push({ path: key, changeType: 'removed', before: flatA[key], after: undefined });
    } else if (JSON.stringify(flatA[key]) !== JSON.stringify(flatB[key])) {
      diffs.push({ path: key, changeType: 'modified', before: flatA[key], after: flatB[key] });
    }
  }
  return diffs;
}

export function detectConfigDrift(
  live: TenantCustomizationConfig,
  baseline: TenantCustomizationConfig
): {
  hasDrift: boolean;
  driftCount: number;
  driftedKeys: Array<{ path: string; baselineValue: unknown; liveValue: unknown; severity: 'info' | 'warning' }>;
} {
  const diffs = computeConfigDiff(baseline as Record<string, unknown>, live as Record<string, unknown>);
  const driftedKeys = diffs.map((d) => ({
    path: d.path,
    baselineValue: d.before,
    liveValue: d.after,
    severity:
      d.path.startsWith('executionLimits') || d.path.startsWith('extensionPoints') || d.path.startsWith('schemaVersion')
        ? ('warning' as const)
        : ('info' as const),
  }));
  return {
    hasDrift: driftedKeys.length > 0,
    driftCount: driftedKeys.length,
    driftedKeys,
  };
}

export function checkUpgradeCompatibility(
  live: TenantCustomizationConfig,
  targetPlatformVersion: string
): {
  targetPlatformVersion: string;
  currentSchemaVersion: string;
  status: 'compatible' | 'warning' | 'breaking';
  checks: Array<{ area: string; status: 'pass' | 'warning' | 'fail'; detail: string }>;
} {
  const checks: Array<{ area: string; status: 'pass' | 'warning' | 'fail'; detail: string }> = [];

  const schemaRes = validateCustomizationSchema(live);
  checks.push({
    area: 'Configuration Schema Contract',
    status: schemaRes.valid ? 'pass' : 'fail',
    detail: schemaRes.valid ? 'All tokens, fields, and extension schemas valid.' : `${schemaRes.errors.length} schema errors detected.`,
  });

  const unapprovedExt = (live.extensionPoints || []).filter((e) => e.enabled && !e.approved);
  checks.push({
    area: 'Extension Point Governance',
    status: unapprovedExt.length === 0 ? 'pass' : 'warning',
    detail:
      unapprovedExt.length === 0
        ? 'All active webhooks/actions are governance-approved.'
        : `${unapprovedExt.length} enabled extension(s) require approval prior to upgrade.`,
  });

  const activeKillSwitches = (live.featureFlags || []).filter((f) => f.killSwitchActive);
  checks.push({
    area: 'Feature Flag Kill Switches',
    status: activeKillSwitches.length === 0 ? 'pass' : 'warning',
    detail:
      activeKillSwitches.length === 0
        ? 'No active kill switches blocking release parity.'
        : `${activeKillSwitches.length} kill switch(es) active — verify behavior post-upgrade.`,
  });

  checks.push({
    area: 'Sandboxed Rules Execution Budget',
    status: (live.rules || []).length <= (live.executionLimits?.maxRulesPerEval || 25) ? 'pass' : 'warning',
    detail: `${(live.rules || []).length} rules configured within ${live.executionLimits?.maxRulesPerEval || 25} rule ceiling.`,
  });

  const hasFail = checks.some((c) => c.status === 'fail');
  const hasWarn = checks.some((c) => c.status === 'warning');

  return {
    targetPlatformVersion,
    currentSchemaVersion: live.schemaVersion,
    status: hasFail ? 'breaking' : hasWarn ? 'warning' : 'compatible',
    checks,
  };
}
