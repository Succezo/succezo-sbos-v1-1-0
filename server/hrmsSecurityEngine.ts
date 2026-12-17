import crypto from 'crypto';
import { persistence } from './persistence';
import {
  buildLeaveApprovalChain,
  countWorkingDaysExcludingHolidays,
  evaluateMockLocationRisk,
  evaluateOfficeLocationSecurity,
  isIpAllowedByCidrList,
  normalizeIpAddress,
} from '../src/utils/enterpriseOpsEngine';
import type {
  BiometricCredentialRecord,
  FieldVisitRecord,
  FieldVisitStatus,
  HolidayCalendarItem,
  HrmsSecurityPolicy,
  LeavePolicyConfig,
  LeaveRequestRecord,
  OrgHierarchyNode,
  SupervisorAlertRecord,
  TerminalPunchRecord,
} from '../src/types';

export function ensureDefaultHrmsSecurityPolicy(tenantId: string): HrmsSecurityPolicy {
  const existing = persistence.getInTenant<HrmsSecurityPolicy>('hrmsSecurityPolicies', tenantId, 'default-policy');
  if (existing) return existing;

  return persistence.upsertInTenant<HrmsSecurityPolicy>('hrmsSecurityPolicies', {
    id: 'default-policy',
    tenantId,
    allowedOfficeCidrs: ['127.0.0.0/8', '::1', '10.0.0.0/8', '192.168.0.0/16', '172.16.0.0/12'],
    strictIpBlockEnabled: true,
    requireWebAuthnForOffice: true,
    requireCameraForField: true,
    blockMockGpsEnabled: true,
    maxVelocityKmh: 180,
    geofenceCenterLat: 19.0652,
    geofenceCenterLng: 72.8647,
    geofenceRadiusMeters: 500,
    terminalWebhookEnabled: false,
    terminalWebhookSecret: '',
    updatedAt: new Date().toISOString(),
  });
}

export function ensureDefaultHierarchyAndLeaveSetup(tenantId: string): {
  hierarchy: OrgHierarchyNode[];
  leavePolicies: LeavePolicyConfig[];
  holidays: HolidayCalendarItem[];
} {
  let hierarchy = persistence.listByTenant<OrgHierarchyNode>('orgHierarchy', tenantId);
  if (hierarchy.length === 0) {
    const defaults: OrgHierarchyNode[] = [
      {
        id: 'org-emp-001',
        tenantId,
        employeeId: 'emp-001',
        employeeCode: 'SUC-EMP-101',
        employeeName: 'Aditya Vardhan Roy',
        designation: 'Principal Operations Architect',
        department: 'Core Operations',
        tierRole: 'Director',
        leaveApprovalLimitDays: 60,
        spendApprovalLimitINR: 2500000,
        canOverrideAttendance: true,
      },
      {
        id: 'org-emp-002',
        tenantId,
        employeeId: 'emp-002',
        employeeCode: 'SUC-EMP-102',
        employeeName: 'Kavita Sharma',
        designation: 'Director of Client Success & Growth',
        department: 'Client Relations & Sales',
        tierRole: 'Dept Head',
        reportsToEmployeeId: 'emp-001',
        leaveApprovalLimitDays: 15,
        spendApprovalLimitINR: 500000,
        canOverrideAttendance: true,
      },
      {
        id: 'org-emp-003',
        tenantId,
        employeeId: 'emp-003',
        employeeCode: 'SUC-EMP-103',
        employeeName: 'Vikram Seth',
        designation: 'Senior Finance & GST Lead',
        department: 'Finance & Compliance',
        tierRole: 'Supervisor',
        reportsToEmployeeId: 'emp-002',
        leaveApprovalLimitDays: 7,
        spendApprovalLimitINR: 150000,
        canOverrideAttendance: false,
      },
      {
        id: 'org-emp-004',
        tenantId,
        employeeId: 'emp-004',
        employeeCode: 'SUC-EMP-104',
        employeeName: 'Rameshwar Patil',
        designation: 'Field Executive & Fulfillment',
        department: 'Fulfillment Operations',
        tierRole: 'Executive',
        reportsToEmployeeId: 'emp-003',
        leaveApprovalLimitDays: 0,
        spendApprovalLimitINR: 10000,
        canOverrideAttendance: false,
      },
    ];
    hierarchy = defaults.map((d) => persistence.upsertInTenant('orgHierarchy', d));
  }

  let leavePolicies = persistence.listByTenant<LeavePolicyConfig>('leavePolicies', tenantId);
  if (leavePolicies.length === 0) {
    const defPolicies: LeavePolicyConfig[] = [
      {
        id: 'lp-cl',
        tenantId,
        code: 'CL',
        name: 'Casual Leave',
        annualQuotaDays: 12,
        accrualPerMonth: 1,
        carryForwardMaxDays: 0,
        requiresDocAfterDays: 3,
        paidLeave: true,
        approvalLevelsRequired: 1,
      },
      {
        id: 'lp-sl',
        tenantId,
        code: 'SL',
        name: 'Sick & Medical Leave',
        annualQuotaDays: 10,
        accrualPerMonth: 0.85,
        carryForwardMaxDays: 5,
        requiresDocAfterDays: 2,
        paidLeave: true,
        approvalLevelsRequired: 2,
      },
      {
        id: 'lp-el',
        tenantId,
        code: 'EL',
        name: 'Earned Privilege Leave',
        annualQuotaDays: 18,
        accrualPerMonth: 1.5,
        carryForwardMaxDays: 30,
        requiresDocAfterDays: 10,
        paidLeave: true,
        approvalLevelsRequired: 2,
      },
      {
        id: 'lp-lop',
        tenantId,
        code: 'LOP',
        name: 'Unpaid Loss of Pay',
        annualQuotaDays: 365,
        accrualPerMonth: 0,
        carryForwardMaxDays: 0,
        requiresDocAfterDays: 99,
        paidLeave: false,
        approvalLevelsRequired: 2,
      },
    ];
    leavePolicies = defPolicies.map((p) => persistence.upsertInTenant('leavePolicies', p));
  }

  let holidays = persistence.listByTenant<HolidayCalendarItem>('holidayCalendars', tenantId);
  if (holidays.length === 0) {
    const year = new Date().getFullYear();
    const defHolidays: HolidayCalendarItem[] = [
      { id: 'hol-rep', tenantId, date: `${year}-01-26`, name: 'Republic Day', region: 'All', holidayType: 'national', optional: false },
      { id: 'hol-ind', tenantId, date: `${year}-08-15`, name: 'Independence Day', region: 'All', holidayType: 'national', optional: false },
      { id: 'hol-gan', tenantId, date: `${year}-10-02`, name: 'Gandhi Jayanti', region: 'All', holidayType: 'national', optional: false },
      { id: 'hol-diw', tenantId, date: `${year}-11-08`, name: 'Diwali Festival Holiday', region: 'All', holidayType: 'national', optional: false },
      { id: 'hol-pongal', tenantId, date: `${year}-01-14`, name: 'Pongal / Makar Sankranti', region: 'Tamil Nadu', holidayType: 'regional', optional: false },
    ];
    holidays = defHolidays.map((h) => persistence.upsertInTenant('holidayCalendars', h));
  }

  return { hierarchy, leavePolicies, holidays };
}

export function createSupervisorAlert(params: {
  tenantId: string;
  severity: SupervisorAlertRecord['severity'];
  alertType: SupervisorAlertRecord['alertType'];
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  title: string;
  detail: string;
  sourceIp?: string;
  lat?: number;
  lng?: number;
  spoofSignals?: string[];
}): SupervisorAlertRecord {
  return persistence.upsertInTenant<SupervisorAlertRecord>('supervisorAlerts', {
    id: `alert-${crypto.randomBytes(4).toString('hex')}`,
    tenantId: params.tenantId,
    severity: params.severity,
    alertType: params.alertType,
    employeeId: params.employeeId,
    employeeCode: params.employeeCode,
    employeeName: params.employeeName,
    title: params.title,
    detail: params.detail,
    sourceIp: params.sourceIp,
    lat: params.lat,
    lng: params.lng,
    spoofSignals: params.spoofSignals || [],
    status: 'open',
    createdAt: new Date().toISOString(),
  });
}

export function processOfficeOrBiometricPunch(params: {
  tenantId: string;
  clientIp: string;
  overrideTestIp?: string;
  terminalId?: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  direction: 'IN' | 'OUT';
  verificationMethod: TerminalPunchRecord['verificationMethod'];
  confidenceScore?: number;
  lat?: number;
  lng?: number;
  accuracyMeters?: number;
  isMockProvider?: boolean;
}): {
  allowed: boolean;
  httpStatus: number;
  punch: TerminalPunchRecord;
  alert?: SupervisorAlertRecord;
  reason?: string;
} {
  const policy = ensureDefaultHrmsSecurityPolicy(params.tenantId);
  const effectiveIp = normalizeIpAddress(params.overrideTestIp || params.clientIp);
  const ipAllowed = !policy.strictIpBlockEnabled || isIpAllowedByCidrList(effectiveIp, policy.allowedOfficeCidrs);

  const confidence = Number(params.confidenceScore ?? 0.99);
  if (confidence < 0.75) {
    const nowIso = new Date().toISOString();
    const blockReason = `Biometric match confidence ${(confidence * 100).toFixed(1)}% below 75% threshold.`;
    const punch = persistence.upsertInTenant<TerminalPunchRecord>('terminalPunches', {
      id: `punch-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: params.tenantId,
      terminalId: params.terminalId || 'OFFICE-WEB-PORTAL',
      employeeId: params.employeeId,
      employeeCode: params.employeeCode,
      employeeName: params.employeeName,
      direction: params.direction,
      verificationMethod: params.verificationMethod,
      confidenceScore: confidence,
      sourceIp: effectiveIp,
      ipAllowed,
      mockGpsDetected: false,
      status: 'blocked_biometric',
      blockReason,
      punchedAt: nowIso,
    });
    const alert = createSupervisorAlert({
      tenantId: params.tenantId,
      severity: 'high',
      alertType: 'biometric_mismatch',
      employeeId: params.employeeId,
      employeeCode: params.employeeCode,
      employeeName: params.employeeName,
      title: `Biometric Template Mismatch (${params.employeeName})`,
      detail: blockReason,
      sourceIp: effectiveIp,
    });
    return { allowed: false, httpStatus: 403, punch, alert, reason: blockReason };
  }

  let mockDetected = Boolean(params.isMockProvider);
  let geofenceBreach = false;
  let geofenceDistanceMeters: number | undefined;
  let geofenceAlertType: SupervisorAlertRecord['alertType'] = 'mock_gps_detected';
  let spoofReasons: string[] = [];
  if (params.lat !== undefined && params.lng !== undefined) {
    const prevVisitOrPunch = persistence
      .listByTenant<TerminalPunchRecord>('terminalPunches', params.tenantId)
      .filter((p) => p.employeeId === params.employeeId && p.lat !== undefined && p.lng !== undefined)
      .sort((a, b) => String(b.punchedAt).localeCompare(String(a.punchedAt)))[0];
    const locEval = evaluateOfficeLocationSecurity({
      lat: params.lat,
      lng: params.lng,
      accuracyMeters: Number(params.accuracyMeters ?? 15),
      isMockProvider: params.isMockProvider,
      previousPunch: prevVisitOrPunch
        ? { lat: Number(prevVisitOrPunch.lat), lng: Number(prevVisitOrPunch.lng), timestampIso: prevVisitOrPunch.punchedAt }
        : undefined,
      geofenceCenterLat: policy.geofenceCenterLat,
      geofenceCenterLng: policy.geofenceCenterLng,
      geofenceRadiusMeters: policy.geofenceRadiusMeters,
      blockMockGpsEnabled: policy.blockMockGpsEnabled,
      maxVelocityKmh: policy.maxVelocityKmh,
    });
    mockDetected = locEval.mockDetected;
    geofenceBreach = !locEval.withinGeofence && !locEval.mockDetected;
    geofenceDistanceMeters = locEval.distanceMeters;
    geofenceAlertType = locEval.alertType || 'geofence_violation';
    spoofReasons = locEval.violations;
  }

  const nowIso = new Date().toISOString();
  if (!ipAllowed) {
    const blockReason = `IP ${effectiveIp} is outside Office IP/CIDR allowlist (${policy.allowedOfficeCidrs.join(', ')}).`;
    const punch = persistence.upsertInTenant<TerminalPunchRecord>('terminalPunches', {
      id: `punch-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: params.tenantId,
      terminalId: params.terminalId || 'OFFICE-WEB-PORTAL',
      employeeId: params.employeeId,
      employeeCode: params.employeeCode,
      employeeName: params.employeeName,
      direction: params.direction,
      verificationMethod: params.verificationMethod,
      confidenceScore: confidence,
      sourceIp: effectiveIp,
      ipAllowed: false,
      mockGpsDetected: false,
      status: 'blocked_ip',
      blockReason,
      punchedAt: nowIso,
    });
    const alert = createSupervisorAlert({
      tenantId: params.tenantId,
      severity: 'critical',
      alertType: 'ip_violation',
      employeeId: params.employeeId,
      employeeCode: params.employeeCode,
      employeeName: params.employeeName,
      title: `Blocked Unauthorized IP Office Punch (${params.employeeName})`,
      detail: blockReason,
      sourceIp: effectiveIp,
    });
    return { allowed: false, httpStatus: 403, punch, alert, reason: blockReason };
  }

  if (mockDetected || geofenceBreach) {
    const blockReason = spoofReasons.join('; ') || 'Geofence or Mock GPS security check failed.';
    const punch = persistence.upsertInTenant<TerminalPunchRecord>('terminalPunches', {
      id: `punch-${crypto.randomBytes(4).toString('hex')}`,
      tenantId: params.tenantId,
      terminalId: params.terminalId || 'MOBILE-FIELD-CHECKIN',
      employeeId: params.employeeId,
      employeeCode: params.employeeCode,
      employeeName: params.employeeName,
      direction: params.direction,
      verificationMethod: params.verificationMethod,
      confidenceScore: confidence,
      sourceIp: effectiveIp,
      ipAllowed: true,
      mockGpsDetected: mockDetected,
      geofenceVerified: !geofenceBreach,
      distanceMeters: geofenceDistanceMeters,
      lat: params.lat,
      lng: params.lng,
      accuracyMeters: params.accuracyMeters,
      status: mockDetected ? 'blocked_mock_gps' : 'blocked_geofence',
      blockReason,
      punchedAt: nowIso,
    });
    const alert = createSupervisorAlert({
      tenantId: params.tenantId,
      severity: mockDetected ? 'critical' : 'high',
      alertType: geofenceAlertType,
      employeeId: params.employeeId,
      employeeCode: params.employeeCode,
      employeeName: params.employeeName,
      title: mockDetected
        ? `Blocked Mock GPS Punch (${params.employeeName})`
        : `Blocked Outside-Geofence Biometric Punch (${params.employeeName})`,
      detail: blockReason,
      sourceIp: effectiveIp,
      lat: params.lat,
      lng: params.lng,
      spoofSignals: spoofReasons,
    });
    return { allowed: false, httpStatus: 403, punch, alert, reason: blockReason };
  }

  const punch = persistence.upsertInTenant<TerminalPunchRecord>('terminalPunches', {
    id: `punch-${crypto.randomBytes(4).toString('hex')}`,
    tenantId: params.tenantId,
    terminalId: params.terminalId || 'OFFICE-WEB-PORTAL',
    employeeId: params.employeeId,
    employeeCode: params.employeeCode,
    employeeName: params.employeeName,
    direction: params.direction,
    verificationMethod: params.verificationMethod,
    confidenceScore: confidence,
    sourceIp: effectiveIp,
    ipAllowed: true,
    mockGpsDetected: false,
    geofenceVerified: params.lat !== undefined && params.lng !== undefined ? true : undefined,
    distanceMeters: geofenceDistanceMeters,
    lat: params.lat,
    lng: params.lng,
    accuracyMeters: params.accuracyMeters,
    status: 'accepted',
    punchedAt: nowIso,
  });

  return { allowed: true, httpStatus: 200, punch };
}

export function processFieldVisitCheckin(params: {
  tenantId: string;
  clientIp: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  clientName: string;
  locationName: string;
  visitStatus: FieldVisitStatus;
  followUpDate?: string;
  followUpNotes: string;
  orderValueINR?: number;
  lat: number;
  lng: number;
  accuracyMeters: number;
  altitudeMeters?: number | null;
  speedMps?: number | null;
  isMockProvider?: boolean;
  androidBridgeMockFlag?: boolean;
  photoWithMetadataDataUrl?: string;
  deviceSignature?: string;
}): {
  allowed: boolean;
  httpStatus: number;
  visit: FieldVisitRecord;
  alert?: SupervisorAlertRecord;
  reason?: string;
} {
  const policy = ensureDefaultHrmsSecurityPolicy(params.tenantId);
  const ipAddress = normalizeIpAddress(params.clientIp);

  const prevVisit = persistence
    .listByTenant<FieldVisitRecord>('fieldVisits', params.tenantId)
    .filter((v) => v.employeeId === params.employeeId && !v.isMockProvider)
    .sort((a, b) => String(b.capturedAt).localeCompare(String(a.capturedAt)))[0];

  const risk = policy.blockMockGpsEnabled
    ? evaluateMockLocationRisk({
        lat: params.lat,
        lng: params.lng,
        accuracyMeters: params.accuracyMeters,
        isMockProvider: params.isMockProvider,
        androidBridgeMockFlag: params.androidBridgeMockFlag,
        speedMps: params.speedMps,
        altitudeMeters: params.altitudeMeters,
        previousPunch: prevVisit
          ? { lat: prevVisit.lat, lng: prevVisit.lng, timestampIso: prevVisit.capturedAt }
          : undefined,
        maxVelocityKmh: policy.maxVelocityKmh,
      })
    : { blocked: false, spoofSignals: [] };

  const nowIso = new Date().toISOString();
  const visit = persistence.upsertInTenant<FieldVisitRecord>('fieldVisits', {
    id: `fv-${crypto.randomBytes(4).toString('hex')}`,
    tenantId: params.tenantId,
    employeeId: params.employeeId,
    employeeCode: params.employeeCode,
    employeeName: params.employeeName,
    clientName: params.clientName,
    locationName: params.locationName,
    visitStatus: risk.blocked ? 'Blocked Mock GPS' : params.visitStatus,
    followUpDate: params.followUpDate || '',
    followUpNotes: params.followUpNotes || '',
    orderValueINR: Number(params.orderValueINR || 0),
    lat: Number(params.lat || 0),
    lng: Number(params.lng || 0),
    accuracyMeters: Number(params.accuracyMeters || 0),
    altitudeMeters: params.altitudeMeters ?? null,
    speedMps: params.speedMps ?? null,
    isMockProvider: Boolean(params.isMockProvider || params.androidBridgeMockFlag || risk.blocked),
    spoofSignals: risk.spoofSignals,
    photoWithMetadataDataUrl: params.photoWithMetadataDataUrl || '',
    ipAddress,
    deviceSignature: params.deviceSignature || 'Mobile-WebView-Verified',
    capturedAt: nowIso,
  });

  if (risk.blocked) {
    const reason = `Field visit blocked due to Android Mock Location / GPS Spoof (${risk.spoofSignals.join('; ')})`;
    const alert = createSupervisorAlert({
      tenantId: params.tenantId,
      severity: 'critical',
      alertType: risk.spoofSignals.some((s) => s.includes('velocity')) ? 'velocity_anomaly' : 'mock_gps_detected',
      employeeId: params.employeeId,
      employeeCode: params.employeeCode,
      employeeName: params.employeeName,
      title: `Mock Location Blocked · ${params.employeeName} (${params.clientName})`,
      detail: reason,
      sourceIp: ipAddress,
      lat: params.lat,
      lng: params.lng,
      spoofSignals: risk.spoofSignals,
    });
    return { allowed: false, httpStatus: 403, visit, alert, reason };
  }

  return { allowed: true, httpStatus: 200, visit };
}

export function enrollBiometricCredential(params: {
  tenantId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  credentialType: BiometricCredentialRecord['credentialType'];
  credentialId?: string;
  deviceLabel: string;
  faceSnapshotDataUrl?: string;
}): BiometricCredentialRecord {
  const faceHash = params.faceSnapshotDataUrl
    ? crypto.createHash('sha256').update(params.faceSnapshotDataUrl.slice(0, 2048)).digest('hex').slice(0, 24)
    : undefined;
  return persistence.upsertInTenant<BiometricCredentialRecord>('biometricCredentials', {
    id: `bio-${crypto.randomBytes(4).toString('hex')}`,
    tenantId: params.tenantId,
    employeeId: params.employeeId,
    employeeCode: params.employeeCode,
    employeeName: params.employeeName,
    credentialType: params.credentialType,
    credentialId: params.credentialId || `cred-${crypto.randomBytes(6).toString('hex')}`,
    deviceLabel: params.deviceLabel,
    faceSnapshotDataUrl: params.faceSnapshotDataUrl,
    faceTemplateHash: faceHash,
    enrolledAt: new Date().toISOString(),
    status: 'active',
  });
}

export function submitLeaveRequestWithHierarchy(params: {
  tenantId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  region?: string;
  leaveTypeCode: string;
  startDate: string;
  endDate: string;
  reason: string;
}): LeaveRequestRecord {
  const { hierarchy, leavePolicies, holidays } = ensureDefaultHierarchyAndLeaveSetup(params.tenantId);
  const policy = leavePolicies.find((p) => p.code === params.leaveTypeCode) || leavePolicies[0];
  const { workingDays, holidaysExcluded } = countWorkingDaysExcludingHolidays(
    params.startDate,
    params.endDate,
    holidays,
    params.region || 'All'
  );
  if (workingDays <= 0) {
    throw new Error('Selected date range contains zero working days after excluding weekends and holidays.');
  }
  const approvalChain = buildLeaveApprovalChain(
    params.employeeId,
    hierarchy,
    policy?.approvalLevelsRequired || 1
  );

  const now = new Date().toISOString();
  return persistence.upsertInTenant<LeaveRequestRecord>('leaveRequests', {
    id: `lreq-${crypto.randomBytes(4).toString('hex')}`,
    tenantId: params.tenantId,
    employeeId: params.employeeId,
    employeeCode: params.employeeCode,
    employeeName: params.employeeName,
    region: params.region || 'All',
    leaveTypeCode: policy?.code || params.leaveTypeCode,
    leaveTypeName: policy?.name || params.leaveTypeCode,
    paidLeave: policy ? policy.paidLeave : true,
    startDate: params.startDate,
    endDate: params.endDate,
    totalWorkingDays: workingDays,
    holidaysExcluded,
    reason: params.reason || 'Personal / operational leave',
    status: 'pending',
    currentLevel: 1,
    approvalChain,
    createdAt: now,
    updatedAt: now,
  });
}

export function actOnLeaveRequest(params: {
  tenantId: string;
  requestId: string;
  action: 'approve' | 'reject';
  actorName: string;
  comment?: string;
}): LeaveRequestRecord {
  const reqRecord = persistence.getInTenant<LeaveRequestRecord>('leaveRequests', params.tenantId, params.requestId);
  if (!reqRecord) throw new Error(`Leave request ${params.requestId} not found.`);
  if (reqRecord.status !== 'pending') {
    throw new Error(`Leave request is already ${reqRecord.status}.`);
  }

  const now = new Date().toISOString();
  const chain = [...(reqRecord.approvalChain || [])];
  const stepIdx = chain.findIndex((s) => s.status === 'pending');

  if (params.action === 'reject') {
    if (stepIdx >= 0) {
      chain[stepIdx] = {
        ...chain[stepIdx],
        status: 'rejected',
        comment: params.comment || `Rejected by ${params.actorName}`,
        actedAt: now,
      };
    }
    return persistence.upsertInTenant<LeaveRequestRecord>('leaveRequests', {
      ...reqRecord,
      approvalChain: chain,
      status: 'rejected',
      updatedAt: now,
    });
  }

  if (stepIdx >= 0) {
    chain[stepIdx] = {
      ...chain[stepIdx],
      status: 'approved',
      comment: params.comment || `Approved by ${params.actorName}`,
      actedAt: now,
    };
  }
  const nextPending = chain.find((s) => s.status === 'pending');
  return persistence.upsertInTenant<LeaveRequestRecord>('leaveRequests', {
    ...reqRecord,
    approvalChain: chain,
    currentLevel: nextPending ? nextPending.level : reqRecord.currentLevel,
    status: nextPending ? 'pending' : 'approved',
    updatedAt: now,
  });
}
