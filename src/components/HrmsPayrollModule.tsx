import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Users,
  FileText,
  Calculator,
  Printer,
  CheckCircle,
  ShieldCheck,
  ShieldAlert,
  MapPin,
  Radio,
  Download,
  X,
  Plus,
  Clock,
  Calendar,
  CheckCircle2,
  UserCheck,
  AlertCircle,
  Building2,
  Briefcase,
  TrendingUp,
  RefreshCw,
} from 'lucide-react';
import {
  BiometricWebhookReceipt,
  EmployeeProfile,
  HardwareBiometricWebhookPayload,
  HrmsSecurityPolicy,
  PayrollCalculationResult,
  SupervisorAlertRecord,
} from '../types';
import { generatePayslipPdf, generateTaxWithholdingReportPdf } from '../utils/payrollPdfGenerator';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson, pickBoolean, pickNumber, pickString } from '../utils/dataPortability';
import { authorizedFetch } from '../utils/apiClient';
import {
  evaluateOfficeLocationSecurity,
  OfficeLocationSecurityResult,
} from '../utils/enterpriseOpsEngine';
import { HrmsSecurityFieldModule } from './HrmsSecurityFieldModule';
import { HrmsHierarchyLeaveModule } from './HrmsHierarchyLeaveModule';
import { getSectorModuleCustomization } from '../utils/sectorModuleCustomization';
import { WorkspaceHydrationBar } from './WorkspaceHydrationSkeleton';

export interface LocationCoordinatesInput {
  lat: number;
  lng: number;
  accuracyMeters: number;
  altitudeMeters?: number | null;
  speedMps?: number | null;
  isMockProvider?: boolean;
  androidBridgeMockFlag?: boolean;
}

export interface LocationVerificationResult extends OfficeLocationSecurityResult {
  lat: number;
  lng: number;
  accuracyMeters: number;
  checkedAt: string;
  alert?: SupervisorAlertRecord;
}

export interface UseLocationVerificationOptions {
  tenantId?: string;
  employee?: Pick<EmployeeProfile, 'id' | 'employeeCode' | 'name'>;
  previousPunch?: {
    lat: number;
    lng: number;
    timestampIso: string;
  };
  onSupervisorAlertTriggered?: (alert: SupervisorAlertRecord) => void;
}

const DEFAULT_GEOFENCE_POLICY: HrmsSecurityPolicy = {
  id: 'default-policy',
  tenantId: 'default-workspace',
  allowedOfficeCidrs: ['127.0.0.0/8', '::1', '10.0.0.0/8', '192.168.0.0/16'],
  strictIpBlockEnabled: true,
  requireWebAuthnForOffice: true,
  requireCameraForField: true,
  blockMockGpsEnabled: true,
  maxVelocityKmh: 180,
  geofenceCenterLat: 19.0652,
  geofenceCenterLng: 72.8647,
  geofenceRadiusMeters: 500,
  terminalWebhookEnabled: true,
  terminalWebhookSecret: 'SUC-BIO-TERM-2026',
  updatedAt: new Date().toISOString(),
};

/**
 * Reusable HRMS location verification hook:
 * 1. Validates coordinates against the tenant's office geofence radius.
 * 2. Detects mock GPS apps, synthetic 0m accuracy, Null Island, Android WebView bridges & velocity anomalies.
 * 3. Automatically triggers and persists a supervisor alert whenever violations occur.
 */
export function useLocationVerification(options: UseLocationVerificationOptions = {}) {
  const { tenantId = 'default-workspace', employee, previousPunch, onSupervisorAlertTriggered } = options;

  const [policy, setPolicy] = useState<HrmsSecurityPolicy>({
    ...DEFAULT_GEOFENCE_POLICY,
    tenantId,
  });
  const [verificationStatus, setVerificationStatus] = useState<'idle' | 'verifying' | 'verified' | 'violation'>('idle');
  const [lastResult, setLastResult] = useState<LocationVerificationResult | null>(null);
  const [triggeredAlerts, setTriggeredAlerts] = useState<SupervisorAlertRecord[]>([]);
  const [locationError, setLocationError] = useState<string | null>(null);
  const lastVerifiedPunchRef = useRef<{ lat: number; lng: number; timestampIso: string } | undefined>(previousPunch);

  useEffect(() => {
    if (previousPunch) {
      lastVerifiedPunchRef.current = previousPunch;
    }
  }, [previousPunch]);

  const refreshSecurityPolicy = useCallback(async () => {
    try {
      const res = await authorizedFetch('/api/hrms/security/context', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.policy) {
        setPolicy(data.policy as HrmsSecurityPolicy);
      }
      if (Array.isArray(data?.supervisorAlerts)) {
        setTriggeredAlerts(data.supervisorAlerts as SupervisorAlertRecord[]);
      }
    } catch {
      // Safe offline fallback retains active DEFAULT_GEOFENCE_POLICY
    }
  }, [tenantId]);

  useEffect(() => {
    void refreshSecurityPolicy();
  }, [refreshSecurityPolicy]);

  const verifyCoordinates = useCallback(
    async (coords: LocationCoordinatesInput): Promise<LocationVerificationResult> => {
      setVerificationStatus('verifying');
      setLocationError(null);

      const bridgeMockFlag = Boolean(
        coords.androidBridgeMockFlag ||
          (typeof window !== 'undefined' &&
            (window as unknown as { AndroidBridge?: { isMockLocation?: () => boolean } }).AndroidBridge?.isMockLocation?.())
      );

      const evalResult = evaluateOfficeLocationSecurity({
        lat: coords.lat,
        lng: coords.lng,
        accuracyMeters: coords.accuracyMeters,
        altitudeMeters: coords.altitudeMeters,
        speedMps: coords.speedMps,
        isMockProvider: coords.isMockProvider,
        androidBridgeMockFlag: bridgeMockFlag,
        previousPunch: lastVerifiedPunchRef.current,
        geofenceCenterLat: policy.geofenceCenterLat,
        geofenceCenterLng: policy.geofenceCenterLng,
        geofenceRadiusMeters: policy.geofenceRadiusMeters,
        blockMockGpsEnabled: policy.blockMockGpsEnabled,
        maxVelocityKmh: policy.maxVelocityKmh,
      });

      const checkedAt = new Date().toISOString();

      if (!evalResult.verified) {
        const targetEmployee = employee || {
          id: 'emp-001',
          employeeCode: 'SUC-EMP-101',
          name: 'Staff Member',
        };
        const alertPayload = {
          employeeId: targetEmployee.id,
          employeeCode: targetEmployee.employeeCode,
          employeeName: targetEmployee.name,
          alertType: evalResult.alertType || 'geofence_violation',
          severity: evalResult.alertSeverity || 'high',
          title: `${evalResult.alertTitle || 'Location Security Violation'} (${targetEmployee.name})`,
          detail: evalResult.alertDetail || evalResult.violations.join('; '),
          lat: coords.lat,
          lng: coords.lng,
          spoofSignals: evalResult.spoofSignals,
        };

        let persistedAlert: SupervisorAlertRecord = {
          id: `alert-local-${Date.now().toString(36)}`,
          tenantId,
          severity: alertPayload.severity,
          alertType: alertPayload.alertType,
          employeeId: alertPayload.employeeId,
          employeeCode: alertPayload.employeeCode,
          employeeName: alertPayload.employeeName,
          title: alertPayload.title,
          detail: alertPayload.detail,
          lat: alertPayload.lat,
          lng: alertPayload.lng,
          spoofSignals: alertPayload.spoofSignals,
          status: 'open',
          createdAt: checkedAt,
        };

        try {
          const alertRes = await authorizedFetch('/api/hrms/supervisor-alerts', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-tenant-id': tenantId,
            },
            body: JSON.stringify(alertPayload),
          });
          if (alertRes.ok) {
            const alertData = await alertRes.json();
            if (alertData?.alert) {
              persistedAlert = alertData.alert as SupervisorAlertRecord;
            }
          }
        } catch {
          // Local alert state still surfaces supervisor warning synchronously
        }

        setTriggeredAlerts((prev) => [persistedAlert, ...prev.filter((a) => a.id !== persistedAlert.id)]);
        onSupervisorAlertTriggered?.(persistedAlert);

        const finalResult: LocationVerificationResult = {
          ...evalResult,
          lat: coords.lat,
          lng: coords.lng,
          accuracyMeters: coords.accuracyMeters,
          checkedAt,
          alert: persistedAlert,
        };
        setLastResult(finalResult);
        setVerificationStatus('violation');
        return finalResult;
      }

      lastVerifiedPunchRef.current = {
        lat: coords.lat,
        lng: coords.lng,
        timestampIso: checkedAt,
      };
      const verifiedResult: LocationVerificationResult = {
        ...evalResult,
        lat: coords.lat,
        lng: coords.lng,
        accuracyMeters: coords.accuracyMeters,
        checkedAt,
      };
      setLastResult(verifiedResult);
      setVerificationStatus('verified');
      return verifiedResult;
    },
    [employee, onSupervisorAlertTriggered, policy, tenantId]
  );

  const verifyDeviceGeolocation = useCallback(async (): Promise<LocationVerificationResult | null> => {
    setLocationError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Device geolocation API unavailable in this browser context.');
      return null;
    }
    setVerificationStatus('verifying');

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const out = await verifyCoordinates({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy ?? 15,
            altitudeMeters: pos.coords.altitude,
            speedMps: pos.coords.speed,
          });
          resolve(out);
        },
        (err) => {
          setVerificationStatus('idle');
          setLocationError(`GPS permission/signal error: ${err.message}`);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }, [verifyCoordinates]);

  const resetVerification = useCallback(() => {
    setVerificationStatus('idle');
    setLastResult(null);
    setLocationError(null);
  }, []);

  return {
    policy,
    verificationStatus,
    lastResult,
    triggeredAlerts,
    openAlertCount: triggeredAlerts.filter((a) => a.status === 'open').length,
    locationError,
    refreshSecurityPolicy,
    verifyCoordinates,
    verifyDeviceGeolocation,
    resetVerification,
  };
}

export interface MockBiometricServiceOptions {
  tenantId: string;
  locationVerifier: ReturnType<typeof useLocationVerification>;
  onVerifiedCheckIn?: (receipt: BiometricWebhookReceipt) => void;
}

/**
 * Pure verification helper integrating hardware biometric confidence, secret validation,
 * and office geofence + mock-GPS anti-spoof coordinates evaluation.
 */
export function evaluateBiometricWebhookPayload(
  payload: HardwareBiometricWebhookPayload,
  policy: HrmsSecurityPolicy
): {
  validSecret: boolean;
  validConfidence: boolean;
  confidenceScore: number;
  locationCheck: OfficeLocationSecurityResult;
  allowed: boolean;
  reason?: string;
} {
  const confidenceScore = Number(payload.confidenceScore ?? 0);
  const validConfidence = Number.isFinite(confidenceScore) && confidenceScore >= 0.75;
  const expectedSecret = policy.terminalWebhookSecret || 'SUC-BIO-TERM-2026';
  const providedSecret = String(payload.secret ?? expectedSecret);
  const validSecret = !policy.terminalWebhookEnabled ? false : providedSecret === expectedSecret;

  const effectiveLat = payload.lat !== undefined ? Number(payload.lat) : policy.geofenceCenterLat;
  const effectiveLng = payload.lng !== undefined ? Number(payload.lng) : policy.geofenceCenterLng;

  const locationCheck = evaluateOfficeLocationSecurity({
    lat: effectiveLat,
    lng: effectiveLng,
    accuracyMeters: Number(payload.accuracyMeters ?? 12),
    isMockProvider: Boolean(payload.isMockProvider),
    geofenceCenterLat: policy.geofenceCenterLat,
    geofenceCenterLng: policy.geofenceCenterLng,
    geofenceRadiusMeters: policy.geofenceRadiusMeters,
    blockMockGpsEnabled: policy.blockMockGpsEnabled,
    maxVelocityKmh: policy.maxVelocityKmh,
  });

  if (!policy.terminalWebhookEnabled) {
    return {
      validSecret: false,
      validConfidence,
      confidenceScore,
      locationCheck,
      allowed: false,
      reason: 'Hardware biometric webhooks are disabled by tenant policy.',
    };
  }
  if (!validSecret) {
    return {
      validSecret: false,
      validConfidence,
      confidenceScore,
      locationCheck,
      allowed: false,
      reason: 'Invalid hardware webhook secret (x-terminal-secret mismatch).',
    };
  }
  if (!validConfidence) {
    return {
      validSecret,
      validConfidence: false,
      confidenceScore,
      locationCheck,
      allowed: false,
      reason: `Biometric template confidence ${(confidenceScore * 100).toFixed(1)}% below 75% threshold.`,
    };
  }
  if (!locationCheck.verified) {
    return {
      validSecret,
      validConfidence,
      confidenceScore,
      locationCheck,
      allowed: false,
      reason: locationCheck.alertDetail || locationCheck.violations.join('; '),
    };
  }

  return {
    validSecret,
    validConfidence,
    confidenceScore,
    locationCheck,
    allowed: true,
  };
}

/**
 * Mock Biometric Service Interface accepting external hardware webhook payloads
 * (ZKTeco, eSSL, Hikvision, Mantra, Custom) and validating them in real time against
 * the active useLocationVerification geofencing & mock-GPS guard + backend webhook route.
 */
export function useMockBiometricService({
  tenantId,
  locationVerifier,
  onVerifiedCheckIn,
}: MockBiometricServiceOptions) {
  const [webhookReceipts, setWebhookReceipts] = useState<BiometricWebhookReceipt[]>([]);
  const [processingWebhook, setProcessingWebhook] = useState(false);

  const ingestHardwareWebhook = useCallback(
    async (payload: HardwareBiometricWebhookPayload): Promise<BiometricWebhookReceipt> => {
      setProcessingWebhook(true);
      const receivedAt = new Date().toISOString();
      const eventId = payload.eventId || `EVT-${Date.now().toString(36).toUpperCase()}`;

      try {
        const preflight = evaluateBiometricWebhookPayload(payload, locationVerifier.policy);

        // Always exercise live useLocationVerification hook when coordinates exist so geofence + supervisor alert UI updates synchronously
        let liveLocationResult = preflight.locationCheck;
        let triggeredAlertId: string | undefined;
        if (payload.lat !== undefined && payload.lng !== undefined) {
          const verifiedLoc = await locationVerifier.verifyCoordinates({
            lat: Number(payload.lat),
            lng: Number(payload.lng),
            accuracyMeters: Number(payload.accuracyMeters ?? 12),
            isMockProvider: Boolean(payload.isMockProvider),
          });
          liveLocationResult = verifiedLoc;
          triggeredAlertId = verifiedLoc.alert?.id;
        }

        const effectiveAllowed =
          preflight.validSecret && preflight.validConfidence && liveLocationResult.verified;

        // Forward event to backend hardware webhook endpoint when online
        let serverStatus = effectiveAllowed ? 200 : preflight.validSecret ? 403 : 401;
        let serverError = preflight.reason;
        try {
          const res = await authorizedFetch('/api/hrms/terminals/webhook', {
            method: 'POST',
            headers: {
              'x-tenant-id': tenantId,
              'x-terminal-secret': payload.secret || locationVerifier.policy.terminalWebhookSecret,
            },
            body: JSON.stringify({
              ...payload,
              lat: payload.lat ?? locationVerifier.policy.geofenceCenterLat,
              lng: payload.lng ?? locationVerifier.policy.geofenceCenterLng,
              accuracyMeters: payload.accuracyMeters ?? 12,
            }),
          });
          if (res.status !== 401 || !preflight.validSecret) {
            serverStatus = res.status;
          }
          const data = await res.json().catch(() => ({}));
          if (data?.alert?.id) triggeredAlertId = data.alert.id;
          if (data?.error && !effectiveAllowed) serverError = data.error;
        } catch {
          // Offline / sandbox resilient fallback uses deterministic preflight + locationGuard verdict
        }

        const receipt: BiometricWebhookReceipt = {
          id: `wh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          eventId,
          deviceBrand: payload.deviceBrand || 'ZKTeco',
          terminalId: payload.terminalId || 'ZK-FACE-LOBBY-01',
          employeeId: payload.employeeId,
          employeeCode: payload.employeeCode,
          employeeName: payload.employeeName,
          direction: payload.direction,
          verificationMethod: payload.verificationMethod,
          confidenceScore: Number(payload.confidenceScore ?? 0),
          allowed: effectiveAllowed,
          httpStatus: serverStatus,
          withinGeofence: liveLocationResult.withinGeofence,
          distanceMeters: liveLocationResult.distanceMeters,
          mockDetected: liveLocationResult.mockDetected,
          verdictLabel: effectiveAllowed
            ? 'Verified & Clocked'
            : !preflight.validSecret
              ? 'Rejected · Invalid Secret'
              : !preflight.validConfidence
                ? 'Blocked · Biometric Mismatch'
                : liveLocationResult.mockDetected
                  ? 'Blocked · Mock GPS Spoof'
                  : 'Blocked · Geofence Violation',
          reason: effectiveAllowed ? undefined : serverError || preflight.reason,
          supervisorAlertId: triggeredAlertId,
          receivedAt,
        };

        setWebhookReceipts((prev) => [receipt, ...prev].slice(0, 25));
        if (effectiveAllowed) {
          onVerifiedCheckIn?.(receipt);
        }
        return receipt;
      } finally {
        setProcessingWebhook(false);
      }
    },
    [locationVerifier, onVerifiedCheckIn, tenantId]
  );

  return {
    webhookReceipts,
    processingWebhook,
    ingestHardwareWebhook,
    clearReceipts: () => setWebhookReceipts([]),
  };
}

interface HrmsPayrollModuleProps {
  accentColor?: string;
  tenantId?: string;
  industryPackId?: string;
  onClose?: () => void;
  onOpenStaffVCards?: () => void;
  /** Microservices-in-monolith boundary: isolate HRMS Core vs Payroll Engine */
  serviceMode?: 'all' | 'hrms' | 'payroll';
  /** Granular enabled submodule IDs from SuperAdmin agency/client entitlements */
  enabledSubmodules?: string[];
}

const DEFAULT_EMPLOYEES: EmployeeProfile[] = [
  {
    id: 'emp-001',
    employeeCode: 'SUC-EMP-101',
    name: 'Aditya Vardhan Roy',
    designation: 'Principal Operations Architect',
    department: 'Core Operations',
    email: 'aditya.roy@succezo.internal',
    phone: '+91 98201 12345',
    pan: 'BKPPR9988C',
    uan: '100987654321',
    bankAccount: 'HDFC Bank - 50100456789123',
    dateOfJoining: '2023-04-01',
    baseSalaryINR: 185000,
    hraINR: 74000,
    specialAllowanceINR: 25000,
    epfApplicable: true,
    esiApplicable: false,
    stateForPT: 'Maharashtra',
    status: 'active',
    daysWorkedCurrentMonth: 30,
  },
  {
    id: 'emp-002',
    employeeCode: 'SUC-EMP-102',
    name: 'Kavita Sharma',
    designation: 'Director of Client Success & Growth',
    department: 'Client Relations & Sales',
    email: 'kavita.sharma@succezo.internal',
    phone: '+91 98111 88990',
    pan: 'ALCPS4455D',
    uan: '100876543210',
    bankAccount: 'ICICI Bank - 002105009876',
    dateOfJoining: '2023-08-15',
    baseSalaryINR: 140000,
    hraINR: 56000,
    specialAllowanceINR: 20000,
    epfApplicable: true,
    esiApplicable: false,
    stateForPT: 'Maharashtra',
    status: 'active',
    daysWorkedCurrentMonth: 30,
  },
  {
    id: 'emp-003',
    employeeCode: 'SUC-EMP-103',
    name: 'Vikram Seth',
    designation: 'Senior Finance & GST Lead',
    department: 'Finance & Compliance',
    email: 'vikram.seth@succezo.internal',
    phone: '+91 98333 44556',
    pan: 'CGVPS1122E',
    uan: '100765432109',
    bankAccount: 'Axis Bank - 91802003456789',
    dateOfJoining: '2024-01-10',
    baseSalaryINR: 110000,
    hraINR: 44000,
    specialAllowanceINR: 15000,
    epfApplicable: true,
    esiApplicable: false,
    stateForPT: 'Maharashtra',
    status: 'active',
    daysWorkedCurrentMonth: 29,
  },
  {
    id: 'emp-004',
    employeeCode: 'SUC-EMP-104',
    name: 'Rameshwar Patil',
    designation: 'Logistics & Fulfillment Coordinator',
    department: 'Fulfillment Operations',
    email: 'ramesh.patil@succezo.internal',
    phone: '+91 97666 11223',
    pan: 'DXRPP7788M',
    uan: '100654321098',
    bankAccount: 'State Bank of India - 30291827364',
    dateOfJoining: '2024-03-01',
    baseSalaryINR: 18000,
    hraINR: 2500,
    specialAllowanceINR: 500,
    epfApplicable: true,
    esiApplicable: true,
    stateForPT: 'Maharashtra',
    status: 'active',
    daysWorkedCurrentMonth: 30,
  },
];

export const HrmsPayrollModule: React.FC<HrmsPayrollModuleProps> = ({
  accentColor = '#d4af37',
  tenantId = 'default-workspace',
  industryPackId,
  onClose,
  onOpenStaffVCards,
  serviceMode = 'all',
  enabledSubmodules,
}) => {
  const sectorCustomization = getSectorModuleCustomization(industryPackId);
  const hrmsSector = sectorCustomization.hrms;
  const isSubEnabled = (subId: string) => {
    if (!enabledSubmodules) return true;
    const aliases: Record<string, string[]> = {
      'hrms.directory': ['hrms.directory', 'hrms.roster', 'hrms.performance_skills'],
    };
    const candidates = aliases[subId] || [subId];
    return candidates.some((id) => enabledSubmodules.includes(id));
  };
  const defaultTab:
    | 'roster'
    | 'calculator'
    | 'slip'
    | 'attendance'
    | 'security'
    | 'field_ops'
    | 'hierarchy_leaves' =
    serviceMode === 'payroll'
      ? 'calculator'
      : serviceMode === 'hrms'
        ? isSubEnabled('hrms.directory')
          ? 'roster'
          : isSubEnabled('hrms.attendance')
            ? 'attendance'
            : isSubEnabled('hrms.leaves')
              ? 'hierarchy_leaves'
              : 'field_ops'
        : 'calculator';
  const [employees, setEmployees] = useState<EmployeeProfile[]>(DEFAULT_EMPLOYEES);
  const [selectedEmp, setSelectedEmp] = useState<EmployeeProfile>(DEFAULT_EMPLOYEES[0]);
  const [activeTab, setActiveTab] = useState<
    'roster' | 'calculator' | 'slip' | 'attendance' | 'security' | 'field_ops' | 'hierarchy_leaves'
  >(defaultTab);
  const [calculatedSlip, setCalculatedSlip] = useState<PayrollCalculationResult | null>(null);
  const [tdsDeduction, setTdsDeduction] = useState<number>(18500);
  const [isAddEmployeeModalOpen, setIsAddEmployeeModalOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [selectedAttIds, setSelectedAttIds] = useState<string[]>([]);

  const locationGuard = useLocationVerification({
    tenantId,
    employee: selectedEmp,
    onSupervisorAlertTriggered: (alert) => {
      setActionNotice(`SUPERVISOR ALERT DISPATCHED: ${alert.title}`);
    },
  });

  const [webhookPayloadJson, setWebhookPayloadJson] = useState<string>(() =>
    JSON.stringify(
      {
        eventId: 'ZK-2026-8841',
        deviceBrand: 'ZKTeco',
        terminalId: 'ZK-FACE-BKC-01',
        secret: 'SUC-BIO-TERM-2026',
        employeeId: DEFAULT_EMPLOYEES[0].id,
        employeeCode: DEFAULT_EMPLOYEES[0].employeeCode,
        employeeName: DEFAULT_EMPLOYEES[0].name,
        direction: 'IN',
        verificationMethod: 'face_terminal',
        confidenceScore: 0.992,
        sourceIp: '127.0.0.1',
        lat: 19.0654,
        lng: 72.8649,
        accuracyMeters: 9,
        isMockProvider: false,
      },
      null,
      2
    )
  );
  const [webhookError, setWebhookError] = useState<string | null>(null);

  const mockBiometricService = useMockBiometricService({
    tenantId,
    locationVerifier: locationGuard,
    onVerifiedCheckIn: (receipt) => {
      const nowStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      setAttendanceRecords((prev) =>
        prev.map((rec) =>
          rec.empId === receipt.employeeId
            ? {
                ...rec,
                status: 'Present',
                clockIn: receipt.direction === 'IN' ? nowStr : rec.clockIn,
                clockOut: receipt.direction === 'OUT' ? nowStr : rec.clockOut,
              }
            : rec
        )
      );
      setActionNotice(
        `Biometric Webhook Verified (${receipt.deviceBrand} · ${receipt.terminalId}): ${receipt.employeeName} clocked ${receipt.direction} at ${nowStr} (${receipt.distanceMeters ?? 0}m from fence).`
      );
    },
  });

  const loadWebhookPreset = (mode: 'verified_office' | 'geofence_breach' | 'mock_gps' | 'low_confidence') => {
    setWebhookError(null);
    const centerLat = locationGuard.policy.geofenceCenterLat;
    const centerLng = locationGuard.policy.geofenceCenterLng;
    const secret = locationGuard.policy.terminalWebhookSecret || 'SUC-BIO-TERM-2026';
    const base: HardwareBiometricWebhookPayload = {
      eventId: `EVT-${Date.now().toString(36).toUpperCase().slice(-6)}`,
      deviceBrand: mode === 'geofence_breach' ? 'eSSL' : mode === 'mock_gps' ? 'Mantra' : mode === 'low_confidence' ? 'Hikvision' : 'ZKTeco',
      terminalId: mode === 'geofence_breach' ? 'ESSL-FIELD-GATE-04' : 'ZK-FACE-BKC-01',
      secret,
      employeeId: selectedEmp.id,
      employeeCode: selectedEmp.employeeCode,
      employeeName: selectedEmp.name,
      direction: 'IN',
      verificationMethod: mode === 'mock_gps' ? 'fingerprint_terminal' : 'face_terminal',
      confidenceScore: mode === 'low_confidence' ? 0.58 : 0.991,
      sourceIp: '127.0.0.1',
      lat: mode === 'geofence_breach' ? Number((centerLat + 0.045).toFixed(5)) : Number((centerLat + 0.0002).toFixed(5)),
      lng: mode === 'geofence_breach' ? Number((centerLng + 0.045).toFixed(5)) : Number((centerLng + 0.0002).toFixed(5)),
      accuracyMeters: mode === 'mock_gps' ? 0 : 10,
      isMockProvider: mode === 'mock_gps',
    };
    setWebhookPayloadJson(JSON.stringify(base, null, 2));
  };

  const handleDispatchBiometricWebhook = async () => {
    setWebhookError(null);
    try {
      const parsed = JSON.parse(webhookPayloadJson) as HardwareBiometricWebhookPayload;
      const receipt = await mockBiometricService.ingestHardwareWebhook(parsed);
      if (!receipt.allowed) {
        setActionNotice(`${receipt.verdictLabel}: ${receipt.reason || 'Blocked by security policy'}`);
      }
    } catch (err: any) {
      setWebhookError(`Invalid webhook JSON payload: ${err?.message || 'Syntax error'}`);
    }
  };

  const [isHydratingRoster, setIsHydratingRoster] = useState(true);
  const [isVerifyingPayroll, setIsVerifyingPayroll] = useState(false);
  const isPayrollRevalidating = isHydratingRoster || isVerifyingPayroll;
  const payrollCardShimmerClass = isPayrollRevalidating ? 'workspace-shimmer-surface' : '';

  const revalidatePayrollRoster = useCallback(async () => {
    setIsHydratingRoster(true);
    try {
      const res = await authorizedFetch('/api/hrms/employees', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data?.employees) || data.employees.length === 0) return;
      const persisted = data.employees as EmployeeProfile[];
      const merged = [
        ...persisted,
        ...DEFAULT_EMPLOYEES.filter((def) => !persisted.some((p) => p.id === def.id)),
      ];
      setEmployees(merged);
      setSelectedEmp((prev) => merged.find((e) => e.id === prev.id) || merged[0]);
    } catch {
      // Offline / sandbox fallback retains active roster
    } finally {
      setIsHydratingRoster(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void revalidatePayrollRoster();
  }, [revalidatePayrollRoster]);

  // Biometric & Daily Attendance State
  const [attendanceRecords, setAttendanceRecords] = useState<Array<{
    empId: string;
    empName: string;
    empCode: string;
    status: 'Present' | 'Leave' | 'Half-Day' | 'Remote';
    clockIn: string;
    clockOut: string;
    clBalance: number;
    slBalance: number;
    overtimeHours: number;
  }>>([
    { empId: 'emp-001', empName: 'Aditya Vardhan Roy', empCode: 'SUC-EMP-101', status: 'Present', clockIn: '09:15 AM', clockOut: '06:45 PM', clBalance: 10, slBalance: 7, overtimeHours: 2.5 },
    { empId: 'emp-002', empName: 'Kavita Sharma', empCode: 'SUC-EMP-102', status: 'Present', clockIn: '09:28 AM', clockOut: '07:10 PM', clBalance: 8, slBalance: 6, overtimeHours: 4.0 },
    { empId: 'emp-003', empName: 'Vikram Seth', empCode: 'SUC-EMP-103', status: 'Remote', clockIn: '09:00 AM', clockOut: '06:00 PM', clBalance: 12, slBalance: 8, overtimeHours: 0 },
    { empId: 'emp-004', empName: 'Rameshwar Patil', empCode: 'SUC-EMP-104', status: 'Present', clockIn: '08:30 AM', clockOut: '05:30 PM', clBalance: 6, slBalance: 5, overtimeHours: 8.0 },
  ]);

  // Add Employee Form State
  const [newEmp, setNewEmp] = useState({
    name: '',
    designation: '',
    department: 'Haute Horology',
    email: '',
    phone: '',
    pan: '',
    uan: '',
    bankAccount: '',
    baseSalaryINR: 95000,
    hraINR: 38000,
    specialAllowanceINR: 15000,
    epfApplicable: true,
    esiApplicable: false,
    stateForPT: 'Maharashtra',
  });

  // Form states for active employee
  const [daysWorked, setDaysWorked] = useState<number>(30);
  const totalDays = 30;

  const calculatePayroll = (emp: EmployeeProfile, worked: number, tds: number): PayrollCalculationResult => {
    const factor = Math.min(1, Math.max(0, worked / totalDays));
    const base = Math.round(emp.baseSalaryINR * factor);
    const hra = Math.round(emp.hraINR * factor);
    const special = Math.round(emp.specialAllowanceINR * factor);
    const gross = base + hra + special;

    // 1. Employee EPF (12% of basic)
    const employeeEpf = emp.epfApplicable ? Math.round(base * 0.12) : 0;
    const employerEpf = emp.epfApplicable ? Math.round(base * 0.12) : 0;

    // 2. ESI (0.75% Employee, 3.25% Employer if gross <= 21,000)
    let employeeEsi = 0;
    let employerEsi = 0;
    if (emp.esiApplicable && gross <= 21000) {
      employeeEsi = Math.round(gross * 0.0075);
      employerEsi = Math.round(gross * 0.0325);
    }

    // 3. Professional Tax (Maharashtra standard ₹200)
    const professionalTax = gross > 10000 ? 200 : 0;

    // Total deductions
    const totalDeductions = employeeEpf + employeeEsi + professionalTax + tds;
    const net = Math.max(0, gross - totalDeductions);

    return {
      employeeCode: emp.employeeCode,
      employeeName: emp.name,
      monthYear: new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      baseSalary: base,
      hra,
      specialAllowance: special,
      grossEarnings: gross,
      deductions: {
        employeeEpf,
        employeeEsi,
        professionalTax,
        tds,
        totalDeductions,
      },
      employerContributions: {
        employerEpf,
        employerEsi,
      },
      netTakeHomeSalary: net,
      currency: 'INR',
      formattedNet: '₹' + net.toLocaleString('en-IN'),
      calculatedAt: new Date().toISOString(),
    };
  };

  const handleRunCalculation = async () => {
    const localSlip = calculatePayroll(selectedEmp, daysWorked, tdsDeduction);
    setCalculatedSlip(localSlip);
    setActiveTab('slip');
    setIsVerifyingPayroll(true);
    try {
      const res = await authorizedFetch('/api/hrms/payroll/calculate', {
        method: 'POST',
        body: JSON.stringify({
          employeeCode: selectedEmp.employeeCode,
          employeeName: selectedEmp.name,
          baseSalary: selectedEmp.baseSalaryINR,
          hra: selectedEmp.hraINR,
          specialAllowance: selectedEmp.specialAllowanceINR,
          daysInMonth: totalDays,
          daysWorked,
          tdsDeduction,
          epfApplicable: selectedEmp.epfApplicable,
          esiApplicable: selectedEmp.esiApplicable,
        }),
      });
      if (res.ok) {
        const serverSlip = await res.json();
        if (serverSlip?.grossEarnings !== undefined) {
          setCalculatedSlip({ ...localSlip, ...serverSlip });
          setActionNotice(`Statutory payslip verified & persisted by backend payroll engine for ${selectedEmp.name}.`);
        }
      }
    } catch {
      // Offline / sandbox fallback uses deterministic local calculation already shown
    } finally {
      setIsVerifyingPayroll(false);
    }
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmp.name.trim()) return;
    const nextCode = `SUC-EMP-${100 + employees.length + 1}`;
    const created: EmployeeProfile = {
      id: `emp-${Date.now()}`,
      employeeCode: nextCode,
      name: newEmp.name,
      designation: newEmp.designation || 'Operations Specialist',
      department: newEmp.department,
      email: newEmp.email || `${newEmp.name.toLowerCase().replace(/\s+/g, '.')}@succezo.internal`,
      phone: newEmp.phone || '+91 98000 00000',
      pan: newEmp.pan.toUpperCase() || 'ABCDE1234F',
      uan: newEmp.uan || '100999888777',
      bankAccount: newEmp.bankAccount || 'HDFC Bank - 50100999888777',
      dateOfJoining: new Date().toISOString().split('T')[0],
      baseSalaryINR: Number(newEmp.baseSalaryINR) || 75000,
      hraINR: Number(newEmp.hraINR) || 30000,
      specialAllowanceINR: Number(newEmp.specialAllowanceINR) || 10000,
      epfApplicable: newEmp.epfApplicable,
      esiApplicable: newEmp.esiApplicable,
      stateForPT: newEmp.stateForPT,
      status: 'active',
      daysWorkedCurrentMonth: 30,
    };

    setEmployees((prev) => [...prev, created]);
    authorizedFetch('/api/hrms/employees', {
      method: 'POST',
      body: JSON.stringify({ employee: created }),
    }).catch(() => {});
    setAttendanceRecords((prev) => [
      ...prev,
      {
        empId: created.id,
        empName: created.name,
        empCode: created.employeeCode,
        status: 'Present',
        clockIn: '09:30 AM',
        clockOut: '—',
        clBalance: 12,
        slBalance: 8,
        overtimeHours: 0,
      },
    ]);
    setIsAddEmployeeModalOpen(false);
    setActionNotice(`Employee ${created.name} (${created.employeeCode}) onboarded and saved to payroll ledger!`);
  };

  const handleExportNeftBatch = () => {
    const lines = [
      'Beneficiary Name,Beneficiary Bank & Account,Gross Salary (INR),EPF Deduction (INR),PT (INR),TDS (INR),Net Take-Home (INR),Payment Mode',
      ...employees.map((emp) => {
        const days = emp.daysWorkedCurrentMonth ?? 30;
        const factor = Math.min(1, Math.max(0, days / 30));
        const gross = Math.round((emp.baseSalaryINR + emp.hraINR + emp.specialAllowanceINR) * factor);
        const epf = emp.epfApplicable ? Math.round(emp.baseSalaryINR * factor * 0.12) : 0;
        const pt = gross > 10000 ? 200 : 0;
        const tds = emp.baseSalaryINR > 100000 ? 18500 : 0;
        const net = Math.max(0, gross - epf - pt - tds);
        return `"${emp.name}","${emp.bankAccount}",${gross},${epf},${pt},${tds},${net},NEFT`;
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sest-neft-salary-batch-nov-2026.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setActionNotice('NEFT salary payment batch generated for corporate banking upload.');
  };

  const empExportCols = [
    { key: 'id', header: 'ID' },
    { key: 'employeeCode', header: 'Employee Code' },
    { key: 'name', header: 'Full Name' },
    { key: 'designation', header: 'Designation' },
    { key: 'department', header: 'Department' },
    { key: 'email', header: 'Email' },
    { key: 'phone', header: 'Phone' },
    { key: 'pan', header: 'PAN' },
    { key: 'uan', header: 'UAN' },
    { key: 'bankAccount', header: 'Bank Account' },
    { key: 'dateOfJoining', header: 'Date of Joining' },
    { key: 'baseSalaryINR', header: 'Base Salary (INR)' },
    { key: 'hraINR', header: 'HRA (INR)' },
    { key: 'specialAllowanceINR', header: 'Special Allowance (INR)' },
    { key: 'epfApplicable', header: 'EPF Applicable' },
    { key: 'esiApplicable', header: 'ESI Applicable' },
    { key: 'stateForPT', header: 'PT State' },
    { key: 'status', header: 'Status' },
    { key: 'daysWorkedCurrentMonth', header: 'Days Worked' },
  ];

  const handleImportEmployees = (rows: Record<string, unknown>[], format: 'csv' | 'json') => {
    const imported: EmployeeProfile[] = rows
      .map((r, idx): EmployeeProfile | null => {
        const name = pickString(r, ['name', 'Full Name', 'employeeName'], '');
        if (!name) return null;
        const code = pickString(
          r,
          ['employeeCode', 'Employee Code', 'code'],
          `SUC-EMP-${200 + employees.length + idx}`
        );
        return {
          id: pickString(r, ['id', 'ID'], `emp-imp-${Date.now().toString(36)}-${idx}`),
          employeeCode: code,
          name,
          designation: pickString(r, ['designation', 'Designation'], 'Operations Specialist'),
          department: pickString(r, ['department', 'Department'], 'Core Operations'),
          email: pickString(r, ['email', 'Email'], `${name.toLowerCase().replace(/\s+/g, '.')}@succezo.internal`),
          phone: pickString(r, ['phone', 'Phone'], '+91 98000 00000'),
          pan: pickString(r, ['pan', 'PAN'], 'ABCDE1234F').toUpperCase(),
          uan: pickString(r, ['uan', 'UAN'], '100999888777'),
          bankAccount: pickString(r, ['bankAccount', 'Bank Account'], 'HDFC Bank - Pending'),
          dateOfJoining: pickString(r, ['dateOfJoining', 'Date of Joining'], new Date().toISOString().split('T')[0]),
          baseSalaryINR: pickNumber(r, ['baseSalaryINR', 'Base Salary (INR)', 'baseSalary'], 85000),
          hraINR: pickNumber(r, ['hraINR', 'HRA (INR)', 'hra'], 34000),
          specialAllowanceINR: pickNumber(r, ['specialAllowanceINR', 'Special Allowance (INR)'], 12000),
          epfApplicable: pickBoolean(r, ['epfApplicable', 'EPF Applicable'], true),
          esiApplicable: pickBoolean(r, ['esiApplicable', 'ESI Applicable'], false),
          stateForPT: pickString(r, ['stateForPT', 'PT State'], 'Maharashtra'),
          status: (pickString(r, ['status', 'Status'], 'active') === 'on_leave'
            ? 'on_leave'
            : pickString(r, ['status', 'Status'], 'active') === 'inactive'
            ? 'inactive'
            : 'active') as EmployeeProfile['status'],
          daysWorkedCurrentMonth: pickNumber(r, ['daysWorkedCurrentMonth', 'Days Worked'], 30),
        };
      })
      .filter((x): x is EmployeeProfile => Boolean(x));

    if (imported.length === 0) {
      setActionNotice(`No valid employee records found in imported ${format.toUpperCase()} file.`);
      return;
    }
    const existingIds = new Set(employees.map((e) => e.id));
    const merged = [
      ...employees.map((prev) => imported.find((imp) => imp.id === prev.id) || prev),
      ...imported.filter((imp) => !existingIds.has(imp.id)),
    ];
    setEmployees(merged);
    setAttendanceRecords((prev) => {
      const existingAtt = new Set(prev.map((a) => a.empId));
      const additions = imported
        .filter((e) => !existingAtt.has(e.id))
        .map((e) => ({
          empId: e.id,
          empName: e.name,
          empCode: e.employeeCode,
          status: 'Present' as const,
          clockIn: '09:30 AM',
          clockOut: '06:30 PM',
          clBalance: 12,
          slBalance: 8,
          overtimeHours: 0,
        }));
      return [...prev, ...additions];
    });
    setActionNotice(`Imported ${imported.length} employee profile(s) from ${format.toUpperCase()}.`);
  };

  const toggleSelectEmp = (id: string) => {
    setSelectedEmpIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkEmpStatus = (status: EmployeeProfile['status']) => {
    const idSet = new Set(selectedEmpIds);
    setEmployees((prev) => prev.map((e) => (idSet.has(e.id) ? { ...e, status } : e)));
    setActionNotice(`Updated ${selectedEmpIds.length} employee(s) status to ${status.toUpperCase()}.`);
    setSelectedEmpIds([]);
  };

  const handleBulkEmpToggleEpf = (epfApplicable: boolean) => {
    const idSet = new Set(selectedEmpIds);
    setEmployees((prev) => prev.map((e) => (idSet.has(e.id) ? { ...e, epfApplicable } : e)));
    setActionNotice(`Set EPF 12% = ${epfApplicable ? 'Applicable' : 'Exempt'} for ${selectedEmpIds.length} employee(s).`);
    setSelectedEmpIds([]);
  };

  const handleBulkRemoveEmp = () => {
    const idSet = new Set(selectedEmpIds);
    const remaining = employees.filter((e) => !idSet.has(e.id));
    setEmployees(remaining);
    setAttendanceRecords((prev) => prev.filter((a) => !idSet.has(a.empId)));
    if (remaining.length > 0 && idSet.has(selectedEmp.id)) {
      setSelectedEmp(remaining[0]);
    }
    setActionNotice(`Removed ${selectedEmpIds.length} employee(s) from roster.`);
    setSelectedEmpIds([]);
  };

  const attExportCols = [
    { key: 'empId', header: 'Emp ID' },
    { key: 'empCode', header: 'Emp Code' },
    { key: 'empName', header: 'Staff Name' },
    { key: 'status', header: 'Status' },
    { key: 'clockIn', header: 'Clock In' },
    { key: 'clockOut', header: 'Clock Out' },
    { key: 'clBalance', header: 'CL Balance' },
    { key: 'slBalance', header: 'SL Balance' },
    { key: 'overtimeHours', header: 'Overtime Hours' },
  ];

  const handleImportAttendance = (rows: Record<string, unknown>[], format: 'csv' | 'json') => {
    const validAtt: Array<'Present' | 'Leave' | 'Half-Day' | 'Remote'> = ['Present', 'Leave', 'Half-Day', 'Remote'];
    const imported = rows
      .map((r, idx) => {
        const empName = pickString(r, ['empName', 'Staff Name', 'name'], '');
        if (!empName) return null;
        const rawStatus = pickString(r, ['status', 'Status'], 'Present') as 'Present' | 'Leave' | 'Half-Day' | 'Remote';
        return {
          empId: pickString(r, ['empId', 'Emp ID', 'id'], `emp-att-${Date.now()}-${idx}`),
          empCode: pickString(r, ['empCode', 'Emp Code'], `SUZ-EMP-${300 + idx}`),
          empName,
          status: validAtt.includes(rawStatus) ? rawStatus : 'Present',
          clockIn: pickString(r, ['clockIn', 'Clock In'], '09:15 AM'),
          clockOut: pickString(r, ['clockOut', 'Clock Out'], '06:30 PM'),
          clBalance: pickNumber(r, ['clBalance', 'CL Balance'], 10),
          slBalance: pickNumber(r, ['slBalance', 'SL Balance'], 6),
          overtimeHours: pickNumber(r, ['overtimeHours', 'Overtime Hours'], 0),
        };
      })
      .filter((x): x is typeof attendanceRecords[number] => Boolean(x));

    if (imported.length === 0) {
      setActionNotice(`No valid attendance rows found in ${format.toUpperCase()} file.`);
      return;
    }
    const existingIds = new Set(attendanceRecords.map((a) => a.empId));
    setAttendanceRecords((prev) => [
      ...prev.map((a) => imported.find((imp) => imp.empId === a.empId) || a),
      ...imported.filter((imp) => !existingIds.has(imp.empId)),
    ]);
    setActionNotice(`Imported ${imported.length} biometric attendance record(s) from ${format.toUpperCase()}.`);
  };

  const toggleSelectAtt = (empId: string) => {
    setSelectedAttIds((prev) => (prev.includes(empId) ? prev.filter((x) => x !== empId) : [...prev, empId]));
  };

  const handleBulkAttStatus = (status: 'Present' | 'Leave' | 'Half-Day' | 'Remote') => {
    const idSet = new Set(selectedAttIds);
    setAttendanceRecords((prev) => prev.map((r) => (idSet.has(r.empId) ? { ...r, status } : r)));
    setActionNotice(`Updated attendance status to ${status} for ${selectedAttIds.length} staff member(s).`);
    setSelectedAttIds([]);
  };

  const handleBulkAddOvertime = () => {
    const idSet = new Set(selectedAttIds);
    setAttendanceRecords((prev) =>
      prev.map((r) => (idSet.has(r.empId) ? { ...r, overtimeHours: Number((r.overtimeHours + 1).toFixed(1)) } : r))
    );
    setActionNotice(`Added +1.0h overtime for ${selectedAttIds.length} staff member(s).`);
    setSelectedAttIds([]);
  };

  return (
    <div className="bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 rounded-xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-6 shadow-sm">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="px-2 py-0.5 rounded text-[10px] font-mono tracking-widest uppercase font-semibold"
              style={{ backgroundColor: `${accentColor}20`, color: accentColor }}
            >
              {hrmsSector.payrollPresetTag}
            </span>
            <h2 className="text-xl font-bold font-serif-luxury tracking-wide text-neutral-950 dark:text-neutral-100">
              {serviceMode === 'payroll'
                ? `Payroll & Statutory Tax · ${hrmsSector.modeLabel}`
                : serviceMode === 'hrms'
                  ? `HRMS Core & Workforce · ${hrmsSector.modeLabel}`
                  : `HRMS & Payroll · ${hrmsSector.modeLabel}`}
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            {hrmsSector.attendanceHint} Focus metric: {hrmsSector.compensationFocusLabel}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-0.5 text-xs font-mono">
            {serviceMode !== 'hrms' &&
              (isSubEnabled('payroll.runs') || isSubEnabled('payroll.statutory')) && (
                <button
                  onClick={() => setActiveTab('calculator')}
                  className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'calculator' ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  Payroll Calculator
                </button>
              )}
            {serviceMode !== 'payroll' && isSubEnabled('hrms.directory') && (
              <button
                onClick={() => setActiveTab('roster')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'roster' ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Roster ({employees.length})
              </button>
            )}
            {serviceMode !== 'payroll' && isSubEnabled('hrms.attendance') && (
              <>
                <button
                  onClick={() => setActiveTab('attendance')}
                  className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'attendance' ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  Attendance Log
                </button>
                <button
                  onClick={() => setActiveTab('security')}
                  className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'security' ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  IP Block &amp; Biometrics
                </button>
              </>
            )}
            {serviceMode !== 'payroll' && isSubEnabled('hrms.field_ops') && (
              <button
                onClick={() => setActiveTab('field_ops')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'field_ops' ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Field, GPS Guard &amp; Supervisor
              </button>
            )}
            {serviceMode !== 'payroll' && isSubEnabled('hrms.leaves') && (
              <button
                onClick={() => setActiveTab('hierarchy_leaves')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'hierarchy_leaves' ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Hierarchy &amp; Leaves
              </button>
            )}
            {serviceMode !== 'hrms' && isSubEnabled('payroll.payslips') && calculatedSlip && (
              <button
                onClick={() => setActiveTab('slip')}
                className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'slip' ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Generated Slip
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void revalidatePayrollRoster()}
            disabled={isPayrollRevalidating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono font-semibold text-neutral-800 dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-neutral-600 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            title="Revalidate Payroll Roster & Statutory Balances"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isPayrollRevalidating ? 'animate-spin' : ''}`} />
            <span>{isPayrollRevalidating ? 'Syncing' : 'Sync'}</span>
          </button>

          {onOpenStaffVCards && (
            <button
              type="button"
              data-testid="hrms-open-staff-vcards-btn"
              onClick={onOpenStaffVCards}
              className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono font-semibold text-neutral-900 dark:text-neutral-100 hover:border-neutral-400 dark:hover:border-neutral-600 cursor-pointer whitespace-nowrap shrink-0"
            >
              Staff vCards
            </button>
          )}

          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Non-blocking subtle hydration progress bar during payroll roster sync or statutory verification */}
      <WorkspaceHydrationBar
        active={isHydratingRoster || isVerifyingPayroll}
        accentColor={accentColor}
        label={
          isVerifyingPayroll
            ? 'Verifying statutory payroll calculations'
            : 'Synchronizing employee payroll roster'
        }
      />

      {/* Global Supervisor Violation Alert Banner (triggered by useLocationVerification) */}
      {locationGuard.verificationStatus === 'violation' && locationGuard.lastResult && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-xs font-bold text-rose-900 dark:text-rose-200">
                Location Guard Blocked Check-In · Supervisor Alert Logged ({selectedEmp.name})
              </div>
              <p className="text-[11px] font-mono text-rose-800 dark:text-rose-300">
                {locationGuard.lastResult.violations.join(' · ')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('field_ops')}
              className="px-3 py-1.5 rounded-md bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspect Supervisor Console
            </button>
            <button
              type="button"
              onClick={locationGuard.resetVerification}
              className="px-2.5 py-1.5 rounded-md bg-white dark:bg-neutral-900 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* View 1: Payroll Calculator */}
      {activeTab === 'calculator' && (
        <div
          aria-busy={isPayrollRevalidating}
          className="grid grid-cols-1 lg:grid-cols-3 gap-6"
        >
          {/* Employee Selector */}
          <div className="lg:col-span-1 space-y-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 font-semibold">Select Employee</h3>
            <div className="space-y-2 rounded-lg">
              {employees.map((emp) => (
                <div
                  key={emp.id}
                  data-payroll-card="employee-selector"
                  onClick={() => {
                    setSelectedEmp(emp);
                    setTdsDeduction(emp.baseSalaryINR > 100000 ? 18500 : 0);
                  }}
                  className={`p-3 rounded-lg border transition-all cursor-pointer ${
                    selectedEmp.id === emp.id
                      ? 'bg-amber-50/70 dark:bg-neutral-900 border-amber-500 dark:border-amber-400/60 text-neutral-950 dark:text-white shadow-sm'
                      : 'bg-neutral-50 dark:bg-neutral-950/60 border-neutral-200 dark:border-neutral-800/80 hover:border-neutral-300 dark:hover:border-neutral-700 text-neutral-800 dark:text-neutral-300'
                  } ${payrollCardShimmerClass}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs">{emp.name}</span>
                    <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400">{emp.employeeCode}</span>
                  </div>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">{emp.designation}</p>
                  <p className="text-[11px] font-mono text-amber-700 dark:text-amber-300/80 font-semibold mt-1">
                    Gross CTC: ₹{(emp.baseSalaryINR + emp.hraINR + emp.specialAllowanceINR).toLocaleString('en-IN')}/mo
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Statutory Parameters & Computation Form */}
          <div
            data-payroll-card="computation-panel"
            className={`lg:col-span-2 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-4 ${payrollCardShimmerClass}`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div>
                <h3 className="font-semibold text-sm text-neutral-950 dark:text-neutral-100">{selectedEmp.name} - Payroll Computation</h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  PAN: {selectedEmp.pan} | UAN: {selectedEmp.uan} | State: {selectedEmp.stateForPT}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-600/40 text-emerald-700 dark:text-emerald-400 font-semibold">
                {hrmsSector.compensationFocusLabel} · {selectedEmp.status.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div
                data-payroll-card="basic-pay"
                className={`bg-white dark:bg-neutral-950/70 p-3 rounded border border-neutral-200 dark:border-neutral-800 shadow-sm ${payrollCardShimmerClass}`}
              >
                <span className="text-neutral-600 dark:text-neutral-400 text-[11px]">Basic Pay</span>
                <p className="font-mono font-bold text-sm text-neutral-950 dark:text-white mt-1">
                  ₹{selectedEmp.baseSalaryINR.toLocaleString('en-IN')}
                </p>
              </div>
              <div
                data-payroll-card="hra"
                className={`bg-white dark:bg-neutral-950/70 p-3 rounded border border-neutral-200 dark:border-neutral-800 shadow-sm ${payrollCardShimmerClass}`}
              >
                <span className="text-neutral-600 dark:text-neutral-400 text-[11px]">House Rent Allowance (HRA)</span>
                <p className="font-mono font-bold text-sm text-neutral-950 dark:text-white mt-1">
                  ₹{selectedEmp.hraINR.toLocaleString('en-IN')}
                </p>
              </div>
              <div
                data-payroll-card="special-allowance"
                className={`bg-white dark:bg-neutral-950/70 p-3 rounded border border-neutral-200 dark:border-neutral-800 shadow-sm ${payrollCardShimmerClass}`}
              >
                <span className="text-neutral-600 dark:text-neutral-400 text-[11px]">Special Allowance</span>
                <p className="font-mono font-bold text-sm text-neutral-950 dark:text-white mt-1">
                  ₹{selectedEmp.specialAllowanceINR.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {/* Attendance & Deductions Configuration */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div
                data-payroll-card="days-worked"
                className={`rounded-lg ${payrollCardShimmerClass}`}
              >
                <label className="block text-xs text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                  Days Worked in Current Month (Biometric Synchronized)
                </label>
                <input
                  type="number"
                  min="0"
                  max="31"
                  value={daysWorked}
                  onChange={(e) => setDaysWorked(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 font-mono text-xs focus:outline-none"
                />
              </div>

              <div
                data-payroll-card="tds-deduction"
                className={`rounded-lg ${payrollCardShimmerClass}`}
              >
                <label className="block text-xs text-neutral-700 dark:text-neutral-300 font-medium mb-1">
                  Income Tax TDS Deduction (Section 192) in ₹
                </label>
                <input
                  type="number"
                  min="0"
                  value={tdsDeduction}
                  onChange={(e) => setTdsDeduction(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 font-mono text-xs focus:outline-none"
                />
              </div>
            </div>

            {/* Statutory Badges */}
            <div className="flex flex-wrap gap-2 pt-2 text-[11px] font-mono">
              <span
                data-payroll-card="statutory-epf"
                className={`px-2 py-1 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-300 flex items-center gap-1 ${payrollCardShimmerClass}`}
              >
                <ShieldCheck className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                EPF 12%: {selectedEmp.epfApplicable ? 'Mandatory Applicable' : 'Exempt'}
              </span>
              <span
                data-payroll-card="statutory-esi"
                className={`px-2 py-1 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-300 flex items-center gap-1 ${payrollCardShimmerClass}`}
              >
                <ShieldCheck className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                ESI (0.75% / 3.25%): {selectedEmp.esiApplicable ? 'Active (<= ₹21,000)' : 'Exempt (> ₹21,000)'}
              </span>
              <span
                data-payroll-card="statutory-pt"
                className={`px-2 py-1 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-300 flex items-center gap-1 ${payrollCardShimmerClass}`}
              >
                <ShieldCheck className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                Professional Tax: ₹200 / mo
              </span>
            </div>

            <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex justify-end">
              <button
                onClick={handleRunCalculation}
                className="flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-xs text-neutral-950 transition-all cursor-pointer shadow-md hover:opacity-90"
                style={{ backgroundColor: accentColor }}
              >
                <Calculator className="w-4 h-4" />
                Calculate Net Salary & Generate Slip
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View 2: Generated Indian Salary Slip */}
      {activeTab === 'slip' && calculatedSlip && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-xs text-neutral-600 dark:text-neutral-400">
              Previewing official pay slip for {calculatedSlip.employeeName} ({calculatedSlip.monthYear})
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  generatePayslipPdf(calculatedSlip, selectedEmp);
                  setActionNotice(`Official payslip PDF for ${calculatedSlip.employeeName} generated and downloaded.`);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-mono font-medium cursor-pointer shadow-sm transition-colors"
                title="Download Structured Salary Payslip PDF"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Payslip PDF</span>
              </button>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-transparent text-neutral-800 dark:text-neutral-200 text-xs font-mono cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              <button
                onClick={() => setActiveTab('calculator')}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-800 dark:text-neutral-300 text-xs cursor-pointer"
              >
                Back to Calculator
              </button>
            </div>
          </div>

          {/* Printable Letterhead Slip */}
          <div
            data-payroll-card="payslip-sheet"
            aria-busy={isPayrollRevalidating}
            className={`bg-white text-neutral-900 rounded-xl p-8 border border-neutral-300 shadow-xl space-y-6 max-w-3xl mx-auto print:border-none print:shadow-none print:p-0 ${payrollCardShimmerClass}`}
          >
            {/* Letterhead Header */}
            <div className="flex justify-between items-start border-b border-neutral-300 pb-4">
              <div>
                <h1 className="text-xl font-bold font-serif tracking-wider text-neutral-950">
                  SUCCEZO WORKSPACE INDIA PVT LTD
                </h1>
                <p className="text-xs text-neutral-600">
                  BKC Financial Centre, Bandra Kurla Complex, Mumbai, Maharashtra 400051
                </p>
                <p className="text-[11px] font-mono text-neutral-500">
                  GSTIN: 27AAACS1429B1Z8 | CIN: U74999MH2024PTC123456
                </p>
              </div>
              <div className="text-right">
                <span className="inline-block px-3 py-1 rounded bg-neutral-100 border border-neutral-300 text-xs font-mono font-bold">
                  PAYSLIP - {calculatedSlip.monthYear.toUpperCase()}
                </span>
                <p className="text-[11px] text-neutral-500 mt-1">Generated: {calculatedSlip.calculatedAt.split('T')[0]}</p>
              </div>
            </div>

            {/* Employee Details Grid */}
            <div
              data-payroll-card="payslip-employee-details"
              className={`grid grid-cols-2 gap-4 text-xs bg-neutral-50 p-4 rounded border border-neutral-200 ${payrollCardShimmerClass}`}
            >
              <div>
                <p><span className="text-neutral-500">Employee Code:</span> <strong className="font-mono">{calculatedSlip.employeeCode}</strong></p>
                <p><span className="text-neutral-500">Employee Name:</span> <strong>{calculatedSlip.employeeName}</strong></p>
                <p><span className="text-neutral-500">Designation:</span> {selectedEmp.designation}</p>
                <p><span className="text-neutral-500">Department:</span> {selectedEmp.department}</p>
              </div>
              <div>
                <p><span className="text-neutral-500">Permanent Account No (PAN):</span> <strong className="font-mono">{selectedEmp.pan}</strong></p>
                <p><span className="text-neutral-500">Universal Account No (UAN):</span> <strong className="font-mono">{selectedEmp.uan}</strong></p>
                <p><span className="text-neutral-500">Bank Account:</span> {selectedEmp.bankAccount}</p>
                <p><span className="text-neutral-500">Days Paid / Total:</span> {daysWorked} / {totalDays}</p>
              </div>
            </div>

            {/* Earnings & Deductions Table */}
            <div className="grid grid-cols-2 gap-4 text-xs">
              {/* Earnings */}
              <div
                data-payroll-card="payslip-earnings"
                className={`p-3 rounded-lg border border-neutral-200/80 ${payrollCardShimmerClass}`}
              >
                <h4 className="font-bold border-b border-neutral-300 pb-1 mb-2 text-neutral-800">EARNINGS (₹)</h4>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span>Basic Salary:</span>
                    <span className="font-mono font-semibold">₹{calculatedSlip.baseSalary.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>House Rent Allowance (HRA):</span>
                    <span className="font-mono font-semibold">₹{calculatedSlip.hra.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Special Allowance:</span>
                    <span className="font-mono font-semibold">₹{calculatedSlip.specialAllowance.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between border-t border-neutral-300 pt-2 font-bold text-neutral-950">
                    <span>Gross Earnings:</span>
                    <span className="font-mono">₹{calculatedSlip.grossEarnings.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              {/* Deductions */}
              <div
                data-payroll-card="payslip-deductions"
                className={`p-3 rounded-lg border border-neutral-200/80 ${payrollCardShimmerClass}`}
              >
                <h4 className="font-bold border-b border-neutral-300 pb-1 mb-2 text-neutral-800">STATUTORY DEDUCTIONS (₹)</h4>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span>Employee EPF (12%):</span>
                    <span className="font-mono font-semibold text-rose-700">₹{calculatedSlip.deductions.employeeEpf.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Employee ESI (0.75%):</span>
                    <span className="font-mono font-semibold text-rose-700">₹{calculatedSlip.deductions.employeeEsi.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Professional Tax (PT):</span>
                    <span className="font-mono font-semibold text-rose-700">₹{calculatedSlip.deductions.professionalTax.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>TDS (Income Tax Sec 192):</span>
                    <span className="font-mono font-semibold text-rose-700">₹{calculatedSlip.deductions.tds.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between border-t border-neutral-300 pt-2 font-bold text-neutral-950">
                    <span>Total Deductions:</span>
                    <span className="font-mono text-rose-800">₹{calculatedSlip.deductions.totalDeductions.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Net Pay Callout */}
            <div
              data-payroll-card="payslip-net-pay"
              className={`p-4 rounded-lg bg-neutral-100 border border-neutral-300 flex justify-between items-center ${payrollCardShimmerClass}`}
            >
              <div>
                <span className="text-xs uppercase tracking-wider text-neutral-600 font-bold">Net Salary Payable</span>
                <p className="text-[11px] text-neutral-500">Credited to registered bank account via NEFT/RTGS</p>
              </div>
              <div className="text-right">
                <span className="text-2xl font-bold font-mono text-emerald-800">{calculatedSlip.formattedNet}</span>
              </div>
            </div>

            {/* Employer Contributions Note */}
            <div className="text-[10px] text-neutral-500 border-t border-neutral-200 pt-3 flex justify-between">
              <span>Employer EPF Contribution: ₹{calculatedSlip.employerContributions.employerEpf.toLocaleString('en-IN')}</span>
              <span>This is a computer-generated salary slip and requires no physical signature.</span>
            </div>
          </div>
        </div>
      )}

      {actionNotice && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800/80 rounded-lg text-xs font-mono text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>{actionNotice}</span>
          </div>
          <button onClick={() => setActionNotice(null)} className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* View 2: Employee Roster */}
      {activeTab === 'roster' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h3 className="text-xs font-mono uppercase tracking-wider text-neutral-800 dark:text-neutral-300 font-bold">
                Employee Master Roster ({employees.length} Personnel)
              </h3>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                Statutory profiles registered with EPF/ESI and banking mandates
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <DataPortabilityBar
                label="Roster"
                count={employees.length}
                onImport={handleImportEmployees}
                onExportCsv={() => {
                  exportToCsv('succezo-employee-roster', employees, empExportCols);
                  setActionNotice(`Exported ${employees.length} employee profile(s) to CSV.`);
                }}
                onExportJson={() => {
                  exportToJson('succezo-employee-roster', employees);
                  setActionNotice(`Exported ${employees.length} employee profile(s) to JSON.`);
                }}
              />

              <button
                onClick={() => {
                  generateTaxWithholdingReportPdf(employees, 'November 2026');
                  setActionNotice('Monthly Statutory Tax Withholding & Remittance Report exported as PDF.');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 dark:bg-neutral-900 hover:bg-amber-100 dark:hover:bg-neutral-800 border border-amber-300 dark:border-amber-500/40 rounded-md text-xs font-mono text-amber-800 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white transition-colors cursor-pointer shadow-sm"
                title="Download Monthly Statutory Tax Withholding & Remittance PDF Report"
              >
                <FileText className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Export Tax Report (PDF)</span>
              </button>

              <button
                onClick={handleExportNeftBatch}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs font-mono text-neutral-800 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-colors cursor-pointer shadow-sm"
                title="Download NEFT Salary Batch CSV for Bank Portals"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>Export NEFT Batch</span>
              </button>

              <button
                onClick={() => setIsAddEmployeeModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 rounded-md text-xs font-bold transition-colors cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Onboard Employee</span>
              </button>
            </div>
          </div>

          <BulkActionBar
            selectedCount={selectedEmpIds.length}
            totalCount={employees.length}
            onClear={() => setSelectedEmpIds([])}
            actions={[
              { label: 'Mark Active', tone: 'primary', onClick: () => handleBulkEmpStatus('active') },
              { label: 'Set On Leave', onClick: () => handleBulkEmpStatus('on_leave') },
              { label: 'Enable EPF 12%', onClick: () => handleBulkEmpToggleEpf(true) },
              { label: 'Exempt EPF', onClick: () => handleBulkEmpToggleEpf(false) },
              {
                label: 'Export Selected CSV',
                onClick: () => {
                  const sel = employees.filter((e) => selectedEmpIds.includes(e.id));
                  exportToCsv('succezo-employees-selected', sel, empExportCols);
                },
              },
              {
                label: 'Export Selected JSON',
                onClick: () => {
                  const sel = employees.filter((e) => selectedEmpIds.includes(e.id));
                  exportToJson('succezo-employees-selected', sel);
                },
              },
              { label: 'Remove Selected', tone: 'danger', onClick: handleBulkRemoveEmp },
            ]}
          />

          <div
            data-payroll-card="roster-table"
            aria-busy={isPayrollRevalidating}
            className={`overflow-x-auto rounded-lg ${payrollCardShimmerClass}`}
          >
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 font-mono">
                  <th className="py-2.5 px-3 w-8">
                    <input
                      type="checkbox"
                      checked={employees.length > 0 && selectedEmpIds.length === employees.length}
                      onChange={() =>
                        setSelectedEmpIds((prev) =>
                          prev.length === employees.length ? [] : employees.map((e) => e.id)
                        )
                      }
                      aria-label="Select all employees"
                      className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Name & Email</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Designation</th>
                  <th className="py-2.5 px-3">Monthly CTC (₹)</th>
                  <th className="py-2.5 px-3">Statutory (EPF / ESI)</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-900">
                {employees.map((emp) => {
                  const gross = emp.baseSalaryINR + emp.hraINR + emp.specialAllowanceINR;
                  return (
                    <tr key={emp.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40 transition-colors">
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={selectedEmpIds.includes(emp.id)}
                          onChange={() => toggleSelectEmp(emp.id)}
                          aria-label={`Select ${emp.name}`}
                          className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-amber-700 dark:text-amber-300/90">{emp.employeeCode}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-neutral-950 dark:text-white">{emp.name}</div>
                        <div className="text-neutral-600 dark:text-neutral-400 text-[11px]">{emp.email}</div>
                      </td>
                      <td className="py-2.5 px-3 text-neutral-800 dark:text-neutral-300">{emp.department}</td>
                      <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400">{emp.designation}</td>
                      <td className="py-2.5 px-3 font-mono text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                        ₹{gross.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[10px] text-neutral-600 dark:text-neutral-400">
                        {emp.epfApplicable ? 'EPF 12%' : 'No EPF'} · {emp.esiApplicable ? 'ESI' : 'Exempt'} · {emp.status}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              const slip = calculatePayroll(emp, emp.daysWorkedCurrentMonth ?? 30, emp.baseSalaryINR > 100000 ? 18500 : 0);
                              generatePayslipPdf(slip, emp);
                              setActionNotice(`Payslip PDF exported for ${emp.name} (${emp.employeeCode}).`);
                            }}
                            className="p-1 rounded bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-amber-700 dark:text-amber-300 border border-neutral-300 dark:border-neutral-700 hover:border-amber-500 dark:hover:border-amber-400 transition-colors cursor-pointer"
                            title="Export Payslip PDF Directly"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedEmp(emp);
                              setActiveTab('calculator');
                            }}
                            className="px-2.5 py-1 rounded bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-transparent text-neutral-800 dark:text-neutral-200 text-[11px] font-medium cursor-pointer"
                          >
                            Run Slip
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* View 4: Biometric Attendance & Leaves */}
      {activeTab === 'attendance' && (
        <div className="space-y-5 animate-fade-in">
          {/* Office Geofence & Mock-GPS Guard Powered by useLocationVerification */}
          <div
            data-payroll-card="geofence-guard"
            className={`p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 space-y-3 ${
              isPayrollRevalidating || locationGuard.verificationStatus === 'verifying'
                ? 'workspace-shimmer-surface'
                : ''
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  <h3 className="text-xs font-mono uppercase tracking-wider font-bold text-neutral-900 dark:text-neutral-100">
                    Office Geofence &amp; Anti-Spoof Location Guard
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                      locationGuard.verificationStatus === 'verified'
                        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60'
                        : locationGuard.verificationStatus === 'violation'
                        ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-700/60'
                        : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {locationGuard.verificationStatus.toUpperCase()}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 tabular-nums">
                  Staff: {selectedEmp.name} ({selectedEmp.employeeCode}) · Fence Center:{' '}
                  {locationGuard.policy.geofenceCenterLat.toFixed(4)},{' '}
                  {locationGuard.policy.geofenceCenterLng.toFixed(4)} · Radius ≤{' '}
                  {locationGuard.policy.geofenceRadiusMeters}m · Open Alerts: {locationGuard.openAlertCount}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void locationGuard.verifyDeviceGeolocation()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>Verify Live GPS</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void locationGuard.verifyCoordinates({
                      lat: locationGuard.policy.geofenceCenterLat + 0.0005,
                      lng: locationGuard.policy.geofenceCenterLng + 0.0003,
                      accuracyMeters: 12,
                    })
                  }
                  className="px-3 py-1.5 rounded-md bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Verify Office Fence
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void locationGuard.verifyCoordinates({
                      lat: locationGuard.policy.geofenceCenterLat + 0.055,
                      lng: locationGuard.policy.geofenceCenterLng + 0.055,
                      accuracyMeters: 18,
                    })
                  }
                  className="px-3 py-1.5 rounded-md bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-300 dark:border-rose-700/60 text-rose-800 dark:text-rose-300 text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Test Fence Breach
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void locationGuard.verifyCoordinates({
                      lat: locationGuard.policy.geofenceCenterLat,
                      lng: locationGuard.policy.geofenceCenterLng,
                      accuracyMeters: 0,
                      isMockProvider: true,
                    })
                  }
                  className="px-3 py-1.5 rounded-md bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-300 dark:border-rose-700/60 text-rose-800 dark:text-rose-300 text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Test Mock GPS
                </button>
              </div>
            </div>

            {locationGuard.locationError && (
              <p className="text-[11px] font-mono text-amber-800 dark:text-amber-300">
                {locationGuard.locationError}
              </p>
            )}

            {locationGuard.lastResult && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800 text-xs font-mono tabular-nums">
                <div className="p-2.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Fence Distance</div>
                  <div
                    className={`font-bold ${
                      locationGuard.lastResult.withinGeofence
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {locationGuard.lastResult.distanceMeters.toLocaleString('en-IN')}m /{' '}
                    {locationGuard.lastResult.geofenceRadiusMeters}m
                  </div>
                </div>
                <div className="p-2.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Anti-Spoof Status</div>
                  <div
                    className={`font-bold ${
                      locationGuard.lastResult.mockDetected
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {locationGuard.lastResult.mockDetected
                      ? `Mock Detected (${locationGuard.lastResult.spoofSignals.length} signal)`
                      : `Authentic GPS (±${Math.round(locationGuard.lastResult.accuracyMeters)}m)`}
                  </div>
                </div>
                <div className="p-2.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Check-In Verdict</div>
                  <div
                    className={`font-bold ${
                      locationGuard.lastResult.verified
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {locationGuard.lastResult.verified ? 'Authorized · Within Policy' : 'Blocked · Supervisor Alerted'}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* External Hardware Biometric Webhook Service Interface (Integrated with Geofencing Guard) */}
          <div
            data-payroll-card="biometric-webhook"
            className={`p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4 ${
              isPayrollRevalidating || mockBiometricService.processingWebhook
                ? 'workspace-shimmer-surface'
                : ''
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="space-y-1">
                <h3 className="text-xs font-mono uppercase tracking-wider font-bold text-neutral-900 dark:text-neutral-100">
                  Hardware Biometric Webhook Receiver &amp; Geofence Verifier
                </h3>
                <p className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                  Endpoint: POST /api/hrms/terminals/webhook · Validates device secret, match score (&ge;75%), and live geofence coordinates
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => loadWebhookPreset('verified_office')}
                  className="px-2.5 py-1.5 rounded-md bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ZKTeco Office Check-In
                </button>
                <button
                  type="button"
                  onClick={() => loadWebhookPreset('geofence_breach')}
                  className="px-2.5 py-1.5 rounded-md bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-300 dark:border-rose-800 text-[11px] font-mono text-rose-800 dark:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Out-of-Fence Payload
                </button>
                <button
                  type="button"
                  onClick={() => loadWebhookPreset('mock_gps')}
                  className="px-2.5 py-1.5 rounded-md bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-300 dark:border-rose-800 text-[11px] font-mono text-rose-800 dark:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Mock GPS Payload
                </button>
                <button
                  type="button"
                  onClick={() => loadWebhookPreset('low_confidence')}
                  className="px-2.5 py-1.5 rounded-md bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-300 dark:border-amber-800 text-[11px] font-mono text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Low Score (&lt;75%)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 space-y-2.5">
                <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                  Incoming Hardware JSON Webhook Payload
                </label>
                <textarea
                  value={webhookPayloadJson}
                  onChange={(e) => setWebhookPayloadJson(e.target.value)}
                  rows={10}
                  spellCheck={false}
                  className="w-full p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono text-[11px] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
                />
                {webhookError && (
                  <p className="text-[11px] font-mono text-rose-700 dark:text-rose-400">{webhookError}</p>
                )}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={mockBiometricService.processingWebhook}
                    onClick={() => void handleDispatchBiometricWebhook()}
                    style={{ backgroundColor: accentColor }}
                    className="px-4 py-2 rounded-md text-xs font-semibold text-neutral-950 hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {mockBiometricService.processingWebhook ? 'Verifying Webhook...' : 'Ingest & Verify Biometric Webhook'}
                  </button>
                  {mockBiometricService.webhookReceipts.length > 0 && (
                    <button
                      type="button"
                      onClick={mockBiometricService.clearReceipts}
                      className="px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Clear Stream
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                  <span>Real-Time Webhook Verification Stream ({mockBiometricService.webhookReceipts.length})</span>
                  <span>Fence Radius: {locationGuard.policy.geofenceRadiusMeters}m</span>
                </div>
                {mockBiometricService.webhookReceipts.length === 0 ? (
                  <div className="p-6 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 text-center text-xs text-neutral-500 font-mono">
                    Dispatch a hardware preset or custom JSON payload to verify biometric + geofence check-in in real time.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {mockBiometricService.webhookReceipts.map((r) => (
                      <div
                        key={r.id}
                        className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono tabular-nums"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-semibold ${
                                r.allowed
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {r.verdictLabel}
                            </span>
                            <span className="text-neutral-400">·</span>
                            <span className="text-neutral-900 dark:text-neutral-100 font-semibold truncate font-sans">
                              {r.employeeName} ({r.direction})
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                            {r.deviceBrand} ({r.terminalId}) · {r.verificationMethod} · Score {(r.confidenceScore * 100).toFixed(1)}% · Dist {r.distanceMeters ?? '—'}m
                          </div>
                          {r.reason && (
                            <div className="text-[11px] text-rose-700 dark:text-rose-400 font-sans">
                              {r.reason}
                            </div>
                          )}
                        </div>
                        <div className="text-right shrink-0 text-[11px] text-neutral-500">
                          <div>HTTP {r.httpStatus}</div>
                          <div>{new Date(r.receivedAt).toLocaleTimeString()}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Top KPI Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div
              data-payroll-card="kpi-headcount"
              className={`p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1 ${payrollCardShimmerClass}`}
            >
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">Workforce Headcount</div>
              <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100">{employees.length}</div>
              <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono font-semibold">100% Biometric Enrolled</div>
            </div>

            <div
              data-payroll-card="kpi-attendance"
              className={`p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1 ${payrollCardShimmerClass}`}
            >
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">Today's Attendance</div>
              <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400">96.5%</div>
              <div className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono">3 Onsite · 1 Remote</div>
            </div>

            <div
              data-payroll-card="kpi-leaves"
              className={`p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1 ${payrollCardShimmerClass}`}
            >
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">Approved Leaves</div>
              <div className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-400">0 Active</div>
              <div className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono">Avg Balance: 14.2 Days</div>
            </div>

            <div
              data-payroll-card="kpi-overtime"
              className={`p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1 ${payrollCardShimmerClass}`}
            >
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">Overtime Logged</div>
              <div className="text-2xl font-bold font-mono text-purple-700 dark:text-purple-400">14.5 Hrs</div>
              <div className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono">Operations Extended Shift</div>
            </div>
          </div>

          {/* Attendance Log Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="text-xs font-mono uppercase tracking-wider text-neutral-800 dark:text-neutral-300 font-bold">
                Daily Biometric Shift Roster (Mumbai & Bengaluru Hubs)
              </h3>
              <div className="flex flex-wrap items-center gap-3">
                <DataPortabilityBar
                  label="Attendance"
                  count={attendanceRecords.length}
                  onImport={handleImportAttendance}
                  onExportCsv={() => {
                    exportToCsv('succezo-biometric-attendance', attendanceRecords, attExportCols);
                    setActionNotice(`Exported ${attendanceRecords.length} attendance record(s) to CSV.`);
                  }}
                  onExportJson={() => {
                    exportToJson('succezo-biometric-attendance', attendanceRecords);
                    setActionNotice(`Exported ${attendanceRecords.length} attendance record(s) to JSON.`);
                  }}
                />
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-semibold">
                  <span>Biometric Sensor Active</span>
                </span>
              </div>
            </div>

            <BulkActionBar
              selectedCount={selectedAttIds.length}
              totalCount={attendanceRecords.length}
              onClear={() => setSelectedAttIds([])}
              actions={[
                { label: 'Mark Present', tone: 'primary', onClick: () => handleBulkAttStatus('Present') },
                { label: 'Mark Remote', onClick: () => handleBulkAttStatus('Remote') },
                { label: 'Mark Half-Day', onClick: () => handleBulkAttStatus('Half-Day') },
                { label: 'Mark Leave', onClick: () => handleBulkAttStatus('Leave') },
                { label: '+1h Overtime', onClick: handleBulkAddOvertime },
                {
                  label: 'Export CSV',
                  onClick: () => {
                    const sel = attendanceRecords.filter((r) => selectedAttIds.includes(r.empId));
                    exportToCsv('succezo-attendance-selected', sel, attExportCols);
                  },
                },
              ]}
            />

            <div
              data-payroll-card="attendance-log-table"
              aria-busy={isPayrollRevalidating}
              className={`overflow-x-auto rounded-lg ${payrollCardShimmerClass}`}
            >
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 font-mono">
                    <th className="py-2 px-3 w-8">
                      <input
                        type="checkbox"
                        checked={attendanceRecords.length > 0 && selectedAttIds.length === attendanceRecords.length}
                        onChange={() =>
                          setSelectedAttIds((prev) =>
                            prev.length === attendanceRecords.length ? [] : attendanceRecords.map((r) => r.empId)
                          )
                        }
                        aria-label="Select all attendance records"
                        className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                      />
                    </th>
                    <th className="py-2 px-3">Emp Code</th>
                    <th className="py-2 px-3">Staff Name</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Clock-In</th>
                    <th className="py-2 px-3">Clock-Out</th>
                    <th className="py-2 px-3">Leave Balance (CL / SL)</th>
                    <th className="py-2 px-3">Overtime</th>
                    <th className="py-2 px-3 text-right">Quick Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-900 font-mono">
                  {attendanceRecords.map((rec) => (
                    <tr key={rec.empId} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40 transition-colors">
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={selectedAttIds.includes(rec.empId)}
                          onChange={() => toggleSelectAtt(rec.empId)}
                          aria-label={`Select attendance for ${rec.empName}`}
                          className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-amber-700 dark:text-amber-300 font-bold">{rec.empCode}</td>
                      <td className="py-2.5 px-3 font-sans font-medium text-neutral-950 dark:text-white">{rec.empName}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rec.status === 'Present'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/40'
                              : rec.status === 'Remote'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800/40'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/40'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-neutral-800 dark:text-neutral-300">{rec.clockIn}</td>
                      <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400">{rec.clockOut}</td>
                      <td className="py-2.5 px-3 text-neutral-800 dark:text-neutral-300">
                        {rec.clBalance} CL · {rec.slBalance} SL
                      </td>
                      <td className="py-2.5 px-3 text-purple-700 dark:text-purple-300 font-semibold">{rec.overtimeHours} hrs</td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => {
                            setAttendanceRecords((prev) =>
                              prev.map((r) =>
                                r.empId === rec.empId
                                  ? {
                                      ...r,
                                      status: r.status === 'Present' ? 'Remote' : 'Present',
                                    }
                                  : r
                              )
                            );
                            setActionNotice(`Attendance status updated for ${rec.empName}`);
                          }}
                          className="px-2 py-1 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 text-[10px] text-neutral-800 dark:text-neutral-300 rounded cursor-pointer"
                        >
                          Toggle Status
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'security' && (
        <HrmsSecurityFieldModule
          tenantId={tenantId}
          employees={employees}
          initialSubView="office_biometrics"
          accentColor={accentColor}
        />
      )}

      {activeTab === 'field_ops' && (
        <HrmsSecurityFieldModule
          tenantId={tenantId}
          employees={employees}
          initialSubView="field_ops"
          accentColor={accentColor}
        />
      )}

      {activeTab === 'hierarchy_leaves' && (
        <HrmsHierarchyLeaveModule
          tenantId={tenantId}
          employees={employees}
          accentColor={accentColor}
        />
      )}

      {/* Modal: Onboard New Employee Form */}
      {isAddEmployeeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 w-full max-w-xl space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">
                  Onboard New Employee to Statutory Payroll
                </h3>
              </div>
              <button
                onClick={() => setIsAddEmployeeModalOpen(false)}
                className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddEmployee} className="space-y-4 text-xs font-sans">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 mb-1 font-mono text-[11px]">Full Legal Name *</label>
                  <input
                    type="text"
                    required
                    value={newEmp.name}
                    onChange={(e) => setNewEmp({ ...newEmp, name: e.target.value })}
                    placeholder="e.g. Ananya Deshmukh"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-neutral-950 dark:text-white focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 mb-1 font-mono text-[11px]">Designation *</label>
                  <input
                    type="text"
                    required
                    value={newEmp.designation}
                    onChange={(e) => setNewEmp({ ...newEmp, designation: e.target.value })}
                    placeholder="e.g. Senior Gemologist & Horologist"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-neutral-950 dark:text-white focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 mb-1 font-mono text-[11px]">Department</label>
                  <select
                    value={newEmp.department}
                    onChange={(e) => setNewEmp({ ...newEmp, department: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-neutral-950 dark:text-white focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  >
                    <option value="Haute Horology">Haute Horology</option>
                    <option value="Client Relations & VIP Sales">Client Relations & VIP Sales</option>
                    <option value="Vault Operations">Vault Operations</option>
                    <option value="Editorial & Curation">Editorial & Curation</option>
                    <option value="Sovereign Architecture">Sovereign Architecture</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 mb-1 font-mono text-[11px]">Base Salary (INR / Month) *</label>
                  <input
                    type="number"
                    required
                    value={newEmp.baseSalaryINR}
                    onChange={(e) => setNewEmp({ ...newEmp, baseSalaryINR: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-neutral-950 dark:text-white font-mono focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 mb-1 font-mono text-[11px]">HRA (INR / Month)</label>
                  <input
                    type="number"
                    value={newEmp.hraINR}
                    onChange={(e) => setNewEmp({ ...newEmp, hraINR: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-neutral-950 dark:text-white font-mono focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 mb-1 font-mono text-[11px]">Special Allowance (INR)</label>
                  <input
                    type="number"
                    value={newEmp.specialAllowanceINR}
                    onChange={(e) => setNewEmp({ ...newEmp, specialAllowanceINR: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-neutral-950 dark:text-white font-mono focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 mb-1 font-mono text-[11px]">PAN Card Number</label>
                  <input
                    type="text"
                    value={newEmp.pan}
                    onChange={(e) => setNewEmp({ ...newEmp, pan: e.target.value.toUpperCase() })}
                    placeholder="e.g. ABCDE1234F"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-neutral-950 dark:text-white font-mono uppercase focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 mb-1 font-mono text-[11px]">Bank Account Details (NEFT)</label>
                  <input
                    type="text"
                    value={newEmp.bankAccount}
                    onChange={(e) => setNewEmp({ ...newEmp, bankAccount: e.target.value })}
                    placeholder="e.g. HDFC Bank - 50100888999111"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-neutral-950 dark:text-white font-mono focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="flex items-center gap-6 pt-2 font-mono text-xs">
                <label className="flex items-center gap-2 text-neutral-800 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newEmp.epfApplicable}
                    onChange={(e) => setNewEmp({ ...newEmp, epfApplicable: e.target.checked })}
                    className="rounded border-neutral-400 dark:border-neutral-700 text-amber-500 dark:text-amber-400"
                  />
                  <span>EPF Deduction (12%)</span>
                </label>

                <label className="flex items-center gap-2 text-neutral-800 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newEmp.esiApplicable}
                    onChange={(e) => setNewEmp({ ...newEmp, esiApplicable: e.target.checked })}
                    className="rounded border-neutral-400 dark:border-neutral-700 text-amber-500 dark:text-amber-400"
                  />
                  <span>ESI Applicable</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsAddEmployeeModalOpen(false)}
                  className="px-4 py-2 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-md cursor-pointer border border-neutral-200 dark:border-transparent"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-md cursor-pointer shadow-md"
                >
                  Complete Onboarding
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
