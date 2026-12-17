import { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  AcademicModelType,
  computeCredentialVerificationHash,
  computeEarlySupportSignals,
  computeWeightedRubricScore,
  EduAdmissionApplication,
  EduAssessment,
  EduAttendanceRecord,
  EduCampus,
  EduCohortTerm,
  EduCourse,
  EduCredential,
  EduEnrolment,
  EduFeeReference,
  EduGradeEntry,
  EduGuardian,
  EduInstitution,
  EduLearner,
  EduRecommendation,
  EduRemediationPlan,
  EduRubric,
  EduSupportCase,
  EduTimetableSession,
  EduXapiStatement,
  generateEduId,
  PROHIBITED_PROFILING_ATTRIBUTES,
  scoreToLetterGrade,
  validatePrerequisites,
} from './educationIntelligenceEngine';

// ============================================================================
// Education (#31) — Isolated Microservice Router (`/api/services/education/*`)
// Single-owner bucket: `educationData` (owned by `growth-reputation` manifest)
// ============================================================================

function listEduKind<T extends { id: string; tenantId: string; kind: string }>(
  tenantId: string,
  kind: string
): T[] {
  return persistence.listByTenant<T>('educationData', tenantId).filter((r) => r.kind === kind);
}

function getEduRecord<T extends { id: string; tenantId: string }>(
  tenantId: string,
  id: string
): T | null {
  const rec = persistence.getInTenant<T>('educationData', tenantId, id);
  if (!rec || rec.tenantId !== tenantId) return null;
  return rec;
}

function ensureSeededEducationData(tenantId: string): void {
  if (listEduKind<EduInstitution>(tenantId, 'institution').length > 0) return;

  const nowIso = new Date().toISOString();

  // 1. Institution & Campuses
  const inst: EduInstitution = {
    id: `eduinst-${tenantId}-main`,
    tenantId,
    kind: 'institution',
    name: 'Succezo Academy & Technical Institute',
    code: 'SATI-2026',
    academicModel: 'higher_ed',
    accreditationRef: 'NAAC-A+-2026',
    gradingScale: 'percentage',
    createdAt: nowIso,
  };
  const campus1: EduCampus = {
    id: `educmp-${tenantId}-blr`,
    tenantId,
    kind: 'campus',
    institutionId: inst.id,
    name: 'Bengaluru Innovation Campus',
    code: 'BLR-01',
    city: 'Bengaluru',
    capacity: 600,
    mode: 'hybrid',
  };
  persistence.upsertInTenant('educationData', inst);
  persistence.upsertInTenant('educationData', campus1);

  // 2. Guardians & Learners (with Accommodations)
  const g1: EduGuardian = {
    id: `edugdn-${tenantId}-1`,
    tenantId,
    kind: 'guardian',
    fullName: 'Rajesh Verma',
    relationship: 'parent',
    email: 'rajesh.verma@family.example',
    phone: '+91-98450-11223',
    portalAccessEnabled: true,
  };
  const l1: EduLearner = {
    id: `edulrn-${tenantId}-1`,
    tenantId,
    kind: 'learner',
    learnerCode: 'LRN-2026-001',
    fullName: 'Aarav Verma',
    email: 'aarav.verma@academy.example',
    campusId: campus1.id,
    guardianIds: [g1.id],
    status: 'active',
    accommodations: [
      {
        id: 'acc-1',
        type: 'extended_time',
        multiplierOrDetail: '1.5x assessment time allowance',
        approvedBy: 'Academic Accessibility Office',
      },
    ],
    completedCourseIds: [`educrs-${tenantId}-101`],
    createdAt: nowIso,
  };
  const l2: EduLearner = {
    id: `edulrn-${tenantId}-2`,
    tenantId,
    kind: 'learner',
    learnerCode: 'LRN-2026-002',
    fullName: 'Nisha Kulkarni',
    email: 'nisha.kulkarni@academy.example',
    campusId: campus1.id,
    guardianIds: [],
    status: 'active',
    accommodations: [],
    completedCourseIds: [],
    createdAt: nowIso,
  };
  persistence.upsertInTenant('educationData', g1);
  persistence.upsertInTenant('educationData', l1);
  persistence.upsertInTenant('educationData', l2);

  // 3. Courses (with Learning Path Order, Prerequisites, Competencies, LMS/LTI/SCORM)
  const c101: EduCourse = {
    id: `educrs-${tenantId}-101`,
    tenantId,
    kind: 'course',
    code: 'DATA-101',
    title: 'Foundations of Applied Analytics',
    programName: 'Diploma in Enterprise Systems',
    credits: 4,
    prerequisiteCourseIds: [],
    competencyTags: ['data_literacy', 'statistical_reasoning'],
    learningPathOrder: 1,
    instructorName: 'Dr. Kavita Rao',
    lmsIntegration: { standard: 'SCORM_2004', packageRef: 'scorm-data-101-v2.zip' },
    lessons: [
      { id: 'les-1', title: 'Module 1: Structured Data & Metrics', resourceType: 'scorm_module', published: true, publishedAt: nowIso },
      { id: 'les-2', title: 'Module 2: Hypothesis & Cohort Evaluation', resourceType: 'lab', published: true, publishedAt: nowIso },
    ],
  };
  const c201: EduCourse = {
    id: `educrs-${tenantId}-201`,
    tenantId,
    kind: 'course',
    code: 'DATA-201',
    title: 'Predictive Operations & Capstone Studio',
    programName: 'Diploma in Enterprise Systems',
    credits: 6,
    prerequisiteCourseIds: [c101.id],
    competencyTags: ['predictive_modeling', 'capstone_delivery'],
    learningPathOrder: 2,
    instructorName: 'Prof. Vikram Menon',
    lmsIntegration: { standard: 'LTI_1_3', packageRef: 'lti-capstone-studio' },
    lessons: [
      { id: 'les-3', title: 'Studio Brief & Ethics Rubric', resourceType: 'reading', published: true, publishedAt: nowIso },
    ],
  };
  persistence.upsertInTenant('educationData', c101);
  persistence.upsertInTenant('educationData', c201);

  // 4. Cohort/Term, Enrolments, Timetable & Attendance
  const cohort: EduCohortTerm = {
    id: `educoh-${tenantId}-fall26`,
    tenantId,
    kind: 'cohort_term',
    name: 'Autumn 2026 Enterprise Systems Cohort',
    termCode: 'TERM-2026-Q4',
    programName: 'Diploma in Enterprise Systems',
    campusId: campus1.id,
    startDate: '2026-09-01',
    endDate: '2026-12-20',
    capacity: 45,
  };
  persistence.upsertInTenant('educationData', cohort);

  const enr1: EduEnrolment = {
    id: `eduenr-${tenantId}-1`,
    tenantId,
    kind: 'enrolment',
    learnerId: l1.id,
    courseId: c201.id,
    cohortTermId: cohort.id,
    status: 'enrolled',
    progressPercent: 82,
    enrolledAt: nowIso,
  };
  const enr2: EduEnrolment = {
    id: `eduenr-${tenantId}-2`,
    tenantId,
    kind: 'enrolment',
    learnerId: l2.id,
    courseId: c101.id,
    cohortTermId: cohort.id,
    status: 'enrolled',
    progressPercent: 38,
    enrolledAt: nowIso,
  };
  persistence.upsertInTenant('educationData', enr1);
  persistence.upsertInTenant('educationData', enr2);

  const session1: EduTimetableSession = {
    id: `edutt-${tenantId}-1`,
    tenantId,
    kind: 'timetable_session',
    courseId: c101.id,
    cohortTermId: cohort.id,
    campusId: campus1.id,
    instructorName: 'Dr. Kavita Rao',
    roomOrLink: 'Hall B-204 / Hybrid Stream',
    dayOfWeek: 'Monday',
    startTime: '10:00',
    endTime: '11:30',
    sessionDate: '2026-11-23',
  };
  persistence.upsertInTenant('educationData', session1);

  const attendanceSeeds: EduAttendanceRecord[] = [
    { id: `eduatt-${tenantId}-1`, tenantId, kind: 'attendance', learnerId: l1.id, courseId: c201.id, sessionId: session1.id, sessionDate: '2026-11-16', status: 'present', recordedBy: 'Prof. Vikram Menon' },
    { id: `eduatt-${tenantId}-2`, tenantId, kind: 'attendance', learnerId: l2.id, courseId: c101.id, sessionId: session1.id, sessionDate: '2026-11-16', status: 'absent', recordedBy: 'Dr. Kavita Rao' },
    { id: `eduatt-${tenantId}-3`, tenantId, kind: 'attendance', learnerId: l2.id, courseId: c101.id, sessionId: session1.id, sessionDate: '2026-11-18', status: 'absent', recordedBy: 'Dr. Kavita Rao' },
    { id: `eduatt-${tenantId}-4`, tenantId, kind: 'attendance', learnerId: l2.id, courseId: c101.id, sessionId: session1.id, sessionDate: '2026-11-20', status: 'present', recordedBy: 'Dr. Kavita Rao' },
  ];
  for (const a of attendanceSeeds) persistence.upsertInTenant('educationData', a);

  // 5. Rubric, Assessment & Gradebook Entry
  const rubric1: EduRubric = {
    id: `edurub-${tenantId}-1`,
    tenantId,
    kind: 'rubric',
    name: 'Applied Analytics Capstone Rubric',
    courseId: c201.id,
    criteria: [
      { id: 'crit-method', name: 'Methodology & Data Rigor', weightPercent: 50, maxPoints: 50, competencyTag: 'predictive_modeling' },
      { id: 'crit-delivery', name: 'Stakeholder Presentation', weightPercent: 50, maxPoints: 50, competencyTag: 'capstone_delivery' },
    ],
  };
  const assess1: EduAssessment = {
    id: `eduasm-${tenantId}-1`,
    tenantId,
    kind: 'assessment',
    courseId: c201.id,
    rubricId: rubric1.id,
    title: 'Capstone Applied Project',
    version: 'v2.0',
    maxScore: 100,
    passingScore: 65,
    maxRetakeAttempts: 2,
    retakeCooldownHours: 24,
    integrityCheckEnabled: true,
    dueDate: '2026-12-05',
  };
  const grade1: EduGradeEntry = {
    id: `edugrd-${tenantId}-1`,
    tenantId,
    kind: 'grade_entry',
    learnerId: l1.id,
    courseId: c201.id,
    assessmentId: assess1.id,
    assessmentVersion: 'v2.0',
    attemptNumber: 1,
    rubricScores: { 'crit-method': 44, 'crit-delivery': 42 },
    rawScorePercent: 86,
    finalScorePercent: 86,
    letterGrade: 'B',
    feedbackText: 'Strong statistical design; expand sensitivity analysis in appendix.',
    integrityStatus: 'verified_clean',
    moderationStatus: 'unmoderated',
    accommodationsApplied: ['extended_time: 1.5x assessment time allowance'],
    gradedBy: 'Prof. Vikram Menon',
    gradedAt: nowIso,
  };
  persistence.upsertInTenant('educationData', rubric1);
  persistence.upsertInTenant('educationData', assess1);
  persistence.upsertInTenant('educationData', grade1);

  // 6. Admission Application & Educator-Oversight Recommendation & Fee Reference
  const app1: EduAdmissionApplication = {
    id: `eduapp-${tenantId}-1`,
    tenantId,
    kind: 'admission',
    applicantName: 'Rohan Deshmukh',
    applicantEmail: 'rohan.d@prospective.example',
    programId: c101.programName,
    campusId: campus1.id,
    guardianName: 'Sunita Deshmukh',
    status: 'under_review',
    submittedAt: nowIso,
    updatedAt: nowIso,
  };
  const rec1: EduRecommendation = {
    id: `edurec-${tenantId}-1`,
    tenantId,
    kind: 'educator_recommendation',
    learnerId: l2.id,
    courseId: c101.id,
    suggestion: 'Assign peer-mentored lab walkthrough for Module 2 to recover documented 38% completion pace.',
    documentedBasis: ['Attendance 33.3% across 3 recorded sessions', 'Course completion progress 38%'],
    status: 'pending_educator_review',
    createdAt: nowIso,
  };
  const fee1: EduFeeReference = {
    id: `edufee-${tenantId}-1`,
    tenantId,
    kind: 'fee_reference',
    learnerId: l1.id,
    cohortTermId: cohort.id,
    invoiceRef: 'TUITION-2026-001',
    amountINR: 45000,
    paidINR: 45000,
    dueDate: '2026-10-01',
    status: 'paid',
    createdAt: nowIso,
  };
  persistence.upsertInTenant('educationData', app1);
  persistence.upsertInTenant('educationData', rec1);
  persistence.upsertInTenant('educationData', fee1);
}

export function attachEducationMicroserviceRoutes(router: Router): void {
  // Overview Snapshot
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEducationData(tenantId);

    const institutions = listEduKind<EduInstitution>(tenantId, 'institution');
    const campuses = listEduKind<EduCampus>(tenantId, 'campus');
    const guardians = listEduKind<EduGuardian>(tenantId, 'guardian');
    const learners = listEduKind<EduLearner>(tenantId, 'learner');
    const admissions = listEduKind<EduAdmissionApplication>(tenantId, 'admission');
    const courses = listEduKind<EduCourse>(tenantId, 'course').sort(
      (a, b) => (a.learningPathOrder || 0) - (b.learningPathOrder || 0)
    );
    const cohorts = listEduKind<EduCohortTerm>(tenantId, 'cohort_term');
    const enrolments = listEduKind<EduEnrolment>(tenantId, 'enrolment');
    const timetable = listEduKind<EduTimetableSession>(tenantId, 'timetable_session');
    const attendance = listEduKind<EduAttendanceRecord>(tenantId, 'attendance');
    const rubrics = listEduKind<EduRubric>(tenantId, 'rubric');
    const assessments = listEduKind<EduAssessment>(tenantId, 'assessment');
    const grades = listEduKind<EduGradeEntry>(tenantId, 'grade_entry');
    const remediations = listEduKind<EduRemediationPlan>(tenantId, 'remediation');
    const recommendations = listEduKind<EduRecommendation>(tenantId, 'educator_recommendation');
    const fees = listEduKind<EduFeeReference>(tenantId, 'fee_reference');
    const credentials = listEduKind<EduCredential>(tenantId, 'credential');
    const supportCases = listEduKind<EduSupportCase>(tenantId, 'support_case');
    const xapiStatements = listEduKind<EduXapiStatement>(tenantId, 'xapi_statement');

    const earlySupportSignals = computeEarlySupportSignals({
      learners,
      enrolments,
      attendance,
      grades,
    });

    return res.json({
      ok: true,
      tenantId,
      institutions,
      campuses,
      guardians,
      learners,
      admissions,
      courses,
      cohorts,
      enrolments,
      timetable,
      attendance,
      rubrics,
      assessments,
      grades,
      remediations,
      recommendations,
      fees,
      credentials,
      supportCases,
      xapiStatements,
      earlySupportSignals,
      fairnessPolicy: {
        basis: 'documented_attendance_progress_and_rubric_grades_only',
        excludedProtectedAttributes: PROHIBITED_PROFILING_ATTRIBUTES,
      },
      summary: {
        totalLearners: learners.length,
        totalCourses: courses.length,
        activeEnrolments: enrolments.filter((e) => e.status === 'enrolled').length,
        pendingAdmissions: admissions.filter((a) => a.status === 'applied' || a.status === 'under_review').length,
        issuedCredentials: credentials.filter((c) => c.status === 'issued').length,
        earlySupportCount: earlySupportSignals.filter((s) => s.riskLevel !== 'nominal').length,
        pendingEducatorRecommendations: recommendations.filter((r) => r.status === 'pending_educator_review').length,
        openSupportCases: supportCases.filter((c) => c.status !== 'resolved').length,
      },
    });
  });

  // ==========================================================================
  // SUBMODULE 1: `education.campus_admissions` — Institution, Campus, Learners, Guardians, Accommodations, Admissions, Cohorts & Prerequisite-Checked Enrolments
  // ==========================================================================

  router.post(
    '/admissions/institutions',
    requireModuleEntitlement('education', 'education.campus_admissions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Institution name is required.' });
      const academicModel: AcademicModelType = ['k12', 'higher_ed', 'vocational', 'corporate'].includes(body.academicModel)
        ? body.academicModel
        : 'higher_ed';
      const inst: EduInstitution = {
        id: generateEduId('eduinst'),
        tenantId,
        kind: 'institution',
        name,
        code: String(body.code || `INST-${Date.now().toString().slice(-4)}`).toUpperCase(),
        academicModel,
        accreditationRef: typeof body.accreditationRef === 'string' ? body.accreditationRef : undefined,
        gradingScale: ['percentage', 'gpa_4', 'competency_mastery'].includes(body.gradingScale)
          ? body.gradingScale
          : 'percentage',
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('educationData', inst);
      return res.status(201).json({ ok: true, institution: inst });
    }
  );

  router.post(
    '/admissions/learners',
    requireModuleEntitlement('education', 'education.campus_admissions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      const fullName = String(body.fullName || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      if (!fullName || !email) return res.status(400).json({ error: 'fullName and email are required.' });

      const campuses = listEduKind<EduCampus>(tenantId, 'campus');
      let guardianIds: string[] = Array.isArray(body.guardianIds) ? body.guardianIds : [];
      if (body.guardian?.fullName) {
        const g: EduGuardian = {
          id: generateEduId('edugdn'),
          tenantId,
          kind: 'guardian',
          fullName: String(body.guardian.fullName).trim(),
          relationship: body.guardian.relationship || 'parent',
          email: String(body.guardian.email || '').trim().toLowerCase(),
          phone: String(body.guardian.phone || '').trim(),
          portalAccessEnabled: body.guardian.portalAccessEnabled !== false,
        };
        persistence.upsertInTenant('educationData', g);
        guardianIds = [...guardianIds, g.id];
      }

      const learner: EduLearner = {
        id: generateEduId('edulrn'),
        tenantId,
        kind: 'learner',
        learnerCode: `LRN-${Date.now().toString().slice(-6)}`,
        fullName,
        email,
        campusId: String(body.campusId || campuses[0]?.id || 'default-campus'),
        guardianIds,
        status: 'active',
        accommodations: Array.isArray(body.accommodations) ? body.accommodations : [],
        completedCourseIds: Array.isArray(body.completedCourseIds) ? body.completedCourseIds : [],
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('educationData', learner);
      return res.status(201).json({ ok: true, learner });
    }
  );

  router.post(
    '/admissions/learners/:learnerId/accommodations',
    requireModuleEntitlement('education', 'education.campus_admissions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const learner = getEduRecord<EduLearner>(tenantId, String(req.params.learnerId || ''));
      if (!learner || learner.kind !== 'learner') return res.status(404).json({ error: 'Learner not found.' });
      const acc = {
        id: generateEduId('acc'),
        type: ['extended_time', 'assistive_format', 'quiet_room', 'flexible_deadline', 'captioning'].includes(req.body?.type)
          ? req.body.type
          : 'extended_time',
        multiplierOrDetail: String(req.body?.multiplierOrDetail || '1.5x extended time'),
        approvedBy: req.auth?.email || req.auth?.uid || 'Accessibility Coordinator',
        validUntil: typeof req.body?.validUntil === 'string' ? req.body.validUntil : undefined,
      };
      const updated: EduLearner = {
        ...learner,
        accommodations: [...(learner.accommodations || []), acc],
      };
      persistence.upsertInTenant('educationData', updated);
      return res.status(201).json({ ok: true, accommodation: acc, learner: updated });
    }
  );

  router.post(
    '/admissions/applications/:appId/decision',
    requireModuleEntitlement('education', 'education.campus_admissions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const app = getEduRecord<EduAdmissionApplication>(tenantId, String(req.params.appId || ''));
      if (!app || app.kind !== 'admission') return res.status(404).json({ error: 'Admission application not found.' });
      const decision = ['admitted', 'waitlisted', 'rejected', 'under_review'].includes(req.body?.status)
        ? req.body.status
        : 'admitted';
      const nowIso = new Date().toISOString();

      let createdLearner: EduLearner | undefined;
      if (decision === 'admitted' && !app.learnerId) {
        createdLearner = {
          id: generateEduId('edulrn'),
          tenantId,
          kind: 'learner',
          learnerCode: `LRN-${Date.now().toString().slice(-6)}`,
          fullName: app.applicantName,
          email: app.applicantEmail,
          campusId: app.campusId,
          guardianIds: [],
          status: 'active',
          accommodations: [],
          completedCourseIds: [],
          createdAt: nowIso,
        };
        persistence.upsertInTenant('educationData', createdLearner);
      }

      const updated: EduAdmissionApplication = {
        ...app,
        status: decision,
        reviewerNote: typeof req.body?.reviewerNote === 'string' ? req.body.reviewerNote : app.reviewerNote,
        learnerId: createdLearner?.id || app.learnerId,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('educationData', updated);
      return res.json({ ok: true, application: updated, learner: createdLearner });
    }
  );

  // Enrolment with Prerequisite Validation
  router.post(
    '/admissions/enrolments',
    requireModuleEntitlement('education', 'education.campus_admissions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      const learner = getEduRecord<EduLearner>(tenantId, String(body.learnerId || ''));
      const course = getEduRecord<EduCourse>(tenantId, String(body.courseId || ''));
      if (!learner || !course) return res.status(404).json({ error: 'Learner or course not found.' });

      const allCourses = listEduKind<EduCourse>(tenantId, 'course');
      const prereq = validatePrerequisites({ learner, course, allCourses });
      const waiverGranted = Boolean(body.waivePrerequisites);
      if (!prereq.satisfied && !waiverGranted) {
        return res.status(409).json({
          code: 'PREREQUISITE_NOT_MET',
          error: `Learner "${learner.fullName}" has not completed prerequisite course(s): ${prereq.missingCourseTitles.join(', ')}.`,
          missingCourseIds: prereq.missingCourseIds,
          missingCourseTitles: prereq.missingCourseTitles,
        });
      }

      const cohorts = listEduKind<EduCohortTerm>(tenantId, 'cohort_term');
      const enrolment: EduEnrolment = {
        id: generateEduId('eduenr'),
        tenantId,
        kind: 'enrolment',
        learnerId: learner.id,
        courseId: course.id,
        cohortTermId: String(body.cohortTermId || cohorts[0]?.id || 'default-cohort'),
        status: 'enrolled',
        prerequisiteWaivedBy: !prereq.satisfied && waiverGranted ? req.auth?.email || 'Academic Advisor' : undefined,
        progressPercent: Number(body.progressPercent || 0),
        enrolledAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('educationData', enrolment);
      return res.status(201).json({ ok: true, enrolment, prerequisiteCheck: prereq });
    }
  );

  // ==========================================================================
  // SUBMODULE 2: `education.courses_lms` — Courses, Learning Paths, Lessons, Timetable, LTI/SCORM/xAPI
  // ==========================================================================

  router.post(
    '/courses',
    requireModuleEntitlement('education', 'education.courses_lms'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      const title = String(body.title || '').trim();
      const code = String(body.code || '').trim().toUpperCase();
      if (!title || !code) return res.status(400).json({ error: 'Course code and title are required.' });
      const course: EduCourse = {
        id: generateEduId('educrs'),
        tenantId,
        kind: 'course',
        code,
        title,
        programName: String(body.programName || 'General Studies'),
        credits: Math.max(1, Number(body.credits || 3)),
        prerequisiteCourseIds: Array.isArray(body.prerequisiteCourseIds) ? body.prerequisiteCourseIds : [],
        competencyTags: Array.isArray(body.competencyTags) ? body.competencyTags.map(String) : ['core_competency'],
        learningPathOrder: Number(body.learningPathOrder || 1),
        instructorName: String(body.instructorName || 'Assigned Faculty'),
        lmsIntegration: body.lmsIntegration || { standard: 'native', packageRef: `${code.toLowerCase()}-native` },
        lessons: Array.isArray(body.lessons) ? body.lessons : [],
      };
      persistence.upsertInTenant('educationData', course);
      return res.status(201).json({ ok: true, course });
    }
  );

  router.post(
    '/courses/:courseId/lessons',
    requireModuleEntitlement('education', 'education.courses_lms'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const course = getEduRecord<EduCourse>(tenantId, String(req.params.courseId || ''));
      if (!course || course.kind !== 'course') return res.status(404).json({ error: 'Course not found.' });
      const title = String(req.body?.title || '').trim();
      if (!title) return res.status(400).json({ error: 'Lesson title is required.' });
      const lesson = {
        id: generateEduId('les'),
        title,
        resourceType: ['video', 'reading', 'lab', 'scorm_module'].includes(req.body?.resourceType)
          ? req.body.resourceType
          : 'reading',
        published: req.body?.published !== false,
        publishedAt: new Date().toISOString(),
      };
      const updated: EduCourse = { ...course, lessons: [...(course.lessons || []), lesson] };
      persistence.upsertInTenant('educationData', updated);
      return res.status(201).json({ ok: true, lesson, course: updated });
    }
  );

  router.post(
    '/courses/xapi',
    requireModuleEntitlement('education', 'education.courses_lms'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      const stmt: EduXapiStatement = {
        id: generateEduId('xapi'),
        tenantId,
        kind: 'xapi_statement',
        learnerId: String(body.learnerId || ''),
        courseId: String(body.courseId || ''),
        standard: ['LTI_1_3', 'SCORM_2004', 'xAPI'].includes(body.standard) ? body.standard : 'xAPI',
        verb: String(body.verb || 'completed'),
        objectName: String(body.objectName || 'Learning Module'),
        scorePercent: Number.isFinite(Number(body.scorePercent)) ? Number(body.scorePercent) : undefined,
        recordedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('educationData', stmt);
      return res.status(201).json({ ok: true, statement: stmt });
    }
  );

  // ==========================================================================
  // SUBMODULE 3: `education.assessments` — Attendance, Rubrics, Assessments, Retake Policies, Integrity, Gradebook, Moderation, Remediation
  // ==========================================================================

  router.post(
    '/gradebook/attendance',
    requireModuleEntitlement('education', 'education.assessments'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      if (!body.learnerId || !body.courseId) {
        return res.status(400).json({ error: 'learnerId and courseId are required.' });
      }
      const rec: EduAttendanceRecord = {
        id: generateEduId('eduatt'),
        tenantId,
        kind: 'attendance',
        learnerId: String(body.learnerId),
        courseId: String(body.courseId),
        sessionId: typeof body.sessionId === 'string' ? body.sessionId : undefined,
        sessionDate: String(body.sessionDate || new Date().toISOString().slice(0, 10)),
        status: ['present', 'late', 'excused', 'absent'].includes(body.status) ? body.status : 'present',
        recordedBy: req.auth?.email || req.auth?.uid || 'Instructor',
      };
      persistence.upsertInTenant('educationData', rec);
      return res.status(201).json({ ok: true, attendance: rec });
    }
  );

  router.post(
    '/gradebook/grades',
    requireModuleEntitlement('education', 'education.assessments'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      const learner = getEduRecord<EduLearner>(tenantId, String(body.learnerId || ''));
      const assessment = getEduRecord<EduAssessment>(tenantId, String(body.assessmentId || ''));
      if (!learner || !assessment) {
        return res.status(404).json({ error: 'Learner or assessment not found.' });
      }

      const priorAttempts = listEduKind<EduGradeEntry>(tenantId, 'grade_entry').filter(
        (g) => g.learnerId === learner.id && g.assessmentId === assessment.id
      );
      const nextAttempt = priorAttempts.length + 1;
      if (nextAttempt > assessment.maxRetakeAttempts) {
        return res.status(409).json({
          code: 'RETAKE_LIMIT_EXCEEDED',
          error: `Learner has exhausted maximum attempts (${assessment.maxRetakeAttempts}) for "${assessment.title}".`,
        });
      }

      const rubric = assessment.rubricId ? getEduRecord<EduRubric>(tenantId, assessment.rubricId) : null;
      const rubricScores: Record<string, number> =
        body.rubricScores && typeof body.rubricScores === 'object' ? body.rubricScores : {};
      const rawScorePercent = computeWeightedRubricScore(
        rubric,
        rubricScores,
        Number.isFinite(Number(body.scorePercent)) ? Number(body.scorePercent) : undefined
      );

      const entry: EduGradeEntry = {
        id: generateEduId('edugrd'),
        tenantId,
        kind: 'grade_entry',
        learnerId: learner.id,
        courseId: assessment.courseId,
        assessmentId: assessment.id,
        assessmentVersion: String(body.assessmentVersion || assessment.version),
        attemptNumber: nextAttempt,
        rubricScores,
        rawScorePercent,
        finalScorePercent: rawScorePercent,
        letterGrade: scoreToLetterGrade(rawScorePercent),
        feedbackText: String(body.feedbackText || 'Graded against published rubric criteria.'),
        integrityStatus: ['clear', 'flagged_for_review', 'verified_clean', 'academic_review'].includes(body.integrityStatus)
          ? body.integrityStatus
          : 'clear',
        integrityNote: typeof body.integrityNote === 'string' ? body.integrityNote : undefined,
        moderationStatus: 'unmoderated',
        accommodationsApplied: (learner.accommodations || []).map(
          (a) => `${a.type}: ${a.multiplierOrDetail}`
        ),
        gradedBy: req.auth?.email || req.auth?.uid || 'Instructor',
        gradedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('educationData', entry);
      return res.status(201).json({ ok: true, grade: entry });
    }
  );

  // Grade Moderation & Second-Marker Calibration
  router.post(
    '/gradebook/grades/:gradeId/moderate',
    requireModuleEntitlement('education', 'education.assessments'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const entry = getEduRecord<EduGradeEntry>(tenantId, String(req.params.gradeId || ''));
      if (!entry || entry.kind !== 'grade_entry') return res.status(404).json({ error: 'Grade entry not found.' });
      const moderatedScore = Math.max(
        0,
        Math.min(100, Number(req.body?.moderatedScorePercent ?? entry.rawScorePercent))
      );
      const updated: EduGradeEntry = {
        ...entry,
        moderatedScorePercent: moderatedScore,
        finalScorePercent: moderatedScore,
        letterGrade: scoreToLetterGrade(moderatedScore),
        moderationStatus: 'moderated',
        moderatedBy: req.auth?.email || req.auth?.uid || 'Academic Moderator',
        moderationNote: String(req.body?.moderationNote || 'Calibrated during panel moderation.'),
        integrityStatus: ['clear', 'flagged_for_review', 'verified_clean', 'academic_review'].includes(req.body?.integrityStatus)
          ? req.body.integrityStatus
          : entry.integrityStatus,
      };
      persistence.upsertInTenant('educationData', updated);
      return res.json({ ok: true, grade: updated });
    }
  );

  router.post(
    '/gradebook/remediations',
    requireModuleEntitlement('education', 'education.assessments'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      if (!body.learnerId || !body.courseId || !body.actionSteps) {
        return res.status(400).json({ error: 'learnerId, courseId, and actionSteps are required.' });
      }
      const plan: EduRemediationPlan = {
        id: generateEduId('edurem'),
        tenantId,
        kind: 'remediation',
        learnerId: String(body.learnerId),
        courseId: String(body.courseId),
        targetCompetency: String(body.targetCompetency || 'Foundational Mastery'),
        actionSteps: String(body.actionSteps),
        assignedEducator: req.auth?.email || req.auth?.uid || 'Course Instructor',
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('educationData', plan);
      return res.status(201).json({ ok: true, remediation: plan });
    }
  );

  // ==========================================================================
  // SUBMODULE 4: `education.credentials_fees` — Evidence-Backed Credentials, Fees Handoff, Educator-Reviewed Recommendations & Support Cases
  // ==========================================================================

  router.post(
    '/credentials/issue',
    requireModuleEntitlement('education', 'education.credentials_fees'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      const learner = getEduRecord<EduLearner>(tenantId, String(body.learnerId || ''));
      if (!learner || learner.kind !== 'learner') return res.status(404).json({ error: 'Learner not found.' });

      const programOrCourseId = String(body.programOrCourseId || '').trim();
      const allGrades = listEduKind<EduGradeEntry>(tenantId, 'grade_entry').filter(
        (g) => g.learnerId === learner.id && g.finalScorePercent >= 60 && g.integrityStatus !== 'academic_review'
      );
      const requestedIds: string[] = Array.isArray(body.evidenceGradeIds) && body.evidenceGradeIds.length > 0
        ? body.evidenceGradeIds.map(String)
        : allGrades.map((g) => g.id);

      const verifiedGrades = allGrades.filter((g) => requestedIds.includes(g.id));
      if (verifiedGrades.length === 0) {
        return res.status(409).json({
          code: 'EVIDENCE_REQUIRED',
          error: 'Evidence-backed credential issuance requires at least one passing, integrity-cleared grade record.',
        });
      }

      const nowIso = new Date().toISOString();
      const course = programOrCourseId ? getEduRecord<EduCourse>(tenantId, programOrCourseId) : null;
      const hash = computeCredentialVerificationHash({
        tenantId,
        learnerId: learner.id,
        programOrCourseId: programOrCourseId || verifiedGrades[0].courseId,
        evidenceGradeIds: verifiedGrades.map((g) => g.id),
        issuedAt: nowIso,
      });

      const cred: EduCredential = {
        id: generateEduId('educred'),
        tenantId,
        kind: 'credential',
        learnerId: learner.id,
        title: String(body.title || `Certificate of Competency — ${course?.title || 'Enterprise Program'}`),
        programOrCourseId: programOrCourseId || verifiedGrades[0].courseId,
        evidenceGradeIds: verifiedGrades.map((g) => g.id),
        competenciesVerified: course?.competencyTags || ['verified_mastery'],
        verificationHashSha256: hash,
        issuedBy: req.auth?.email || req.auth?.uid || 'Registrar Office',
        issuedAt: nowIso,
        status: 'issued',
      };
      persistence.upsertInTenant('educationData', cred);
      return res.status(201).json({ ok: true, credential: cred });
    }
  );

  // Educator Oversight on Personalized Recommendations
  router.post(
    '/credentials/recommendations/:recId/review',
    requireModuleEntitlement('education', 'education.credentials_fees'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const rec = getEduRecord<EduRecommendation>(tenantId, String(req.params.recId || ''));
      if (!rec || rec.kind !== 'educator_recommendation') {
        return res.status(404).json({ error: 'Recommendation not found.' });
      }
      const decision = req.body?.decision === 'declined' ? 'declined' : 'approved';
      const updated: EduRecommendation = {
        ...rec,
        status: decision,
        reviewedBy: req.auth?.email || req.auth?.uid || 'Educator',
        reviewedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('educationData', updated);
      return res.json({ ok: true, recommendation: updated });
    }
  );

  // Fee Schedule Reference + Cross-Module Event Handoff to Accounting
  router.post(
    '/credentials/fees',
    requireModuleEntitlement('education', 'education.credentials_fees'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      const learner = getEduRecord<EduLearner>(tenantId, String(body.learnerId || ''));
      const amountINR = Number(body.amountINR);
      if (!learner || !Number.isFinite(amountINR) || amountINR <= 0) {
        return res.status(400).json({ error: 'Valid learnerId and positive amountINR are required.' });
      }
      const feeId = generateEduId('edufee');
      const invoiceRef = String(body.invoiceRef || `FEE-${Date.now().toString().slice(-6)}`);
      const busRes = await crossModuleEventBus.publish({
        tenantId,
        sourceModule: 'education',
        targetModule: 'accounting',
        eventType: 'education.fee_schedule.issued',
        summary: `Tuition fee reference ${invoiceRef} (INR ${amountINR}) issued for ${learner.fullName}`,
        payload: { feeId, learnerId: learner.id, invoiceRef, amountINR },
        idempotencyKey: `edu-fee-${feeId}`,
        actorUid: req.auth?.email || req.auth?.uid || 'bursar',
      });
      const fee: EduFeeReference = {
        id: feeId,
        tenantId,
        kind: 'fee_reference',
        learnerId: learner.id,
        cohortTermId: String(body.cohortTermId || 'default-cohort'),
        invoiceRef,
        amountINR,
        paidINR: Math.max(0, Number(body.paidINR || 0)),
        dueDate: String(body.dueDate || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)),
        status: Number(body.paidINR || 0) >= amountINR ? 'paid' : Number(body.paidINR || 0) > 0 ? 'partial' : 'pending',
        accountingEventId: busRes.event?.id,
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('educationData', fee);
      return res.status(201).json({ ok: true, fee });
    }
  );

  // Learning Support Case (validates against prohibited profiling attributes)
  router.post(
    '/credentials/support-cases',
    requireModuleEntitlement('education', 'education.credentials_fees'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEducationData(tenantId);
      const body = req.body || {};
      const factors: string[] = Array.isArray(body.documentedFactors) ? body.documentedFactors.map(String) : [];
      const lowerFactors = factors.join(' ').toLowerCase();
      const violated = PROHIBITED_PROFILING_ATTRIBUTES.find((attr) =>
        lowerFactors.includes(attr.replace(/_/g, ' '))
      );
      if (violated) {
        return res.status(422).json({
          code: 'UNFAIR_PROFILING_BLOCKED',
          error: `Support case rejected: prohibited demographic attribute ("${violated}") may not be used as an evaluation factor.`,
        });
      }

      const sc: EduSupportCase = {
        id: generateEduId('edusup'),
        tenantId,
        kind: 'support_case',
        learnerId: String(body.learnerId || ''),
        courseId: typeof body.courseId === 'string' ? body.courseId : undefined,
        category: ['academic_support', 'attendance_follow_up', 'accommodation', 'remediation'].includes(body.category)
          ? body.category
          : 'academic_support',
        summary: String(body.summary || 'Academic advisor early-support follow-up'),
        documentedFactors: factors.length > 0 ? factors : ['Documented attendance/progress review'],
        assignedAdvisor: String(body.assignedAdvisor || 'Student Success Advisor'),
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('educationData', sc);
      return res.status(201).json({ ok: true, supportCase: sc });
    }
  );
}
