import type { ServerUserRole } from './security';
import { persistence } from './persistence';
import { CAPABILITY_TO_MODULE_MAP } from '../src/modules/moduleRegistry';
import { assertTenantModuleEntitled } from './services/moduleEntitlementService';

export type CapabilityRiskTier =
  | 'tier_1_read_only'
  | 'tier_2_low_risk_reversible'
  | 'tier_3_business_impacting'
  | 'tier_4_high_impact_approval';

export interface CapabilityDefinition {
  id: string;
  domain: string;
  description: string;
  riskTier: CapabilityRiskTier;
  allowedRoles: ServerUserRole[];
  requiresHumanConfirmationForAi: boolean;
  idempotent: boolean;
  timeoutMs: number;
}

export const CAPABILITY_REGISTRY: Record<string, CapabilityDefinition> = {
  'platform.health.inspect': {
    id: 'platform.health.inspect',
    domain: 'Platform',
    description: 'Inspect configured database, AI gateway, and integration connector health.',
    riskTier: 'tier_1_read_only',
    allowedRoles: ['superadmin', 'admin', 'staff', 'agency'],
    requiresHumanConfirmationForAi: false,
    idempotent: true,
    timeoutMs: 5000,
  },
  'crm.customer.read': {
    id: 'crm.customer.read',
    domain: 'CRM 360',
    description: 'Read tenant-scoped CRM customer records and activity timelines.',
    riskTier: 'tier_1_read_only',
    allowedRoles: ['superadmin', 'admin', 'staff', 'agency'],
    requiresHumanConfirmationForAi: false,
    idempotent: true,
    timeoutMs: 3000,
  },
  'crm.customer.upsert': {
    id: 'crm.customer.upsert',
    domain: 'CRM 360',
    description: 'Create or update a canonical customer/contact record with tenant isolation.',
    riskTier: 'tier_2_low_risk_reversible',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: false,
    idempotent: true,
    timeoutMs: 4000,
  },
  'crm.timeline.append': {
    id: 'crm.timeline.append',
    domain: 'CRM 360',
    description: 'Append an immutable customer interaction timeline entry.',
    riskTier: 'tier_2_low_risk_reversible',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: false,
    idempotent: false,
    timeoutMs: 3000,
  },
  'sales.order.checkout': {
    id: 'sales.order.checkout',
    domain: 'Commerce & POS',
    description: 'Recompute authoritative catalogue totals, reserve stock, and persist order draft.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff', 'agency', 'client'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 8000,
  },
  'finance.journal.validate': {
    id: 'finance.journal.validate',
    domain: 'Accounting & GST',
    description: 'Verify paise-exact double-entry debit === credit invariants.',
    riskTier: 'tier_1_read_only',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: false,
    idempotent: true,
    timeoutMs: 3000,
  },
  'finance.journal.reverse': {
    id: 'finance.journal.reverse',
    domain: 'Accounting & GST',
    description: 'Create an immutable symmetric reversal journal entry.',
    riskTier: 'tier_4_high_impact_approval',
    allowedRoles: ['superadmin', 'admin'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 5000,
  },
  'finance.payment.initiate': {
    id: 'finance.payment.initiate',
    domain: 'Billing & Payments',
    description: 'Create payment gateway order / UPI intent URI from persisted order value.',
    riskTier: 'tier_4_high_impact_approval',
    allowedRoles: ['superadmin', 'admin', 'staff', 'client'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 10000,
  },
  'appointments.slot.book': {
    id: 'appointments.slot.book',
    domain: 'Appointments',
    description: 'Book an appointment with branch/resource slot conflict lock.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff', 'client'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 5000,
  },
  'tasks.workitem.manage': {
    id: 'tasks.workitem.manage',
    domain: 'Projects & Tasks',
    description: 'List, create, or update persisted work items and billable time records.',
    riskTier: 'tier_2_low_risk_reversible',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: false,
    idempotent: false,
    timeoutMs: 4000,
  },
  'support.ticket.manage': {
    id: 'support.ticket.manage',
    domain: 'Customer Support',
    description: 'Create, inspect, or update SLA-tracked customer support tickets.',
    riskTier: 'tier_2_low_risk_reversible',
    allowedRoles: ['superadmin', 'admin', 'staff', 'client'],
    requiresHumanConfirmationForAi: false,
    idempotent: false,
    timeoutMs: 4000,
  },
  'hrms.payroll.calculate': {
    id: 'hrms.payroll.calculate',
    domain: 'HRMS & Payroll',
    description: 'Calculate effective-dated Indian statutory payroll (EPF/ESI/PT/TDS).',
    riskTier: 'tier_4_high_impact_approval',
    allowedRoles: ['superadmin', 'admin'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 6000,
  },
  'comms.campaign.dispatch': {
    id: 'comms.campaign.dispatch',
    domain: 'Growth & Omnichannel',
    description: 'Queue or dispatch consent-checked WhatsApp/Email/SMS/Social broadcasts.',
    riskTier: 'tier_4_high_impact_approval',
    allowedRoles: ['superadmin', 'admin'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 10000,
  },
  'ai.copilot.assist': {
    id: 'ai.copilot.assist',
    domain: 'Hybrid AI Gateway',
    description: 'Invoke tenant-isolated Gemini or Ollama AI copilot with audit trail.',
    riskTier: 'tier_1_read_only',
    allowedRoles: ['superadmin', 'admin', 'staff', 'agency', 'client'],
    requiresHumanConfirmationForAi: false,
    idempotent: false,
    timeoutMs: 15000,
  },
  'pos.shift.manage': {
    id: 'pos.shift.manage',
    domain: 'Commerce & POS',
    description: 'Open or reconcile a POS register shift with cash drawer counts.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: false,
    timeoutMs: 4000,
  },
  'pos.sale.complete': {
    id: 'pos.sale.complete',
    domain: 'Commerce & POS',
    description: 'Settle a POS sale, deduct authoritative inventory, issue tax invoice, and post GL journal.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 8000,
  },
  'inventory.stock.adjust': {
    id: 'inventory.stock.adjust',
    domain: 'Inventory & Warehouse',
    description: 'Adjust catalog SKU stock with immutable movement audit trail and non-negative validation.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: false,
    timeoutMs: 5000,
  },
  'procurement.po.manage': {
    id: 'procurement.po.manage',
    domain: 'Procurement P2P',
    description: 'Create or update supplier purchase orders.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 5000,
  },
  'procurement.grn.receive': {
    id: 'procurement.grn.receive',
    domain: 'Procurement P2P',
    description: 'Receive goods against a purchase order, increment stock ledger, and generate payable summary.',
    riskTier: 'tier_4_high_impact_approval',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 8000,
  },
  'billing.invoice.issue': {
    id: 'billing.invoice.issue',
    domain: 'Billing & Payments',
    description: 'Issue GST-compliant B2B/B2C tax invoices and credit notes.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 6000,
  },
  'billing.payment.allocate': {
    id: 'billing.payment.allocate',
    domain: 'Billing & Payments',
    description: 'Record full or partial invoice payments and credit-note settlements.',
    riskTier: 'tier_4_high_impact_approval',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 6000,
  },
  'workflows.rule.manage': {
    id: 'workflows.rule.manage',
    domain: 'Workflow Automation',
    description: 'Create, update, pause, or delete tenant workflow automation rules.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin'],
    requiresHumanConfirmationForAi: true,
    idempotent: false,
    timeoutMs: 5000,
  },
  'workflows.rule.execute': {
    id: 'workflows.rule.execute',
    domain: 'Workflow Automation',
    description: 'Execute or dry-run a workflow automation rule with condition checks and action logging.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: false,
    timeoutMs: 10000,
  },
  'agreements.drm.manage': {
    id: 'agreements.drm.manage',
    domain: 'DRM Agreements',
    description: 'Configure DRM policies, version snapshots, dual signatures, and cryptographic execution seals.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff', 'client'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 5000,
  },
  'hrms.security.enforce': {
    id: 'hrms.security.enforce',
    domain: 'HRMS Zero-Trust & Field',
    description: 'Manage IP CIDR allowlists, biometric enrollment, attendance punches, field visits, and supervisor alerts.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: false,
    idempotent: false,
    timeoutMs: 5000,
  },
  'hrms.leave.workflow': {
    id: 'hrms.leave.workflow',
    domain: 'HRMS Hierarchy & Leaves',
    description: 'Configure org reporting hierarchy, leave policies, holidays, and approve multi-tier leave requests.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: false,
    timeoutMs: 5000,
  },
  'erp.damage_return.post': {
    id: 'erp.damage_return.post',
    domain: 'Inventory, RMA & Finance',
    description: 'Record Sales/Purchase RMA returns, warehouse damage write-offs, quarantine stock, and balanced GL journals.',
    riskTier: 'tier_4_high_impact_approval',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 8000,
  },
  'procurement.bill.match': {
    id: 'procurement.bill.match',
    domain: 'Procurement 3-Way Match',
    description: 'Verify vendor bills against PO & GRN quantities/prices and post AP/TDS ledger entries.',
    riskTier: 'tier_4_high_impact_approval',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 6000,
  },
  'rag.knowledge.manage': {
    id: 'rag.knowledge.manage',
    domain: 'Central AI & RAG',
    description: 'Index SOPs, module snapshots, and search tenant knowledge base via SQL FTS or pgvector.',
    riskTier: 'tier_2_low_risk_reversible',
    allowedRoles: ['superadmin', 'admin', 'staff'],
    requiresHumanConfirmationForAi: false,
    idempotent: true,
    timeoutMs: 12000,
  },
  'ai.agent.approve_action': {
    id: 'ai.agent.approve_action',
    domain: 'AI Governance',
    description: 'Approve or reject queued Tier 3 and Tier 4 AI Agent actions before execution.',
    riskTier: 'tier_4_high_impact_approval',
    allowedRoles: ['superadmin', 'admin'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 8000,
  },
  'platform.deployment.manage': {
    id: 'platform.deployment.manage',
    domain: 'Deployment Engine',
    description: 'Configure Shared/Edge vs. VPS Docker profile, RAG engine, and bps/concurrency limits.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 5000,
  },
  'platform.backup.manage': {
    id: 'platform.backup.manage',
    domain: 'Backup & Storage',
    description: 'Create, verify, and download SHA-256 checksummed tenant snapshots & S3/disk objects.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 15000,
  },
  'platform.domain.manage': {
    id: 'platform.domain.manage',
    domain: 'Custom Domains & TLS',
    description: 'Register tenant custom hostnames, verify DNS TXT/CNAME records, and enable on-demand TLS.',
    riskTier: 'tier_3_business_impacting',
    allowedRoles: ['superadmin', 'admin'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 8000,
  },
  'platform.rbac.manage': {
    id: 'platform.rbac.manage',
    domain: 'Security & Audit',
    description: 'Inspect immutable audit trails and customize tenant role-capability policies.',
    riskTier: 'tier_4_high_impact_approval',
    allowedRoles: ['superadmin', 'admin'],
    requiresHumanConfirmationForAi: true,
    idempotent: true,
    timeoutMs: 5000,
  },
};

export interface CapabilityInvocationContext {
  tenantId: string;
  actorUid: string;
  actorRole: ServerUserRole;
  actorType: 'human' | 'ai' | 'workflow' | 'system';
  humanConfirmed?: boolean;
  idempotencyKey?: string;
  requestHash?: string;
}

export function getEffectiveCapabilityAllowedRoles(
  tenantId: string,
  capabilityId: string
): ServerUserRole[] {
  const def = CAPABILITY_REGISTRY[capabilityId];
  if (!def) return [];
  const customPolicy = persistence.getInTenant<{
    id: string;
    tenantId: string;
    allowedRoles?: ServerUserRole[];
  }>('rbacPolicies', tenantId, capabilityId);
  if (customPolicy && Array.isArray(customPolicy.allowedRoles) && customPolicy.allowedRoles.length > 0) {
    // Superadmin is always retained for recovery governance
    return Array.from(new Set<ServerUserRole>(['superadmin', ...customPolicy.allowedRoles]));
  }
  return def.allowedRoles;
}

async function invokeGovernedCapability<T>(
  capabilityId: string,
  ctx: CapabilityInvocationContext,
  handler: () => Promise<T> | T
): Promise<{ ok: true; data: T; fromIdempotencyCache?: boolean } | { ok: false; httpStatus: number; error: string }> {
  const def = CAPABILITY_REGISTRY[capabilityId];
  if (!def) {
    return { ok: false, httpStatus: 404, error: `Unknown capability: ${capabilityId}` };
  }

  const moduleBinding = CAPABILITY_TO_MODULE_MAP[capabilityId];
  if (moduleBinding) {
    const entitlement = assertTenantModuleEntitled(
      ctx.tenantId,
      moduleBinding.moduleId,
      moduleBinding.submoduleId
    );
    if (!entitlement.allowed) {
      persistence.appendAuditLog({
        tenantId: ctx.tenantId,
        actorUid: ctx.actorUid,
        actorRole: ctx.actorRole,
        actorType: ctx.actorType,
        capabilityId,
        riskTier: def.riskTier,
        resourceType: def.domain,
        outcome: 'denied',
        detail: {
          reason: entitlement.reason,
          moduleId: moduleBinding.moduleId,
          submoduleId: moduleBinding.submoduleId || null,
          blockedBy: entitlement.blockedBy,
        },
      });
      return {
        ok: false,
        httpStatus: 403,
        error:
          entitlement.reason ||
          `Module '${moduleBinding.moduleId}' is disabled for tenant '${ctx.tenantId}'.`,
      };
    }
  }

  const effectiveRoles = getEffectiveCapabilityAllowedRoles(ctx.tenantId, capabilityId);
  if (!effectiveRoles.includes(ctx.actorRole)) {
    persistence.appendAuditLog({
      tenantId: ctx.tenantId,
      actorUid: ctx.actorUid,
      actorRole: ctx.actorRole,
      actorType: ctx.actorType,
      capabilityId,
      riskTier: def.riskTier,
      resourceType: def.domain,
      outcome: 'denied',
      detail: { reason: 'Role not in capability allowlist' },
    });
    return {
      ok: false,
      httpStatus: 403,
      error: `Role '${ctx.actorRole}' is not authorized for capability '${capabilityId}'.`,
    };
  }

  if (ctx.actorType === 'ai' && def.requiresHumanConfirmationForAi && !ctx.humanConfirmed) {
    persistence.appendAuditLog({
      tenantId: ctx.tenantId,
      actorUid: ctx.actorUid,
      actorRole: ctx.actorRole,
      actorType: ctx.actorType,
      capabilityId,
      riskTier: def.riskTier,
      resourceType: def.domain,
      outcome: 'pending_approval',
      detail: { reason: 'Tier 3/4 capability requires explicit human approval when initiated by AI' },
    });
    return {
      ok: false,
      httpStatus: 409,
      error: `Capability '${capabilityId}' (${def.riskTier}) requires explicit human confirmation.`,
    };
  }

  if (def.idempotent && ctx.idempotencyKey) {
    const cached = persistence.checkIdempotency(ctx.tenantId, capabilityId, ctx.idempotencyKey);
    if (cached) {
      if (ctx.requestHash && cached.requestHash !== ctx.requestHash) return { ok: false, httpStatus: 409, error: 'Idempotency key was already used for a different request.' };
      return { ok: true, data: cached.body as T, fromIdempotencyCache: true };
    }
  }

  try {
    const complete = (result: T) => {
      if (def.idempotent && ctx.idempotencyKey) {
        persistence.saveIdempotency(ctx.tenantId, capabilityId, ctx.idempotencyKey, 200, result, ctx.requestHash);
      }
      persistence.appendAuditLog({
        tenantId: ctx.tenantId, actorUid: ctx.actorUid, actorRole: ctx.actorRole,
        actorType: ctx.actorType, capabilityId, riskTier: def.riskTier,
        resourceType: def.domain, outcome: 'allowed',
      });
      return result;
    };
    const execution = persistence.transaction(() => {
      const value = handler();
      if (value instanceof Promise) return { pending: value };
      return { data: complete(value) };
    });
    const result = execution.pending
      ? await execution.pending
      : execution.data as T;
    if (execution.pending) persistence.transaction(() => complete(result));
    return { ok: true, data: result };
  } catch (err: any) {
    persistence.appendAuditLog({
      tenantId: ctx.tenantId,
      actorUid: ctx.actorUid,
      actorRole: ctx.actorRole,
      actorType: ctx.actorType,
      capabilityId,
      riskTier: def.riskTier,
      resourceType: def.domain,
      outcome: 'failed',
      detail: { message: err?.message || 'Execution error' },
    });
    return {
      ok: false,
      httpStatus: 400,
      error: err?.message || `Capability '${capabilityId}' execution failed.`,
    };
  }
}


type InvocationResult<T> = { ok: true; data: T; fromIdempotencyCache?: boolean } |
  { ok: false; httpStatus: number; error: string };
const pendingInvocations = new Map<string, { hash?: string; promise: Promise<InvocationResult<unknown>> }>();

export async function executeGovernedCapability<T>(
  capabilityId: string,
  ctx: CapabilityInvocationContext,
  handler: () => Promise<T> | T
): Promise<InvocationResult<T>> {
  if (!ctx.idempotencyKey) return invokeGovernedCapability(capabilityId, ctx, handler);
  const identity = JSON.stringify([ctx.tenantId, capabilityId, ctx.idempotencyKey]);
  const pending = pendingInvocations.get(identity);
  if (pending) {
    if (pending.hash !== ctx.requestHash) return { ok: false, httpStatus: 409, error: 'Idempotency key is already executing a different request.' };
    return pending.promise as Promise<InvocationResult<T>>;
  }
  const promise = invokeGovernedCapability(capabilityId, ctx, handler);
  pendingInvocations.set(identity, { hash: ctx.requestHash, promise });
  try { return await promise; }
  finally { if (pendingInvocations.get(identity)?.promise === promise) pendingInvocations.delete(identity); }
}
