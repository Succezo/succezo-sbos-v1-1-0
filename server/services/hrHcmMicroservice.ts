import crypto from 'crypto';
import type { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { hrHcmOverviewCache } from './hrHcmCache';
import {
  buildOrgHierarchyTree,
  detectAttendanceAnomalies,
  EmploymentStatus,
  evaluateComplianceAndExpiryAlerts,
  evaluateOvertimeThresholds,
  evaluateShiftFairnessAndRest,
  generatePayrollExportBatch,
  HrAttendanceEntry,
  HrCompensationApproval,
  HrDepartment,
  HrEmployeeRecord,
  HrHoliday,
  HrLeaveRequest,
  HrOvertimeRule,
  HrPayrollExportBatch,
  HrPerformanceCycle,
  HrPerformanceReview,
  HrPosition,
  HrSelfServiceRequest,
  HrShiftAssignment,
  HrTrainingRecord,
  HrWorkforceScenario,
  reconcileLeaveBalances,
  simulateWorkforceScenario,
} from './hrHcmIntelligenceEngine';

interface HrHcmTenantState {
  id: string;
  tenantId: string;
  departments: HrDepartment[];
  positions: HrPosition[];
  employees: HrEmployeeRecord[];
  attendance: HrAttendanceEntry[];
  shifts: HrShiftAssignment[];
  overtimeRule: HrOvertimeRule;
  leaves: HrLeaveRequest[];
  holidays: HrHoliday[];
  performanceCycles: HrPerformanceCycle[];
  performanceReviews: HrPerformanceReview[];
  trainings: HrTrainingRecord[];
  compensationApprovals: HrCompensationApproval[];
  workforceScenarios: HrWorkforceScenario[];
  payrollExports: HrPayrollExportBatch[];
  selfServiceRequests: HrSelfServiceRequest[];
  updatedAt: string;
  [key: string]: unknown;
}

const STATE_RECORD_ID = 'hr-hcm-state';

function daysFromNowIso(deltaDays: number): string {
  return new Date(Date.now() + deltaDays * 86400000).toISOString().slice(0, 10);
}

function seedHrHcmState(tenantId: string): HrHcmTenantState {
  const today = daysFromNowIso(0);
  const yesterday = daysFromNowIso(-1);
  const departments: HrDepartment[] = [
    {
      id: 'dept-eng',
      code: 'ENG',
      name: 'Platform Engineering',
      costCenter: 'CC-100',
      headEmployeeId: 'emp-ceo',
      budgetHeadcount: 8,
      annualBudgetINR: 18500000,
      minCoverageHeadcount: 3,
    },
    {
      id: 'dept-ops',
      code: 'OPS',
      name: 'Customer Operations & Delivery',
      costCenter: 'CC-200',
      headEmployeeId: 'emp-ops-lead',
      budgetHeadcount: 6,
      annualBudgetINR: 9600000,
      minCoverageHeadcount: 3,
    },
    {
      id: 'dept-people',
      code: 'PPL',
      name: 'People & Compliance',
      costCenter: 'CC-300',
      headEmployeeId: 'emp-hr-dir',
      budgetHeadcount: 3,
      annualBudgetINR: 5400000,
      minCoverageHeadcount: 1,
    },
  ];

  const positions: HrPosition[] = [
    {
      id: 'pos-vp-eng',
      code: 'POS-101',
      title: 'VP of Engineering',
      departmentId: 'dept-eng',
      grade: 'L7',
      incumbentEmployeeId: 'emp-ceo',
      status: 'filled',
      targetCompensationINR: 4200000,
      requiredSkills: ['System Architecture', 'Leadership', 'Security'],
      roleChangeHistory: [],
    },
    {
      id: 'pos-staff-eng',
      code: 'POS-102',
      title: 'Staff Full-Stack Engineer',
      departmentId: 'dept-eng',
      grade: 'L6',
      reportsToPositionId: 'pos-vp-eng',
      incumbentEmployeeId: 'emp-eng-1',
      status: 'filled',
      targetCompensationINR: 2800000,
      requiredSkills: ['TypeScript', 'PostgreSQL', 'Distributed Systems'],
      roleChangeHistory: [],
    },
    {
      id: 'pos-ops-lead',
      code: 'POS-201',
      title: 'Head of Service Operations',
      departmentId: 'dept-ops',
      grade: 'L6',
      reportsToPositionId: 'pos-vp-eng',
      incumbentEmployeeId: 'emp-ops-lead',
      status: 'filled',
      targetCompensationINR: 2200000,
      requiredSkills: ['SLA Operations', 'Workforce Planning', 'Escalations'],
      roleChangeHistory: [],
    },
    {
      id: 'pos-ops-spec',
      code: 'POS-202',
      title: 'Senior Operations Specialist',
      departmentId: 'dept-ops',
      grade: 'L4',
      reportsToPositionId: 'pos-ops-lead',
      incumbentEmployeeId: 'emp-ops-1',
      status: 'filled',
      targetCompensationINR: 1350000,
      requiredSkills: ['Customer Support', 'Scheduling', 'Compliance'],
      roleChangeHistory: [],
    },
    {
      id: 'pos-ops-vacant',
      code: 'POS-203',
      title: 'Night-Shift Service Coordinator',
      departmentId: 'dept-ops',
      grade: 'L3',
      reportsToPositionId: 'pos-ops-lead',
      status: 'vacant',
      targetCompensationINR: 950000,
      requiredSkills: ['Customer Support', 'Incident Response'],
      roleChangeHistory: [],
    },
    {
      id: 'pos-hr-dir',
      code: 'POS-301',
      title: 'People Operations Director',
      departmentId: 'dept-people',
      grade: 'L6',
      reportsToPositionId: 'pos-vp-eng',
      incumbentEmployeeId: 'emp-hr-dir',
      status: 'filled',
      targetCompensationINR: 2400000,
      requiredSkills: ['HR Compliance', 'Compensation Design', 'Talent Calibration'],
      roleChangeHistory: [],
    },
  ];

  const employees: HrEmployeeRecord[] = [
    {
      id: 'emp-ceo',
      employeeCode: 'EMP-1001',
      fullName: 'Aarav Kulkarni',
      email: 'aarav.kulkarni@succezo.io',
      departmentId: 'dept-eng',
      positionId: 'pos-vp-eng',
      title: 'VP of Engineering',
      location: 'Bengaluru HQ',
      employmentStatus: 'active',
      joinDate: '2023-04-10',
      baseSalaryINR: 4200000,
      skills: [
        { skill: 'System Architecture', proficiency: 5, lastAssessedAt: '2026-09-01' },
        { skill: 'Leadership', proficiency: 5, lastAssessedAt: '2026-09-01' },
        { skill: 'Security', proficiency: 4, lastAssessedAt: '2026-09-01' },
      ],
      documents: [
        { id: 'doc-1', title: 'ISO-27001 Security Clearance', category: 'certification', expiresAt: daysFromNowIso(180), verified: true },
      ],
      policyAcknowledgements: [
        { policyId: 'pol-sec', policyTitle: 'Information Security Policy', version: 'v3.2', dueDate: daysFromNowIso(-20), acknowledgedAt: daysFromNowIso(-25), status: 'acknowledged' },
      ],
      leaveBalances: { annualEntitled: 24, annualUsed: 4, annualPending: 0, sickEntitled: 12, sickUsed: 1, compOffAvailable: 2 },
      successionReadiness: 'critical_retention',
      flightRiskScore: 14,
    },
    {
      id: 'emp-eng-1',
      employeeCode: 'EMP-1002',
      fullName: 'Meera Nair',
      email: 'meera.nair@succezo.io',
      departmentId: 'dept-eng',
      positionId: 'pos-staff-eng',
      title: 'Staff Full-Stack Engineer',
      managerId: 'emp-ceo',
      location: 'Bengaluru HQ',
      employmentStatus: 'active',
      joinDate: '2024-02-01',
      baseSalaryINR: 2800000,
      skills: [
        { skill: 'TypeScript', proficiency: 5, verifiedBy: 'Aarav Kulkarni', lastAssessedAt: '2026-10-12' },
        { skill: 'PostgreSQL', proficiency: 4, verifiedBy: 'Aarav Kulkarni', lastAssessedAt: '2026-10-12' },
        { skill: 'Distributed Systems', proficiency: 4, verifiedBy: 'Aarav Kulkarni', lastAssessedAt: '2026-10-12' },
      ],
      documents: [
        { id: 'doc-2', title: 'Cloud Architect Certification', category: 'certification', expiresAt: daysFromNowIso(18), verified: true },
      ],
      policyAcknowledgements: [
        { policyId: 'pol-sec', policyTitle: 'Information Security Policy', version: 'v3.2', dueDate: daysFromNowIso(-20), acknowledgedAt: daysFromNowIso(-22), status: 'acknowledged' },
        { policyId: 'pol-ai', policyTitle: 'Acceptable AI Usage Policy', version: 'v1.4', dueDate: daysFromNowIso(5), status: 'pending' },
      ],
      leaveBalances: { annualEntitled: 24, annualUsed: 5, annualPending: 2, sickEntitled: 12, sickUsed: 2, compOffAvailable: 1 },
      successionReadiness: 'ready_now',
      flightRiskScore: 28,
    },
    {
      id: 'emp-ops-lead',
      employeeCode: 'EMP-1003',
      fullName: 'Rohan Deshmukh',
      email: 'rohan.deshmukh@succezo.io',
      departmentId: 'dept-ops',
      positionId: 'pos-ops-lead',
      title: 'Head of Service Operations',
      managerId: 'emp-ceo',
      location: 'Mumbai BKC',
      employmentStatus: 'active',
      joinDate: '2023-09-15',
      baseSalaryINR: 2200000,
      skills: [
        { skill: 'SLA Operations', proficiency: 5, lastAssessedAt: '2026-10-05' },
        { skill: 'Workforce Planning', proficiency: 4, lastAssessedAt: '2026-10-05' },
      ],
      documents: [
        { id: 'doc-3', title: 'Background Verification Renewal', category: 'background_check', expiresAt: daysFromNowIso(-3), verified: true },
      ],
      policyAcknowledgements: [
        { policyId: 'pol-sec', policyTitle: 'Information Security Policy', version: 'v3.2', dueDate: daysFromNowIso(-5), status: 'overdue' },
      ],
      leaveBalances: { annualEntitled: 24, annualUsed: 3, annualPending: 0, sickEntitled: 12, sickUsed: 0, compOffAvailable: 3 },
      successionReadiness: 'ready_1_2_years',
      flightRiskScore: 34,
    },
    {
      id: 'emp-ops-1',
      employeeCode: 'EMP-1004',
      fullName: 'Ananya Verma',
      email: 'ananya.verma@succezo.io',
      departmentId: 'dept-ops',
      positionId: 'pos-ops-spec',
      title: 'Senior Operations Specialist',
      managerId: 'emp-ops-lead',
      location: 'Mumbai BKC',
      employmentStatus: 'probation',
      joinDate: daysFromNowIso(-45),
      baseSalaryINR: 1350000,
      recruitmentRef: {
        requisitionId: 'REQ-2026-088',
        candidateId: 'CAND-7741',
        sourceChannel: 'Direct Referral',
        offerStatus: 'joined',
        onboardingCaseId: 'ONB-2026-101',
        onboardingProgressPercent: 92,
      },
      skills: [
        { skill: 'Customer Support', proficiency: 4, lastAssessedAt: '2026-11-01' },
        { skill: 'Scheduling', proficiency: 4, lastAssessedAt: '2026-11-01' },
      ],
      documents: [
        { id: 'doc-4', title: 'Employment Contract Signed', category: 'contract', expiresAt: daysFromNowIso(320), verified: true },
      ],
      policyAcknowledgements: [
        { policyId: 'pol-sec', policyTitle: 'Information Security Policy', version: 'v3.2', dueDate: daysFromNowIso(-10), acknowledgedAt: daysFromNowIso(-12), status: 'acknowledged' },
      ],
      leaveBalances: { annualEntitled: 18, annualUsed: 1, annualPending: 0, sickEntitled: 12, sickUsed: 1, compOffAvailable: 0 },
      successionReadiness: 'emerging',
      flightRiskScore: 22,
    },
    {
      id: 'emp-hr-dir',
      employeeCode: 'EMP-1005',
      fullName: 'Priya Subramanian',
      email: 'priya.subramanian@succezo.io',
      departmentId: 'dept-people',
      positionId: 'pos-hr-dir',
      title: 'People Operations Director',
      managerId: 'emp-ceo',
      location: 'Bengaluru HQ',
      employmentStatus: 'active',
      joinDate: '2023-06-01',
      baseSalaryINR: 2400000,
      skills: [
        { skill: 'HR Compliance', proficiency: 5, lastAssessedAt: '2026-09-20' },
        { skill: 'Compensation Design', proficiency: 5, lastAssessedAt: '2026-09-20' },
        { skill: 'Talent Calibration', proficiency: 4, lastAssessedAt: '2026-09-20' },
      ],
      documents: [
        { id: 'doc-5', title: 'SHRM-SCP Credential', category: 'certification', expiresAt: daysFromNowIso(240), verified: true },
      ],
      policyAcknowledgements: [
        { policyId: 'pol-sec', policyTitle: 'Information Security Policy', version: 'v3.2', dueDate: daysFromNowIso(-20), acknowledgedAt: daysFromNowIso(-21), status: 'acknowledged' },
      ],
      leaveBalances: { annualEntitled: 24, annualUsed: 2, annualPending: 0, sickEntitled: 12, sickUsed: 0, compOffAvailable: 1 },
      successionReadiness: 'ready_now',
      flightRiskScore: 16,
    },
  ];

  const overtimeRule: HrOvertimeRule = {
    dailyRegularHours: 8,
    weeklyThresholdHours: 44,
    monthlyMaxOvertimeHours: 24,
    multiplierWeekday: 1.5,
    multiplierWeekendHoliday: 2.0,
  };

  const attendance: HrAttendanceEntry[] = [
    {
      id: 'att-1',
      employeeId: 'emp-eng-1',
      date: yesterday,
      clockIn: '09:12',
      clockOut: '19:45',
      workedHours: 10.5,
      overtimeHours: 2.5,
      source: 'biometric',
      anomalies: [],
    },
    {
      id: 'att-2',
      employeeId: 'emp-ops-1',
      date: yesterday,
      clockIn: '10:42',
      clockOut: '22:15',
      workedHours: 11.5,
      overtimeHours: 3.5,
      source: 'mobile_geofence',
      anomalies: ['late_arrival_over_45m'],
    },
    {
      id: 'att-3',
      employeeId: 'emp-ops-lead',
      date: today,
      clockIn: '08:55',
      workedHours: 0,
      overtimeHours: 0,
      source: 'web',
      anomalies: ['missing_clock_out'],
    },
  ];

  const shifts: HrShiftAssignment[] = [
    {
      id: 'shf-1',
      employeeId: 'emp-ops-lead',
      departmentId: 'dept-ops',
      date: today,
      startTime: '09:00',
      endTime: '18:00',
      shiftType: 'day',
      restHoursBeforeShift: 14,
      fairnessPenaltyPoints: 0,
      restViolation: false,
    },
    {
      id: 'shf-2',
      employeeId: 'emp-ops-1',
      departmentId: 'dept-ops',
      date: today,
      startTime: '22:00',
      endTime: '06:00',
      shiftType: 'night',
      restHoursBeforeShift: 9,
      fairnessPenaltyPoints: 2,
      restViolation: true,
    },
  ];

  const leaves: HrLeaveRequest[] = [
    {
      id: 'lv-1',
      employeeId: 'emp-eng-1',
      leaveType: 'annual',
      startDate: daysFromNowIso(-30),
      endDate: daysFromNowIso(-28),
      days: 3,
      reason: 'Family travel',
      status: 'approved',
      approverId: 'emp-ceo',
      decidedAt: daysFromNowIso(-35),
      reconciliationNote: 'Ledger has 5d used vs 3d approved (2d legacy carry-over discrepancy flagged)',
    },
    {
      id: 'lv-2',
      employeeId: 'emp-eng-1',
      leaveType: 'annual',
      startDate: daysFromNowIso(14),
      endDate: daysFromNowIso(15),
      days: 2,
      reason: 'Personal break',
      status: 'pending',
    },
    {
      id: 'lv-3',
      employeeId: 'emp-ops-lead',
      leaveType: 'annual',
      startDate: daysFromNowIso(-20),
      endDate: daysFromNowIso(-18),
      days: 3,
      reason: 'Annual rest',
      status: 'approved',
      approverId: 'emp-ceo',
      decidedAt: daysFromNowIso(-25),
    },
  ];

  const holidays: HrHoliday[] = [
    { id: 'hol-1', date: '2026-12-25', name: 'Christmas Day', region: 'IN-ALL', optional: false },
    { id: 'hol-2', date: '2027-01-01', name: 'New Year Day', region: 'IN-ALL', optional: false },
    { id: 'hol-3', date: '2027-01-26', name: 'Republic Day', region: 'IN-ALL', optional: false },
  ];

  const performanceCycles: HrPerformanceCycle[] = [
    {
      id: 'cyc-2026-h2',
      name: 'FY26 H2 Performance & Calibration Cycle',
      period: '2026-H2',
      templateSteps: ['Goal Alignment', 'Self Reflection', 'Manager Assessment', 'Leadership Calibration', 'Compensation Review'],
      status: 'calibration',
      targetDistribution: { exceeds: 15, strong: 35, meets: 40, developing: 10 },
    },
  ];

  const performanceReviews: HrPerformanceReview[] = [
    {
      id: 'rev-1',
      cycleId: 'cyc-2026-h2',
      employeeId: 'emp-eng-1',
      reviewerId: 'emp-ceo',
      goals: [
        { id: 'g-1', title: 'Ship multi-tenant event bus with 99.95% delivery SLA', alignedCompanyOkr: 'OKR-Q4-Platform-Reliability', weightPercent: 60, progressPercent: 95 },
        { id: 'g-2', title: 'Mentor 2 engineers on PostgreSQL query tuning', alignedCompanyOkr: 'OKR-Q4-Engineering-Velocity', weightPercent: 40, progressPercent: 85 },
      ],
      selfRating: 4.5,
      managerRating: 4.6,
      calibratedBand: 'exceeds',
      calibrationNotes: 'Strong cross-team multiplier; ready for Principal track.',
      status: 'calibrated',
    },
    {
      id: 'rev-2',
      cycleId: 'cyc-2026-h2',
      employeeId: 'emp-ops-lead',
      reviewerId: 'emp-ceo',
      goals: [
        { id: 'g-3', title: 'Reduce customer support first-response SLA breaches by 35%', alignedCompanyOkr: 'OKR-Q4-Service-Excellence', weightPercent: 100, progressPercent: 80 },
      ],
      selfRating: 4.0,
      managerRating: 4.1,
      calibratedBand: 'strong',
      status: 'in_review',
    },
  ];

  const trainings: HrTrainingRecord[] = [
    {
      id: 'trn-1',
      employeeId: 'emp-eng-1',
      courseTitle: 'Zero-Trust Microservices Security',
      category: 'compliance',
      completedAt: daysFromNowIso(-14),
      dueDate: daysFromNowIso(-7),
      hours: 6,
      status: 'completed',
      certificateRef: 'CERT-ZTS-2026-11',
    },
    {
      id: 'trn-2',
      employeeId: 'emp-ops-1',
      courseTitle: 'Data Privacy & Redaction Handling',
      category: 'compliance',
      dueDate: daysFromNowIso(-2),
      hours: 4,
      status: 'overdue',
    },
  ];

  const compensationApprovals: HrCompensationApproval[] = [
    {
      id: 'comp-1',
      employeeId: 'emp-eng-1',
      currentSalaryINR: 2800000,
      proposedSalaryINR: 3150000,
      deltaPercent: 12.5,
      effectiveDate: daysFromNowIso(30),
      justification: 'H2 Exceeds calibration + Principal Architecture scope expansion',
      requestedBy: 'Aarav Kulkarni',
      requestedAt: daysFromNowIso(-2),
      status: 'pending_finance',
      auditTrail: [
        { at: daysFromNowIso(-2), actor: 'Aarav Kulkarni', action: 'submitted', note: 'Proposed merit + retention adjustment' },
      ],
    },
  ];

  const baselineScenario = simulateWorkforceScenario({
    name: 'FY27 Growth & Attrition Buffer Plan',
    horizonQuarters: 4,
    plannedHires: 4,
    assumedAnnualAttritionPercent: 12,
    vacancyBackfillDays: 45,
    targetSkillFocus: 'TypeScript & SLA Operations',
    currentEmployees: employees,
    openVacancies: 1,
  });

  const selfServiceRequests: HrSelfServiceRequest[] = [
    {
      id: 'ess-1',
      employeeId: 'emp-ops-1',
      requestType: 'employment_letter',
      summary: 'Employment & probation confirmation letter for housing lease',
      status: 'submitted',
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    id: STATE_RECORD_ID,
    tenantId,
    departments,
    positions,
    employees,
    attendance,
    shifts,
    overtimeRule,
    leaves,
    holidays,
    performanceCycles,
    performanceReviews,
    trainings,
    compensationApprovals,
    workforceScenarios: [baselineScenario],
    payrollExports: [],
    selfServiceRequests,
    updatedAt: new Date().toISOString(),
  };
}

function getOrCreateState(tenantId: string): HrHcmTenantState {
  const existing = persistence.getInTenant<HrHcmTenantState>('hrHcmData', tenantId, STATE_RECORD_ID);
  if (existing) return existing;
  const seeded = seedHrHcmState(tenantId);
  return persistence.upsertInTenant('hrHcmData', seeded);
}

function saveState(state: HrHcmTenantState): HrHcmTenantState {
  state.updatedAt = new Date().toISOString();
  persistence.upsertInTenant('hrHcmData', state);
  hrHcmOverviewCache.invalidate(state.tenantId);
  return state;
}

export function invalidateHrHcmServerCache(tenantId?: string): void {
  if (tenantId) {
    hrHcmOverviewCache.invalidate(tenantId);
  } else {
    hrHcmOverviewCache.clear();
  }
}

export function getHrHcmServerCacheStats() {
  return hrHcmOverviewCache.getStats();
}

export function probeHrHcmOverviewCache(tenantIdRaw: string): {
  cacheStatus: 'HIT' | 'MISS';
  etag: string;
  byteLength: number;
} {
  const tenantId = String(tenantIdRaw || 'default-workspace').trim() || 'default-workspace';
  const state = getOrCreateState(tenantId);
  const existing = hrHcmOverviewCache.get(tenantId, state.updatedAt);
  if (existing) {
    return {
      cacheStatus: 'HIT',
      etag: existing.etag,
      byteLength: existing.byteLength,
    };
  }
  const payload = buildHrHcmOverviewPayload(tenantId, state);
  const created = hrHcmOverviewCache.set(tenantId, payload, state.updatedAt);
  return {
    cacheStatus: 'MISS',
    etag: created.etag,
    byteLength: created.byteLength,
  };
}

function buildHrHcmOverviewPayload(tenantId: string, state: HrHcmTenantState) {
  const orgTree = buildOrgHierarchyTree(state.employees, state.departments);
  const shiftAnalysis = evaluateShiftFairnessAndRest(state.shifts, 11);
  const overtimeMonitor = evaluateOvertimeThresholds(state.employees, state.attendance, state.overtimeRule);
  const leaveReconciliation = reconcileLeaveBalances(state.employees, state.leaves);
  const complianceAlerts = evaluateComplianceAndExpiryAlerts(
    state.employees,
    state.departments,
    state.positions
  );

  const activeHeadcount = state.employees.filter((e) => e.employmentStatus !== 'offboarded').length;
  const vacantPositions = state.positions.filter((p) => p.status === 'vacant').length;
  const anomalyCount = state.attendance.reduce((s, a) => s + a.anomalies.length, 0);
  const pendingCompApprovals = state.compensationApprovals.filter((c) => c.status === 'pending_finance').length;

  return {
    ok: true,
    tenantId,
    kpis: {
      activeHeadcount,
      vacantPositions,
      attendanceAnomalies: anomalyCount,
      shiftRestViolations: shiftAnalysis.violations.length,
      pendingLeaves: state.leaves.filter((l) => l.status === 'pending').length,
      pendingCompApprovals,
      complianceAlertCount:
        complianceAlerts.documentExpiryAlerts.length +
        complianceAlerts.policyComplianceAlerts.length +
        complianceAlerts.workforceCoverageAlerts.length,
    },
    departments: state.departments,
    positions: state.positions,
    employees: state.employees,
    orgTree,
    attendance: state.attendance,
    shifts: state.shifts,
    shiftAnalysis,
    overtimeRule: state.overtimeRule,
    overtimeMonitor,
    leaves: state.leaves,
    leaveReconciliation,
    holidays: state.holidays,
    performanceCycles: state.performanceCycles,
    performanceReviews: state.performanceReviews,
    trainings: state.trainings,
    compensationApprovals: state.compensationApprovals,
    workforceScenarios: state.workforceScenarios,
    payrollExports: state.payrollExports,
    selfServiceRequests: state.selfServiceRequests,
    alerts: complianceAlerts,
  };
}

export function attachHrHcmMicroserviceRoutes(router: Router): void {
  // Unified Overview Snapshot (cached per tenant with write-through invalidation & ETag 304 support)
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);

    const ifNoneMatchRaw = String(req.headers['if-none-match'] || '').trim();
    const cacheControlHeader = String(req.headers['cache-control'] || '').toLowerCase();
    // Per RFC 9111 & Fetch spec, clients automatically send `Cache-Control: no-cache` alongside
    // `If-None-Match` to request conditional revalidation (304). Only bypass cache on explicit
    // `?forceRefresh=true` or `no-store` (or `no-cache` when not performing conditional validation).
    const forceRefresh =
      String(req.query.forceRefresh || '').toLowerCase() === 'true' ||
      cacheControlHeader.includes('no-store') ||
      (cacheControlHeader.includes('no-cache') && !ifNoneMatchRaw);

    let cacheStatus: 'HIT' | 'MISS' | 'BYPASS' = 'MISS';
    let entry = forceRefresh ? null : hrHcmOverviewCache.get(tenantId, state.updatedAt);

    if (entry) {
      cacheStatus = 'HIT';
    } else {
      cacheStatus = forceRefresh ? 'BYPASS' : 'MISS';
      const payload = buildHrHcmOverviewPayload(tenantId, state);
      entry = hrHcmOverviewCache.set(tenantId, payload, state.updatedAt);
    }

    res.setHeader('ETag', entry.etag);
    res.setHeader('Cache-Control', 'private, max-age=15, stale-while-revalidate=60');
    res.setHeader('Vary', 'Authorization, X-Tenant-ID');
    res.setHeader('X-Cache', cacheStatus);

    if (!forceRefresh && ifNoneMatchRaw) {
      const stripWeak = (tag: string) => tag.trim().replace(/^W\//i, '');
      const targetTag = stripWeak(entry.etag);
      const matched =
        ifNoneMatchRaw === '*' ||
        ifNoneMatchRaw
          .split(',')
          .some((candidate) => stripWeak(candidate) === targetTag);
      if (matched) {
        return res.status(304).end();
      }
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).send(entry.serializedJson);
  });

  // --------------------------------------------------------------------------
  // Submodule 1: hrms.roster (Employee Master, Org Chart, Positions, Departments, Recruitment Handoff, Policies)
  // --------------------------------------------------------------------------
  router.post('/employees', requireModuleEntitlement('hr-hcm', 'hrms.roster'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const body = req.body || {};
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim();
    if (!fullName || !email) {
      return res.status(400).json({ error: 'fullName and email are required.' });
    }
    const departmentId = String(body.departmentId || state.departments[0]?.id || 'dept-eng');
    const positionId = String(body.positionId || '');
    const empId = `emp-${crypto.randomBytes(4).toString('hex')}`;
    const employeeCode = `EMP-${1001 + state.employees.length}`;

    const record: HrEmployeeRecord = {
      id: empId,
      employeeCode,
      fullName,
      email,
      departmentId,
      positionId: positionId || `pos-ad-hoc-${empId}`,
      title: String(body.title || 'Associate Specialist').trim(),
      managerId: typeof body.managerId === 'string' && body.managerId ? body.managerId : state.employees[0]?.id,
      location: String(body.location || 'Bengaluru HQ').trim(),
      employmentStatus: (body.employmentStatus as EmploymentStatus) || 'onboarding',
      joinDate: String(body.joinDate || daysFromNowIso(0)),
      baseSalaryINR: Math.max(300000, Number(body.baseSalaryINR) || 1200000),
      recruitmentRef: body.requisitionId
        ? {
            requisitionId: String(body.requisitionId),
            candidateId: String(body.candidateId || `CAND-${Math.floor(1000 + Math.random() * 9000)}`),
            sourceChannel: String(body.sourceChannel || 'Recruitment Handoff'),
            offerStatus: 'accepted',
            onboardingProgressPercent: 20,
          }
        : undefined,
      skills: Array.isArray(body.skills)
        ? body.skills.map((s: any) => ({
            skill: String(s),
            proficiency: 3 as const,
            lastAssessedAt: daysFromNowIso(0),
          }))
        : [{ skill: 'Core Operations', proficiency: 3, lastAssessedAt: daysFromNowIso(0) }],
      documents: [
        {
          id: `doc-${crypto.randomBytes(3).toString('hex')}`,
          title: 'Joining Offer & ID Verification',
          category: 'identity',
          expiresAt: daysFromNowIso(365),
          verified: true,
        },
      ],
      policyAcknowledgements: [
        {
          policyId: 'pol-sec',
          policyTitle: 'Information Security Policy',
          version: 'v3.2',
          dueDate: daysFromNowIso(14),
          status: 'pending',
        },
      ],
      leaveBalances: { annualEntitled: 24, annualUsed: 0, annualPending: 0, sickEntitled: 12, sickUsed: 0, compOffAvailable: 0 },
      successionReadiness: 'emerging',
      flightRiskScore: 18,
    };

    if (positionId) {
      const pos = state.positions.find((p) => p.id === positionId);
      if (pos) {
        pos.roleChangeHistory.push({
          changedAt: new Date().toISOString(),
          previousEmployeeId: pos.incumbentEmployeeId,
          newEmployeeId: empId,
          reason: 'New hire / position fill',
          actor: req.auth?.email || 'hr-admin',
        });
        pos.incumbentEmployeeId = empId;
        pos.status = 'filled';
      }
    }

    state.employees.push(record);
    saveState(state);
    return res.status(201).json({ ok: true, employee: record });
  });

  router.patch('/employees/:employeeId/status', requireModuleEntitlement('hr-hcm', 'hrms.roster'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const emp = state.employees.find((e) => e.id === req.params.employeeId);
    if (!emp) return res.status(404).json({ error: 'Employee not found.' });

    if (req.body?.employmentStatus) {
      emp.employmentStatus = req.body.employmentStatus as EmploymentStatus;
    }
    if (typeof req.body?.managerId === 'string') {
      emp.managerId = req.body.managerId || undefined;
    }
    if (typeof req.body?.acknowledgePolicyId === 'string') {
      const pol = emp.policyAcknowledgements.find((p) => p.policyId === req.body.acknowledgePolicyId);
      if (pol) {
        pol.status = 'acknowledged';
        pol.acknowledgedAt = new Date().toISOString().slice(0, 10);
      }
    }
    saveState(state);
    return res.json({ ok: true, employee: emp });
  });

  router.post('/departments', requireModuleEntitlement('hr-hcm', 'hrms.roster'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Department name is required.' });
    const dept: HrDepartment = {
      id: `dept-${crypto.randomBytes(3).toString('hex')}`,
      code: String(req.body?.code || name.slice(0, 3)).toUpperCase(),
      name,
      costCenter: String(req.body?.costCenter || `CC-${400 + state.departments.length * 10}`),
      budgetHeadcount: Math.max(1, Number(req.body?.budgetHeadcount) || 4),
      annualBudgetINR: Math.max(1000000, Number(req.body?.annualBudgetINR) || 6000000),
      minCoverageHeadcount: Math.max(1, Number(req.body?.minCoverageHeadcount) || 2),
    };
    state.departments.push(dept);
    saveState(state);
    return res.status(201).json({ ok: true, department: dept });
  });

  router.post('/positions', requireModuleEntitlement('hr-hcm', 'hrms.roster'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const title = String(req.body?.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Position title is required.' });
    const pos: HrPosition = {
      id: `pos-${crypto.randomBytes(3).toString('hex')}`,
      code: `POS-${300 + state.positions.length + 1}`,
      title,
      departmentId: String(req.body?.departmentId || state.departments[0]?.id || 'dept-eng'),
      grade: String(req.body?.grade || 'L4'),
      status: 'vacant',
      targetCompensationINR: Math.max(400000, Number(req.body?.targetCompensationINR) || 1400000),
      requiredSkills: String(req.body?.requiredSkills || 'Core Delivery')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      roleChangeHistory: [],
    };
    state.positions.push(pos);
    saveState(state);
    return res.status(201).json({ ok: true, position: pos });
  });

  // --------------------------------------------------------------------------
  // Submodule 2: hrms.attendance (Attendance, Anomalies, Shift Fairness/Rest, Overtime Rules)
  // --------------------------------------------------------------------------
  router.post('/attendance', requireModuleEntitlement('hr-hcm', 'hrms.attendance'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const body = req.body || {};
    const employeeId = String(body.employeeId || state.employees[0]?.id || '');
    const clockIn = String(body.clockIn || '09:15');
    const clockOut = body.clockOut ? String(body.clockOut) : undefined;
    const workedHours = Math.max(0, Number(body.workedHours ?? 9));
    const overtimeHours = Math.max(0, Number((workedHours - state.overtimeRule.dailyRegularHours).toFixed(1)));
    const source = (body.source as HrAttendanceEntry['source']) || 'web';

    const anomalies = detectAttendanceAnomalies({
      clockIn,
      clockOut,
      workedHours,
      overtimeHours,
      source,
      rule: state.overtimeRule,
    });

    const entry: HrAttendanceEntry = {
      id: `att-${crypto.randomBytes(4).toString('hex')}`,
      employeeId,
      date: String(body.date || daysFromNowIso(0)),
      clockIn,
      clockOut,
      workedHours,
      overtimeHours,
      source,
      anomalies,
    };
    state.attendance.unshift(entry);
    saveState(state);
    return res.status(201).json({ ok: true, entry });
  });

  router.post('/shifts', requireModuleEntitlement('hr-hcm', 'hrms.attendance'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const body = req.body || {};
    const employeeId = String(body.employeeId || state.employees[0]?.id || '');
    const emp = state.employees.find((e) => e.id === employeeId);
    const restHoursBeforeShift = Math.max(0, Number(body.restHoursBeforeShift ?? 12));
    const shiftType = (body.shiftType as HrShiftAssignment['shiftType']) || 'day';
    const restViolation = restHoursBeforeShift < 11;

    const shift: HrShiftAssignment = {
      id: `shf-${crypto.randomBytes(4).toString('hex')}`,
      employeeId,
      departmentId: emp?.departmentId || state.departments[0]?.id || 'dept-ops',
      date: String(body.date || daysFromNowIso(1)),
      startTime: String(body.startTime || '09:00'),
      endTime: String(body.endTime || '18:00'),
      shiftType,
      restHoursBeforeShift,
      fairnessPenaltyPoints: shiftType === 'night' || shiftType === 'weekend' ? 2 : 0,
      restViolation,
    };
    state.shifts.unshift(shift);
    saveState(state);
    return res.status(201).json({ ok: true, shift, restViolation });
  });

  router.put('/overtime-rules', requireModuleEntitlement('hr-hcm', 'hrms.attendance'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    state.overtimeRule = {
      dailyRegularHours: Math.max(4, Number(req.body?.dailyRegularHours) || state.overtimeRule.dailyRegularHours),
      weeklyThresholdHours: Math.max(20, Number(req.body?.weeklyThresholdHours) || state.overtimeRule.weeklyThresholdHours),
      monthlyMaxOvertimeHours: Math.max(4, Number(req.body?.monthlyMaxOvertimeHours) || state.overtimeRule.monthlyMaxOvertimeHours),
      multiplierWeekday: Math.max(1, Number(req.body?.multiplierWeekday) || state.overtimeRule.multiplierWeekday),
      multiplierWeekendHoliday: Math.max(1, Number(req.body?.multiplierWeekendHoliday) || state.overtimeRule.multiplierWeekendHoliday),
    };
    saveState(state);
    return res.json({ ok: true, overtimeRule: state.overtimeRule });
  });

  // --------------------------------------------------------------------------
  // Submodule 3: hrms.leaves (Leave Requests, Approvals, Balance Reconciliation, Holidays)
  // --------------------------------------------------------------------------
  router.post('/leaves', requireModuleEntitlement('hr-hcm', 'hrms.leaves'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const body = req.body || {};
    const employeeId = String(body.employeeId || state.employees[0]?.id || '');
    const days = Math.max(0.5, Number(body.days) || 1);
    const leave: HrLeaveRequest = {
      id: `lv-${crypto.randomBytes(4).toString('hex')}`,
      employeeId,
      leaveType: body.leaveType || 'annual',
      startDate: String(body.startDate || daysFromNowIso(7)),
      endDate: String(body.endDate || daysFromNowIso(7 + Math.ceil(days) - 1)),
      days,
      reason: String(body.reason || 'Planned personal leave').trim(),
      status: 'pending',
    };
    state.leaves.unshift(leave);
    saveState(state);
    return res.status(201).json({ ok: true, leave });
  });

  router.post('/leaves/:leaveId/decide', requireModuleEntitlement('hr-hcm', 'hrms.leaves'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const leave = state.leaves.find((l) => l.id === req.params.leaveId);
    if (!leave) return res.status(404).json({ error: 'Leave request not found.' });
    const decision = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
    leave.status = decision;
    leave.approverId = req.auth?.email || 'hr-manager';
    leave.decidedAt = new Date().toISOString();

    if (decision === 'approved' && leave.leaveType === 'annual') {
      const emp = state.employees.find((e) => e.id === leave.employeeId);
      if (emp) {
        emp.leaveBalances.annualUsed = Number((emp.leaveBalances.annualUsed + leave.days).toFixed(1));
      }
    }
    saveState(state);
    return res.json({ ok: true, leave });
  });

  router.post('/leaves/reconcile', requireModuleEntitlement('hr-hcm', 'hrms.leaves'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const before = reconcileLeaveBalances(state.employees, state.leaves);
    let corrected = 0;
    for (const row of before) {
      if (!row.reconciled) {
        const emp = state.employees.find((e) => e.id === row.employeeId);
        if (emp) {
          emp.leaveBalances.annualUsed = row.approvedAnnualDays;
          emp.leaveBalances.annualPending = row.pendingAnnualDays;
          corrected += 1;
        }
      }
    }
    saveState(state);
    return res.json({
      ok: true,
      correctedEmployees: corrected,
      reconciliation: reconcileLeaveBalances(state.employees, state.leaves),
    });
  });

  router.post('/holidays', requireModuleEntitlement('hr-hcm', 'hrms.leaves'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const name = String(req.body?.name || '').trim();
    const date = String(req.body?.date || '').trim();
    if (!name || !date) return res.status(400).json({ error: 'Holiday name and date are required.' });
    const hol: HrHoliday = {
      id: `hol-${crypto.randomBytes(3).toString('hex')}`,
      date,
      name,
      region: String(req.body?.region || 'IN-ALL'),
      optional: Boolean(req.body?.optional),
    };
    state.holidays.push(hol);
    saveState(state);
    return res.status(201).json({ ok: true, holiday: hol });
  });

  // --------------------------------------------------------------------------
  // Submodule 4: hrms.performance_skills (Performance, Calibration, Goals, Training, Skills, Succession, Comp Approvals, Workforce Planning, Payroll Export)
  // --------------------------------------------------------------------------
  router.post('/performance/reviews/:reviewId/calibrate', requireModuleEntitlement('hr-hcm', 'hrms.performance_skills'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const rev = state.performanceReviews.find((r) => r.id === req.params.reviewId);
    if (!rev) return res.status(404).json({ error: 'Performance review not found.' });
    rev.calibratedBand = req.body?.calibratedBand || rev.calibratedBand;
    rev.calibrationNotes = String(req.body?.calibrationNotes || rev.calibrationNotes || 'Calibrated in leadership review');
    rev.status = 'calibrated';
    saveState(state);
    return res.json({ ok: true, review: rev });
  });

  router.post('/trainings', requireModuleEntitlement('hr-hcm', 'hrms.performance_skills'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const courseTitle = String(req.body?.courseTitle || '').trim();
    if (!courseTitle) return res.status(400).json({ error: 'courseTitle is required.' });
    const rec: HrTrainingRecord = {
      id: `trn-${crypto.randomBytes(3).toString('hex')}`,
      employeeId: String(req.body?.employeeId || state.employees[0]?.id || ''),
      courseTitle,
      category: req.body?.category || 'technical',
      dueDate: String(req.body?.dueDate || daysFromNowIso(30)),
      hours: Math.max(1, Number(req.body?.hours) || 4),
      status: req.body?.status === 'completed' ? 'completed' : 'in_progress',
      completedAt: req.body?.status === 'completed' ? daysFromNowIso(0) : undefined,
    };
    state.trainings.unshift(rec);
    saveState(state);
    return res.status(201).json({ ok: true, training: rec });
  });

  router.post('/employees/:employeeId/skills', requireModuleEntitlement('hr-hcm', 'hrms.performance_skills'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const emp = state.employees.find((e) => e.id === req.params.employeeId);
    if (!emp) return res.status(404).json({ error: 'Employee not found.' });
    const skill = String(req.body?.skill || '').trim();
    if (!skill) return res.status(400).json({ error: 'skill name is required.' });
    const proficiency = Math.min(5, Math.max(1, Number(req.body?.proficiency) || 3)) as 1 | 2 | 3 | 4 | 5;
    const existing = emp.skills.find((s) => s.skill.toLowerCase() === skill.toLowerCase());
    if (existing) {
      existing.proficiency = proficiency;
      existing.lastAssessedAt = daysFromNowIso(0);
    } else {
      emp.skills.push({
        skill,
        proficiency,
        verifiedBy: req.auth?.email || 'hr-lead',
        lastAssessedAt: daysFromNowIso(0),
      });
    }
    saveState(state);
    return res.json({ ok: true, employee: emp });
  });

  router.post('/compensation/approvals', requireModuleEntitlement('hr-hcm', 'hrms.performance_skills'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const emp = state.employees.find((e) => e.id === req.body?.employeeId);
    if (!emp) return res.status(404).json({ error: 'Employee not found.' });
    const proposedSalaryINR = Math.max(emp.baseSalaryINR, Number(req.body?.proposedSalaryINR) || emp.baseSalaryINR);
    const deltaPercent = Number((((proposedSalaryINR - emp.baseSalaryINR) / Math.max(1, emp.baseSalaryINR)) * 100).toFixed(1));
    const actor = req.auth?.email || 'hr-director';
    const approval: HrCompensationApproval = {
      id: `comp-${crypto.randomBytes(3).toString('hex')}`,
      employeeId: emp.id,
      currentSalaryINR: emp.baseSalaryINR,
      proposedSalaryINR,
      deltaPercent,
      effectiveDate: String(req.body?.effectiveDate || daysFromNowIso(30)),
      justification: String(req.body?.justification || 'Annual merit & market alignment').trim(),
      requestedBy: actor,
      requestedAt: new Date().toISOString(),
      status: 'pending_finance',
      auditTrail: [{ at: new Date().toISOString(), actor, action: 'submitted', note: 'Compensation change queued for auditable approval' }],
    };
    state.compensationApprovals.unshift(approval);
    saveState(state);
    return res.status(201).json({ ok: true, approval });
  });

  router.post('/compensation/approvals/:approvalId/decide', requireModuleEntitlement('hr-hcm', 'hrms.performance_skills'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const approval = state.compensationApprovals.find((c) => c.id === req.params.approvalId);
    if (!approval) return res.status(404).json({ error: 'Compensation approval record not found.' });
    const decision = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
    const actor = req.auth?.email || 'finance-approver';
    approval.status = decision;
    approval.auditTrail.push({
      at: new Date().toISOString(),
      actor,
      action: decision,
      note: String(req.body?.note || (decision === 'approved' ? 'Approved within annual budget band' : 'Deferred to next review cycle')),
    });
    if (decision === 'approved') {
      const emp = state.employees.find((e) => e.id === approval.employeeId);
      if (emp) {
        emp.baseSalaryINR = approval.proposedSalaryINR;
      }
    }
    saveState(state);
    return res.json({ ok: true, approval });
  });

  router.post('/workforce-planning/scenarios', requireModuleEntitlement('hr-hcm', 'hrms.performance_skills'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const body = req.body || {};
    const scenario = simulateWorkforceScenario({
      name: String(body.name || 'Workforce Capacity Scenario').trim(),
      horizonQuarters: Math.max(1, Number(body.horizonQuarters) || 4),
      plannedHires: Math.max(0, Number(body.plannedHires) || 3),
      assumedAnnualAttritionPercent: Math.max(0, Math.min(60, Number(body.assumedAnnualAttritionPercent) || 10)),
      vacancyBackfillDays: Math.max(7, Number(body.vacancyBackfillDays) || 45),
      targetSkillFocus: String(body.targetSkillFocus || 'Core Engineering & Operations'),
      currentEmployees: state.employees,
      openVacancies: state.positions.filter((p) => p.status === 'vacant').length,
    });
    state.workforceScenarios.unshift(scenario);
    saveState(state);
    return res.status(201).json({ ok: true, scenario });
  });

  router.post('/payroll-export', requireModuleEntitlement('hr-hcm', 'hrms.performance_skills'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const period = String(req.body?.period || new Date().toISOString().slice(0, 7));
    const batch = generatePayrollExportBatch({
      period,
      generatedBy: req.auth?.email || 'hr-admin',
      employees: state.employees,
      departments: state.departments,
      attendance: state.attendance,
      leaves: state.leaves,
      rule: state.overtimeRule,
    });
    state.payrollExports.unshift(batch);
    saveState(state);
    return res.status(201).json({ ok: true, batch });
  });

  // --------------------------------------------------------------------------
  // Submodule 5: hrms.field_ops (Employee Self-Service)
  // --------------------------------------------------------------------------
  router.post('/self-service', requireModuleEntitlement('hr-hcm', 'hrms.field_ops'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const summary = String(req.body?.summary || '').trim();
    if (!summary) return res.status(400).json({ error: 'summary is required.' });
    const reqRec: HrSelfServiceRequest = {
      id: `ess-${crypto.randomBytes(3).toString('hex')}`,
      employeeId: String(req.body?.employeeId || state.employees[0]?.id || ''),
      requestType: req.body?.requestType || 'employment_letter',
      summary,
      status: 'submitted',
      createdAt: new Date().toISOString(),
    };
    state.selfServiceRequests.unshift(reqRec);
    saveState(state);
    return res.status(201).json({ ok: true, request: reqRec });
  });
}
