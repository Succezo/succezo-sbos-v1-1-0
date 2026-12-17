import crypto from "crypto";
import { Router } from "express";
import { persistence } from "../../persistence";
import { executeGovernedCapability } from "../../capabilities";
import { pickAllowedFields } from "../../security";
import {
  clampFiniteNumber,
  isValidEmail,
  sanitizeTrimmedString,
} from "../../../src/utils/fieldValidation";
import {
  ensureDefaultWorkflows,
  executeWorkflowRule,
  type WorkflowRuleDefinition,
} from "../../workflowEngine";
import { classifySupportTicketWithGemini } from "../../ragAndAgentEngine";
import {
  canonicalizeAgreementSealPayload,
  computeSha256Hex,
  isAgreementImmutable,
  normalizeIpAddress,
} from "../../../src/utils/enterpriseOpsEngine";
import type { ModuleRuntimeContext } from "../../platform/registry/types";
import { createOperationsProjectsService } from "./service";

export function createOperationsProjectsController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createOperationsProjectsService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });

// Project Tasks & Work Items (Tenant-Scoped Persistence + PATCH/DELETE)
router.get('/tasks', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({
    success: true,
    tenantId,
    tasks: persistence.listByTenant('tasks', tenantId),
  });
});

router.post('/tasks', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'tasks.workitem.manage',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      const { id, title, description, assigneeName, priority, status, dueDate, hourlyRateINR, projectName, dependencyTaskId } =
        req.body || {};
      if (!title) throw new Error('Task title is required.');
      const task = persistence.upsertInTenant('tasks', {
        id: id || `task-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        title: String(title),
        description: String(description || ''),
        assigneeName: String(assigneeName || 'Founder'),
        priority: String(priority || 'Normal'),
        status: String(status || 'backlog'),
        dueDate: dueDate || new Date().toISOString().split('T')[0],
        loggedHours: Number(req.body?.loggedHours || 0),
        billable: req.body?.billable !== false,
        hourlyRateINR: Number(hourlyRateINR) || 2500,
        projectName: projectName ? String(projectName) : 'General Operations',
        dependencyTaskId: dependencyTaskId ? String(dependencyTaskId) : undefined,
      });
      return { success: true, task };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.patch('/tasks/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const existing = persistence.getInTenant('tasks', tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Task not found.' });
  const safePatch = pickAllowedFields(req.body, [
    'title',
    'description',
    'assigneeId',
    'assigneeName',
    'priority',
    'status',
    'dueDate',
    'loggedHours',
    'billable',
    'hourlyRateINR',
    'projectName',
    'dependencyTaskId',
    'billedInvoiceNumber',
  ]);
  const updated = persistence.upsertInTenant('tasks', {
    ...existing,
    ...safePatch,
    id: existing.id,
    tenantId,
  });
  return res.json({ success: true, task: updated });
});

router.delete('/tasks/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const ok = persistence.deleteInTenant('tasks', tenantId, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Task not found.' });
  return res.json({ success: true, deletedId: req.params.id });
});

// 23. Customer Support Helpdesk API (Tenant-Scoped Persistence + PATCH/DELETE)
router.get('/support/tickets', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({
    success: true,
    tenantId,
    tickets: persistence.listByTenant('tickets', tenantId),
  });
});

router.post('/support/tickets', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'support.ticket.manage',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    async () => {
      const {
        id,
        ticketNumber,
        customerName,
        customerEmail,
        subject,
        priority,
        urgency,
        topic,
        tags,
        classificationConfidence,
        classificationProvider,
        status,
        channel,
        messages,
        slaDeadline,
      } = req.body || {};
      const cleanSubject = sanitizeTrimmedString(subject, 240);
      if (!cleanSubject) throw new Error('Ticket subject is required.');
      const cleanCustomerName = sanitizeTrimmedString(customerName, 120, 'Client');
      const cleanCustomerEmail = sanitizeTrimmedString(customerEmail, 150);
      if (cleanCustomerEmail && !isValidEmail(cleanCustomerEmail)) {
        throw new Error('Invalid customer email address.');
      }
      const firstMsgText = Array.isArray(messages) && messages[0]?.text ? String(messages[0].text) : '';
      const shouldClassify = !urgency || !topic || !Array.isArray(tags) || tags.length === 0;
      const autoTagged = shouldClassify
        ? await classifySupportTicketWithGemini({
            subject: cleanSubject,
            message: firstMsgText,
            channel: sanitizeTrimmedString(channel, 32, 'portal'),
            requestedPriority: priority ? String(priority) : undefined,
          })
        : null;

      const resolvedUrgency = sanitizeTrimmedString(urgency || autoTagged?.urgency || priority, 24, 'Medium');
      const resolvedTopic = sanitizeTrimmedString(topic || autoTagged?.topic, 80, 'General Inquiry');
      const resolvedTags =
        Array.isArray(tags) && tags.length > 0
          ? tags.map((t: unknown) => sanitizeTrimmedString(t, 40)).filter(Boolean).slice(0, 6)
          : autoTagged?.tags || [];
      const slaHours = Math.round(clampFiniteNumber(req.body?.slaHours ?? 8, 1, 720, 8));
      const parsedSlaDeadline =
        slaDeadline && !Number.isNaN(Date.parse(String(slaDeadline)))
          ? new Date(String(slaDeadline)).toISOString()
          : new Date(Date.now() + slaHours * 3600_000).toISOString();
      const allowedStatuses = new Set(['open', 'in_progress', 'resolved', 'closed']);
      const cleanStatus = allowedStatuses.has(String(status || 'open')) ? String(status || 'open') : 'open';

      const ticket = persistence.upsertInTenant('tickets', {
        id: id || `tick-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        ticketNumber: ticketNumber || `TICK-${Math.floor(1000 + Math.random() * 8999)}`,
        customerName: cleanCustomerName,
        customerEmail: cleanCustomerEmail,
        subject: cleanSubject,
        priority: sanitizeTrimmedString(priority || resolvedUrgency, 24, 'Medium'),
        urgency: resolvedUrgency,
        topic: resolvedTopic,
        tags: resolvedTags,
        classificationConfidence: Math.round(
          clampFiniteNumber(classificationConfidence ?? autoTagged?.confidenceScore ?? 85, 0, 100, 85)
        ),
        classificationProvider: sanitizeTrimmedString(
          classificationProvider || autoTagged?.provider,
          48,
          'deterministic_fallback'
        ),
        status: cleanStatus,
        channel: sanitizeTrimmedString(channel, 32, 'portal'),
        assignedAgent: sanitizeTrimmedString(req.body?.assignedAgent, 80, 'Founder Desk'),
        slaHours,
        slaDeadline: parsedSlaDeadline,
        messages: Array.isArray(messages) ? messages : [],
      });
      return { success: true, ticket };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.patch('/support/tickets/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const existing = persistence.getInTenant('tickets', tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Support ticket not found.' });
  const safePatch = pickAllowedFields(req.body, [
    'subject',
    'priority',
    'urgency',
    'topic',
    'tags',
    'classificationConfidence',
    'classificationProvider',
    'status',
    'assignedAgent',
    'messages',
  ]);
  if (safePatch.status !== undefined && !['open', 'in_progress', 'resolved', 'closed'].includes(String(safePatch.status))) {
    return res.status(400).json({ error: 'Invalid ticket status. Must be open, in_progress, resolved, or closed.' });
  }
  if (safePatch.subject !== undefined) {
    const cleanSubject = sanitizeTrimmedString(safePatch.subject, 240);
    if (!cleanSubject) {
      return res.status(400).json({ error: 'Ticket subject cannot be empty.' });
    }
    safePatch.subject = cleanSubject;
  }
  if (safePatch.classificationConfidence !== undefined) {
    safePatch.classificationConfidence = Math.round(
      clampFiniteNumber(safePatch.classificationConfidence, 0, 100, 85)
    );
  }
  const updated = persistence.upsertInTenant('tickets', {
    ...existing,
    ...safePatch,
    id: existing.id,
    tenantId,
  });
  return res.json({ success: true, ticket: updated });
});

router.delete('/support/tickets/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const ok = persistence.deleteInTenant('tickets', tenantId, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Support ticket not found.' });
  return res.json({ success: true, deletedId: req.params.id });
});

// 23b. POS Shifts, Immutable Stock Movement Ledger & Server-Settled POS Sales
router.get('/workflows', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const rules = ensureDefaultWorkflows(tenantId);
  return res.json({ success: true, workflows: rules });
});

router.get('/workflows/runs', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const runs = persistence
    .listByTenant('workflowRuns', tenantId)
    .sort((a, b) => String(b.executedAt || b.createdAt || '').localeCompare(String(a.executedAt || a.createdAt || '')));
  return res.json({ success: true, runs });
});

router.post('/workflows', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'workflows.rule.manage',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'admin',
      actorType: 'human',
    },
    () => {
      const body = req.body || {};
      if (!body.name) throw new Error('Workflow name is required.');
      const rule = persistence.upsertInTenant<WorkflowRuleDefinition>('workflows', {
        id: body.id || `wf-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        name: String(body.name),
        description: String(body.description || ''),
        enabled: body.enabled !== false,
        triggerType: body.triggerType || 'manual',
        conditionField: String(body.conditionField || ''),
        conditionOperator: body.conditionOperator || 'equals',
        conditionValue: String(body.conditionValue || ''),
        actions: Array.isArray(body.actions) ? body.actions : [],
        runCount: Number(body.runCount || 0),
      });
      return { success: true, workflow: rule };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.patch('/workflows/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const existing = persistence.getInTenant<WorkflowRuleDefinition>('workflows', tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Workflow rule not found.' });
  const safePatch = pickAllowedFields(req.body, [
    'name',
    'description',
    'enabled',
    'triggerType',
    'conditionField',
    'conditionOperator',
    'conditionValue',
    'actions',
  ]);
  const updated = persistence.upsertInTenant('workflows', {
    ...existing,
    ...safePatch,
    id: existing.id,
    tenantId,
  });
  return res.json({ success: true, workflow: updated });
});

router.delete('/workflows/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const ok = persistence.deleteInTenant('workflows', tenantId, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Workflow rule not found.' });
  return res.json({ success: true, deletedId: req.params.id });
});

router.post('/workflows/:id/execute', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'workflows.rule.execute',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      ensureDefaultWorkflows(tenantId);
      const rule = persistence.getInTenant<WorkflowRuleDefinition>('workflows', tenantId, req.params.id);
      if (!rule) throw new Error('Workflow rule not found.');
      const dryRun = Boolean(req.body?.dryRun);
      let triggerPayload = req.body?.triggerPayload || {};
      const replayRunId = req.body?.replayRunId;
      if (replayRunId) {
        const oldRun = persistence.getInTenant('workflowRuns', tenantId, String(replayRunId));
        if (oldRun?.triggerPayload && typeof oldRun.triggerPayload === 'object') {
          triggerPayload = oldRun.triggerPayload;
        }
      }
      const out = executeWorkflowRule({
        tenantId,
        rule,
        triggerPayload,
        dryRun,
        actorUid: req.auth?.uid || 'staff',
        replayRunId,
      });
      return { success: true, ...out };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.get('/agreements', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({
    success: true,
    agreements: persistence.listByTenant('agreements', tenantId),
  });
});

router.post('/agreements', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'agreements.drm.manage',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      const body = req.body?.agreement || req.body || {};
      if (!body.id || !body.title) throw new Error('Agreement id and title are required.');
      const existing = persistence.getInTenant('agreements', tenantId, String(body.id));
      if (existing && isAgreementImmutable(existing as any)) {
        throw new Error(
          `Agreement ${existing.docNumber} is sealed and locked (dual-signed). Create a vN+1 Amendment copy instead of mutating.`
        );
      }
      const saved = persistence.upsertInTenant('agreements', {
        ...body,
        tenantId,
      });
      return { success: true, agreement: saved };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.post('/agreements/:id/sign', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const body = req.body || {};
  const existing = persistence.getInTenant('agreements', tenantId, req.params.id) || body.agreement;
  if (!existing) {
    return res.status(404).json({ error: 'Agreement not found.' });
  }
  if (isAgreementImmutable(existing as any)) {
    return res.status(409).json({ error: 'Agreement is already dual-signed and DRM sealed.' });
  }
  const role = body.signerRole === 'management' ? 'management' : 'counterparty';
  const signerName = String(body.signerName || '').trim();
  if (!signerName) {
    return res.status(400).json({ error: 'Authorized signer name is required.' });
  }
  const signedAt = new Date().toISOString();
  const sourceIp = normalizeIpAddress(
    (req.headers['x-forwarded-for'] as string) || req.ip || '127.0.0.1'
  );
  const sigHash = await computeSha256Hex(
    `${existing.id}:${existing.version}:${role}:${signerName}:${signedAt}:${sourceIp}`
  );
  const sigRecord = {
    signerName,
    signerEmail: String(body.signerEmail || ''),
    signerRole: role,
    signedAt,
    ipAddress: sourceIp,
    deviceFingerprint: String(body.deviceFingerprint || req.headers['user-agent'] || 'Browser-WebAuth'),
    signatureHash: `sha256:${sigHash.slice(0, 32)}`,
  };

  const nextDoc: any = {
    ...existing,
    tenantId,
    managementSignature: role === 'management' ? sigRecord : existing.managementSignature,
    counterpartySignature: role === 'counterparty' ? sigRecord : existing.counterpartySignature,
    updatedAt: signedAt,
  };

  const hasMgmt = Boolean(nextDoc.managementSignature);
  const hasCp = Boolean(nextDoc.counterpartySignature);
  if (hasMgmt && hasCp) {
    const fullSeal = await computeSha256Hex(canonicalizeAgreementSealPayload(nextDoc));
    nextDoc.signingStage = 'dual_signed';
    nextDoc.status = 'signed';
    nextDoc.signedAt = signedAt;
    nextDoc.lockedAt = signedAt;
    nextDoc.signerName = `${nextDoc.managementSignature.signerName} + ${nextDoc.counterpartySignature.signerName}`;
    nextDoc.signatureVerificationHash = `sha256:${fullSeal.slice(0, 24)}`;
    nextDoc.drmExecutionSealHash = `sha256:${fullSeal}`;
  } else if (hasMgmt) {
    nextDoc.signingStage = 'management_signed';
    nextDoc.status = 'accepted';
  } else {
    nextDoc.signingStage = 'drm_locked';
    nextDoc.status = 'sent';
  }

  const saved = persistence.upsertInTenant('agreements', nextDoc);
  return res.json({ success: true, agreement: saved });
});

router.get('/agreements/:id/verify-seal', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const existing = persistence.getInTenant('agreements', tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Agreement not found.' });
  const expected = `sha256:${await computeSha256Hex(canonicalizeAgreementSealPayload(existing as any))}`;
  const intact = Boolean(existing.drmExecutionSealHash && existing.drmExecutionSealHash === expected);
  return res.json({
    success: true,
    intact,
    recordedSealHash: existing.drmExecutionSealHash || null,
    recomputedSealHash: expected,
  });
});

// 25b. HRMS Zero-Trust Office IP, Biometrics, Terminal Webhook & Field Visits
  return router;
}
