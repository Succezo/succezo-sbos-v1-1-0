import crypto from 'crypto';

// ============================================================================
// Education (#31) — Multi-Model Academic, Learning Delivery, Rubric, Moderation & Early-Support Engine
// ============================================================================

export type AcademicModelType = 'k12' | 'higher_ed' | 'vocational' | 'corporate';

export interface EduInstitution {
  id: string;
  tenantId: string;
  kind: 'institution';
  name: string;
  code: string;
  academicModel: AcademicModelType;
  accreditationRef?: string;
  gradingScale: 'percentage' | 'gpa_4' | 'competency_mastery';
  createdAt: string;
  [key: string]: unknown;
}

export interface EduCampus {
  id: string;
  tenantId: string;
  kind: 'campus';
  institutionId: string;
  name: string;
  code: string;
  city: string;
  capacity: number;
  mode: 'in_person' | 'hybrid' | 'online';
  [key: string]: unknown;
}

export interface EduGuardian {
  id: string;
  tenantId: string;
  kind: 'guardian';
  fullName: string;
  relationship: 'parent' | 'legal_guardian' | 'sponsor' | 'emergency_contact';
  email: string;
  phone: string;
  portalAccessEnabled: boolean;
  [key: string]: unknown;
}

export interface EduAccommodation {
  id: string;
  type: 'extended_time' | 'assistive_format' | 'quiet_room' | 'flexible_deadline' | 'captioning';
  multiplierOrDetail: string;
  approvedBy: string;
  validUntil?: string;
}

export interface EduLearner {
  id: string;
  tenantId: string;
  kind: 'learner';
  learnerCode: string;
  fullName: string;
  email: string;
  campusId: string;
  guardianIds: string[];
  status: 'active' | 'on_leave' | 'graduated' | 'withdrawn';
  accommodations: EduAccommodation[];
  completedCourseIds: string[];
  createdAt: string;
  [key: string]: unknown;
}

export interface EduAdmissionApplication {
  id: string;
  tenantId: string;
  kind: 'admission';
  applicantName: string;
  applicantEmail: string;
  programId: string;
  campusId: string;
  guardianName?: string;
  status: 'applied' | 'under_review' | 'admitted' | 'waitlisted' | 'rejected';
  reviewerNote?: string;
  learnerId?: string;
  submittedAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface EduCourse {
  id: string;
  tenantId: string;
  kind: 'course';
  code: string;
  title: string;
  programName: string;
  credits: number;
  prerequisiteCourseIds: string[];
  competencyTags: string[];
  learningPathOrder: number;
  instructorName: string;
  lmsIntegration?: {
    standard: 'LTI_1_3' | 'SCORM_2004' | 'xAPI' | 'native';
    packageRef: string;
    launchUrl?: string;
  };
  lessons: Array<{
    id: string;
    title: string;
    resourceType: 'video' | 'reading' | 'lab' | 'scorm_module';
    published: boolean;
    publishedAt: string;
  }>;
  [key: string]: unknown;
}

export interface EduCohortTerm {
  id: string;
  tenantId: string;
  kind: 'cohort_term';
  name: string;
  termCode: string;
  programName: string;
  campusId: string;
  startDate: string;
  endDate: string;
  capacity: number;
  [key: string]: unknown;
}

export interface EduEnrolment {
  id: string;
  tenantId: string;
  kind: 'enrolment';
  learnerId: string;
  courseId: string;
  cohortTermId: string;
  status: 'enrolled' | 'completed' | 'dropped';
  prerequisiteWaivedBy?: string;
  progressPercent: number;
  enrolledAt: string;
  [key: string]: unknown;
}

export interface EduTimetableSession {
  id: string;
  tenantId: string;
  kind: 'timetable_session';
  courseId: string;
  cohortTermId: string;
  campusId: string;
  instructorName: string;
  roomOrLink: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  sessionDate: string;
  [key: string]: unknown;
}

export interface EduAttendanceRecord {
  id: string;
  tenantId: string;
  kind: 'attendance';
  learnerId: string;
  courseId: string;
  sessionId?: string;
  sessionDate: string;
  status: 'present' | 'late' | 'excused' | 'absent';
  recordedBy: string;
  [key: string]: unknown;
}

export interface EduRubric {
  id: string;
  tenantId: string;
  kind: 'rubric';
  name: string;
  courseId: string;
  criteria: Array<{
    id: string;
    name: string;
    weightPercent: number;
    maxPoints: number;
    competencyTag?: string;
  }>;
  [key: string]: unknown;
}

export interface EduAssessment {
  id: string;
  tenantId: string;
  kind: 'assessment';
  courseId: string;
  rubricId?: string;
  title: string;
  version: string;
  maxScore: number;
  passingScore: number;
  maxRetakeAttempts: number;
  retakeCooldownHours: number;
  integrityCheckEnabled: boolean;
  dueDate: string;
  [key: string]: unknown;
}

export interface EduGradeEntry {
  id: string;
  tenantId: string;
  kind: 'grade_entry';
  learnerId: string;
  courseId: string;
  assessmentId: string;
  assessmentVersion: string;
  attemptNumber: number;
  rubricScores: Record<string, number>;
  rawScorePercent: number;
  moderatedScorePercent?: number;
  finalScorePercent: number;
  letterGrade: string;
  feedbackText: string;
  integrityStatus: 'clear' | 'flagged_for_review' | 'verified_clean' | 'academic_review';
  integrityNote?: string;
  moderationStatus: 'unmoderated' | 'moderated';
  moderatedBy?: string;
  moderationNote?: string;
  accommodationsApplied: string[];
  gradedBy: string;
  gradedAt: string;
  [key: string]: unknown;
}

export interface EduRemediationPlan {
  id: string;
  tenantId: string;
  kind: 'remediation';
  learnerId: string;
  courseId: string;
  targetCompetency: string;
  actionSteps: string;
  assignedEducator: string;
  status: 'active' | 'completed';
  createdAt: string;
  [key: string]: unknown;
}

export interface EduRecommendation {
  id: string;
  tenantId: string;
  kind: 'educator_recommendation';
  learnerId: string;
  courseId: string;
  suggestion: string;
  documentedBasis: string[];
  status: 'pending_educator_review' | 'approved' | 'declined';
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface EduFeeReference {
  id: string;
  tenantId: string;
  kind: 'fee_reference';
  learnerId: string;
  cohortTermId: string;
  invoiceRef: string;
  amountINR: number;
  paidINR: number;
  dueDate: string;
  status: 'pending' | 'partial' | 'paid';
  accountingEventId?: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface EduCredential {
  id: string;
  tenantId: string;
  kind: 'credential';
  learnerId: string;
  title: string;
  programOrCourseId: string;
  evidenceGradeIds: string[];
  competenciesVerified: string[];
  verificationHashSha256: string;
  issuedBy: string;
  issuedAt: string;
  status: 'issued' | 'revoked';
  [key: string]: unknown;
}

export interface EduSupportCase {
  id: string;
  tenantId: string;
  kind: 'support_case';
  learnerId: string;
  courseId?: string;
  category: 'academic_support' | 'attendance_follow_up' | 'accommodation' | 'remediation';
  summary: string;
  documentedFactors: string[];
  assignedAdvisor: string;
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: string;
  [key: string]: unknown;
}

export interface EduXapiStatement {
  id: string;
  tenantId: string;
  kind: 'xapi_statement';
  learnerId: string;
  courseId: string;
  standard: 'LTI_1_3' | 'SCORM_2004' | 'xAPI';
  verb: string;
  objectName: string;
  scorePercent?: number;
  recordedAt: string;
  [key: string]: unknown;
}

// ============================================================================
// Pure Domain Evaluators: Prerequisites, Rubrics, Credentials, Fair Early-Support
// ============================================================================

export const PROHIBITED_PROFILING_ATTRIBUTES = [
  'race',
  'ethnicity',
  'religion',
  'gender',
  'caste',
  'nationality',
  'socioeconomic_status',
  'postal_code_proxy',
  'disability_label',
];

export function generateEduId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}

export function scoreToLetterGrade(scorePercent: number): string {
  if (scorePercent >= 90) return 'A';
  if (scorePercent >= 80) return 'B';
  if (scorePercent >= 70) return 'C';
  if (scorePercent >= 60) return 'D';
  return 'F';
}

export function computeWeightedRubricScore(
  rubric: EduRubric | null,
  rubricScores: Record<string, number>,
  fallbackScorePercent?: number
): number {
  if (!rubric || !rubric.criteria || rubric.criteria.length === 0) {
    return Math.max(0, Math.min(100, Math.round((fallbackScorePercent ?? 0) * 10) / 10));
  }
  let weightedSum = 0;
  let totalWeight = 0;
  for (const c of rubric.criteria) {
    const rawPts = Number(rubricScores[c.id] ?? 0);
    const ratio = c.maxPoints > 0 ? Math.max(0, Math.min(1, rawPts / c.maxPoints)) : 0;
    weightedSum += ratio * c.weightPercent;
    totalWeight += c.weightPercent;
  }
  if (totalWeight <= 0) return Math.max(0, Math.min(100, fallbackScorePercent ?? 0));
  return Math.round((weightedSum / totalWeight) * 1000) / 10;
}

export function validatePrerequisites(params: {
  learner: EduLearner;
  course: EduCourse;
  allCourses: EduCourse[];
}): { satisfied: boolean; missingCourseIds: string[]; missingCourseTitles: string[] } {
  const completed = new Set(params.learner.completedCourseIds || []);
  const missingIds = (params.course.prerequisiteCourseIds || []).filter((pid) => !completed.has(pid));
  const titleMap = new Map(params.allCourses.map((c) => [c.id, `${c.code}: ${c.title}`]));
  return {
    satisfied: missingIds.length === 0,
    missingCourseIds: missingIds,
    missingCourseTitles: missingIds.map((id) => titleMap.get(id) || id),
  };
}

export function computeCredentialVerificationHash(params: {
  tenantId: string;
  learnerId: string;
  programOrCourseId: string;
  evidenceGradeIds: string[];
  issuedAt: string;
}): string {
  const canonical = [
    params.tenantId,
    params.learnerId,
    params.programOrCourseId,
    params.evidenceGradeIds.slice().sort().join(','),
    params.issuedAt,
  ].join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export interface EarlySupportSignal {
  learnerId: string;
  learnerName: string;
  attendanceRatePercent: number;
  avgProgressPercent: number;
  avgGradePercent: number;
  riskLevel: 'nominal' | 'watch' | 'early_support_recommended';
  documentedFactors: string[];
  fairnessSafeguard: {
    policy: 'documented_academic_signals_only';
    excludedAttributes: string[];
    humanReviewRequired: true;
  };
}

export function computeEarlySupportSignals(params: {
  learners: EduLearner[];
  enrolments: EduEnrolment[];
  attendance: EduAttendanceRecord[];
  grades: EduGradeEntry[];
}): EarlySupportSignal[] {
  return params.learners.map((learner) => {
    const lAtt = params.attendance.filter((a) => a.learnerId === learner.id);
    const presentCount = lAtt.filter((a) => a.status === 'present' || a.status === 'late' || a.status === 'excused').length;
    const attendanceRatePercent = lAtt.length > 0 ? Math.round((presentCount / lAtt.length) * 1000) / 10 : 100;

    const lEnrol = params.enrolments.filter((e) => e.learnerId === learner.id && e.status !== 'dropped');
    const avgProgressPercent =
      lEnrol.length > 0
        ? Math.round((lEnrol.reduce((s, e) => s + (e.progressPercent || 0), 0) / lEnrol.length) * 10) / 10
        : 0;

    const lGrades = params.grades.filter((g) => g.learnerId === learner.id);
    const avgGradePercent =
      lGrades.length > 0
        ? Math.round((lGrades.reduce((s, g) => s + g.finalScorePercent, 0) / lGrades.length) * 10) / 10
        : 100;

    const documentedFactors: string[] = [];
    if (lAtt.length > 0 && attendanceRatePercent < 80) {
      documentedFactors.push(`Documented attendance rate is ${attendanceRatePercent}% (below 80% support threshold).`);
    }
    if (lEnrol.length > 0 && avgProgressPercent < 50) {
      documentedFactors.push(`Documented course completion progress is ${avgProgressPercent}% (below 50% milestone pace).`);
    }
    if (lGrades.length > 0 && avgGradePercent < 65) {
      documentedFactors.push(`Documented rubric assessment average is ${avgGradePercent}% (below 65% mastery floor).`);
    }

    const riskLevel: EarlySupportSignal['riskLevel'] =
      documentedFactors.length >= 2
        ? 'early_support_recommended'
        : documentedFactors.length === 1
        ? 'watch'
        : 'nominal';

    return {
      learnerId: learner.id,
      learnerName: learner.fullName,
      attendanceRatePercent,
      avgProgressPercent,
      avgGradePercent,
      riskLevel,
      documentedFactors:
        documentedFactors.length > 0
          ? documentedFactors
          : ['All documented attendance, progress, and grade metrics are on track.'],
      fairnessSafeguard: {
        policy: 'documented_academic_signals_only',
        excludedAttributes: PROHIBITED_PROFILING_ATTRIBUTES,
        humanReviewRequired: true,
      },
    };
  });
}
