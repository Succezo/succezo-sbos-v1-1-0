import crypto from 'crypto';

// ============================================================================
// HR / HCM (#11) — Pure Workforce Lifecycle Intelligence Engine
// Covers all 20 Core + 13 Advanced HR/HCM Capabilities
// ============================================================================

export type EmploymentStatus =
  | 'offer_accepted'
  | 'onboarding'
  | 'probation'
  | 'active'
  | 'on_leave'
  | 'notice_period'
  | 'offboarded';

export interface HrDepartment {
  id: string;
  code: string;
  name: string;
  costCenter: string;
  headEmployeeId?: string;
  budgetHeadcount: number;
  annualBudgetINR: number;
  minCoverageHeadcount: number;
}

export interface HrPosition {
  id: string;
  code: string;
  title: string;
  departmentId: string;
  grade: string;
  reportsToPositionId?: string;
  incumbentEmployeeId?: string;
  status: 'filled' | 'vacant' | 'frozen';
  targetCompensationINR: number;
  requiredSkills: string[];
  roleChangeHistory: Array<{
    changedAt: string;
    previousEmployeeId?: string;
    newEmployeeId?: string;
    reason: string;
    actor: string;
  }>;
}

export interface HrEmployeeDocument {
  id: string;
  title: string;
  category: 'identity' | 'work_permit' | 'certification' | 'contract' | 'background_check';
  expiresAt: string; // ISO date
  verified: boolean;
}

export interface HrPolicyAcknowledgement {
  policyId: string;
  policyTitle: string;
  version: string;
  dueDate: string;
  acknowledgedAt?: string;
  status: 'acknowledged' | 'pending' | 'overdue';
}

export interface HrSkillEntry {
  skill: string;
  proficiency: 1 | 2 | 3 | 4 | 5; // 1=Basic, 5=Expert
  verifiedBy?: string;
  lastAssessedAt: string;
}

export interface HrEmployeeRecord {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  departmentId: string;
  positionId: string;
  title: string;
  managerId?: string;
  location: string;
  employmentStatus: EmploymentStatus;
  joinDate: string;
  baseSalaryINR: number;
  recruitmentRef?: {
    requisitionId: string;
    candidateId: string;
    sourceChannel: string;
    offerStatus: 'draft' | 'issued' | 'accepted' | 'joined';
    onboardingCaseId?: string;
    onboardingProgressPercent: number;
  };
  skills: HrSkillEntry[];
  documents: HrEmployeeDocument[];
  policyAcknowledgements: HrPolicyAcknowledgement[];
  leaveBalances: {
    annualEntitled: number;
    annualUsed: number;
    annualPending: number;
    sickEntitled: number;
    sickUsed: number;
    compOffAvailable: number;
  };
  successionReadiness?: 'ready_now' | 'ready_1_2_years' | 'emerging' | 'critical_retention';
  flightRiskScore?: number; // 0..100
}

export interface HrAttendanceEntry {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  clockIn: string; // HH:MM
  clockOut?: string; // HH:MM
  workedHours: number;
  overtimeHours: number;
  shiftId?: string;
  source: 'web' | 'biometric' | 'mobile_geofence' | 'manual_ess';
  anomalies: string[];
}

export interface HrShiftAssignment {
  id: string;
  employeeId: string;
  departmentId: string;
  date: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  shiftType: 'day' | 'evening' | 'night' | 'weekend';
  restHoursBeforeShift: number;
  fairnessPenaltyPoints: number;
  restViolation: boolean;
}

export interface HrLeaveRequest {
  id: string;
  employeeId: string;
  leaveType: 'annual' | 'sick' | 'comp_off' | 'parental' | 'unpaid';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  approverId?: string;
  decidedAt?: string;
  reconciliationNote?: string;
}

export interface HrHoliday {
  id: string;
  date: string;
  name: string;
  region: string;
  optional: boolean;
}

export interface HrOvertimeRule {
  dailyRegularHours: number;
  weeklyThresholdHours: number;
  monthlyMaxOvertimeHours: number;
  multiplierWeekday: number;
  multiplierWeekendHoliday: number;
}

export interface HrPerformanceCycle {
  id: string;
  name: string;
  period: string;
  templateSteps: string[];
  status: 'draft' | 'active' | 'calibration' | 'closed';
  targetDistribution: Record<'exceeds' | 'strong' | 'meets' | 'developing', number>;
}

export interface HrPerformanceReview {
  id: string;
  cycleId: string;
  employeeId: string;
  reviewerId: string;
  goals: Array<{
    id: string;
    title: string;
    alignedCompanyOkr: string;
    weightPercent: number;
    progressPercent: number;
  }>;
  selfRating: number;
  managerRating: number;
  calibratedBand: 'exceeds' | 'strong' | 'meets' | 'developing';
  calibrationNotes?: string;
  status: 'goal_setting' | 'in_review' | 'calibrated' | 'finalized';
}

export interface HrTrainingRecord {
  id: string;
  employeeId: string;
  courseTitle: string;
  category: 'compliance' | 'technical' | 'leadership' | 'safety';
  completedAt?: string;
  dueDate: string;
  hours: number;
  status: 'completed' | 'in_progress' | 'overdue';
  certificateRef?: string;
}

export interface HrCompensationApproval {
  id: string;
  employeeId: string;
  currentSalaryINR: number;
  proposedSalaryINR: number;
  deltaPercent: number;
  effectiveDate: string;
  justification: string;
  requestedBy: string;
  requestedAt: string;
  status: 'pending_finance' | 'approved' | 'rejected';
  auditTrail: Array<{
    at: string;
    actor: string;
    action: string;
    note: string;
  }>;
}

export interface HrWorkforceScenario {
  id: string;
  name: string;
  horizonQuarters: number;
  plannedHires: number;
  assumedAnnualAttritionPercent: number;
  vacancyBackfillDays: number;
  targetSkillFocus: string;
  projectedHeadcount: number;
  projectedVacancies: number;
  projectedAnnualCostINR: number;
  capacityGapHoursPerMonth: number;
  createdAt: string;
}

export interface HrPayrollExportBatch {
  id: string;
  period: string;
  generatedAt: string;
  generatedBy: string;
  employeeCount: number;
  totalGrossINR: number;
  totalOvertimePayINR: number;
  totalUnpaidLeaveDeductionsINR: number;
  checksum: string;
  rows: Array<{
    employeeCode: string;
    fullName: string;
    department: string;
    payableDays: number;
    overtimeHours: number;
    baseMonthlyINR: number;
    overtimePayINR: number;
    unpaidDeductionINR: number;
    netExportableINR: number;
  }>;
}

export interface HrSelfServiceRequest {
  id: string;
  employeeId: string;
  requestType: 'address_update' | 'tax_declaration' | 'employment_letter' | 'shift_swap' | 'attendance_regularization';
  summary: string;
  status: 'submitted' | 'approved' | 'completed';
  createdAt: string;
}

// ============================================================================
// Pure Analytical & Governance Engines
// ============================================================================

export function parseHhMmToMinutes(timeStr: string): number {
  const parts = String(timeStr || '09:00').split(':').map((n) => Number(n));
  const hh = Number.isFinite(parts[0]) ? parts[0] : 9;
  const mm = Number.isFinite(parts[1]) ? parts[1] : 0;
  return hh * 60 + mm;
}

export function detectAttendanceAnomalies(input: {
  clockIn: string;
  clockOut?: string;
  workedHours: number;
  overtimeHours: number;
  source: HrAttendanceEntry['source'];
  rule: HrOvertimeRule;
}): string[] {
  const anomalies: string[] = [];
  const inMin = parseHhMmToMinutes(input.clockIn);
  if (inMin > 10 * 60 + 15) {
    anomalies.push('late_arrival_over_45m');
  }
  if (!input.clockOut) {
    anomalies.push('missing_clock_out');
  } else {
    const outMin = parseHhMmToMinutes(input.clockOut);
    if (outMin < inMin && input.workedHours < 4) {
      anomalies.push('inverted_punch_sequence');
    }
  }
  if (input.workedHours > 13) {
    anomalies.push('excessive_shift_duration_gt_13h');
  }
  if (input.workedHours < 4 && input.clockOut) {
    anomalies.push('short_attendance_lt_4h');
  }
  if (input.overtimeHours > 4) {
    anomalies.push('daily_overtime_spike_gt_4h');
  }
  if (input.source === 'manual_ess') {
    anomalies.push('manual_regularization_audit_flag');
  }
  return anomalies;
}

export function evaluateShiftFairnessAndRest(
  shifts: HrShiftAssignment[],
  minRestHours = 11
): {
  violations: Array<{ shiftId: string; employeeId: string; date: string; restHours: number; reason: string }>;
  fairnessByEmployee: Array<{
    employeeId: string;
    totalShifts: number;
    nightOrWeekendShifts: number;
    fairnessIndex: number; // 0..100 (100 = perfectly fair)
  }>;
} {
  const violations: Array<{ shiftId: string; employeeId: string; date: string; restHours: number; reason: string }> = [];
  const byEmp = new Map<string, { total: number; unsocial: number }>();

  for (const s of shifts) {
    const cur = byEmp.get(s.employeeId) || { total: 0, unsocial: 0 };
    cur.total += 1;
    if (s.shiftType === 'night' || s.shiftType === 'weekend') {
      cur.unsocial += 1;
    }
    byEmp.set(s.employeeId, cur);

    if (s.restHoursBeforeShift < minRestHours) {
      violations.push({
        shiftId: s.id,
        employeeId: s.employeeId,
        date: s.date,
        restHours: s.restHoursBeforeShift,
        reason: `Rest window ${s.restHoursBeforeShift}h violates statutory minimum ${minRestHours}h rest constraint.`,
      });
    }
  }

  const allUnsocial = Array.from(byEmp.values()).map((v) => v.unsocial);
  const avgUnsocial = allUnsocial.length > 0 ? allUnsocial.reduce((a, b) => a + b, 0) / allUnsocial.length : 0;

  const fairnessByEmployee = Array.from(byEmp.entries()).map(([employeeId, stats]) => {
    const variance = Math.abs(stats.unsocial - avgUnsocial);
    const fairnessIndex = Math.max(40, Math.round(100 - variance * 22));
    return {
      employeeId,
      totalShifts: stats.total,
      nightOrWeekendShifts: stats.unsocial,
      fairnessIndex,
    };
  });

  return { violations, fairnessByEmployee };
}

export function evaluateOvertimeThresholds(
  employees: HrEmployeeRecord[],
  attendance: HrAttendanceEntry[],
  rule: HrOvertimeRule
): Array<{
  employeeId: string;
  employeeName: string;
  totalOvertimeHours: number;
  monthlyCapHours: number;
  utilizationPercent: number;
  status: 'nominal' | 'approaching_limit' | 'threshold_breached';
}> {
  return employees
    .filter((e) => e.employmentStatus !== 'offboarded')
    .map((emp) => {
      const ot = attendance
        .filter((a) => a.employeeId === emp.id)
        .reduce((sum, a) => sum + (Number(a.overtimeHours) || 0), 0);
      const pct = Math.round((ot / Math.max(1, rule.monthlyMaxOvertimeHours)) * 100);
      const status =
        ot > rule.monthlyMaxOvertimeHours
          ? 'threshold_breached'
          : pct >= 75
            ? 'approaching_limit'
            : 'nominal';
      return {
        employeeId: emp.id,
        employeeName: emp.fullName,
        totalOvertimeHours: Number(ot.toFixed(1)),
        monthlyCapHours: rule.monthlyMaxOvertimeHours,
        utilizationPercent: pct,
        status,
      };
    });
}

export function reconcileLeaveBalances(
  employees: HrEmployeeRecord[],
  leaves: HrLeaveRequest[]
): Array<{
  employeeId: string;
  employeeName: string;
  ledgerAnnualUsed: number;
  approvedAnnualDays: number;
  pendingAnnualDays: number;
  availableAnnualDays: number;
  discrepancyDays: number;
  reconciled: boolean;
}> {
  return employees
    .filter((e) => e.employmentStatus !== 'offboarded')
    .map((emp) => {
      const empLeaves = leaves.filter((l) => l.employeeId === emp.id && l.leaveType === 'annual');
      const approvedAnnualDays = empLeaves
        .filter((l) => l.status === 'approved')
        .reduce((s, l) => s + l.days, 0);
      const pendingAnnualDays = empLeaves
        .filter((l) => l.status === 'pending')
        .reduce((s, l) => s + l.days, 0);
      const discrepancyDays = Number((emp.leaveBalances.annualUsed - approvedAnnualDays).toFixed(1));
      const availableAnnualDays = Math.max(
        0,
        emp.leaveBalances.annualEntitled - approvedAnnualDays - pendingAnnualDays
      );
      return {
        employeeId: emp.id,
        employeeName: emp.fullName,
        ledgerAnnualUsed: emp.leaveBalances.annualUsed,
        approvedAnnualDays,
        pendingAnnualDays,
        availableAnnualDays,
        discrepancyDays,
        reconciled: discrepancyDays === 0,
      };
    });
}

export function evaluateComplianceAndExpiryAlerts(
  employees: HrEmployeeRecord[],
  departments: HrDepartment[],
  positions: HrPosition[],
  nowIso: string = new Date().toISOString()
): {
  documentExpiryAlerts: Array<{
    employeeId: string;
    employeeName: string;
    documentTitle: string;
    category: string;
    expiresAt: string;
    daysRemaining: number;
    severity: 'expired' | 'warning';
  }>;
  policyComplianceAlerts: Array<{
    employeeId: string;
    employeeName: string;
    policyTitle: string;
    version: string;
    dueDate: string;
    status: 'pending' | 'overdue';
  }>;
  workforceCoverageAlerts: Array<{
    departmentId: string;
    departmentName: string;
    activeHeadcount: number;
    minCoverageHeadcount: number;
    vacantPositions: number;
    severity: 'critical' | 'warning';
    message: string;
  }>;
} {
  const nowMs = new Date(nowIso).getTime();
  const documentExpiryAlerts: Array<{
    employeeId: string;
    employeeName: string;
    documentTitle: string;
    category: string;
    expiresAt: string;
    daysRemaining: number;
    severity: 'expired' | 'warning';
  }> = [];
  const policyComplianceAlerts: Array<{
    employeeId: string;
    employeeName: string;
    policyTitle: string;
    version: string;
    dueDate: string;
    status: 'pending' | 'overdue';
  }> = [];

  for (const emp of employees) {
    if (emp.employmentStatus === 'offboarded') continue;
    for (const doc of emp.documents) {
      const daysRemaining = Math.ceil((new Date(doc.expiresAt).getTime() - nowMs) / 86400000);
      if (daysRemaining <= 45) {
        documentExpiryAlerts.push({
          employeeId: emp.id,
          employeeName: emp.fullName,
          documentTitle: doc.title,
          category: doc.category,
          expiresAt: doc.expiresAt,
          daysRemaining,
          severity: daysRemaining <= 0 ? 'expired' : 'warning',
        });
      }
    }
    for (const pol of emp.policyAcknowledgements) {
      if (pol.status !== 'acknowledged') {
        policyComplianceAlerts.push({
          employeeId: emp.id,
          employeeName: emp.fullName,
          policyTitle: pol.policyTitle,
          version: pol.version,
          dueDate: pol.dueDate,
          status: pol.status,
        });
      }
    }
  }

  const workforceCoverageAlerts: Array<{
    departmentId: string;
    departmentName: string;
    activeHeadcount: number;
    minCoverageHeadcount: number;
    vacantPositions: number;
    severity: 'critical' | 'warning';
    message: string;
  }> = [];

  for (const dept of departments) {
    const activeHeadcount = employees.filter(
      (e) =>
        e.departmentId === dept.id &&
        (e.employmentStatus === 'active' || e.employmentStatus === 'probation')
    ).length;
    const vacantPositions = positions.filter(
      (p) => p.departmentId === dept.id && p.status === 'vacant'
    ).length;
    if (activeHeadcount < dept.minCoverageHeadcount || vacantPositions >= 2) {
      workforceCoverageAlerts.push({
        departmentId: dept.id,
        departmentName: dept.name,
        activeHeadcount,
        minCoverageHeadcount: dept.minCoverageHeadcount,
        vacantPositions,
        severity: activeHeadcount < dept.minCoverageHeadcount ? 'critical' : 'warning',
        message:
          activeHeadcount < dept.minCoverageHeadcount
            ? `${dept.name} below minimum coverage (${activeHeadcount}/${dept.minCoverageHeadcount}) with ${vacantPositions} open positions.`
            : `${dept.name} has ${vacantPositions} open vacancies approaching coverage floor.`,
      });
    }
  }

  return { documentExpiryAlerts, policyComplianceAlerts, workforceCoverageAlerts };
}

export function simulateWorkforceScenario(input: {
  name: string;
  horizonQuarters: number;
  plannedHires: number;
  assumedAnnualAttritionPercent: number;
  vacancyBackfillDays: number;
  targetSkillFocus: string;
  currentEmployees: HrEmployeeRecord[];
  openVacancies: number;
}): HrWorkforceScenario {
  const active = input.currentEmployees.filter((e) => e.employmentStatus !== 'offboarded');
  const currentHeadcount = Math.max(1, active.length);
  const avgSalary =
    active.reduce((s, e) => s + e.baseSalaryINR, 0) / currentHeadcount;
  const horizonYears = Math.max(0.25, input.horizonQuarters / 4);
  const expectedAttritionHeads = Math.round(
    currentHeadcount * (input.assumedAnnualAttritionPercent / 100) * horizonYears
  );
  const projectedHeadcount = Math.max(1, currentHeadcount + input.plannedHires - expectedAttritionHeads);
  const projectedVacancies = Math.max(
    0,
    input.openVacancies + expectedAttritionHeads - Math.floor(input.plannedHires * 0.7)
  );
  const projectedAnnualCostINR = Math.round(projectedHeadcount * avgSalary * 1.14); // includes 14% employer statutory/benefits load
  const capacityGapHoursPerMonth = Math.round(
    projectedVacancies * 160 * Math.min(1, input.vacancyBackfillDays / 60)
  );

  return {
    id: `wfp-${crypto.randomBytes(4).toString('hex')}`,
    name: input.name,
    horizonQuarters: input.horizonQuarters,
    plannedHires: input.plannedHires,
    assumedAnnualAttritionPercent: input.assumedAnnualAttritionPercent,
    vacancyBackfillDays: input.vacancyBackfillDays,
    targetSkillFocus: input.targetSkillFocus,
    projectedHeadcount,
    projectedVacancies,
    projectedAnnualCostINR,
    capacityGapHoursPerMonth,
    createdAt: new Date().toISOString(),
  };
}

export function buildOrgHierarchyTree(employees: HrEmployeeRecord[], departments: HrDepartment[]) {
  const deptName = new Map(departments.map((d) => [d.id, d.name]));
  return employees.map((e) => {
    const directReports = employees.filter((c) => c.managerId === e.id).map((c) => c.id);
    const manager = employees.find((m) => m.id === e.managerId);
    return {
      employeeId: e.id,
      employeeCode: e.employeeCode,
      fullName: e.fullName,
      title: e.title,
      department: deptName.get(e.departmentId) || e.departmentId,
      managerId: e.managerId || null,
      managerName: manager ? manager.fullName : 'Executive Board',
      directReportCount: directReports.length,
      directReportIds: directReports,
      employmentStatus: e.employmentStatus,
    };
  });
}

export function generatePayrollExportBatch(input: {
  period: string;
  generatedBy: string;
  employees: HrEmployeeRecord[];
  departments: HrDepartment[];
  attendance: HrAttendanceEntry[];
  leaves: HrLeaveRequest[];
  rule: HrOvertimeRule;
}): HrPayrollExportBatch {
  const deptName = new Map(input.departments.map((d) => [d.id, d.name]));
  const eligible = input.employees.filter(
    (e) => e.employmentStatus !== 'offboarded' && e.employmentStatus !== 'offer_accepted'
  );

  const rows = eligible.map((emp) => {
    const baseMonthlyINR = Math.round(emp.baseSalaryINR / 12);
    const hourlyRate = baseMonthlyINR / 176;
    const otHours = input.attendance
      .filter((a) => a.employeeId === emp.id)
      .reduce((s, a) => s + (a.overtimeHours || 0), 0);
    const unpaidDays = input.leaves
      .filter((l) => l.employeeId === emp.id && l.leaveType === 'unpaid' && l.status === 'approved')
      .reduce((s, l) => s + l.days, 0);
    const payableDays = Math.max(0, 30 - unpaidDays);
    const overtimePayINR = Math.round(otHours * hourlyRate * input.rule.multiplierWeekday);
    const unpaidDeductionINR = Math.round((baseMonthlyINR / 30) * unpaidDays);
    const netExportableINR = Math.max(0, baseMonthlyINR + overtimePayINR - unpaidDeductionINR);

    return {
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      department: deptName.get(emp.departmentId) || emp.departmentId,
      payableDays,
      overtimeHours: Number(otHours.toFixed(1)),
      baseMonthlyINR,
      overtimePayINR,
      unpaidDeductionINR,
      netExportableINR,
    };
  });

  const totalGrossINR = rows.reduce((s, r) => s + r.baseMonthlyINR, 0);
  const totalOvertimePayINR = rows.reduce((s, r) => s + r.overtimePayINR, 0);
  const totalUnpaidLeaveDeductionsINR = rows.reduce((s, r) => s + r.unpaidDeductionINR, 0);
  const checksum = crypto
    .createHash('sha256')
    .update(JSON.stringify({ period: input.period, rows }))
    .digest('hex')
    .slice(0, 16);

  return {
    id: `payexp-${crypto.randomBytes(4).toString('hex')}`,
    period: input.period,
    generatedAt: new Date().toISOString(),
    generatedBy: input.generatedBy,
    employeeCount: rows.length,
    totalGrossINR,
    totalOvertimePayINR,
    totalUnpaidLeaveDeductionsINR,
    checksum,
    rows,
  };
}
