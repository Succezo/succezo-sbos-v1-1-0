import { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  computeDocumentDigest,
  computePatientMatchScore,
  evaluateRuleBasedTriage,
  generateHcId,
  HcAppointment,
  HcBillingClaimRef,
  HcBreakGlassAudit,
  HcClinicalDocumentRef,
  HcDuplicateCandidate,
  HcEmergencyPolicy,
  HcIntakeQuestionnaire,
  HcInteropAdapter,
  HcPatient,
  HcProviderSchedule,
  HcQueueStatus,
  HcReferralRecord,
  HcSecureMessage,
  HcTerminologyMapping,
  HcWaitlistEntry,
  HcWorklistTask,
  isSafeInteropUrl,
} from './healthcareIntelligenceEngine';

// ============================================================================
// Healthcare (#32) — Isolated Microservice Router (`/api/services/healthcare/*`)
// Single-owner bucket: `healthcareData` (owned by `verticals-enterprise` manifest)
// ============================================================================

function listHcKind<T extends { id: string; tenantId: string; kind: string }>(
  tenantId: string,
  kind: string
): T[] {
  return persistence.listByTenant<T>('healthcareData', tenantId).filter((r) => r.kind === kind);
}

function getHcRecord<T extends { id: string; tenantId: string }>(
  tenantId: string,
  id: string
): T | null {
  const rec = persistence.getInTenant<T>('healthcareData', tenantId, id);
  if (!rec || rec.tenantId !== tenantId) return null;
  return rec;
}

function getOrInitEmergencyPolicy(tenantId: string): HcEmergencyPolicy {
  const id = `hc-epolicy-${tenantId}`;
  const existing = getHcRecord<HcEmergencyPolicy>(tenantId, id);
  if (existing && existing.kind === 'emergency_policy') return existing;
  const policy: HcEmergencyPolicy = {
    id,
    tenantId,
    kind: 'emergency_policy',
    maxBreakGlassMinutes: 30,
    minJustificationChars: 15,
    retrospectiveReviewSlaHours: 24,
    allowedCategories: [
      'acute_care_emergency',
      'patient_safety_override',
      'unconscious_patient_intake',
    ],
    updatedAt: new Date().toISOString(),
  };
  persistence.upsertInTenant('healthcareData', policy);
  return policy;
}

function ensureSeededHealthcareData(tenantId: string): void {
  getOrInitEmergencyPolicy(tenantId);
  if (listHcKind<HcPatient>(tenantId, 'patient').length > 0) return;

  const nowIso = new Date().toISOString();

  // 1. Patients with Consents & Representatives
  const p1: HcPatient = {
    id: `hcpat-${tenantId}-1`,
    tenantId,
    kind: 'patient',
    mrn: 'MRN-2026-1001',
    fullName: 'Ananya Deshpande',
    dateOfBirth: '1989-04-14',
    phone: '+91-98201-44556',
    email: 'ananya.d@patient.example',
    contactPreferences: { preferredChannel: 'portal', language: 'en', reminderOptIn: true },
    consents: [
      { scope: 'care_treatment', granted: true, version: 'hc-consent-v2', updatedAt: nowIso, updatedBy: 'Intake Desk' },
      { scope: 'patient_portal', granted: true, version: 'hc-consent-v2', updatedAt: nowIso, updatedBy: 'Intake Desk' },
      { scope: 'administrative_messaging', granted: true, version: 'hc-consent-v2', updatedAt: nowIso, updatedBy: 'Intake Desk' },
      { scope: 'clinical_data_exchange', granted: true, version: 'hc-consent-v2', updatedAt: nowIso, updatedBy: 'Intake Desk' },
    ],
    representatives: [
      {
        id: 'rep-1',
        fullName: 'Siddharth Deshpande',
        relationship: 'healthcare_proxy',
        phone: '+91-98201-44557',
        authorityScope: 'full_administrative',
        verified: true,
      },
    ],
    insurancePolicyRef: 'STAR-HLTH-88921',
    insurerName: 'Star Health Assurance',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const p2: HcPatient = {
    id: `hcpat-${tenantId}-2`,
    tenantId,
    kind: 'patient',
    mrn: 'MRN-2026-1002',
    fullName: 'Karthik Nair',
    dateOfBirth: '1976-11-02',
    phone: '+91-98451-77889',
    email: 'karthik.n@patient.example',
    contactPreferences: { preferredChannel: 'sms', language: 'en', reminderOptIn: true },
    consents: [
      { scope: 'care_treatment', granted: true, version: 'hc-consent-v2', updatedAt: nowIso, updatedBy: 'Intake Desk' },
      { scope: 'patient_portal', granted: false, version: 'hc-consent-v2', updatedAt: nowIso, updatedBy: 'Intake Desk' },
    ],
    representatives: [],
    insurancePolicyRef: 'HDFC-ERGO-44210',
    insurerName: 'HDFC ERGO Health',
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('healthcareData', p1);
  persistence.upsertInTenant('healthcareData', p2);

  // 2. Providers & Clinic Resource Capacity
  const prov1: HcProviderSchedule = {
    id: `hcprov-${tenantId}-1`,
    tenantId,
    kind: 'provider',
    fullName: 'Dr. Meenakshi Iyer',
    specialty: 'Internal Medicine',
    clinicName: 'Indiranagar Outpatient Clinic',
    roomCode: 'Suite-201',
    dailyCapacitySlots: 16,
    bookedSlotsToday: 11,
    status: 'available',
  };
  const prov2: HcProviderSchedule = {
    id: `hcprov-${tenantId}-2`,
    tenantId,
    kind: 'provider',
    fullName: 'Dr. Arjun Kulkarni',
    specialty: 'Cardiology Consultation',
    clinicName: 'Indiranagar Outpatient Clinic',
    roomCode: 'Suite-305',
    dailyCapacitySlots: 12,
    bookedSlotsToday: 9,
    status: 'in_session',
  };
  persistence.upsertInTenant('healthcareData', prov1);
  persistence.upsertInTenant('healthcareData', prov2);

  // 3. Appointments, Queue & Waitlist
  const appt1: HcAppointment = {
    id: `hcappt-${tenantId}-1`,
    tenantId,
    kind: 'appointment',
    patientId: p1.id,
    providerId: prov1.id,
    clinicName: prov1.clinicName,
    serviceType: 'Comprehensive Follow-up Visit',
    scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
    queueStatus: 'waiting',
    queueToken: 'Q-101',
    checkedInAt: nowIso,
    reminderSentCount: 1,
    lastReminderAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const appt2: HcAppointment = {
    id: `hcappt-${tenantId}-2`,
    tenantId,
    kind: 'appointment',
    patientId: p2.id,
    providerId: prov2.id,
    clinicName: prov2.clinicName,
    serviceType: 'Cardiology Consult',
    scheduledAt: new Date(Date.now() - 7200_000).toISOString(),
    queueStatus: 'no_show',
    reminderSentCount: 2,
    lastReminderAt: nowIso,
    notes: 'Missed appointment — routed to outreach worklist',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const wait1: HcWaitlistEntry = {
    id: `hcwait-${tenantId}-1`,
    tenantId,
    kind: 'waitlist',
    patientId: p2.id,
    specialty: 'Cardiology Consultation',
    preferredWindow: 'Morning 09:00–12:00',
    priority: 'priority',
    status: 'waiting',
    createdAt: nowIso,
  };
  persistence.upsertInTenant('healthcareData', appt1);
  persistence.upsertInTenant('healthcareData', appt2);
  persistence.upsertInTenant('healthcareData', wait1);

  // 4. Referral, Worklist & Secure Message
  const ref1: HcReferralRecord = {
    id: `hcref-${tenantId}-1`,
    tenantId,
    kind: 'referral',
    patientId: p1.id,
    fromProvider: prov1.fullName,
    toSpecialty: 'Cardiology Consultation',
    targetFacility: 'Indiranagar Outpatient Clinic',
    reason: 'Routine preventive lipid & ECG review',
    urgency: 'priority',
    status: 'requested',
    createdAt: nowIso,
  };
  const task1: HcWorklistTask = {
    id: `hcwl-${tenantId}-1`,
    tenantId,
    kind: 'worklist_task',
    patientId: p1.id,
    category: 'triage_review',
    title: 'Review specialist referral & lab intake for Ananya Deshpande',
    ruleSuggestedPriority: 'priority',
    ruleExplanation: 'Active specialist referral detected — flagged Priority pending clinician oversight.',
    finalPriority: 'priority',
    clinicianOversightStatus: 'awaiting_clinician_signoff',
    assignedCoordinator: 'Care Coordinator Desk A',
    status: 'open',
    createdAt: nowIso,
  };
  const msg1: HcSecureMessage = {
    id: `hcmsg-${tenantId}-1`,
    tenantId,
    kind: 'secure_message',
    patientId: p1.id,
    senderRole: 'care_coordinator',
    senderName: 'Care Coordinator Desk A',
    subject: 'Pre-Visit Intake Confirmation',
    body: 'Please arrive 10 minutes before your scheduled appointment with your insurance card.',
    sentAt: nowIso,
  };
  persistence.upsertInTenant('healthcareData', ref1);
  persistence.upsertInTenant('healthcareData', task1);
  persistence.upsertInTenant('healthcareData', msg1);

  // 5. Clinical Document with Provenance & Versioning (1 standard + 1 restricted sensitive for Break-Glass demo)
  const doc1Summary = 'Comprehensive metabolic panel and HbA1c within target reference ranges.';
  const doc1: HcClinicalDocumentRef = {
    id: `hcdoc-${tenantId}-1`,
    tenantId,
    kind: 'clinical_document',
    patientId: p1.id,
    title: 'Annual Metabolic & Lipid Lab Panel',
    documentType: 'lab_result',
    restrictedSensitivity: 'standard',
    authorizedRoles: ['clinician', 'admin', 'superadmin', 'care_coordinator'],
    currentVersion: 1,
    provenance: {
      originSystem: 'Metropolis LIS (HL7-ORU)',
      interopStandard: 'HL7_V2',
      originalAuthor: 'Dr. Meenakshi Iyer',
      createdAt: nowIso,
    },
    versions: [
      {
        version: 1,
        summary: doc1Summary,
        sourceSystem: 'Metropolis LIS (HL7-ORU)',
        authorName: 'Dr. Meenakshi Iyer',
        sha256Digest: computeDocumentDigest({
          title: 'Annual Metabolic & Lipid Lab Panel',
          summary: doc1Summary,
          authorName: 'Dr. Meenakshi Iyer',
          version: 1,
        }),
        recordedAt: nowIso,
      },
    ],
  };
  const doc2Summary = 'Restricted psychiatric & behavioral care continuity summary (Break-Glass protected).';
  const doc2: HcClinicalDocumentRef = {
    id: `hcdoc-${tenantId}-2`,
    tenantId,
    kind: 'clinical_document',
    patientId: p1.id,
    title: 'Restricted Behavioral Health Care Plan',
    documentType: 'care_plan',
    restrictedSensitivity: 'restricted_sensitive',
    authorizedRoles: ['attending_psychiatrist'],
    currentVersion: 1,
    provenance: {
      originSystem: 'Regional EHR FHIR R4 Repository',
      interopStandard: 'FHIR_R4',
      originalAuthor: 'Dr. R. Subramanian',
      createdAt: nowIso,
    },
    versions: [
      {
        version: 1,
        summary: doc2Summary,
        sourceSystem: 'Regional EHR FHIR R4 Repository',
        authorName: 'Dr. R. Subramanian',
        sha256Digest: computeDocumentDigest({
          title: 'Restricted Behavioral Health Care Plan',
          summary: doc2Summary,
          authorName: 'Dr. R. Subramanian',
          version: 1,
        }),
        recordedAt: nowIso,
      },
    ],
  };
  persistence.upsertInTenant('healthcareData', doc1);
  persistence.upsertInTenant('healthcareData', doc2);

  // 6. Interoperability Adapters & Terminology Mappings
  const adapter1: HcInteropAdapter = {
    id: `hcint-${tenantId}-fhir`,
    tenantId,
    kind: 'interop_adapter',
    name: 'Regional HIE FHIR R4 Gateway',
    standard: 'FHIR_R4',
    endpointUrl: 'https://fhir-sandbox.health-exchange.example/r4',
    status: 'active',
    lastSyncAt: nowIso,
  };
  const map1: HcTerminologyMapping = {
    id: `hcterm-${tenantId}-1`,
    tenantId,
    kind: 'terminology_mapping',
    sourceSystem: 'LIS-LOCAL',
    sourceCode: 'GLU-HBA1C',
    targetStandard: 'LOINC',
    targetCode: '4548-4',
    displayLabel: 'Hemoglobin A1c/Hemoglobin.total in Blood',
  };
  const map2: HcTerminologyMapping = {
    id: `hcterm-${tenantId}-2`,
    tenantId,
    kind: 'terminology_mapping',
    sourceSystem: 'CLINIC-DX',
    sourceCode: 'HTN-ESS',
    targetStandard: 'ICD-10',
    targetCode: 'I10',
    displayLabel: 'Essential (primary) hypertension',
  };
  persistence.upsertInTenant('healthcareData', adapter1);
  persistence.upsertInTenant('healthcareData', map1);
  persistence.upsertInTenant('healthcareData', map2);
}

export function attachHealthcareMicroserviceRoutes(router: Router): void {
  // Overview Snapshot
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededHealthcareData(tenantId);

    const emergencyPolicy = getOrInitEmergencyPolicy(tenantId);
    const patients = listHcKind<HcPatient>(tenantId, 'patient');
    const duplicateCandidates = listHcKind<HcDuplicateCandidate>(tenantId, 'duplicate_candidate');
    const providers = listHcKind<HcProviderSchedule>(tenantId, 'provider');
    const appointments = listHcKind<HcAppointment>(tenantId, 'appointment').sort((a, b) =>
      b.scheduledAt.localeCompare(a.scheduledAt)
    );
    const waitlist = listHcKind<HcWaitlistEntry>(tenantId, 'waitlist');
    const intakes = listHcKind<HcIntakeQuestionnaire>(tenantId, 'intake');
    const referrals = listHcKind<HcReferralRecord>(tenantId, 'referral');
    const worklist = listHcKind<HcWorklistTask>(tenantId, 'worklist_task');
    const messages = listHcKind<HcSecureMessage>(tenantId, 'secure_message');
    const documents = listHcKind<HcClinicalDocumentRef>(tenantId, 'clinical_document');
    const breakGlassAudits = listHcKind<HcBreakGlassAudit>(tenantId, 'break_glass_audit').sort((a, b) =>
      b.grantedAt.localeCompare(a.grantedAt)
    );
    const interopAdapters = listHcKind<HcInteropAdapter>(tenantId, 'interop_adapter');
    const terminologyMappings = listHcKind<HcTerminologyMapping>(tenantId, 'terminology_mapping');
    const billingClaims = listHcKind<HcBillingClaimRef>(tenantId, 'billing_claim');

    const totalSlots = providers.reduce((s, p) => s + (p.dailyCapacitySlots || 0), 0);
    const bookedSlots = providers.reduce((s, p) => s + (p.bookedSlotsToday || 0), 0);
    const utilizationPercent = totalSlots > 0 ? Math.round((bookedSlots / totalSlots) * 1000) / 10 : 0;
    const noShowCount = appointments.filter((a) => a.queueStatus === 'no_show').length;
    const noShowRatePercent =
      appointments.length > 0 ? Math.round((noShowCount / appointments.length) * 1000) / 10 : 0;

    return res.json({
      ok: true,
      tenantId,
      emergencyPolicy,
      patients,
      duplicateCandidates,
      providers,
      appointments,
      waitlist,
      intakes,
      referrals,
      worklist,
      messages,
      documents,
      breakGlassAudits,
      interopAdapters,
      terminologyMappings,
      billingClaims,
      summary: {
        activePatients: patients.filter((p) => p.status === 'active').length,
        pendingDuplicateReviews: duplicateCandidates.filter((d) => d.status === 'pending_human_review').length,
        waitingInQueue: appointments.filter((a) => a.queueStatus === 'waiting' || a.queueStatus === 'checked_in').length,
        serviceUtilizationPercent: utilizationPercent,
        noShowRatePercent,
        awaitingClinicianSignoff: worklist.filter((w) => w.clinicianOversightStatus === 'awaiting_clinician_signoff').length,
        pendingBreakGlassReviews: breakGlassAudits.filter((b) => b.retrospectiveReviewStatus === 'pending_compliance_review').length,
        billingClaimsCount: billingClaims.length,
      },
    });
  });

  // ==========================================================================
  // SUBMODULE 1: `healthcare.patients` — Registration, Identity Matching (Human Review), Consents, Representatives & Patient Portal
  // ==========================================================================

  router.post(
    '/patients',
    requireModuleEntitlement('healthcare', 'healthcare.patients'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const body = req.body || {};
      const fullName = String(body.fullName || '').trim();
      const dateOfBirth = String(body.dateOfBirth || '').trim();
      const phone = String(body.phone || '').trim();
      if (!fullName || !dateOfBirth || !phone) {
        return res.status(400).json({ error: 'fullName, dateOfBirth, and phone are required.' });
      }

      const existingActive = listHcKind<HcPatient>(tenantId, 'patient').filter((p) => p.status === 'active');
      const nowIso = new Date().toISOString();
      const patient: HcPatient = {
        id: generateHcId('hcpat'),
        tenantId,
        kind: 'patient',
        mrn: `MRN-${Date.now().toString().slice(-6)}`,
        fullName,
        dateOfBirth,
        phone,
        email: typeof body.email === 'string' ? body.email.trim().toLowerCase() : undefined,
        contactPreferences: {
          preferredChannel: ['sms', 'email', 'phone', 'portal'].includes(body.contactPreferences?.preferredChannel)
            ? body.contactPreferences.preferredChannel
            : 'sms',
          language: String(body.contactPreferences?.language || 'en'),
          reminderOptIn: body.contactPreferences?.reminderOptIn !== false,
        },
        consents: [
          {
            scope: 'care_treatment',
            granted: body.careConsent !== false,
            version: 'hc-consent-v2',
            updatedAt: nowIso,
            updatedBy: req.auth?.email || 'Registration Desk',
          },
          {
            scope: 'patient_portal',
            granted: Boolean(body.portalConsent),
            version: 'hc-consent-v2',
            updatedAt: nowIso,
            updatedBy: req.auth?.email || 'Registration Desk',
          },
        ],
        representatives: Array.isArray(body.representatives) ? body.representatives : [],
        insurancePolicyRef: typeof body.insurancePolicyRef === 'string' ? body.insurancePolicyRef : undefined,
        insurerName: typeof body.insurerName === 'string' ? body.insurerName : undefined,
        status: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('healthcareData', patient);

      // Probabilistic Identity Matching — queues uncertain duplicates for HUMAN review (never auto-merges silently)
      const flaggedDuplicates: HcDuplicateCandidate[] = [];
      for (const ex of existingActive) {
        const match = computePatientMatchScore({ fullName, dateOfBirth, phone }, ex);
        if (match.scorePercent >= 55) {
          const dup: HcDuplicateCandidate = {
            id: generateHcId('hcdup'),
            tenantId,
            kind: 'duplicate_candidate',
            primaryPatientId: ex.id,
            secondaryPatientId: patient.id,
            matchScorePercent: match.scorePercent,
            matchedSignals: match.signals,
            status: 'pending_human_review',
            detectedAt: nowIso,
          };
          persistence.upsertInTenant('healthcareData', dup);
          flaggedDuplicates.push(dup);
        }
      }

      return res.status(201).json({
        ok: true,
        patient,
        duplicateReviewRequired: flaggedDuplicates.length > 0,
        flaggedDuplicates,
      });
    }
  );

  router.post(
    '/patients/duplicates/:dupId/resolve',
    requireModuleEntitlement('healthcare', 'healthcare.patients'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const dup = getHcRecord<HcDuplicateCandidate>(tenantId, String(req.params.dupId || ''));
      if (!dup || dup.kind !== 'duplicate_candidate') {
        return res.status(404).json({ error: 'Duplicate candidate not found.' });
      }
      const action = req.body?.action === 'dismiss' ? 'dismiss' : 'merge';
      const nowIso = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'HIM Reviewer';

      if (action === 'merge') {
        const secondary = getHcRecord<HcPatient>(tenantId, dup.secondaryPatientId);
        if (secondary) {
          persistence.upsertInTenant('healthcareData', {
            ...secondary,
            status: 'merged_archived',
            mergedIntoPatientId: dup.primaryPatientId,
            updatedAt: nowIso,
          });
        }
      }

      const updated: HcDuplicateCandidate = {
        ...dup,
        status: action === 'merge' ? 'merged_by_reviewer' : 'dismissed_distinct',
        reviewedBy: actor,
        reviewedAt: nowIso,
        reviewNote: String(req.body?.note || (action === 'merge' ? 'Verified duplicate merged' : 'Confirmed distinct individuals')),
      };
      persistence.upsertInTenant('healthcareData', updated);
      return res.json({ ok: true, duplicateCandidate: updated });
    }
  );

  router.put(
    '/patients/:patientId/consents',
    requireModuleEntitlement('healthcare', 'healthcare.patients'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const pat = getHcRecord<HcPatient>(tenantId, String(req.params.patientId || ''));
      if (!pat || pat.kind !== 'patient') return res.status(404).json({ error: 'Patient not found.' });
      const scope = req.body?.scope;
      if (!['care_treatment', 'patient_portal', 'administrative_messaging', 'clinical_data_exchange'].includes(scope)) {
        return res.status(400).json({ error: 'Valid consent scope is required.' });
      }
      const nowIso = new Date().toISOString();
      const nextRec = {
        scope,
        granted: Boolean(req.body?.granted),
        version: String(req.body?.version || 'hc-consent-v2'),
        updatedAt: nowIso,
        updatedBy: req.auth?.email || req.auth?.uid || 'Patient Privacy Officer',
      };
      const filtered = (pat.consents || []).filter((c) => c.scope !== scope);
      const updated: HcPatient = { ...pat, consents: [...filtered, nextRec], updatedAt: nowIso };
      persistence.upsertInTenant('healthcareData', updated);
      return res.json({ ok: true, patient: updated });
    }
  );

  router.get(
    '/patients/:patientId/portal',
    requireModuleEntitlement('healthcare', 'healthcare.patients'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const pat = getHcRecord<HcPatient>(tenantId, String(req.params.patientId || ''));
      if (!pat || pat.kind !== 'patient') return res.status(404).json({ error: 'Patient not found.' });
      const appointments = listHcKind<HcAppointment>(tenantId, 'appointment').filter((a) => a.patientId === pat.id);
      const messages = listHcKind<HcSecureMessage>(tenantId, 'secure_message').filter((m) => m.patientId === pat.id);
      const claims = listHcKind<HcBillingClaimRef>(tenantId, 'billing_claim').filter((c) => c.patientId === pat.id);
      return res.json({
        ok: true,
        portalView: {
          patient: {
            id: pat.id,
            mrn: pat.mrn,
            fullName: pat.fullName,
            contactPreferences: pat.contactPreferences,
            consents: pat.consents,
            representatives: pat.representatives,
            insurerName: pat.insurerName,
            insurancePolicyRef: pat.insurancePolicyRef,
          },
          appointments,
          messages,
          billingClaims: claims,
        },
      });
    }
  );

  // ==========================================================================
  // SUBMODULE 2: `healthcare.scheduling_queue` — Appointments, Waitlist, Reminders, Check-in, Queue & No-Show Monitoring
  // ==========================================================================

  router.post(
    '/queue/appointments',
    requireModuleEntitlement('healthcare', 'healthcare.scheduling_queue'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const body = req.body || {};
      const patient = getHcRecord<HcPatient>(tenantId, String(body.patientId || ''));
      const provider = getHcRecord<HcProviderSchedule>(tenantId, String(body.providerId || ''));
      if (!patient || !provider) return res.status(404).json({ error: 'Patient or provider not found.' });

      const nowIso = new Date().toISOString();
      const appt: HcAppointment = {
        id: generateHcId('hcappt'),
        tenantId,
        kind: 'appointment',
        patientId: patient.id,
        providerId: provider.id,
        clinicName: provider.clinicName,
        serviceType: String(body.serviceType || `${provider.specialty} Visit`),
        scheduledAt: String(body.scheduledAt || new Date(Date.now() + 7200_000).toISOString()),
        queueStatus: 'scheduled',
        reminderSentCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('healthcareData', appt);
      persistence.upsertInTenant('healthcareData', {
        ...provider,
        bookedSlotsToday: Math.min(provider.dailyCapacitySlots, (provider.bookedSlotsToday || 0) + 1),
      });
      return res.status(201).json({ ok: true, appointment: appt });
    }
  );

  router.post(
    '/queue/appointments/:apptId/transition',
    requireModuleEntitlement('healthcare', 'healthcare.scheduling_queue'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const appt = getHcRecord<HcAppointment>(tenantId, String(req.params.apptId || ''));
      if (!appt || appt.kind !== 'appointment') return res.status(404).json({ error: 'Appointment not found.' });
      const action = String(req.body?.action || '').trim();
      const nowIso = new Date().toISOString();

      let nextStatus: HcQueueStatus = appt.queueStatus;
      let queueToken = appt.queueToken;
      let checkedInAt = appt.checkedInAt;
      let reminderSentCount = appt.reminderSentCount || 0;
      let lastReminderAt = appt.lastReminderAt;

      if (action === 'remind') {
        reminderSentCount += 1;
        lastReminderAt = nowIso;
      } else if (action === 'check_in') {
        nextStatus = 'waiting';
        checkedInAt = nowIso;
        queueToken = queueToken || `Q-${Math.floor(100 + Math.random() * 899)}`;
      } else if (['waiting', 'called', 'in_room', 'completed', 'no_show', 'cancelled'].includes(action)) {
        nextStatus = action as HcQueueStatus;
      } else {
        return res.status(400).json({ error: 'Unsupported queue action.' });
      }

      const updated: HcAppointment = {
        ...appt,
        queueStatus: nextStatus,
        queueToken,
        checkedInAt,
        reminderSentCount,
        lastReminderAt,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('healthcareData', updated);
      return res.json({ ok: true, appointment: updated });
    }
  );

  // ==========================================================================
  // SUBMODULE 3: `healthcare.intake_referrals` — Intake Questionnaires, Rule-Based Triage, Clinician Oversight, Referrals & Secure Messaging
  // ==========================================================================

  router.post(
    '/referrals/intake',
    requireModuleEntitlement('healthcare', 'healthcare.intake_referrals'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const body = req.body || {};
      const patient = getHcRecord<HcPatient>(tenantId, String(body.patientId || ''));
      if (!patient) return res.status(404).json({ error: 'Patient not found.' });

      const chiefAdministrativeReason = String(body.chiefAdministrativeReason || '').trim();
      if (!chiefAdministrativeReason) return res.status(400).json({ error: 'chiefAdministrativeReason is required.' });
      const urgencyKeywords: string[] = Array.isArray(body.urgencyKeywords) ? body.urgencyKeywords.map(String) : [];
      const hasActiveReferral = Boolean(body.hasActiveReferral);
      const nowIso = new Date().toISOString();

      const intake: HcIntakeQuestionnaire = {
        id: generateHcId('hcintk'),
        tenantId,
        kind: 'intake',
        patientId: patient.id,
        appointmentId: typeof body.appointmentId === 'string' ? body.appointmentId : undefined,
        chiefAdministrativeReason,
        urgencyKeywords,
        hasActiveReferral,
        consentConfirmed: body.consentConfirmed !== false,
        submittedAt: nowIso,
      };
      persistence.upsertInTenant('healthcareData', intake);

      // Rule-based triage creates worklist item requiring clinician oversight
      const triage = evaluateRuleBasedTriage({
        chiefAdministrativeReason,
        urgencyKeywords,
        hasActiveReferral,
      });
      const task: HcWorklistTask = {
        id: generateHcId('hcwl'),
        tenantId,
        kind: 'worklist_task',
        patientId: patient.id,
        category: 'triage_review',
        title: `Intake Triage (${triage.suggestedPriority.toUpperCase()}): ${patient.fullName}`,
        ruleSuggestedPriority: triage.suggestedPriority,
        ruleExplanation: triage.explanation,
        finalPriority: triage.suggestedPriority,
        clinicianOversightStatus: 'awaiting_clinician_signoff',
        assignedCoordinator: 'Triage Care Coordination Desk',
        status: 'open',
        createdAt: nowIso,
      };
      persistence.upsertInTenant('healthcareData', task);

      return res.status(201).json({ ok: true, intake, worklistTask: task });
    }
  );

  // Mandatory Clinician Oversight Sign-Off / Priority Override on Triage Worklist
  router.post(
    '/referrals/worklist/:taskId/clinician-signoff',
    requireModuleEntitlement('healthcare', 'healthcare.intake_referrals'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const task = getHcRecord<HcWorklistTask>(tenantId, String(req.params.taskId || ''));
      if (!task || task.kind !== 'worklist_task') return res.status(404).json({ error: 'Worklist task not found.' });
      const finalPriority = ['routine', 'priority', 'urgent'].includes(req.body?.finalPriority)
        ? req.body.finalPriority
        : task.ruleSuggestedPriority;
      const overridden = finalPriority !== task.ruleSuggestedPriority;
      const updated: HcWorklistTask = {
        ...task,
        finalPriority,
        clinicianOversightStatus: overridden ? 'overridden_by_clinician' : 'signed_off',
        clinicianSignedBy: req.auth?.email || req.auth?.uid || 'Attending Clinician',
        clinicianSignedAt: new Date().toISOString(),
        clinicianNote: String(req.body?.clinicianNote || 'Reviewed and confirmed by clinician.'),
        status: 'in_progress',
      };
      persistence.upsertInTenant('healthcareData', updated);
      return res.json({ ok: true, worklistTask: updated });
    }
  );

  router.post(
    '/referrals',
    requireModuleEntitlement('healthcare', 'healthcare.intake_referrals'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const body = req.body || {};
      if (!body.patientId || !body.toSpecialty) {
        return res.status(400).json({ error: 'patientId and toSpecialty are required.' });
      }
      const ref: HcReferralRecord = {
        id: generateHcId('hcref'),
        tenantId,
        kind: 'referral',
        patientId: String(body.patientId),
        fromProvider: String(body.fromProvider || 'Primary Care Provider'),
        toSpecialty: String(body.toSpecialty),
        targetFacility: String(body.targetFacility || 'Specialty Care Wing'),
        reason: String(body.reason || 'Specialist evaluation requested'),
        urgency: ['routine', 'priority', 'urgent'].includes(body.urgency) ? body.urgency : 'routine',
        status: 'requested',
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('healthcareData', ref);
      return res.status(201).json({ ok: true, referral: ref });
    }
  );

  router.post(
    '/referrals/messages',
    requireModuleEntitlement('healthcare', 'healthcare.intake_referrals'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const body = req.body || {};
      if (!body.patientId || !body.subject || !body.body) {
        return res.status(400).json({ error: 'patientId, subject, and body are required.' });
      }
      const msg: HcSecureMessage = {
        id: generateHcId('hcmsg'),
        tenantId,
        kind: 'secure_message',
        patientId: String(body.patientId),
        senderRole: ['care_coordinator', 'patient', 'representative'].includes(body.senderRole)
          ? body.senderRole
          : 'care_coordinator',
        senderName: String(body.senderName || req.auth?.email || 'Care Coordinator'),
        subject: String(body.subject),
        body: String(body.body),
        sentAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('healthcareData', msg);
      return res.status(201).json({ ok: true, message: msg });
    }
  );

  // ==========================================================================
  // SUBMODULE 4: `healthcare.records_breakglass` — Provenance & Versioned Docs, Authorized Access, Break-Glass & Retrospective Review, Interop, Terminology & Billing Handoff
  // ==========================================================================

  router.post(
    '/records/documents/:docId/version',
    requireModuleEntitlement('healthcare', 'healthcare.records_breakglass'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const doc = getHcRecord<HcClinicalDocumentRef>(tenantId, String(req.params.docId || ''));
      if (!doc || doc.kind !== 'clinical_document') return res.status(404).json({ error: 'Clinical document not found.' });
      const summary = String(req.body?.summary || '').trim();
      if (!summary) return res.status(400).json({ error: 'Updated summary is required for new document version.' });

      const nextVersion = (doc.currentVersion || 1) + 1;
      const authorName = String(req.body?.authorName || req.auth?.email || 'Attending Clinician');
      const sourceSystem = String(req.body?.sourceSystem || doc.provenance.originSystem);
      const nowIso = new Date().toISOString();

      const ver = {
        version: nextVersion,
        summary,
        sourceSystem,
        authorName,
        sha256Digest: computeDocumentDigest({ title: doc.title, summary, authorName, version: nextVersion }),
        recordedAt: nowIso,
      };
      const updated: HcClinicalDocumentRef = {
        ...doc,
        currentVersion: nextVersion,
        versions: [...(doc.versions || []), ver],
      };
      persistence.upsertInTenant('healthcareData', updated);
      return res.status(201).json({ ok: true, version: ver, document: updated });
    }
  );

  // Authorized Document Access Gate (blocks restricted docs unless authorized role or active Break-Glass grant)
  router.get(
    '/records/documents/:docId/access',
    requireModuleEntitlement('healthcare', 'healthcare.records_breakglass'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const doc = getHcRecord<HcClinicalDocumentRef>(tenantId, String(req.params.docId || ''));
      if (!doc || doc.kind !== 'clinical_document') return res.status(404).json({ error: 'Document not found.' });

      const callerRole = String(req.query.role || req.auth?.role || 'care_coordinator');
      const callerUid = req.auth?.email || req.auth?.uid || 'operator';
      const directlyAuthorized =
        doc.restrictedSensitivity === 'standard' || doc.authorizedRoles.includes(callerRole);

      if (!directlyAuthorized) {
        const nowIso = new Date().toISOString();
        const activeBreakGlass = listHcKind<HcBreakGlassAudit>(tenantId, 'break_glass_audit').find(
          (b) => b.documentId === doc.id && b.accessorUid === callerUid && b.expiresAt > nowIso
        );
        if (!activeBreakGlass) {
          return res.status(403).json({
            code: 'BREAK_GLASS_REQUIRED',
            error: 'Document is restricted. Explicit Break-Glass emergency access with recorded reason is required.',
          });
        }
        return res.json({ ok: true, accessMode: 'break_glass_emergency', breakGlassAuditId: activeBreakGlass.id, document: doc });
      }

      return res.json({ ok: true, accessMode: 'authorized_standard', document: doc });
    }
  );

  // Break-Glass Emergency Access with Policy Enforcement & Audit Trail
  router.post(
    '/records/documents/:docId/break-glass',
    requireModuleEntitlement('healthcare', 'healthcare.records_breakglass'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const policy = getOrInitEmergencyPolicy(tenantId);
      const doc = getHcRecord<HcClinicalDocumentRef>(tenantId, String(req.params.docId || ''));
      if (!doc || doc.kind !== 'clinical_document') return res.status(404).json({ error: 'Document not found.' });

      const category = String(req.body?.emergencyCategory || '').trim() as HcBreakGlassAudit['emergencyCategory'];
      const reason = String(req.body?.justificationReason || '').trim();
      if (!policy.allowedCategories.includes(category)) {
        return res.status(400).json({
          code: 'INVALID_EMERGENCY_CATEGORY',
          error: `emergencyCategory must be one of: ${policy.allowedCategories.join(', ')}.`,
        });
      }
      if (reason.length < policy.minJustificationChars) {
        return res.status(422).json({
          code: 'JUSTIFICATION_TOO_SHORT',
          error: `Emergency justification must be at least ${policy.minJustificationChars} characters.`,
        });
      }

      const nowMs = Date.now();
      const audit: HcBreakGlassAudit = {
        id: generateHcId('hcbg'),
        tenantId,
        kind: 'break_glass_audit',
        documentId: doc.id,
        patientId: doc.patientId,
        accessorUid: req.auth?.email || req.auth?.uid || 'emergency-clinician',
        emergencyCategory: category,
        justificationReason: reason,
        grantedAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + policy.maxBreakGlassMinutes * 60_000).toISOString(),
        retrospectiveReviewStatus: 'pending_compliance_review',
      };
      persistence.upsertInTenant('healthcareData', audit);
      return res.status(201).json({ ok: true, audit, document: doc });
    }
  );

  // Retrospective Compliance Review of Break-Glass Access
  router.post(
    '/records/break-glass/:auditId/review',
    requireModuleEntitlement('healthcare', 'healthcare.records_breakglass'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const audit = getHcRecord<HcBreakGlassAudit>(tenantId, String(req.params.auditId || ''));
      if (!audit || audit.kind !== 'break_glass_audit') return res.status(404).json({ error: 'Break-glass audit not found.' });
      const status = req.body?.decision === 'escalated_audit' ? 'escalated_audit' : 'verified_appropriate';
      const updated: HcBreakGlassAudit = {
        ...audit,
        retrospectiveReviewStatus: status,
        reviewedBy: req.auth?.email || req.auth?.uid || 'Privacy Compliance Officer',
        reviewedAt: new Date().toISOString(),
        reviewNote: String(req.body?.reviewNote || 'Retrospective break-glass access audit completed.'),
      };
      persistence.upsertInTenant('healthcareData', updated);
      return res.json({ ok: true, audit: updated });
    }
  );

  // Interoperability Adapters (with safe outbound URL guard) & Terminology Mappings
  router.post(
    '/records/interop-adapters',
    requireModuleEntitlement('healthcare', 'healthcare.records_breakglass'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const endpointUrl = String(body.endpointUrl || '').trim();
      if (!name || !endpointUrl) return res.status(400).json({ error: 'name and endpointUrl are required.' });
      if (!isSafeInteropUrl(endpointUrl)) {
        return res.status(422).json({
          code: 'UNSAFE_INTEROP_URL',
          error: 'Interoperability endpoint must be a public http/https URL (private/loopback/metadata addresses are blocked).',
        });
      }
      const adapter: HcInteropAdapter = {
        id: generateHcId('hcint'),
        tenantId,
        kind: 'interop_adapter',
        name,
        standard: ['FHIR_R4', 'HL7_V2', 'DICOM_REF'].includes(body.standard) ? body.standard : 'FHIR_R4',
        endpointUrl,
        status: 'active',
        lastSyncAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('healthcareData', adapter);
      return res.status(201).json({ ok: true, adapter });
    }
  );

  router.post(
    '/records/terminology',
    requireModuleEntitlement('healthcare', 'healthcare.records_breakglass'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const body = req.body || {};
      if (!body.sourceCode || !body.targetCode || !body.displayLabel) {
        return res.status(400).json({ error: 'sourceCode, targetCode, and displayLabel are required.' });
      }
      const mapping: HcTerminologyMapping = {
        id: generateHcId('hcterm'),
        tenantId,
        kind: 'terminology_mapping',
        sourceSystem: String(body.sourceSystem || 'CLINIC-LOCAL'),
        sourceCode: String(body.sourceCode).trim(),
        targetStandard: ['ICD-10', 'SNOMED-CT', 'LOINC', 'CPT'].includes(body.targetStandard)
          ? body.targetStandard
          : 'ICD-10',
        targetCode: String(body.targetCode).trim(),
        displayLabel: String(body.displayLabel).trim(),
      };
      persistence.upsertInTenant('healthcareData', mapping);
      return res.status(201).json({ ok: true, mapping });
    }
  );

  // Billing Handoff + Insurance Claim Reference (dispatches `healthcare.encounter.billed` -> `billing`)
  router.post(
    '/records/billing-handoff',
    requireModuleEntitlement('healthcare', 'healthcare.records_breakglass'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededHealthcareData(tenantId);
      const body = req.body || {};
      const patient = getHcRecord<HcPatient>(tenantId, String(body.patientId || ''));
      const estimatedAmountINR = Number(body.estimatedAmountINR);
      if (!patient || !Number.isFinite(estimatedAmountINR) || estimatedAmountINR <= 0) {
        return res.status(400).json({ error: 'Valid patientId and positive estimatedAmountINR are required.' });
      }
      const claimId = generateHcId('hcclm');
      const claimReference = String(body.claimReference || `CLM-${Date.now().toString().slice(-6)}`);
      const procedureCodes: string[] = Array.isArray(body.procedureCodes) && body.procedureCodes.length > 0
        ? body.procedureCodes.map(String)
        : ['CPT-99213'];

      const busRes = await crossModuleEventBus.publish({
        tenantId,
        sourceModule: 'healthcare',
        targetModule: 'billing',
        eventType: 'healthcare.encounter.billed',
        summary: `Healthcare encounter billing handoff ${claimReference} for ${patient.fullName} (INR ${estimatedAmountINR})`,
        payload: { claimId, patientId: patient.id, claimReference, procedureCodes, estimatedAmountINR },
        idempotencyKey: `hc-bill-${claimId}`,
        actorUid: req.auth?.email || req.auth?.uid || 'healthcare-billing',
      });

      const claim: HcBillingClaimRef = {
        id: claimId,
        tenantId,
        kind: 'billing_claim',
        patientId: patient.id,
        appointmentId: typeof body.appointmentId === 'string' ? body.appointmentId : undefined,
        insurerName: String(body.insurerName || patient.insurerName || 'Self-Pay'),
        claimReference,
        procedureCodes,
        estimatedAmountINR,
        status: busRes.ok ? 'billed' : 'handoff_queued',
        billingEventId: busRes.event?.id,
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('healthcareData', claim);
      return res.status(201).json({ ok: true, claim });
    }
  );
}
