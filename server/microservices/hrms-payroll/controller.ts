import crypto from "crypto";
import { Router } from "express";
import { persistence } from "../../persistence";
import { executeGovernedCapability } from "../../capabilities";
import { pickAllowedFields } from "../../security";
import {
  createSupervisorAlert,
  ensureDefaultHrmsSecurityPolicy,
  ensureDefaultHierarchyAndLeaveSetup,
  processOfficeOrBiometricPunch,
  processFieldVisitCheckin,
  enrollBiometricCredential,
  submitLeaveRequestWithHierarchy,
  actOnLeaveRequest,
} from "../../hrmsSecurityEngine";
import { normalizeIpAddress } from "../../../src/utils/enterpriseOpsEngine";
import { performance } from "perf_hooks";
import type { ModuleRuntimeContext } from "../../platform/registry/types";
import { createHrmsPayrollService } from "./service";
import {
  getCachedPayrollRoster,
  invalidatePayrollServerCache,
  recordMicroserviceRequest,
} from "../../services/microserviceTelemetry";

export function createHrmsPayrollController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createHrmsPayrollService(ctx);
  router.use((req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    const isPayrollOrRoster =
      req.path.startsWith("/hrms/payroll") || req.path.startsWith("/hrms/employees");
    if (isPayrollOrRoster) {
      const start = performance.now();
      res.on("finish", () => {
        const cacheHeader = String(res.getHeader("X-Cache") || "").toUpperCase();
        recordMicroserviceRequest({
          serviceId: "payroll",
          tenantId: req.tenantId || "default-workspace",
          path: req.originalUrl || req.path,
          method: req.method,
          statusCode: res.statusCode,
          latencyMs: performance.now() - start,
          cacheHit: cacheHeader === "HIT" ? true : cacheHeader === "MISS" ? false : undefined,
        });
      });
    }
    return next();
  });
router.post('/hrms/payroll/calculate', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'hrms.payroll.calculate',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'admin',
      actorType: 'human',
    },
    () => {
      const {
        employeeCode = 'EMP-001',
        employeeName,
        baseSalary = 0,
        hra = 0,
        specialAllowance = 0,
        daysInMonth = 30,
        daysWorked = 30,
        tdsDeduction = 0,
        epfApplicable = true,
        esiApplicable = false,
        epfRatePercent = 12,
        professionalTaxINR = 200,
      } = req.body || {};

      if (!employeeName) {
        throw new Error('Employee name is required for payroll computation.');
      }

      const safeNonNeg = (val: unknown, fallback = 0, max = 1_000_000_000): number => {
        const n = Number(val);
        if (!Number.isFinite(n) || n < 0) return fallback;
        return Math.min(max, n);
      };

      const safeDaysInMonth = Math.max(1, Math.min(31, safeNonNeg(daysInMonth, 30, 31)));
      const safeDaysWorked = Math.max(0, Math.min(safeDaysInMonth, safeNonNeg(daysWorked, safeDaysInMonth, 31)));
      const factor = Math.min(1, Math.max(0, safeDaysWorked / safeDaysInMonth));
      const base = Math.round(safeNonNeg(baseSalary) * factor);
      const calculatedHra = Math.round(safeNonNeg(hra) * factor);
      const special = Math.round(safeNonNeg(specialAllowance) * factor);
      const grossEarnings = base + calculatedHra + special;

      const epfRate = Math.max(0, Math.min(0.24, safeNonNeg(epfRatePercent, 12, 24) / 100));
      const employeeEpf = epfApplicable ? Math.round(base * epfRate) : 0;
      const employerEpf = epfApplicable ? Math.round(base * epfRate) : 0;

      let employeeEsi = 0;
      let employerEsi = 0;
      if (esiApplicable && grossEarnings <= 21000) {
        employeeEsi = Math.round(grossEarnings * 0.0075);
        employerEsi = Math.round(grossEarnings * 0.0325);
      }

      const pt = grossEarnings > 10000 ? Math.round(safeNonNeg(professionalTaxINR, 200, 10_000)) : 0;
      const safeTds = Math.round(safeNonNeg(tdsDeduction, 0));
      const totalDeductions = employeeEpf + employeeEsi + pt + safeTds;
      const netTakeHome = Math.max(0, grossEarnings - totalDeductions);

      const payrunData = {
        success: true,
        id: `payrun-${employeeCode}-${Date.now().toString(36)}`,
        tenantId,
        employeeCode,
        employeeName,
        monthYear: new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
        baseSalary: base,
        hra: calculatedHra,
        specialAllowance: special,
        grossEarnings,
        deductions: {
          employeeEpf,
          employeeEsi,
          professionalTax: pt,
          tds: safeTds,
          totalDeductions,
        },
        employerContributions: {
          employerEpf,
          employerEsi,
        },
        netTakeHomeSalary: netTakeHome,
        currency: 'INR',
        formattedNet: '₹' + netTakeHome.toLocaleString('en-IN'),
        calculatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('payruns', { ...payrunData, tenantId });
      invalidatePayrollServerCache(tenantId);
      return payrunData;
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

// 21b. HRMS Employees & Payroll Roster Persistence (LRU + TTL cached with write-through invalidation)
router.get('/hrms/employees', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const cached = getCachedPayrollRoster(tenantId);
  res.setHeader('ETag', cached.etag);
  res.setHeader('X-Cache', cached.cacheStatus);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(200).send(cached.serializedJson);
});

router.post('/hrms/employees', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const rawEmp = req.body?.employee || req.body;
  if (!rawEmp?.name || typeof rawEmp.name !== 'string' || !rawEmp.name.trim()) {
    return res.status(400).json({ error: 'Employee name is required.' });
  }
  const safeFields = pickAllowedFields(rawEmp, [
    'employeeCode',
    'name',
    'designation',
    'department',
    'email',
    'phone',
    'pan',
    'uan',
    'bankAccount',
    'dateOfJoining',
    'baseSalaryINR',
    'hraINR',
    'specialAllowanceINR',
    'epfApplicable',
    'esiApplicable',
    'stateForPT',
    'status',
    'daysWorkedCurrentMonth',
  ]);
  const rawId = typeof rawEmp.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(rawEmp.id)
    ? rawEmp.id
    : `emp-${Date.now().toString(36)}`;
  const saved = persistence.upsertInTenant('employees', {
    ...safeFields,
    id: rawId,
    tenantId,
  });
  invalidatePayrollServerCache(tenantId);
  return res.json({ success: true, employee: saved });
});

router.patch('/hrms/employees/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const existing = persistence.getInTenant('employees', tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Employee not found.' });
  const safePatch = pickAllowedFields(req.body, [
    'employeeCode',
    'name',
    'designation',
    'department',
    'email',
    'phone',
    'pan',
    'uan',
    'bankAccount',
    'dateOfJoining',
    'baseSalaryINR',
    'hraINR',
    'specialAllowanceINR',
    'epfApplicable',
    'esiApplicable',
    'stateForPT',
    'status',
    'daysWorkedCurrentMonth',
  ]);
  const updated = persistence.upsertInTenant('employees', {
    ...existing,
    ...safePatch,
    id: existing.id,
    tenantId,
  });
  invalidatePayrollServerCache(tenantId);
  return res.json({ success: true, employee: updated });
});

router.delete('/hrms/employees/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const ok = persistence.deleteInTenant('employees', tenantId, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Employee not found.' });
  invalidatePayrollServerCache(tenantId);
  return res.json({ success: true, deletedId: req.params.id });
});

// 22. Projects & Agile Task Management API (Tenant-Scoped Persistence + PATCH/DELETE)
router.get('/hrms/security/context', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const policy = ensureDefaultHrmsSecurityPolicy(tenantId);
  const detectedIp = normalizeIpAddress(req.ip || req.socket.remoteAddress || '');
  const credentials = persistence.listByTenant('biometricCredentials', tenantId);
  const punches = persistence
    .listByTenant('terminalPunches', tenantId)
    .sort((a, b) => String(b.punchedAt || '').localeCompare(String(a.punchedAt || '')));
  const fieldVisits = persistence
    .listByTenant('fieldVisits', tenantId)
    .sort((a, b) => String(b.capturedAt || '').localeCompare(String(a.capturedAt || '')));
  const supervisorAlerts = persistence
    .listByTenant('supervisorAlerts', tenantId)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  return res.json({
    success: true,
    detectedIp,
    policy: { ...policy, terminalWebhookSecret: undefined },
    credentials,
    punches,
    fieldVisits,
    supervisorAlerts,
  });
});

router.put('/hrms/security/policy', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const current = ensureDefaultHrmsSecurityPolicy(tenantId);
  const safePatch = pickAllowedFields(req.body, [
    'allowedOfficeCidrs',
    'strictIpBlockEnabled',
    'requireWebAuthnForOffice',
    'requireCameraForField',
    'blockMockGpsEnabled',
    'maxVelocityKmh',
    'geofenceCenterLat',
    'geofenceCenterLng',
    'geofenceRadiusMeters',
    'terminalWebhookEnabled',
    'terminalWebhookSecret',
  ]);
  const nextPolicy = { ...current, ...safePatch };
  if (nextPolicy.terminalWebhookEnabled && String(nextPolicy.terminalWebhookSecret || '').length < 32) return res.status(400).json({ error: 'Configure a terminal secret with at least 32 characters before enabling the webhook.' });
  const updated = persistence.upsertInTenant('hrmsSecurityPolicies', {
    ...current,
    ...safePatch,
    id: 'default-policy',
    tenantId,
    updatedAt: new Date().toISOString(),
  });
  return res.json({ success: true, policy: { ...updated, terminalWebhookSecret: undefined } });
});

router.post('/hrms/biometrics', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const { employeeId, employeeCode, employeeName, credentialType, credentialId, deviceLabel, faceSnapshotDataUrl } =
    req.body || {};
  if (!employeeId || !employeeName) {
    return res.status(400).json({ error: 'employeeId and employeeName are required.' });
  }
  const credential = enrollBiometricCredential({
    tenantId,
    employeeId: String(employeeId),
    employeeCode: String(employeeCode || employeeId),
    employeeName: String(employeeName),
    credentialType: credentialType || 'webauthn',
    credentialId,
    deviceLabel: String(deviceLabel || 'Registered Office Passkey / Face Camera'),
    faceSnapshotDataUrl,
  });
  return res.json({ success: true, credential });
});

router.post('/hrms/attendance/punch', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const clientIp = req.ip || req.socket.remoteAddress || '';
  const {
    employeeId,
    employeeCode,
    employeeName,
    direction = 'IN',
    verificationMethod = 'webauthn',
    confidenceScore,
    lat,
    lng,
    accuracyMeters,
    isMockProvider,
    terminalId,
  } = req.body || {};
  if (!employeeId || !employeeName) {
    return res.status(400).json({ error: 'employeeId and employeeName are required.' });
  }
  const result = processOfficeOrBiometricPunch({
    tenantId,
    clientIp,
    terminalId,
    employeeId: String(employeeId),
    employeeCode: String(employeeCode || employeeId),
    employeeName: String(employeeName),
    direction: direction === 'OUT' ? 'OUT' : 'IN',
    verificationMethod,
    confidenceScore,
    lat: lat !== undefined ? Number(lat) : undefined,
    lng: lng !== undefined ? Number(lng) : undefined,
    accuracyMeters: accuracyMeters !== undefined ? Number(accuracyMeters) : undefined,
    isMockProvider: Boolean(isMockProvider),
  });
  return res.status(result.httpStatus).json({
    success: result.allowed,
    blocked: !result.allowed,
    punch: result.punch,
    alert: result.alert,
    error: result.reason,
  });
});

router.post('/hrms/terminals/webhook', (req, res) => {
  const tenantId = req.tenantId || (req.headers['x-tenant-id'] as string) || 'default-workspace';
  const policy = persistence.getInTenant<any>('hrmsSecurityPolicies', tenantId, 'default-policy');
  if (!policy?.terminalWebhookEnabled) {
    return res.status(403).json({ error: 'Hardware biometric terminal webhooks are disabled for this tenant.' });
  }
  const secret = Buffer.from(req.get('X-Terminal-Secret') || '');
  const configured = Buffer.from(policy.terminalWebhookSecret || '');
  if (secret.length < 32 || secret.length !== configured.length || !crypto.timingSafeEqual(secret, configured)) {
    return res.status(401).json({ error: 'Invalid x-terminal-secret webhook credential.' });
  }
  const {
    terminalId = 'ZK-FACE-LOBBY-01',
    employeeId = 'emp-001',
    employeeCode = 'SUC-EMP-101',
    employeeName = 'Staff Member',
    direction = 'IN',
    verificationMethod = 'face_terminal',
    confidenceScore = 0.99,
    lat,
    lng,
    accuracyMeters,
    isMockProvider,
  } = req.body || {};
  const clientIp = req.ip || req.socket.remoteAddress || '';
  const result = processOfficeOrBiometricPunch({
    tenantId,
    clientIp: String(clientIp),
    terminalId: String(terminalId),
    employeeId: String(employeeId),
    employeeCode: String(employeeCode),
    employeeName: String(employeeName),
    direction: direction === 'OUT' ? 'OUT' : 'IN',
    verificationMethod,
    confidenceScore: Number(confidenceScore),
    lat: lat !== undefined ? Number(lat) : undefined,
    lng: lng !== undefined ? Number(lng) : undefined,
    accuracyMeters: accuracyMeters !== undefined ? Number(accuracyMeters) : undefined,
    isMockProvider: Boolean(isMockProvider),
  });
  return res.status(result.httpStatus).json({
    success: result.allowed,
    blocked: !result.allowed,
    punch: result.punch,
    alert: result.alert,
    error: result.reason,
  });
});

router.post('/hrms/field-visits', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const clientIp = req.ip || req.socket.remoteAddress || '';
  const body = req.body || {};
  if (!body.employeeId || !body.clientName) {
    return res.status(400).json({ error: 'employeeId and clientName are required.' });
  }
  const out = processFieldVisitCheckin({
    tenantId,
    clientIp,
    employeeId: String(body.employeeId),
    employeeCode: String(body.employeeCode || body.employeeId),
    employeeName: String(body.employeeName || 'Field Executive'),
    clientName: String(body.clientName),
    locationName: String(body.locationName || 'Client Premises'),
    visitStatus: body.visitStatus || 'Completed',
    followUpDate: body.followUpDate,
    followUpNotes: String(body.followUpNotes || ''),
    orderValueINR: Number(body.orderValueINR || 0),
    lat: Number(body.lat ?? 0),
    lng: Number(body.lng ?? 0),
    accuracyMeters: Number(body.accuracyMeters ?? 0),
    altitudeMeters: body.altitudeMeters ?? null,
    speedMps: body.speedMps ?? null,
    isMockProvider: Boolean(body.isMockProvider),
    androidBridgeMockFlag: Boolean(body.androidBridgeMockFlag),
    photoWithMetadataDataUrl: String(body.photoWithMetadataDataUrl || ''),
    deviceSignature: String(body.deviceSignature || ''),
  });
  return res.status(out.httpStatus).json({
    success: out.allowed,
    blocked: !out.allowed,
    visit: out.visit,
    alert: out.alert,
    error: out.reason,
  });
});

router.patch('/hrms/field-visits/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const existing = persistence.getInTenant('fieldVisits', tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Field visit not found.' });
  const safePatch = pickAllowedFields(req.body, [
    'visitStatus',
    'followUpDate',
    'followUpNotes',
    'supervisorReviewedBy',
    'supervisorNotes',
    'reviewedAt',
  ]);
  const updated = persistence.upsertInTenant('fieldVisits', {
    ...existing,
    ...safePatch,
    id: existing.id,
    tenantId,
    reviewedAt: safePatch.supervisorReviewedBy ? new Date().toISOString() : existing.reviewedAt,
  });
  return res.json({ success: true, visit: updated });
});

router.post('/hrms/supervisor-alerts', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const body = req.body || {};
  const allowedAlertTypes = new Set([
    'mock_gps_detected',
    'ip_violation',
    'velocity_anomaly',
    'geofence_violation',
    'overdue_followup',
    'biometric_mismatch',
  ]);
  const allowedSeverities = new Set(['critical', 'high', 'medium']);
  const alertType = allowedAlertTypes.has(String(body.alertType))
    ? (String(body.alertType) as 'mock_gps_detected' | 'ip_violation' | 'velocity_anomaly' | 'geofence_violation' | 'overdue_followup' | 'biometric_mismatch')
    : 'geofence_violation';
  const severity = allowedSeverities.has(String(body.severity))
    ? (String(body.severity) as 'critical' | 'high' | 'medium')
    : 'high';

  const sourceIp = String(
    req.ip || req.socket.remoteAddress || ''
  );
  const alert = createSupervisorAlert({
    tenantId,
    severity,
    alertType,
    employeeId: String(body.employeeId || 'emp-001'),
    employeeCode: String(body.employeeCode || 'SUC-EMP-101'),
    employeeName: String(body.employeeName || 'Staff Member'),
    title: String(body.title || 'Location Security Violation Detected'),
    detail: String(body.detail || 'Coordinates failed office geofence or mock GPS verification.'),
    lat: typeof body.lat === 'number' ? body.lat : undefined,
    lng: typeof body.lng === 'number' ? body.lng : undefined,
    spoofSignals: Array.isArray(body.spoofSignals) ? body.spoofSignals.map(String) : [],
  });
  return res.status(201).json({ success: true, alert });
});

router.patch('/hrms/supervisor-alerts/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const existing = persistence.getInTenant('supervisorAlerts', tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Supervisor alert not found.' });
  const updated = persistence.upsertInTenant('supervisorAlerts', {
    ...existing,
    status: req.body?.status || 'resolved',
    resolvedBy: req.body?.resolvedBy || req.auth?.email || 'Supervisor',
    resolutionNote: String(req.body?.resolutionNote || 'Reviewed and cleared by supervisor'),
    resolvedAt: new Date().toISOString(),
  });
  return res.json({ success: true, alert: updated });
});

// 25c. Customizable Org Hierarchy, Leave Policies, Regional Holidays & Multi-Level Leave Workflow
router.get('/hrms/hierarchy-leaves', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const setup = ensureDefaultHierarchyAndLeaveSetup(tenantId);
  const leaveRequests = persistence
    .listByTenant('leaveRequests', tenantId)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return res.json({
    success: true,
    ...setup,
    leaveRequests,
  });
});

router.post('/hrms/hierarchy', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const body = req.body || {};
  if (!body.employeeId || !body.employeeName) {
    return res.status(400).json({ error: 'employeeId and employeeName are required.' });
  }
  const node = persistence.upsertInTenant('orgHierarchy', {
    ...body,
    id: body.id || `org-${body.employeeId}`,
    tenantId,
  });
  return res.json({ success: true, node });
});

router.post('/hrms/leave-policies', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const body = req.body || {};
  if (!body.code || !body.name) {
    return res.status(400).json({ error: 'Leave policy code and name are required.' });
  }
  const policy = persistence.upsertInTenant('leavePolicies', {
    ...body,
    id: body.id || `lp-${String(body.code).toLowerCase()}`,
    tenantId,
  });
  return res.json({ success: true, policy });
});

router.post('/hrms/holidays', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const body = req.body || {};
  if (!body.date || !body.name) {
    return res.status(400).json({ error: 'Holiday date and name are required.' });
  }
  const holiday = persistence.upsertInTenant('holidayCalendars', {
    ...body,
    id: body.id || `hol-${crypto.randomBytes(4).toString('hex')}`,
    tenantId,
    region: body.region || 'All',
    holidayType: body.holidayType || 'regional',
    optional: Boolean(body.optional),
  });
  return res.json({ success: true, holiday });
});

router.delete('/hrms/holidays/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const ok = persistence.deleteInTenant('holidayCalendars', tenantId, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Holiday not found.' });
  return res.json({ success: true });
});

router.post('/hrms/leave-requests', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  try {
    const requestRecord = submitLeaveRequestWithHierarchy({
      tenantId,
      employeeId: String(req.body?.employeeId || ''),
      employeeCode: String(req.body?.employeeCode || ''),
      employeeName: String(req.body?.employeeName || ''),
      region: req.body?.region,
      leaveTypeCode: String(req.body?.leaveTypeCode || 'CL'),
      startDate: String(req.body?.startDate || ''),
      endDate: String(req.body?.endDate || ''),
      reason: String(req.body?.reason || ''),
    });
    return res.json({ success: true, leaveRequest: requestRecord });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Unable to submit leave request.' });
  }
});

router.post('/hrms/leave-requests/:id/act', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  try {
    const updated = actOnLeaveRequest({
      tenantId,
      requestId: req.params.id,
      action: req.body?.action === 'reject' ? 'reject' : 'approve',
      actorName: String(req.body?.actorName || req.auth?.email || 'Approver'),
      comment: req.body?.comment,
    });
    return res.json({ success: true, leaveRequest: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Unable to process leave approval.' });
  }
});

// 25d. Extended ERP: Sales Quotes -> Orders -> Delivery Challans, 3-Way Match Bills, Damage/RMA & Aging/Tax Summary
  return router;
}
