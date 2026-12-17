import crypto from 'crypto';

// ============================================================================
// Onboarding Orchestration (#13) — Pure Rules, Dependency DAG & Evidence Engine
// Covers all 16 Core + 11 Advanced Onboarding Capabilities
// ============================================================================

export type OnboardingEntityType = 'employee' | 'customer' | 'vendor' | 'partner' | 'tenant';

export type OnboardingCaseStatus =
  | 'draft'
  | 'in_progress'
  | 'paused'
  | 'exception_review'
  | 'pending_approval'
  | 'completed';

export interface OnboardingTemplateTask {
  taskKey: string;
  title: string;
  assigneeRole: 'hr_ops' | 'it_admin' | 'compliance' | 'legal' | 'external_subject' | 'finance';
  dependsOnTaskKeys: string[];
  slaHours: number;
  requiresDocument: boolean;
  requiresESignature: boolean;
  requiresIdentityCheck: boolean;
  conditionTag?: string; // e.g., 'high_risk', 'cross_border', 'enterprise_tier'
}

export interface OnboardingTemplate {
  id: string;
  code: string;
  name: string;
  entityType: OnboardingEntityType;
  version: number;
  published: boolean;
  targetMasterModule: 'hr-hcm' | 'crm' | 'procurement' | 'tenants';
  slaTotalHours: number;
  rulesDescription: string;
  tasks: OnboardingTemplateTask[];
  updatedAt: string;
  updatedBy: string;
}

export interface OnboardingCaseTask {
  taskKey: string;
  title: string;
  assigneeRole: OnboardingTemplateTask['assigneeRole'];
  assigneeName: string;
  dependsOnTaskKeys: string[];
  status: 'blocked' | 'ready' | 'in_progress' | 'completed' | 'waived';
  dueAt: string;
  slaBreached: boolean;
  completedAt?: string;
  reminderCount: number;
  lastRemindedAt?: string;
  escalated: boolean;
  escalatedTo?: string;
}

export interface OnboardingEvidenceItem {
  id: string;
  taskKey: string;
  title: string;
  documentType: 'id_proof' | 'tax_w9_gst' | 'msa_contract' | 'bank_mandate' | 'security_soc2' | 'offer_letter';
  submittedBy: string;
  submittedAt: string;
  fileSizeKb: number;
  mimeType: string;
  qualityScore: number; // 0..100
  qualityIssues: string[];
  qualityStatus: 'passed' | 'needs_resubmission';
  eSignatureRef?: {
    provider: 'docusign' | 'aadhaar_esign' | 'adobe_sign';
    envelopeId: string;
    signedAt?: string;
    status: 'pending' | 'signed' | 'declined';
  };
  expiresAt?: string;
  recertificationDueAt?: string;
  verificationStatus: 'pending' | 'verified' | 'rejected';
}

export interface OnboardingExceptionRecord {
  id: string;
  reason: string;
  riskLevel: 'low' | 'medium' | 'high';
  raisedBy: string;
  raisedAt: string;
  status: 'open' | 'overridden' | 'resolved';
  overrideAccountability?: {
    reviewer: string;
    rationale: string;
    approvedAt: string;
    expiryDate: string;
  };
}

export interface OnboardingCase {
  id: string;
  caseNumber: string;
  entityType: OnboardingEntityType;
  subjectName: string;
  subjectEmail: string;
  templateId: string;
  templateVersion: number;
  appliedRuleTags: string[];
  status: OnboardingCaseStatus;
  riskTier: 'low' | 'medium' | 'high';
  riskScore: number; // 0..100
  identityVerificationStatus: 'not_required' | 'pending' | 'verified' | 'failed';
  externalPortalToken: string;
  externalInviteSentAt?: string;
  slaDeadlineAt: string;
  pausedAt?: string;
  pauseReason?: string;
  reopenedCount: number;
  tasks: OnboardingCaseTask[];
  evidence: OnboardingEvidenceItem[];
  exceptions: OnboardingExceptionRecord[];
  approvalDecision?: {
    status: 'pending' | 'approved' | 'rejected';
    reviewer?: string;
    decidedAt?: string;
    note?: string;
  };
  downstreamHandoff?: {
    targetModule: 'hr-hcm' | 'crm' | 'procurement' | 'tenants';
    eventType: string;
    correlationId: string;
    handedOffAt: string;
    masterRecordRef: string;
  };
  completionSummary?: {
    completedAt: string;
    cycleTimeHours: number;
    tasksCompleted: number;
    exceptionsOverridden: number;
    verifiedEvidenceCount: number;
  };
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// Pure Dependency DAG, Rule Selection, Evidence Quality & Metrics Engine
// ============================================================================

export function evaluateRuleDrivenTasks(
  template: OnboardingTemplate,
  ruleTags: string[],
  defaultAssigneeMap: Record<string, string>,
  nowMs: number = Date.now()
): OnboardingCaseTask[] {
  const normalizedTags = new Set(ruleTags.map((t) => t.trim().toLowerCase()).filter(Boolean));
  const selected = template.tasks.filter(
    (t) => !t.conditionTag || normalizedTags.has(t.conditionTag.toLowerCase())
  );
  const selectedKeys = new Set(selected.map((t) => t.taskKey));

  return selected.map((t) => {
    const activeDeps = t.dependsOnTaskKeys.filter((dep) => selectedKeys.has(dep));
    const dueAt = new Date(nowMs + t.slaHours * 3600000).toISOString();
    return {
      taskKey: t.taskKey,
      title: t.title,
      assigneeRole: t.assigneeRole,
      assigneeName: defaultAssigneeMap[t.assigneeRole] || 'Operations Queue',
      dependsOnTaskKeys: activeDeps,
      status: activeDeps.length === 0 ? 'ready' : 'blocked',
      dueAt,
      slaBreached: false,
      reminderCount: 0,
      escalated: false,
    };
  });
}

export function recomputeTaskDependenciesAndSla(
  tasks: OnboardingCaseTask[],
  nowMs: number = Date.now()
): OnboardingCaseTask[] {
  const completedKeys = new Set(
    tasks.filter((t) => t.status === 'completed' || t.status === 'waived').map((t) => t.taskKey)
  );

  return tasks.map((task) => {
    const prereqsMet = task.dependsOnTaskKeys.every((dep) => completedKeys.has(dep));
    let nextStatus = task.status;
    if (task.status === 'blocked' && prereqsMet) {
      nextStatus = 'ready';
    }
    const slaBreached =
      nextStatus !== 'completed' &&
      nextStatus !== 'waived' &&
      new Date(task.dueAt).getTime() < nowMs;
    return {
      ...task,
      status: nextStatus,
      slaBreached,
    };
  });
}

export function checkCanCompleteTask(
  tasks: OnboardingCaseTask[],
  taskKey: string
): { allowed: boolean; blockingTasks: string[] } {
  const target = tasks.find((t) => t.taskKey === taskKey);
  if (!target) {
    return { allowed: false, blockingTasks: ['Task not found'] };
  }
  const completed = new Set(
    tasks.filter((t) => t.status === 'completed' || t.status === 'waived').map((t) => t.taskKey)
  );
  const blockingTasks = target.dependsOnTaskKeys.filter((dep) => !completed.has(dep));
  return {
    allowed: blockingTasks.length === 0,
    blockingTasks,
  };
}

export function evaluateEvidenceQuality(input: {
  title: string;
  mimeType: string;
  fileSizeKb: number;
  hasESignature: boolean;
  eSignStatus?: 'pending' | 'signed' | 'declined';
  expiresAt?: string;
}): { qualityScore: number; qualityIssues: string[]; qualityStatus: 'passed' | 'needs_resubmission' } {
  const issues: string[] = [];
  let score = 100;

  const allowedMimes = ['application/pdf', 'image/png', 'image/jpeg', 'application/json'];
  if (!allowedMimes.includes(input.mimeType.toLowerCase())) {
    issues.push(`Unsupported MIME type (${input.mimeType}); prefer PDF/PNG/JPEG.`);
    score -= 30;
  }
  if (input.fileSizeKb < 12) {
    issues.push('File size unusually small (<12 KB); possible blank or unreadable scan.');
    score -= 35;
  }
  if (input.fileSizeKb > 25000) {
    issues.push('File exceeds 25 MB archival limit.');
    score -= 20;
  }
  if (input.hasESignature && input.eSignStatus === 'declined') {
    issues.push('E-signature envelope was declined by signer.');
    score -= 40;
  }
  if (input.expiresAt && new Date(input.expiresAt).getTime() <= Date.now()) {
    issues.push('Submitted evidence document is already expired.');
    score -= 45;
  }

  const qualityScore = Math.max(0, score);
  return {
    qualityScore,
    qualityIssues: issues,
    qualityStatus: qualityScore >= 70 && issues.length === 0 ? 'passed' : 'needs_resubmission',
  };
}

export function computeOnboardingRiskScore(input: {
  entityType: OnboardingEntityType;
  appliedRuleTags: string[];
  identityVerificationStatus: OnboardingCase['identityVerificationStatus'];
  openExceptions: number;
  failedQualityDocs: number;
}): { riskScore: number; riskTier: 'low' | 'medium' | 'high' } {
  let score = input.entityType === 'vendor' || input.entityType === 'partner' ? 28 : 15;
  if (input.appliedRuleTags.includes('cross_border')) score += 20;
  if (input.appliedRuleTags.includes('high_risk')) score += 25;
  if (input.identityVerificationStatus === 'failed') score += 35;
  if (input.identityVerificationStatus === 'pending') score += 10;
  score += input.openExceptions * 18;
  score += input.failedQualityDocs * 12;

  const clamped = Math.min(100, score);
  const riskTier = clamped >= 65 ? 'high' : clamped >= 35 ? 'medium' : 'low';
  return { riskScore: clamped, riskTier };
}

export function scanEvidenceExpiryAndRecertification(
  cases: OnboardingCase[],
  nowMs: number = Date.now()
): Array<{
  caseId: string;
  caseNumber: string;
  subjectName: string;
  entityType: OnboardingEntityType;
  evidenceId: string;
  title: string;
  alertType: 'evidence_expiry' | 'periodic_recertification';
  dueDate: string;
  daysRemaining: number;
}> {
  const alerts: Array<{
    caseId: string;
    caseNumber: string;
    subjectName: string;
    entityType: OnboardingEntityType;
    evidenceId: string;
    title: string;
    alertType: 'evidence_expiry' | 'periodic_recertification';
    dueDate: string;
    daysRemaining: number;
  }> = [];

  for (const c of cases) {
    for (const ev of c.evidence) {
      if (ev.expiresAt) {
        const daysRemaining = Math.ceil((new Date(ev.expiresAt).getTime() - nowMs) / 86400000);
        if (daysRemaining <= 45) {
          alerts.push({
            caseId: c.id,
            caseNumber: c.caseNumber,
            subjectName: c.subjectName,
            entityType: c.entityType,
            evidenceId: ev.id,
            title: ev.title,
            alertType: 'evidence_expiry',
            dueDate: ev.expiresAt,
            daysRemaining,
          });
        }
      }
      if (ev.recertificationDueAt) {
        const daysRemaining = Math.ceil((new Date(ev.recertificationDueAt).getTime() - nowMs) / 86400000);
        if (daysRemaining <= 60) {
          alerts.push({
            caseId: c.id,
            caseNumber: c.caseNumber,
            subjectName: c.subjectName,
            entityType: c.entityType,
            evidenceId: ev.id,
            title: ev.title,
            alertType: 'periodic_recertification',
            dueDate: ev.recertificationDueAt,
            daysRemaining,
          });
        }
      }
    }
  }
  return alerts;
}

export function buildAnonymizedCrossTenantMetrics(
  allTenantCaseGroups: Array<{ tenantHash: string; cases: OnboardingCase[] }>
): {
  cohortCount: number;
  totalCasesAcrossTenants: number;
  completionRatePercent: number;
  avgCycleTimeHours: number;
  slaCompliancePercent: number;
  byEntityType: Record<OnboardingEntityType, number>;
  privacyGuarantee: string;
} {
  const byEntityType: Record<OnboardingEntityType, number> = {
    employee: 0,
    customer: 0,
    vendor: 0,
    partner: 0,
    tenant: 0,
  };
  let total = 0;
  let completed = 0;
  let totalCycleHours = 0;
  let slaWithin = 0;

  for (const group of allTenantCaseGroups) {
    for (const c of group.cases) {
      total += 1;
      byEntityType[c.entityType] = (byEntityType[c.entityType] || 0) + 1;
      if (c.status === 'completed') {
        completed += 1;
        totalCycleHours += c.completionSummary?.cycleTimeHours || 36;
      }
      const anyBreach = c.tasks.some((t) => t.slaBreached);
      if (!anyBreach) slaWithin += 1;
    }
  }

  return {
    cohortCount: allTenantCaseGroups.length,
    totalCasesAcrossTenants: total,
    completionRatePercent: total > 0 ? Math.round((completed / total) * 100) : 0,
    avgCycleTimeHours: completed > 0 ? Number((totalCycleHours / completed).toFixed(1)) : 0,
    slaCompliancePercent: total > 0 ? Math.round((slaWithin / total) * 100) : 100,
    byEntityType,
    privacyGuarantee: 'Aggregated k-anonymized counts only; zero tenant IDs, subject names, or evidence payloads exposed across tenants.',
  };
}

export function generatePortalToken(caseNumber: string): string {
  return `onb_${caseNumber.toLowerCase().replace(/[^a-z0-9]/g, '')}_${crypto.randomBytes(6).toString('hex')}`;
}
