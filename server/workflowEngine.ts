import crypto from 'crypto';
import { persistence, type TenantScopedRecord } from './persistence';

export type WorkflowTriggerType =
  | 'invoice_overdue'
  | 'stock_low'
  | 'lead_created'
  | 'ticket_sla_risk'
  | 'task_done'
  | 'manual'
  | 'custom_event';

export type WorkflowConditionOperator =
  | 'equals'
  | 'not_equals'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'contains'
  | 'exists';

export type WorkflowActionType =
  | 'create_task'
  | 'create_ticket'
  | 'enqueue_outbox'
  | 'append_timeline';

export interface WorkflowActionStep {
  id: string;
  type: WorkflowActionType;
  label: string;
  config: Record<string, unknown>;
}

export interface WorkflowRuleDefinition extends TenantScopedRecord {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  enabled: boolean;
  triggerType: WorkflowTriggerType;
  conditionField: string;
  conditionOperator: WorkflowConditionOperator;
  conditionValue: string;
  actions: WorkflowActionStep[];
  runCount: number;
  lastRunAt?: string;
}

export interface WorkflowExecutionStepLog {
  stepId: string;
  actionType: WorkflowActionType;
  label: string;
  status: 'simulated' | 'executed' | 'skipped';
  createdRecordId?: string;
  detail: string;
}

const FORBIDDEN_NESTED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function getNestedField(obj: Record<string, unknown>, pathStr: string): unknown {
  if (!pathStr) return undefined;
  return pathStr.split('.').reduce<unknown>((acc, key) => {
    if (
      !key ||
      FORBIDDEN_NESTED_KEYS.has(key) ||
      !acc ||
      typeof acc !== 'object'
    ) {
      return undefined;
    }
    if (Object.prototype.hasOwnProperty.call(acc, key)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

export function evaluateWorkflowCondition(
  rule: Pick<WorkflowRuleDefinition, 'conditionField' | 'conditionOperator' | 'conditionValue'>,
  payload: Record<string, unknown>
): { matched: boolean; actualValue: unknown; reason: string } {
  if (!rule.conditionField || !rule.conditionField.trim()) {
    return { matched: true, actualValue: undefined, reason: 'Unconditional trigger (always matches).' };
  }
  const actual = getNestedField(payload, rule.conditionField.trim());
  const expectedRaw = rule.conditionValue ?? '';

  switch (rule.conditionOperator) {
    case 'exists': {
      const ok = actual !== undefined && actual !== null && String(actual).trim() !== '';
      return {
        matched: ok,
        actualValue: actual,
        reason: ok
          ? `Field "${rule.conditionField}" is present (${String(actual)}).`
          : `Field "${rule.conditionField}" is missing or empty.`,
      };
    }
    case 'equals': {
      const ok = String(actual ?? '').toLowerCase() === String(expectedRaw).toLowerCase();
      return {
        matched: ok,
        actualValue: actual,
        reason: ok
          ? `${rule.conditionField} ("${String(actual)}") equals "${expectedRaw}".`
          : `${rule.conditionField} ("${String(actual ?? '')}") != "${expectedRaw}".`,
      };
    }
    case 'not_equals': {
      const ok = String(actual ?? '').toLowerCase() !== String(expectedRaw).toLowerCase();
      return {
        matched: ok,
        actualValue: actual,
        reason: ok
          ? `${rule.conditionField} ("${String(actual ?? '')}") differs from "${expectedRaw}".`
          : `${rule.conditionField} matches excluded value "${expectedRaw}".`,
      };
    }
    case 'contains': {
      const ok = String(actual ?? '').toLowerCase().includes(String(expectedRaw).toLowerCase());
      return {
        matched: ok,
        actualValue: actual,
        reason: ok
          ? `${rule.conditionField} contains "${expectedRaw}".`
          : `${rule.conditionField} does not contain "${expectedRaw}".`,
      };
    }
    case 'gt': {
      const numActual = Number(actual);
      const numExpected = Number(expectedRaw);
      const ok = Number.isFinite(numActual) && Number.isFinite(numExpected) && numActual > numExpected;
      return {
        matched: ok,
        actualValue: actual,
        reason: ok
          ? `${rule.conditionField} (${numActual}) > ${numExpected}.`
          : `${rule.conditionField} (${String(actual)}) is not > ${expectedRaw}.`,
      };
    }
    case 'gte': {
      const numActual = Number(actual);
      const numExpected = Number(expectedRaw);
      const ok = Number.isFinite(numActual) && Number.isFinite(numExpected) && numActual >= numExpected;
      return {
        matched: ok,
        actualValue: actual,
        reason: ok
          ? `${rule.conditionField} (${numActual}) >= ${numExpected}.`
          : `${rule.conditionField} (${String(actual)}) is < ${expectedRaw}.`,
      };
    }
    case 'lt': {
      const numActual = Number(actual);
      const numExpected = Number(expectedRaw);
      const ok = Number.isFinite(numActual) && Number.isFinite(numExpected) && numActual < numExpected;
      return {
        matched: ok,
        actualValue: actual,
        reason: ok
          ? `${rule.conditionField} (${numActual}) < ${numExpected}.`
          : `${rule.conditionField} (${String(actual)}) is not < ${expectedRaw}.`,
      };
    }
    default:
      return { matched: false, actualValue: actual, reason: `Unsupported operator: ${rule.conditionOperator}` };
  }
}

function interpolateWorkflowText(template: string, payload: Record<string, unknown>): string {
  return String(template || '').replace(/\{\{([\w.]+)\}\}/g, (_m, key) => {
    const val = getNestedField(payload, key);
    return val !== undefined && val !== null ? String(val) : `{{${key}}}`;
  });
}

export function executeWorkflowRule(params: {
  tenantId: string;
  rule: WorkflowRuleDefinition;
  triggerPayload: Record<string, unknown>;
  dryRun: boolean;
  actorUid: string;
  replayRunId?: string;
}) {
  const { tenantId, rule, triggerPayload, dryRun, actorUid, replayRunId } = params;
  const conditionEval = evaluateWorkflowCondition(rule, triggerPayload);
  const stepLogs: WorkflowExecutionStepLog[] = [];

  if (!conditionEval.matched) {
    const runRecord = persistence.upsertInTenant('workflowRuns', {
      id: `wfr-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      tenantId,
      workflowId: rule.id,
      workflowName: rule.name,
      triggerType: rule.triggerType,
      dryRun,
      matched: false,
      status: 'condition_not_met',
      conditionReason: conditionEval.reason,
      triggerPayload,
      stepLogs: [],
      replayedFromRunId: replayRunId || null,
      executedBy: actorUid,
      executedAt: new Date().toISOString(),
    });
    return { run: runRecord, conditionEval, stepLogs };
  }

  for (const step of rule.actions || []) {
    if (dryRun) {
      stepLogs.push({
        stepId: step.id,
        actionType: step.type,
        label: step.label,
        status: 'simulated',
        detail: `[Dry Run] Would execute ${step.type}: ${interpolateWorkflowText(
          String(step.config?.title || step.config?.subject || step.config?.eventType || step.label),
          triggerPayload
        )}`,
      });
      continue;
    }

    if (step.type === 'create_task') {
      const task = persistence.upsertInTenant('tasks', {
        id: `task-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        title: interpolateWorkflowText(String(step.config?.title || rule.name), triggerPayload),
        description: interpolateWorkflowText(
          String(step.config?.description || `Auto-created by workflow "${rule.name}".`),
          triggerPayload
        ),
        assigneeName: String(step.config?.assigneeName || 'Founder'),
        priority: String(step.config?.priority || 'High'),
        status: 'backlog',
        dueDate: new Date(Date.now() + 2 * 86400_000).toISOString().split('T')[0],
        loggedHours: 0,
        billable: false,
        hourlyRateINR: 0,
        projectName: `Workflow: ${rule.name}`,
      });
      stepLogs.push({
        stepId: step.id,
        actionType: step.type,
        label: step.label,
        status: 'executed',
        createdRecordId: task.id,
        detail: `Created task ${task.id}: "${task.title}"`,
      });
    } else if (step.type === 'create_ticket') {
      const ticket = persistence.upsertInTenant('tickets', {
        id: `tick-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        ticketNumber: `TICK-${Math.floor(1000 + Math.random() * 8999)}`,
        customerName: interpolateWorkflowText(String(step.config?.customerName || '{{customerName}}'), triggerPayload),
        customerEmail: interpolateWorkflowText(String(step.config?.customerEmail || '{{customerEmail}}'), triggerPayload),
        subject: interpolateWorkflowText(String(step.config?.subject || rule.name), triggerPayload),
        priority: String(step.config?.priority || 'High'),
        status: 'open',
        channel: 'portal',
        assignedAgent: String(step.config?.assignedAgent || 'Operations Desk'),
        slaHours: Number(step.config?.slaHours || 4),
        slaDeadline: new Date(Date.now() + Number(step.config?.slaHours || 4) * 3600_000).toISOString(),
        messages: [
          {
            id: `msg-${Date.now()}`,
            sender: 'staff',
            authorName: 'Workflow Engine',
            text: interpolateWorkflowText(String(step.config?.note || rule.description), triggerPayload),
            timestamp: new Date().toISOString(),
          },
        ],
      });
      stepLogs.push({
        stepId: step.id,
        actionType: step.type,
        label: step.label,
        status: 'executed',
        createdRecordId: ticket.id,
        detail: `Opened ticket ${ticket.ticketNumber} (${ticket.id})`,
      });
    } else if (step.type === 'enqueue_outbox') {
      const evt = persistence.enqueueOutboxEvent(
        tenantId,
        String(step.config?.eventType || `workflow.${rule.triggerType}`),
        'workflow',
        rule.id,
        {
          workflowName: rule.name,
          message: interpolateWorkflowText(String(step.config?.message || rule.description), triggerPayload),
          payload: triggerPayload,
        }
      );
      stepLogs.push({
        stepId: step.id,
        actionType: step.type,
        label: step.label,
        status: 'executed',
        createdRecordId: evt.id,
        detail: `Enqueued outbox event ${evt.id}`,
      });
    } else if (step.type === 'append_timeline') {
      const entry = persistence.upsertInTenant('timeline', {
        id: `tl-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
        tenantId,
        customerId: String(triggerPayload.customerId || 'workspace'),
        type: 'workflow',
        title: rule.name,
        detail: interpolateWorkflowText(String(step.config?.detail || rule.description), triggerPayload),
        actor: `workflow:${actorUid}`,
        timestamp: new Date().toISOString(),
      });
      stepLogs.push({
        stepId: step.id,
        actionType: step.type,
        label: step.label,
        status: 'executed',
        createdRecordId: entry.id,
        detail: `Logged CRM/Workspace timeline event ${entry.id}`,
      });
    }
  }

  if (!dryRun) {
    persistence.upsertInTenant('workflows', {
      ...rule,
      runCount: Number(rule.runCount || 0) + 1,
      lastRunAt: new Date().toISOString(),
    });
  }

  const runRecord = persistence.upsertInTenant('workflowRuns', {
    id: `wfr-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    tenantId,
    workflowId: rule.id,
    workflowName: rule.name,
    triggerType: rule.triggerType,
    dryRun,
    matched: true,
    status: dryRun ? 'dry_run_passed' : 'executed',
    conditionReason: conditionEval.reason,
    triggerPayload,
    stepLogs,
    replayedFromRunId: replayRunId || null,
    executedBy: actorUid,
    executedAt: new Date().toISOString(),
  });

  return { run: runRecord, conditionEval, stepLogs };
}

export function ensureDefaultWorkflows(tenantId: string): WorkflowRuleDefinition[] {
  const existing = persistence.listByTenant<WorkflowRuleDefinition>('workflows', tenantId);
  if (existing.length > 0) return existing;

  const defaults: WorkflowRuleDefinition[] = [
    {
      id: 'wf-low-stock-reorder',
      tenantId,
      name: 'Low Stock Threshold → Create Procurement Task',
      description: 'When remaining stock drops below 3 units, create a procurement replenishment task and enqueue an outbox alert.',
      enabled: true,
      triggerType: 'stock_low',
      conditionField: 'stockRemaining',
      conditionOperator: 'lt',
      conditionValue: '3',
      actions: [
        {
          id: 'step-1',
          type: 'create_task',
          label: 'Create Reorder Task',
          config: {
            title: 'Reorder SKU {{sku}} ({{stockRemaining}} units left)',
            description: 'Stock fell below safety threshold for {{title}}. Issue PO in Procurement Desk.',
            priority: 'Urgent',
            assigneeName: 'Operations Lead',
          },
        },
        {
          id: 'step-2',
          type: 'enqueue_outbox',
          label: 'Emit Inventory Alert',
          config: {
            eventType: 'inventory.threshold.breach',
            message: 'Low stock alert triggered for {{sku}}',
          },
        },
      ],
      runCount: 0,
    },
    {
      id: 'wf-invoice-overdue-follow-up',
      tenantId,
      name: 'Overdue Invoice → Payment Reminder Task & Log',
      description: 'Creates a receivable follow-up task whenever balanceDueINR > 0 on an overdue tax invoice.',
      enabled: true,
      triggerType: 'invoice_overdue',
      conditionField: 'balanceDueINR',
      conditionOperator: 'gt',
      conditionValue: '0',
      actions: [
        {
          id: 'step-1',
          type: 'create_task',
          label: 'Schedule AR Follow-Up',
          config: {
            title: 'Collect ₹{{balanceDueINR}} for Invoice {{invoiceNumber}}',
            description: 'Client: {{clientName}}. Follow up via UPI payment link or bank RTGS.',
            priority: 'High',
            assigneeName: 'Finance Desk',
          },
        },
        {
          id: 'step-2',
          type: 'append_timeline',
          label: 'Record Collection Reminder',
          config: {
            detail: 'Automated AR follow-up initiated for {{invoiceNumber}} (Balance ₹{{balanceDueINR}}).',
          },
        },
      ],
      runCount: 0,
    },
    {
      id: 'wf-high-value-lead',
      tenantId,
      name: 'High-Value Lead → Priority Discovery Task',
      description: 'Routes enterprise or high-budget inquiries straight to a discovery call task and timeline audit.',
      enabled: true,
      triggerType: 'lead_created',
      conditionField: 'estimatedValueINR',
      conditionOperator: 'gte',
      conditionValue: '100000',
      actions: [
        {
          id: 'step-1',
          type: 'create_task',
          label: 'Assign Discovery Call',
          config: {
            title: 'Discovery Call: {{clientName}} (₹{{estimatedValueINR}})',
            description: 'Review requirements and issue proposal/quotation within 4 business hours.',
            priority: 'High',
            assigneeName: 'Founder',
          },
        },
      ],
      runCount: 0,
    },
  ];

  return defaults.map((d) => persistence.upsertInTenant<WorkflowRuleDefinition>('workflows', d));
}
