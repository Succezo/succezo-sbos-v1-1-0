import crypto from 'crypto';

// ============================================================================
// Healthcare (#32) — Identity Matching, Consent, Triage Oversight, Interop, Provenance & Break-Glass Engine
// ============================================================================

export type HcQueueStatus = 'scheduled' | 'checked_in' | 'waiting' | 'called' | 'in_room' | 'completed' | 'no_show' | 'cancelled';

export interface HcRepresentative {
  id: string;
  fullName: string;
  relationship: 'parent' | 'legal_guardian' | 'healthcare_proxy' | 'caregiver';
  phone: string;
  authorityScope: 'scheduling_only' | 'full_administrative' | 'clinical_proxy';
  verified: boolean;
}

export interface HcConsentRecord {
  scope: 'care_treatment' | 'patient_portal' | 'administrative_messaging' | 'clinical_data_exchange';
  granted: boolean;
  version: string;
  updatedAt: string;
  updatedBy: string;
}

export interface HcPatient {
  id: string;
  tenantId: string;
  kind: 'patient';
  mrn: string;
  fullName: string;
  dateOfBirth: string;
  phone: string;
  email?: string;
  contactPreferences: {
    preferredChannel: 'sms' | 'email' | 'phone' | 'portal';
    language: string;
    reminderOptIn: boolean;
  };
  consents: HcConsentRecord[];
  representatives: HcRepresentative[];
  insurancePolicyRef?: string;
  insurerName?: string;
  status: 'active' | 'merged_archived';
  mergedIntoPatientId?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface HcDuplicateCandidate {
  id: string;
  tenantId: string;
  kind: 'duplicate_candidate';
  primaryPatientId: string;
  secondaryPatientId: string;
  matchScorePercent: number;
  matchedSignals: string[];
  status: 'pending_human_review' | 'merged_by_reviewer' | 'dismissed_distinct';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  detectedAt: string;
  [key: string]: unknown;
}

export interface HcProviderSchedule {
  id: string;
  tenantId: string;
  kind: 'provider';
  fullName: string;
  specialty: string;
  clinicName: string;
  roomCode: string;
  dailyCapacitySlots: number;
  bookedSlotsToday: number;
  status: 'available' | 'in_session' | 'off_duty';
  [key: string]: unknown;
}

export interface HcAppointment {
  id: string;
  tenantId: string;
  kind: 'appointment';
  patientId: string;
  providerId: string;
  clinicName: string;
  serviceType: string;
  scheduledAt: string;
  queueStatus: HcQueueStatus;
  queueToken?: string;
  checkedInAt?: string;
  reminderSentCount: number;
  lastReminderAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface HcWaitlistEntry {
  id: string;
  tenantId: string;
  kind: 'waitlist';
  patientId: string;
  specialty: string;
  preferredWindow: string;
  priority: 'routine' | 'priority' | 'urgent';
  status: 'waiting' | 'offered' | 'scheduled';
  createdAt: string;
  [key: string]: unknown;
}

export interface HcIntakeQuestionnaire {
  id: string;
  tenantId: string;
  kind: 'intake';
  patientId: string;
  appointmentId?: string;
  chiefAdministrativeReason: string;
  urgencyKeywords: string[];
  hasActiveReferral: boolean;
  consentConfirmed: boolean;
  submittedAt: string;
  [key: string]: unknown;
}

export interface HcReferralRecord {
  id: string;
  tenantId: string;
  kind: 'referral';
  patientId: string;
  fromProvider: string;
  toSpecialty: string;
  targetFacility: string;
  reason: string;
  urgency: 'routine' | 'priority' | 'urgent';
  status: 'requested' | 'clinician_approved' | 'scheduled' | 'completed';
  clinicianApprovedBy?: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface HcWorklistTask {
  id: string;
  tenantId: string;
  kind: 'worklist_task';
  patientId: string;
  category: 'triage_review' | 'follow_up' | 'referral_coordination' | 'no_show_outreach';
  title: string;
  ruleSuggestedPriority: 'routine' | 'priority' | 'urgent';
  ruleExplanation: string;
  finalPriority: 'routine' | 'priority' | 'urgent';
  clinicianOversightStatus: 'awaiting_clinician_signoff' | 'signed_off' | 'overridden_by_clinician';
  clinicianSignedBy?: string;
  clinicianSignedAt?: string;
  clinicianNote?: string;
  assignedCoordinator: string;
  status: 'open' | 'in_progress' | 'completed';
  createdAt: string;
  [key: string]: unknown;
}

export interface HcSecureMessage {
  id: string;
  tenantId: string;
  kind: 'secure_message';
  patientId: string;
  senderRole: 'care_coordinator' | 'patient' | 'representative';
  senderName: string;
  subject: string;
  body: string;
  sentAt: string;
  [key: string]: unknown;
}

export interface HcDocumentVersion {
  version: number;
  summary: string;
  sourceSystem: string;
  authorName: string;
  sha256Digest: string;
  recordedAt: string;
}

export interface HcClinicalDocumentRef {
  id: string;
  tenantId: string;
  kind: 'clinical_document';
  patientId: string;
  title: string;
  documentType: 'lab_result' | 'discharge_summary' | 'referral_letter' | 'imaging_report' | 'care_plan';
  restrictedSensitivity: 'standard' | 'restricted_sensitive';
  authorizedRoles: string[];
  currentVersion: number;
  provenance: {
    originSystem: string;
    interopStandard: 'FHIR_R4' | 'HL7_V2' | 'Direct_Upload';
    originalAuthor: string;
    createdAt: string;
  };
  versions: HcDocumentVersion[];
  [key: string]: unknown;
}

export interface HcBreakGlassAudit {
  id: string;
  tenantId: string;
  kind: 'break_glass_audit';
  documentId: string;
  patientId: string;
  accessorUid: string;
  emergencyCategory: 'acute_care_emergency' | 'patient_safety_override' | 'unconscious_patient_intake';
  justificationReason: string;
  grantedAt: string;
  expiresAt: string;
  retrospectiveReviewStatus: 'pending_compliance_review' | 'verified_appropriate' | 'escalated_audit';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  [key: string]: unknown;
}

export interface HcInteropAdapter {
  id: string;
  tenantId: string;
  kind: 'interop_adapter';
  name: string;
  standard: 'FHIR_R4' | 'HL7_V2' | 'DICOM_REF';
  endpointUrl: string;
  status: 'active' | 'paused';
  lastSyncAt: string;
  [key: string]: unknown;
}

export interface HcTerminologyMapping {
  id: string;
  tenantId: string;
  kind: 'terminology_mapping';
  sourceSystem: string;
  sourceCode: string;
  targetStandard: 'ICD-10' | 'SNOMED-CT' | 'LOINC' | 'CPT';
  targetCode: string;
  displayLabel: string;
  [key: string]: unknown;
}

export interface HcBillingClaimRef {
  id: string;
  tenantId: string;
  kind: 'billing_claim';
  patientId: string;
  appointmentId?: string;
  insurerName: string;
  claimReference: string;
  procedureCodes: string[];
  estimatedAmountINR: number;
  status: 'handoff_queued' | 'billed' | 'claim_submitted';
  billingEventId?: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface HcEmergencyPolicy {
  id: string;
  tenantId: string;
  kind: 'emergency_policy';
  maxBreakGlassMinutes: number;
  minJustificationChars: number;
  retrospectiveReviewSlaHours: number;
  allowedCategories: Array<'acute_care_emergency' | 'patient_safety_override' | 'unconscious_patient_intake'>;
  updatedAt: string;
  [key: string]: unknown;
}

// ============================================================================
// Identity Matching, Safe URL Guard, Triage Rules & Provenance Helpers
// ============================================================================

export function generateHcId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}

export function normalizePhoneDigits(phone: string): string {
  return String(phone || '').replace(/\D+/g, '').slice(-10);
}

export function isSafeInteropUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.internal') ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function computePatientMatchScore(
  candidate: { fullName: string; dateOfBirth: string; phone: string },
  existing: HcPatient
): { scorePercent: number; signals: string[] } {
  let score = 0;
  const signals: string[] = [];

  const n1 = candidate.fullName.trim().toLowerCase().replace(/\s+/g, ' ');
  const n2 = existing.fullName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (n1 && n2) {
    if (n1 === n2) {
      score += 45;
      signals.push('Exact full-name match');
    } else {
      const t1 = new Set(n1.split(' '));
      const t2 = new Set(n2.split(' '));
      const overlap = [...t1].filter((t) => t2.has(t)).length;
      if (overlap >= 1 && overlap / Math.max(t1.size, t2.size) >= 0.5) {
        score += 28;
        signals.push('Partial name token similarity');
      }
    }
  }

  if (candidate.dateOfBirth && existing.dateOfBirth && candidate.dateOfBirth === existing.dateOfBirth) {
    score += 35;
    signals.push('Exact date-of-birth match');
  }

  const p1 = normalizePhoneDigits(candidate.phone);
  const p2 = normalizePhoneDigits(existing.phone);
  if (p1.length >= 7 && p1 === p2) {
    score += 30;
    signals.push('Matching contact phone number');
  }

  return { scorePercent: Math.min(100, score), signals };
}

export function evaluateRuleBasedTriage(intake: {
  chiefAdministrativeReason: string;
  urgencyKeywords: string[];
  hasActiveReferral: boolean;
}): {
  suggestedPriority: 'routine' | 'priority' | 'urgent';
  explanation: string;
} {
  const combined = `${intake.chiefAdministrativeReason} ${(intake.urgencyKeywords || []).join(' ')}`.toLowerCase();
  const urgentTerms = ['chest pain', 'acute', 'severe', 'shortness of breath', 'post-op complication', 'high fever'];
  const priorityTerms = ['follow-up', 'specialist referral', 'abnormal lab', 'medication review', 'worsening'];

  const urgentHit = urgentTerms.find((t) => combined.includes(t));
  if (urgentHit) {
    return {
      suggestedPriority: 'urgent',
      explanation: `Rule match on "${urgentHit}" — escalated to Urgent worklist pending mandatory clinician oversight.`,
    };
  }
  const priorityHit = priorityTerms.find((t) => combined.includes(t));
  if (priorityHit || intake.hasActiveReferral) {
    return {
      suggestedPriority: 'priority',
      explanation: priorityHit
        ? `Rule match on "${priorityHit}" — flagged Priority for care coordination & clinician sign-off.`
        : 'Active specialist referral detected — flagged Priority pending clinician oversight.',
    };
  }
  return {
    suggestedPriority: 'routine',
    explanation: 'Standard administrative intake with no escalation keywords — assigned Routine queue.',
  };
}

export function computeDocumentDigest(payload: {
  title: string;
  summary: string;
  authorName: string;
  version: number;
}): string {
  return crypto
    .createHash('sha256')
    .update(`${payload.title}|v${payload.version}|${payload.authorName}|${payload.summary}`)
    .digest('hex');
}
