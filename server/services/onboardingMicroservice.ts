import crypto from 'crypto';
import type { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  buildAnonymizedCrossTenantMetrics,
  checkCanCompleteTask,
  computeOnboardingRiskScore,
  evaluateEvidenceQuality,
  evaluateRuleDrivenTasks,
  generatePortalToken,
  OnboardingCase,
  OnboardingEntityType,
  OnboardingEvidenceItem,
  OnboardingExceptionRecord,
  OnboardingTemplate,
  recomputeTaskDependenciesAndSla,
  scanEvidenceExpiryAndRecertification,
} from './onboardingIntelligenceEngine';

interface OnboardingTenantState {
  id: string;
  tenantId: string;
  templates: OnboardingTemplate[];
  cases: OnboardingCase[];
  updatedAt: string;
  [key: string]: unknown;
}

const STATE_RECORD_ID = 'onboarding-state';

const DEFAULT_ASSIGNEES: Record<string, string> = {
  hr_ops: 'Priya Subramanian (HR Ops)',
  it_admin: 'DevOps Provisioning Queue',
  compliance: 'Risk & KYC Desk',
  legal: 'Legal Contracts Counsel',
  external_subject: 'External Subject (Self-Service Portal)',
  finance: 'AP & Treasury Desk',
};

function hoursFromNowIso(hours: number): string {
  return new Date(Date.now() + hours * 3600000).toISOString();
}

function daysFromNowIso(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

function seedOnboardingState(tenantId: string): OnboardingTenantState {
  const templates: OnboardingTemplate[] = [
    {
      id: 'tpl-emp-v2',
      code: 'ONB-EMP',
      name: 'Employee Joining & Compliance Onboarding',
      entityType: 'employee',
      version: 2,
      published: true,
      targetMasterModule: 'hr-hcm',
      slaTotalHours: 72,
      rulesDescription: 'Standard joining checklist; appends cross-border work permit step when tag `cross_border` is active.',
      tasks: [
        { taskKey: 'collect_id', title: 'Collect Government ID & Tax Proof', assigneeRole: 'external_subject', dependsOnTaskKeys: [], slaHours: 24, requiresDocument: true, requiresESignature: false, requiresIdentityCheck: true },
        { taskKey: 'sign_contract', title: 'Execute Employment Agreement (E-Sign)', assigneeRole: 'external_subject', dependsOnTaskKeys: ['collect_id'], slaHours: 36, requiresDocument: true, requiresESignature: true, requiresIdentityCheck: false },
        { taskKey: 'work_permit', title: 'Verify Cross-Border Work Authorization', assigneeRole: 'compliance', dependsOnTaskKeys: ['collect_id'], slaHours: 48, requiresDocument: true, requiresESignature: false, requiresIdentityCheck: true, conditionTag: 'cross_border' },
        { taskKey: 'provision_access', title: 'Provision SSO, Laptop & HR Master Handoff', assigneeRole: 'it_admin', dependsOnTaskKeys: ['sign_contract'], slaHours: 72, requiresDocument: false, requiresESignature: false, requiresIdentityCheck: false },
      ],
      updatedAt: new Date().toISOString(),
      updatedBy: 'people-ops@succezo.io',
    },
    {
      id: 'tpl-vendor-v1',
      code: 'ONB-VND',
      name: 'Vendor KYB, Tax & Security Due Diligence',
      entityType: 'vendor',
      version: 1,
      published: true,
      targetMasterModule: 'procurement',
      slaTotalHours: 96,
      rulesDescription: 'Collects GST/W-9 & bank mandate; requires SOC-2 security review when tag `high_risk` is applied.',
      tasks: [
        { taskKey: 'vendor_kyb', title: 'Submit Tax Registration & Bank Mandate', assigneeRole: 'external_subject', dependsOnTaskKeys: [], slaHours: 24, requiresDocument: true, requiresESignature: false, requiresIdentityCheck: true },
        { taskKey: 'security_soc2', title: 'Upload SOC-2 / ISO-27001 Attestation', assigneeRole: 'compliance', dependsOnTaskKeys: ['vendor_kyb'], slaHours: 48, requiresDocument: true, requiresESignature: false, requiresIdentityCheck: false, conditionTag: 'high_risk' },
        { taskKey: 'msa_sign', title: 'Countersign Master Services Agreement', assigneeRole: 'legal', dependsOnTaskKeys: ['vendor_kyb'], slaHours: 72, requiresDocument: true, requiresESignature: true, requiresIdentityCheck: false },
        { taskKey: 'ap_activate', title: 'Approve Vendor Payout & Activate Master', assigneeRole: 'finance', dependsOnTaskKeys: ['msa_sign'], slaHours: 96, requiresDocument: false, requiresESignature: false, requiresIdentityCheck: false },
      ],
      updatedAt: new Date().toISOString(),
      updatedBy: 'procurement@succezo.io',
    },
    {
      id: 'tpl-customer-v1',
      code: 'ONB-CST',
      name: 'Enterprise Customer & Tenant Kickoff',
      entityType: 'customer',
      version: 1,
      published: true,
      targetMasterModule: 'crm',
      slaTotalHours: 48,
      rulesDescription: 'Fast-track commercial kickoff with order form e-signature and workspace provisioning.',
      tasks: [
        { taskKey: 'order_form', title: 'Countersign Order Form & DPA', assigneeRole: 'external_subject', dependsOnTaskKeys: [], slaHours: 16, requiresDocument: true, requiresESignature: true, requiresIdentityCheck: false },
        { taskKey: 'workspace_setup', title: 'Configure Tenant Entitlements & SSO', assigneeRole: 'it_admin', dependsOnTaskKeys: ['order_form'], slaHours: 48, requiresDocument: false, requiresESignature: false, requiresIdentityCheck: false },
      ],
      updatedAt: new Date().toISOString(),
      updatedBy: 'revops@succezo.io',
    },
    {
      id: 'tpl-partner-v1',
      code: 'ONB-PRT',
      name: 'Channel Partner & Reseller Accreditation',
      entityType: 'partner',
      version: 1,
      published: true,
      targetMasterModule: 'crm',
      slaTotalHours: 72,
      rulesDescription: 'Verifies agency entity credentials, partner agreement e-sign, and sandbox activation.',
      tasks: [
        { taskKey: 'partner_kyc', title: 'Verify Partner Business Registration', assigneeRole: 'compliance', dependsOnTaskKeys: [], slaHours: 24, requiresDocument: true, requiresESignature: false, requiresIdentityCheck: true },
        { taskKey: 'partner_msa', title: 'Sign Channel Reseller Agreement', assigneeRole: 'external_subject', dependsOnTaskKeys: ['partner_kyc'], slaHours: 48, requiresDocument: true, requiresESignature: true, requiresIdentityCheck: false },
      ],
      updatedAt: new Date().toISOString(),
      updatedBy: 'partnerships@succezo.io',
    },
    {
      id: 'tpl-tenant-v1',
      code: 'ONB-TNT',
      name: 'Multi-Tenant Workspace Provisioning',
      entityType: 'tenant',
      version: 1,
      published: true,
      targetMasterModule: 'tenants',
      slaTotalHours: 24,
      rulesDescription: 'Validates custom domain, residency zone, and initial admin identity verification.',
      tasks: [
        { taskKey: 'tenant_admin_kyc', title: 'Verify Primary Tenant Admin Identity', assigneeRole: 'compliance', dependsOnTaskKeys: [], slaHours: 8, requiresDocument: true, requiresESignature: false, requiresIdentityCheck: true },
        { taskKey: 'tenant_cutover', title: 'Validate Custom Domain & Activate Tenant', assigneeRole: 'it_admin', dependsOnTaskKeys: ['tenant_admin_kyc'], slaHours: 24, requiresDocument: false, requiresESignature: false, requiresIdentityCheck: false },
      ],
      updatedAt: new Date().toISOString(),
      updatedBy: 'platform@succezo.io',
    },
  ];

  const case1Tasks = evaluateRuleDrivenTasks(templates[0], ['standard'], DEFAULT_ASSIGNEES);
  case1Tasks[0].status = 'completed';
  case1Tasks[0].completedAt = hoursFromNowIso(-12);
  const case1Recomputed = recomputeTaskDependenciesAndSla(case1Tasks);

  const case2Tasks = evaluateRuleDrivenTasks(templates[1], ['high_risk'], DEFAULT_ASSIGNEES);
  case2Tasks[0].dueAt = hoursFromNowIso(-4); // simulate SLA overdue task for escalation demo
  const case2Recomputed = recomputeTaskDependenciesAndSla(case2Tasks);

  const cases: OnboardingCase[] = [
    {
      id: 'onb-case-101',
      caseNumber: 'ONB-2026-101',
      entityType: 'employee',
      subjectName: 'Siddharth Menon',
      subjectEmail: 'siddharth.menon@succezo.io',
      templateId: 'tpl-emp-v2',
      templateVersion: 2,
      appliedRuleTags: ['standard'],
      status: 'in_progress',
      riskTier: 'low',
      riskScore: 15,
      identityVerificationStatus: 'verified',
      externalPortalToken: generatePortalToken('ONB-2026-101'),
      externalInviteSentAt: hoursFromNowIso(-24),
      slaDeadlineAt: hoursFromNowIso(48),
      reopenedCount: 0,
      tasks: case1Recomputed,
      evidence: [
        {
          id: 'ev-101',
          taskKey: 'collect_id',
          title: 'Government ID & PAN Proof.pdf',
          documentType: 'id_proof',
          submittedBy: 'siddharth.menon@succezo.io',
          submittedAt: hoursFromNowIso(-14),
          fileSizeKb: 420,
          mimeType: 'application/pdf',
          qualityScore: 98,
          qualityIssues: [],
          qualityStatus: 'passed',
          eSignatureRef: {
            provider: 'aadhaar_esign',
            envelopeId: 'ESIGN-IN-88921',
            signedAt: hoursFromNowIso(-13),
            status: 'signed',
          },
          expiresAt: daysFromNowIso(28),
          recertificationDueAt: daysFromNowIso(365),
          verificationStatus: 'verified',
        },
      ],
      exceptions: [],
      approvalDecision: { status: 'pending' },
      createdAt: hoursFromNowIso(-24),
      updatedAt: hoursFromNowIso(-12),
    },
    {
      id: 'onb-case-102',
      caseNumber: 'ONB-2026-102',
      entityType: 'vendor',
      subjectName: 'Apex Cloud Infrastructure Pvt Ltd',
      subjectEmail: 'compliance@apexcloud.example',
      templateId: 'tpl-vendor-v1',
      templateVersion: 1,
      appliedRuleTags: ['high_risk'],
      status: 'exception_review',
      riskTier: 'high',
      riskScore: 71,
      identityVerificationStatus: 'pending',
      externalPortalToken: generatePortalToken('ONB-2026-102'),
      externalInviteSentAt: hoursFromNowIso(-30),
      slaDeadlineAt: hoursFromNowIso(36),
      reopenedCount: 0,
      tasks: case2Recomputed,
      evidence: [
        {
          id: 'ev-102',
          taskKey: 'security_soc2',
          title: 'SOC2_Bridge_Letter.pdf',
          documentType: 'security_soc2',
          submittedBy: 'compliance@apexcloud.example',
          submittedAt: hoursFromNowIso(-6),
          fileSizeKb: 310,
          mimeType: 'application/pdf',
          qualityScore: 86,
          qualityIssues: [],
          qualityStatus: 'passed',
          expiresAt: daysFromNowIso(15),
          recertificationDueAt: daysFromNowIso(20),
          verificationStatus: 'pending',
        },
      ],
      exceptions: [
        {
          id: 'exc-102',
          reason: 'SOC-2 Type II final audit report delayed by 14 days; bridge letter provided.',
          riskLevel: 'high',
          raisedBy: 'procurement@succezo.io',
          raisedAt: hoursFromNowIso(-5),
          status: 'open',
        },
      ],
      approvalDecision: { status: 'pending' },
      createdAt: hoursFromNowIso(-30),
      updatedAt: hoursFromNowIso(-5),
    },
  ];

  return {
    id: STATE_RECORD_ID,
    tenantId,
    templates,
    cases,
    updatedAt: new Date().toISOString(),
  };
}

function getOrCreateState(tenantId: string): OnboardingTenantState {
  const existing = persistence.getInTenant<OnboardingTenantState>('onboardingData', tenantId, STATE_RECORD_ID);
  if (existing) return existing;
  const seeded = seedOnboardingState(tenantId);
  persistence.upsertInTenant('onboardingData', seeded);
  return seeded;
}

function saveState(state: OnboardingTenantState): OnboardingTenantState {
  state.updatedAt = new Date().toISOString();
  persistence.upsertInTenant('onboardingData', state);
  return state;
}

export function attachOnboardingMicroserviceRoutes(router: Router): void {
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);

    // Refresh SLA breach flags dynamically
    for (const c of state.cases) {
      c.tasks = recomputeTaskDependenciesAndSla(c.tasks);
    }

    const expiryAlerts = scanEvidenceExpiryAndRecertification(state.cases);
    // Anonymized cross-tenant metrics (never exposes any other tenant IDs or subject data)
    const crossTenantMetrics = buildAnonymizedCrossTenantMetrics([
      {
        tenantHash: crypto.createHash('sha256').update(tenantId).digest('hex').slice(0, 8),
        cases: state.cases,
      },
    ]);

    return res.json({
      ok: true,
      tenantId,
      kpis: {
        activeCases: state.cases.filter((c) => c.status !== 'completed').length,
        completedCases: state.cases.filter((c) => c.status === 'completed').length,
        overdueSlaTasks: state.cases.reduce(
          (sum, c) => sum + c.tasks.filter((t) => t.slaBreached).length,
          0
        ),
        openExceptions: state.cases.reduce(
          (sum, c) => sum + c.exceptions.filter((e) => e.status === 'open').length,
          0
        ),
        expiryAndRecertAlerts: expiryAlerts.length,
        templateCount: state.templates.length,
      },
      templates: state.templates,
      cases: state.cases,
      expiryAlerts,
      crossTenantMetrics,
    });
  });

  // --------------------------------------------------------------------------
  // Submodule 1: onboarding.templates (Version-Controlled Templates & Rules)
  // --------------------------------------------------------------------------
  router.post('/templates', requireModuleEntitlement('onboarding', 'onboarding.templates'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const entityType = (body.entityType as OnboardingEntityType) || 'employee';
    if (!name) return res.status(400).json({ error: 'Template name is required.' });

    const existingSame = state.templates.filter((t) => t.code === body.code && body.code);
    const nextVersion = existingSame.length > 0 ? Math.max(...existingSame.map((t) => t.version)) + 1 : 1;

    const targetMap: Record<OnboardingEntityType, OnboardingTemplate['targetMasterModule']> = {
      employee: 'hr-hcm',
      customer: 'crm',
      vendor: 'procurement',
      partner: 'crm',
      tenant: 'tenants',
    };

    const template: OnboardingTemplate = {
      id: `tpl-${crypto.randomBytes(4).toString('hex')}`,
      code: String(body.code || `ONB-${entityType.slice(0, 3).toUpperCase()}`),
      name,
      entityType,
      version: nextVersion,
      published: true,
      targetMasterModule: targetMap[entityType] || 'crm',
      slaTotalHours: Math.max(8, Number(body.slaTotalHours) || 72),
      rulesDescription: String(body.rulesDescription || 'Rules-driven onboarding workflow with prerequisite sequencing.').trim(),
      tasks: Array.isArray(body.tasks) && body.tasks.length > 0
        ? body.tasks
        : [
            { taskKey: 'intake_docs', title: 'Collect Required Onboarding Documents', assigneeRole: 'external_subject', dependsOnTaskKeys: [], slaHours: 24, requiresDocument: true, requiresESignature: false, requiresIdentityCheck: true },
            { taskKey: 'sign_agreement', title: 'Execute Agreement E-Signature', assigneeRole: 'external_subject', dependsOnTaskKeys: ['intake_docs'], slaHours: 48, requiresDocument: true, requiresESignature: true, requiresIdentityCheck: false },
            { taskKey: 'final_activation', title: 'Compliance Review & Downstream Activation', assigneeRole: 'compliance', dependsOnTaskKeys: ['sign_agreement'], slaHours: 72, requiresDocument: false, requiresESignature: false, requiresIdentityCheck: false },
          ],
      updatedAt: new Date().toISOString(),
      updatedBy: req.auth?.email || 'onboarding-admin',
    };

    state.templates.unshift(template);
    saveState(state);
    return res.status(201).json({ ok: true, template });
  });

  // --------------------------------------------------------------------------
  // Submodule 2: onboarding.tasks_sla (Launch Single/Bulk, Task Dependencies, Reminders, Escalations, Pause/Reopen)
  // --------------------------------------------------------------------------
  router.post('/cases', requireModuleEntitlement('onboarding', 'onboarding.tasks_sla'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const body = req.body || {};
    const template =
      state.templates.find((t) => t.id === body.templateId) ||
      state.templates.find((t) => t.entityType === body.entityType) ||
      state.templates[0];
    if (!template) return res.status(404).json({ error: 'Onboarding template not found.' });

    const subjects: Array<{ name: string; email: string }> = Array.isArray(body.bulkSubjects) && body.bulkSubjects.length > 0
      ? body.bulkSubjects
          .map((s: any) => ({ name: String(s.name || '').trim(), email: String(s.email || '').trim() }))
          .filter((s: { name: string; email: string }) => s.name && s.email)
      : [{ name: String(body.subjectName || '').trim(), email: String(body.subjectEmail || '').trim() }];

    if (subjects.length === 0 || !subjects[0].name || !subjects[0].email) {
      return res.status(400).json({ error: 'subjectName and subjectEmail (or bulkSubjects) are required.' });
    }

    const ruleTags: string[] = Array.isArray(body.ruleTags)
      ? body.ruleTags.map((t: any) => String(t).trim()).filter(Boolean)
      : String(body.ruleTags || 'standard')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);

    const createdCases: OnboardingCase[] = [];
    for (const subj of subjects) {
      const caseNumber = `ONB-2026-${101 + state.cases.length + createdCases.length}`;
      const tasks = evaluateRuleDrivenTasks(template, ruleTags, DEFAULT_ASSIGNEES);
      const risk = computeOnboardingRiskScore({
        entityType: template.entityType,
        appliedRuleTags: ruleTags,
        identityVerificationStatus: 'pending',
        openExceptions: 0,
        failedQualityDocs: 0,
      });

      const newCase: OnboardingCase = {
        id: `onb-${crypto.randomBytes(4).toString('hex')}`,
        caseNumber,
        entityType: template.entityType,
        subjectName: subj.name,
        subjectEmail: subj.email,
        templateId: template.id,
        templateVersion: template.version,
        appliedRuleTags: ruleTags,
        status: 'in_progress',
        riskTier: risk.riskTier,
        riskScore: risk.riskScore,
        identityVerificationStatus: 'pending',
        externalPortalToken: generatePortalToken(caseNumber),
        externalInviteSentAt: body.sendExternalInvite !== false ? new Date().toISOString() : undefined,
        slaDeadlineAt: hoursFromNowIso(template.slaTotalHours),
        reopenedCount: 0,
        tasks,
        evidence: [],
        exceptions: [],
        approvalDecision: { status: 'pending' },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      createdCases.push(newCase);
      state.cases.unshift(newCase);
    }

    saveState(state);
    return res.status(201).json({
      ok: true,
      count: createdCases.length,
      case: createdCases[0],
      cases: createdCases,
    });
  });

  router.post('/cases/:caseId/tasks/:taskKey/complete', requireModuleEntitlement('onboarding', 'onboarding.tasks_sla'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const onboardingCase = state.cases.find((c) => c.id === req.params.caseId);
    if (!onboardingCase) return res.status(404).json({ error: 'Onboarding case not found.' });
    if (onboardingCase.status === 'paused') {
      return res.status(409).json({ error: 'Cannot complete tasks while onboarding case is paused. Reopen first.' });
    }

    const depCheck = checkCanCompleteTask(onboardingCase.tasks, String(req.params.taskKey));
    if (!depCheck.allowed) {
      return res.status(409).json({
        error: `Task blocked by unmet prerequisites: ${depCheck.blockingTasks.join(', ')}.`,
        code: 'TASK_DEPENDENCY_BLOCKED',
        blockingTasks: depCheck.blockingTasks,
      });
    }

    const task = onboardingCase.tasks.find((t) => t.taskKey === req.params.taskKey)!;
    task.status = 'completed';
    task.completedAt = new Date().toISOString();
    onboardingCase.tasks = recomputeTaskDependenciesAndSla(onboardingCase.tasks);

    const allDone = onboardingCase.tasks.every((t) => t.status === 'completed' || t.status === 'waived');
    if (allDone && onboardingCase.status === 'in_progress') {
      onboardingCase.status = 'pending_approval';
    }
    onboardingCase.updatedAt = new Date().toISOString();
    saveState(state);
    return res.json({ ok: true, case: onboardingCase });
  });

  router.post('/cases/:caseId/tasks/:taskKey/remind', requireModuleEntitlement('onboarding', 'onboarding.tasks_sla'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const onboardingCase = state.cases.find((c) => c.id === req.params.caseId);
    if (!onboardingCase) return res.status(404).json({ error: 'Onboarding case not found.' });
    const task = onboardingCase.tasks.find((t) => t.taskKey === req.params.taskKey);
    if (!task) return res.status(404).json({ error: 'Task not found.' });

    const escalate = Boolean(req.body?.escalate);
    if (escalate) {
      task.escalated = true;
      task.escalatedTo = String(req.body?.escalatedTo || 'Operations Compliance Lead');
    } else {
      task.reminderCount += 1;
      task.lastRemindedAt = new Date().toISOString();
    }
    onboardingCase.updatedAt = new Date().toISOString();
    saveState(state);
    return res.json({ ok: true, task, case: onboardingCase });
  });

  router.post('/cases/:caseId/pause-reopen', requireModuleEntitlement('onboarding', 'onboarding.tasks_sla'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const onboardingCase = state.cases.find((c) => c.id === req.params.caseId);
    if (!onboardingCase) return res.status(404).json({ error: 'Onboarding case not found.' });

    const action = req.body?.action === 'reopen' ? 'reopen' : 'pause';
    if (action === 'pause') {
      onboardingCase.status = 'paused';
      onboardingCase.pausedAt = new Date().toISOString();
      onboardingCase.pauseReason = String(req.body?.reason || 'Awaiting external documentation').trim();
    } else {
      onboardingCase.status = 'in_progress';
      onboardingCase.pausedAt = undefined;
      onboardingCase.pauseReason = undefined;
      onboardingCase.reopenedCount += 1;
    }
    onboardingCase.updatedAt = new Date().toISOString();
    saveState(state);
    return res.json({ ok: true, case: onboardingCase });
  });

  // --------------------------------------------------------------------------
  // Submodule 3: onboarding.evidence (Document Evidence, Quality Check, E-Sign, Identity/KYC, Portal Invite)
  // --------------------------------------------------------------------------
  router.post('/cases/:caseId/evidence', requireModuleEntitlement('onboarding', 'onboarding.evidence'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const onboardingCase = state.cases.find((c) => c.id === req.params.caseId);
    if (!onboardingCase) return res.status(404).json({ error: 'Onboarding case not found.' });

    const body = req.body || {};
    const title = String(body.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Evidence document title is required.' });

    const fileSizeKb = Number(body.fileSizeKb) || 280;
    const mimeType = String(body.mimeType || 'application/pdf');
    const hasESignature = Boolean(body.eSignatureProvider);
    const eSignStatus = (body.eSignStatus as 'pending' | 'signed' | 'declined') || 'signed';
    const expiresAt = body.expiresAt ? String(body.expiresAt) : daysFromNowIso(180);

    const qa = evaluateEvidenceQuality({
      title,
      mimeType,
      fileSizeKb,
      hasESignature,
      eSignStatus,
      expiresAt,
    });

    const item: OnboardingEvidenceItem = {
      id: `ev-${crypto.randomBytes(4).toString('hex')}`,
      taskKey: String(body.taskKey || onboardingCase.tasks[0]?.taskKey || 'intake_docs'),
      title,
      documentType: body.documentType || 'id_proof',
      submittedBy: String(body.submittedBy || onboardingCase.subjectEmail),
      submittedAt: new Date().toISOString(),
      fileSizeKb,
      mimeType,
      qualityScore: qa.qualityScore,
      qualityIssues: qa.qualityIssues,
      qualityStatus: qa.qualityStatus,
      eSignatureRef: hasESignature
        ? {
            provider: body.eSignatureProvider,
            envelopeId: String(body.envelopeId || `ENV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`),
            signedAt: eSignStatus === 'signed' ? new Date().toISOString() : undefined,
            status: eSignStatus,
          }
        : undefined,
      expiresAt,
      recertificationDueAt: daysFromNowIso(365),
      verificationStatus: qa.qualityStatus === 'passed' ? 'verified' : 'pending',
    };

    onboardingCase.evidence.unshift(item);
    if (body.identityVerificationStatus) {
      onboardingCase.identityVerificationStatus = body.identityVerificationStatus;
    }

    const risk = computeOnboardingRiskScore({
      entityType: onboardingCase.entityType,
      appliedRuleTags: onboardingCase.appliedRuleTags,
      identityVerificationStatus: onboardingCase.identityVerificationStatus,
      openExceptions: onboardingCase.exceptions.filter((e) => e.status === 'open').length,
      failedQualityDocs: onboardingCase.evidence.filter((e) => e.qualityStatus === 'needs_resubmission').length,
    });
    onboardingCase.riskScore = risk.riskScore;
    onboardingCase.riskTier = risk.riskTier;
    onboardingCase.updatedAt = new Date().toISOString();
    saveState(state);

    return res.status(201).json({ ok: true, evidence: item, case: onboardingCase });
  });

  router.post('/cases/:caseId/invite', requireModuleEntitlement('onboarding', 'onboarding.evidence'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const onboardingCase = state.cases.find((c) => c.id === req.params.caseId);
    if (!onboardingCase) return res.status(404).json({ error: 'Onboarding case not found.' });

    onboardingCase.externalInviteSentAt = new Date().toISOString();
    onboardingCase.externalPortalToken = generatePortalToken(onboardingCase.caseNumber);
    if (req.body?.identityVerificationStatus) {
      onboardingCase.identityVerificationStatus = req.body.identityVerificationStatus;
    }
    onboardingCase.updatedAt = new Date().toISOString();
    saveState(state);
    return res.json({
      ok: true,
      portalUrl: `/portal/onboarding/${onboardingCase.externalPortalToken}`,
      case: onboardingCase,
    });
  });

  // --------------------------------------------------------------------------
  // Submodule 4: onboarding.handoff (Exceptions, Manual Override with Accountability, Approvals & Master Handoff)
  // --------------------------------------------------------------------------
  router.post('/cases/:caseId/exceptions', requireModuleEntitlement('onboarding', 'onboarding.handoff'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const onboardingCase = state.cases.find((c) => c.id === req.params.caseId);
    if (!onboardingCase) return res.status(404).json({ error: 'Onboarding case not found.' });
    const reason = String(req.body?.reason || '').trim();
    if (!reason) return res.status(400).json({ error: 'Exception reason is required.' });

    const exc: OnboardingExceptionRecord = {
      id: `exc-${crypto.randomBytes(3).toString('hex')}`,
      reason,
      riskLevel: req.body?.riskLevel || 'medium',
      raisedBy: req.auth?.email || 'onboarding-ops',
      raisedAt: new Date().toISOString(),
      status: 'open',
    };
    onboardingCase.exceptions.unshift(exc);
    onboardingCase.status = 'exception_review';
    const risk = computeOnboardingRiskScore({
      entityType: onboardingCase.entityType,
      appliedRuleTags: onboardingCase.appliedRuleTags,
      identityVerificationStatus: onboardingCase.identityVerificationStatus,
      openExceptions: onboardingCase.exceptions.filter((e) => e.status === 'open').length,
      failedQualityDocs: onboardingCase.evidence.filter((e) => e.qualityStatus === 'needs_resubmission').length,
    });
    onboardingCase.riskScore = risk.riskScore;
    onboardingCase.riskTier = risk.riskTier;
    saveState(state);
    return res.status(201).json({ ok: true, exception: exc, case: onboardingCase });
  });

  router.post('/cases/:caseId/exceptions/:exceptionId/override', requireModuleEntitlement('onboarding', 'onboarding.handoff'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const onboardingCase = state.cases.find((c) => c.id === req.params.caseId);
    if (!onboardingCase) return res.status(404).json({ error: 'Onboarding case not found.' });
    const exc = onboardingCase.exceptions.find((e) => e.id === req.params.exceptionId);
    if (!exc) return res.status(404).json({ error: 'Exception record not found.' });

    const rationale = String(req.body?.rationale || '').trim();
    if (!rationale) {
      return res.status(400).json({ error: 'Reviewer accountability rationale is mandatory for manual overrides.' });
    }

    exc.status = 'overridden';
    exc.overrideAccountability = {
      reviewer: req.auth?.email || 'compliance-director',
      rationale,
      approvedAt: new Date().toISOString(),
      expiryDate: String(req.body?.expiryDate || daysFromNowIso(30)),
    };
    if (onboardingCase.exceptions.every((e) => e.status !== 'open')) {
      onboardingCase.status = 'pending_approval';
    }
    onboardingCase.updatedAt = new Date().toISOString();
    saveState(state);
    return res.json({ ok: true, exception: exc, case: onboardingCase });
  });

  router.post('/cases/:caseId/approve-and-handoff', requireModuleEntitlement('onboarding', 'onboarding.handoff'), async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const onboardingCase = state.cases.find((c) => c.id === req.params.caseId);
    if (!onboardingCase) return res.status(404).json({ error: 'Onboarding case not found.' });

    const openExceptions = onboardingCase.exceptions.filter((e) => e.status === 'open');
    if (openExceptions.length > 0) {
      return res.status(409).json({
        error: `Cannot approve and hand off while ${openExceptions.length} open exception(s) remain unoverridden.`,
      });
    }

    const template = state.templates.find((t) => t.id === onboardingCase.templateId);
    const targetModule = template?.targetMasterModule || 'hr-hcm';
    const reviewer = req.auth?.email || 'onboarding-approver';
    const completedAt = new Date().toISOString();
    const cycleTimeHours = Math.max(
      1,
      Number(((Date.now() - new Date(onboardingCase.createdAt).getTime()) / 3600000).toFixed(1))
    );

    // Mark remaining tasks completed on final approval
    for (const t of onboardingCase.tasks) {
      if (t.status !== 'completed' && t.status !== 'waived') {
        t.status = 'completed';
        t.completedAt = completedAt;
      }
    }

    // Publish canonical cross-module handoff event so master record owner activates record without duplication
    const handoffTarget = targetModule === 'tenants' ? 'hr-hcm' : targetModule;
    const busResult = await crossModuleEventBus.publish({
      tenantId,
      sourceModule: 'onboarding',
      targetModule: handoffTarget as any,
      eventType: 'onboarding.checklist.completed',
      summary: `Completed ${onboardingCase.entityType} onboarding (${onboardingCase.caseNumber}) for ${onboardingCase.subjectName}`,
      payload: {
        caseNumber: onboardingCase.caseNumber,
        entityType: onboardingCase.entityType,
        subjectName: onboardingCase.subjectName,
        subjectEmail: onboardingCase.subjectEmail,
      },
      actorUid: reviewer,
    });

    onboardingCase.status = 'completed';
    onboardingCase.approvalDecision = {
      status: 'approved',
      reviewer,
      decidedAt: completedAt,
      note: String(req.body?.note || 'Verified evidence and activated downstream master record.'),
    };
    onboardingCase.downstreamHandoff = {
      targetModule,
      eventType: 'onboarding.checklist.completed',
      correlationId: busResult.event?.correlationId || `cor-${crypto.randomBytes(4).toString('hex')}`,
      handedOffAt: completedAt,
      masterRecordRef: `${targetModule.toUpperCase()}-${onboardingCase.caseNumber}`,
    };
    onboardingCase.completionSummary = {
      completedAt,
      cycleTimeHours,
      tasksCompleted: onboardingCase.tasks.length,
      exceptionsOverridden: onboardingCase.exceptions.filter((e) => e.status === 'overridden').length,
      verifiedEvidenceCount: onboardingCase.evidence.filter((e) => e.verificationStatus === 'verified').length,
    };
    onboardingCase.updatedAt = completedAt;
    saveState(state);

    return res.json({
      ok: true,
      case: onboardingCase,
      busDelivered: busResult.ok,
    });
  });
}
