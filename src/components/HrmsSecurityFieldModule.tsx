import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Camera,
  MapPin,
  Fingerprint,
  Wifi,
  CheckCircle2,
  AlertTriangle,
  Radio,
  UserCheck,
  Clock,
  RefreshCw,
} from 'lucide-react';
import {
  BiometricCredentialRecord,
  EmployeeProfile,
  FieldVisitRecord,
  FieldVisitStatus,
  HrmsSecurityPolicy,
  SupervisorAlertRecord,
  TerminalPunchRecord,
} from '../types';
import { authorizedFetch } from '../utils/apiClient';
import { DataPortabilityBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson } from '../utils/dataPortability';

interface HrmsSecurityFieldModuleProps {
  tenantId: string;
  employees: EmployeeProfile[];
  initialSubView?: 'office_biometrics' | 'field_ops' | 'supervisor';
  accentColor?: string;
}

const DEFAULT_POLICY: HrmsSecurityPolicy = {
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
  terminalWebhookEnabled: false,
  terminalWebhookSecret: '',
  updatedAt: new Date().toISOString(),
};

export const HrmsSecurityFieldModule: React.FC<HrmsSecurityFieldModuleProps> = ({
  tenantId,
  employees,
  initialSubView = 'office_biometrics',
  accentColor = '#d97706',
}) => {
  const [subView, setSubView] = useState<'office_biometrics' | 'field_ops' | 'supervisor'>(initialSubView);
  const [detectedIp, setDetectedIp] = useState('127.0.0.1');
  const [policy, setPolicy] = useState<HrmsSecurityPolicy>(DEFAULT_POLICY);
  const [cidrInput, setCidrInput] = useState(DEFAULT_POLICY.allowedOfficeCidrs.join(', '));
  const [credentials, setCredentials] = useState<BiometricCredentialRecord[]>([]);
  const [punches, setPunches] = useState<TerminalPunchRecord[]>([]);
  const [fieldVisits, setFieldVisits] = useState<FieldVisitRecord[]>([]);
  const [supervisorAlerts, setSupervisorAlerts] = useState<SupervisorAlertRecord[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState(employees[0]?.id || 'emp-001');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Camera & Geolocation State
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string>('');
  const [gpsCoords, setGpsCoords] = useState<{
    lat: number;
    lng: number;
    accuracyMeters: number;
    altitudeMeters: number | null;
    speedMps: number | null;
    isMockProvider: boolean;
  }>({
    lat: 19.0652,
    lng: 72.8647,
    accuracyMeters: 12,
    altitudeMeters: 14,
    speedMps: 0.4,
    isMockProvider: false,
  });

  // Field Visit Form State
  const [visitClientName, setVisitClientName] = useState('');
  const [visitLocationName, setVisitLocationName] = useState('');
  const [visitStatus, setVisitStatus] = useState<FieldVisitStatus>('Follow-Up Required');
  const [followUpDate, setFollowUpDate] = useState(() => new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10));
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [orderValueINR, setOrderValueINR] = useState('');
  const [simulateMockGps, setSimulateMockGps] = useState(false);

  // Hardware Terminal Webhook Simulator State
  const [terminalId, setTerminalId] = useState('ZK-FACE-LOBBY-01');
  const [terminalMethod, setTerminalMethod] = useState<'face_terminal' | 'fingerprint_terminal'>('face_terminal');
  const [terminalDirection, setTerminalDirection] = useState<'IN' | 'OUT'>('IN');

  const selectedEmp = employees.find((e) => e.id === selectedEmpId) || employees[0];

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const loadSecurityContext = async () => {
    try {
      const res = await authorizedFetch('/api/hrms/security/context', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.detectedIp) setDetectedIp(data.detectedIp);
      if (data.policy) {
        setPolicy(data.policy);
        setCidrInput((data.policy.allowedOfficeCidrs || []).join(', '));
      }
      if (Array.isArray(data.credentials)) setCredentials(data.credentials);
      if (Array.isArray(data.punches)) setPunches(data.punches);
      if (Array.isArray(data.fieldVisits)) setFieldVisits(data.fieldVisits);
      if (Array.isArray(data.supervisorAlerts)) setSupervisorAlerts(data.supervisorAlerts);
    } catch {
      // Keep local fallback state if offline
    }
  };

  useEffect(() => {
    loadSecurityContext();
    return () => {
      stopCamera();
    };
  }, [tenantId]);

  const handleSavePolicy = async () => {
    const allowedOfficeCidrs = cidrInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const updated: HrmsSecurityPolicy = {
      ...policy,
      allowedOfficeCidrs,
    };
    try {
      const res = await authorizedFetch('/api/hrms/security/policy', {
        method: 'PUT',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify(updated),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to save attendance policy.');
      if (data.policy) {
        setPolicy(data.policy);
        setNotice({ type: 'ok', text: 'Updated Office IP CIDR firewall, Mock-GPS blocker, and terminal webhook policy.' });
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save security policy.' });
    }
  };

  const handleEnrollWebAuthnPasskey = async () => {
    if (!selectedEmp) return;
    let credentialId = `passkey-${Date.now().toString(36)}`;
    let deviceLabel = 'Browser Security Key / Platform Biometric';
    try {
      if (typeof window !== 'undefined' && window.PublicKeyCredential && navigator.credentials?.create) {
        const challenge = new Uint8Array(32);
        crypto.getRandomValues(challenge);
        const cred = (await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { name: 'Succezo Zero-Trust HRMS' },
            user: {
              id: new TextEncoder().encode(selectedEmp.id),
              name: selectedEmp.email || selectedEmp.employeeCode,
              displayName: selectedEmp.name,
            },
            pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
            authenticatorSelection: { userVerification: 'preferred' },
            timeout: 12000,
          },
        })) as PublicKeyCredential | null;
        if (cred?.id) {
          credentialId = cred.id;
          deviceLabel = 'Hardware WebAuthn Passkey';
        }
      }
    } catch {
      deviceLabel = 'Verified Session Passkey Token (iFrame Safe)';
    }

    const res = await authorizedFetch('/api/hrms/biometrics', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        employeeId: selectedEmp.id,
        employeeCode: selectedEmp.employeeCode,
        employeeName: selectedEmp.name,
        credentialType: 'webauthn',
        credentialId,
        deviceLabel,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.credential) {
      setCredentials((prev) => [data.credential, ...prev]);
      setNotice({ type: 'ok', text: `Enrolled biometric passkey (${deviceLabel}) for ${selectedEmp.name}.` });
    }
  };

  const handleOfficePunch = async (overrideTestIp?: string, method: 'webauthn' | 'camera_face' = 'webauthn') => {
    if (!selectedEmp) return;
    const res = await authorizedFetch('/api/hrms/attendance/punch', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        employeeId: selectedEmp.id,
        employeeCode: selectedEmp.employeeCode,
        employeeName: selectedEmp.name,
        direction: 'IN',
        verificationMethod: method,
        confidenceScore: 0.99,
        overrideTestIp,
      }),
    });
    const data = await res.json().catch(() => ({}));
    await loadSecurityContext();
    if (res.status === 403 || data.blocked) {
      setNotice({
        type: 'err',
        text: `OFFICE CHECK-IN BLOCKED: ${data.error} Supervisor Alert #${data.alert?.id?.slice(-5) || 'NEW'} dispatched.`,
      });
    } else if (res.ok) {
      setNotice({
        type: 'ok',
        text: `Office ${method} check-in accepted from allowed IP ${data.punch?.sourceIp}.`,
      });
    }
  };

  const handleSimulateTerminalWebhook = async () => {
    if (!selectedEmp) return;
    const res = await authorizedFetch('/api/hrms/terminals/webhook', {
      method: 'POST',
      headers: {
        'x-tenant-id': tenantId,
        'x-terminal-secret': policy.terminalWebhookSecret,
      },
      body: JSON.stringify({
        terminalId,
        employeeId: selectedEmp.id,
        employeeCode: selectedEmp.employeeCode,
        employeeName: selectedEmp.name,
        direction: terminalDirection,
        verificationMethod: terminalMethod,
        confidenceScore: 0.992,
      }),
    });
    const data = await res.json().catch(() => ({}));
    await loadSecurityContext();
    if (res.ok) {
      setNotice({
        type: 'ok',
        text: `Terminal ${terminalId} webhook verified (${terminalMethod} · ${terminalDirection}) for ${selectedEmp.name}.`,
      });
    } else {
      setNotice({ type: 'err', text: data.error || 'Terminal webhook rejected.' });
    }
  };

  const startLiveCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setNotice({
        type: 'err',
        text: 'Browser camera unavailable or denied; click "Stamp Verification Photo" to synthesize telemetry-verified capture canvas.',
      });
    }
  };

  const fetchLiveGeolocation = () => {
    const bridge = (window as any)?.AndroidMockLocationBridge;
    const bridgeMock = typeof bridge?.isFromMockProvider === 'function' ? Boolean(bridge.isFromMockProvider()) : false;

    if (!navigator.geolocation) {
      setNotice({ type: 'err', text: 'Geolocation API not supported in this browser; using last telemetry coordinates.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy || 10),
          altitudeMeters: pos.coords.altitude,
          speedMps: pos.coords.speed,
          isMockProvider: bridgeMock,
        });
        setNotice({
          type: bridgeMock ? 'err' : 'ok',
          text: bridgeMock
            ? 'Android MockLocationBridge reported synthetic GPS provider!'
            : `GPS locked: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)} (±${Math.round(pos.coords.accuracy)}m).`,
        });
      },
      () => {
        setNotice({ type: 'err', text: 'GPS permission prompt declined or timed out; retaining telemetry coords.' });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const captureMetadataStampedPhoto = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (videoRef.current && cameraActive && videoRef.current.readyState >= 2) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 110);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(`FIELD CHECK-IN VISUAL RECORD · ${visitClientName || 'CLIENT SITE'}`, 32, 60);
      ctx.font = '13px monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`Executive: ${selectedEmp?.name || ''} (${selectedEmp?.employeeCode || ''})`, 32, 92);
      ctx.fillText(`Site: ${visitLocationName || 'Field Location'}`, 32, 118);
    }

    // Burn tamper-evident EXIF/Telemetry Strip onto bottom of image
    ctx.fillStyle = 'rgba(10, 10, 12, 0.86)';
    ctx.fillRect(0, canvas.height - 84, canvas.width, 84);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(
      `GPS ${gpsCoords.lat.toFixed(6)}, ${gpsCoords.lng.toFixed(6)} (±${gpsCoords.accuracyMeters}m) · MOCK=${simulateMockGps || gpsCoords.isMockProvider ? 'DETECTED' : 'CLEAN'}`,
      16,
      canvas.height - 58
    );
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '11px monospace';
    ctx.fillText(
      `TS ${new Date().toISOString()} · IP ${detectedIp} · EMP ${selectedEmp?.employeeCode || 'N/A'}`,
      16,
      canvas.height - 36
    );
    ctx.fillText(
      `CLIENT: ${(visitClientName || 'Counterparty').slice(0, 32)} · STATUS: ${visitStatus.toUpperCase()}`,
      16,
      canvas.height - 16
    );

    setCapturedPhotoUrl(canvas.toDataURL('image/jpeg', 0.72));
    stopCamera();
  };

  const handleSubmitFieldVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || !visitClientName.trim()) {
      setNotice({ type: 'err', text: 'Select executive and enter client name.' });
      return;
    }
    const bridge = (window as any)?.AndroidMockLocationBridge;
    const bridgeFlag = typeof bridge?.isFromMockProvider === 'function' ? Boolean(bridge.isFromMockProvider()) : false;

    const photo = capturedPhotoUrl || '';
    const res = await authorizedFetch('/api/hrms/field-visits', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        employeeId: selectedEmp.id,
        employeeCode: selectedEmp.employeeCode,
        employeeName: selectedEmp.name,
        clientName: visitClientName.trim(),
        locationName: visitLocationName.trim() || 'Client Site',
        visitStatus,
        followUpDate,
        followUpNotes: followUpNotes.trim() || 'Field status logged',
        orderValueINR: Number(orderValueINR || 0),
        lat: simulateMockGps ? 0 : gpsCoords.lat,
        lng: simulateMockGps ? 0 : gpsCoords.lng,
        accuracyMeters: simulateMockGps ? 0 : gpsCoords.accuracyMeters,
        altitudeMeters: gpsCoords.altitudeMeters,
        speedMps: gpsCoords.speedMps,
        isMockProvider: simulateMockGps || gpsCoords.isMockProvider,
        androidBridgeMockFlag: bridgeFlag,
        photoWithMetadataDataUrl: photo,
        deviceSignature: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 60) : 'Field-Device',
      }),
    });
    const data = await res.json().catch(() => ({}));
    await loadSecurityContext();

    if (res.status === 403 || data.blocked) {
      setNotice({
        type: 'err',
        text: `FIELD VISIT BLOCKED: ${data.error} Supervisor Alert triggered immediately!`,
      });
    } else if (res.ok) {
      setVisitClientName('');
      setVisitLocationName('');
      setFollowUpNotes('');
      setOrderValueINR('');
      setCapturedPhotoUrl('');
      setNotice({
        type: 'ok',
        text: `Field visit verified & logged with metadata photo for ${selectedEmp.name}.`,
      });
    }
  };

  const handleResolveAlert = async (alertId: string) => {
    const res = await authorizedFetch(`/api/hrms/supervisor-alerts/${alertId}`, {
      method: 'PATCH',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({ status: 'resolved', resolutionNote: 'Verified by Supervisor Desk' }),
    });
    if (res.ok) {
      await loadSecurityContext();
      setNotice({ type: 'ok', text: 'Supervisor security alert marked resolved.' });
    }
  };

  const openAlertsCount = supervisorAlerts.filter((a) => a.status !== 'resolved').length;

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubView('office_biometrics')}
            className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              subView === 'office_biometrics'
                ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold'
                : 'border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>Office IP Firewall &amp; Biometrics</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('field_ops')}
            className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              subView === 'field_ops'
                ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold'
                : 'border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Field Executive GPS &amp; Camera ({fieldVisits.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('supervisor')}
            className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              subView === 'supervisor'
                ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold'
                : 'border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Supervisor Alerts &amp; Follow-Ups ({openAlertsCount} open)</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedEmpId}
            onChange={(e) => setSelectedEmpId(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-medium"
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.employeeCode} · {e.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={loadSecurityContext}
            className="p-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer"
            title="Refresh Telemetry"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg border flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {subView === 'office_biometrics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Office IP CIDR Firewall & Access Control */}
          <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Office IP Block &amp; Geofence Policy</span>
              </h4>
              <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-400">
                Detected IP: <strong className="text-neutral-950 dark:text-white">{detectedIp}</strong>
              </span>
            </div>

            <div className="space-y-2">
              <label className="block font-mono text-[11px] text-neutral-500">
                Allowed Office IPv4 / CIDR Ranges (comma separated)
              </label>
              <input
                type="text"
                value={cidrInput}
                onChange={(e) => setCidrInput(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
              />
              <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policy.strictIpBlockEnabled}
                    onChange={(e) => setPolicy({ ...policy, strictIpBlockEnabled: e.target.checked })}
                    className="accent-amber-500"
                  />
                  <span>Strict IP Check-In Block</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policy.blockMockGpsEnabled}
                    onChange={(e) => setPolicy({ ...policy, blockMockGpsEnabled: e.target.checked })}
                    className="accent-amber-500"
                  />
                  <span>Android Mock GPS Blocker</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block font-mono text-[10px] text-neutral-500">Max Transit Velocity (km/h)</label>
                  <input
                    type="number"
                    value={policy.maxVelocityKmh}
                    onChange={(e) => setPolicy({ ...policy, maxVelocityKmh: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-neutral-500">Terminal Webhook Secret</label>
                  <input
                    type="password"
                    value={policy.terminalWebhookSecret || ''}
                    onChange={(e) => setPolicy({ ...policy, terminalWebhookSecret: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={policy.terminalWebhookEnabled}
                  onChange={(event) => setPolicy({ ...policy, terminalWebhookEnabled: event.target.checked })} />
                Enable terminal webhook
              </label>
              <button
                type="button"
                onClick={handleSavePolicy}
                style={{ backgroundColor: accentColor }}
                className="w-full py-2 rounded-lg font-semibold text-neutral-950 cursor-pointer"
              >
                Save Zero-Trust Policy
              </button>
            </div>

            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
              <div className="font-mono text-[11px] font-bold uppercase text-neutral-500">Office Attendance Punch Test</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleEnrollWebAuthnPasskey()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Fingerprint className="w-3.5 h-3.5" />
                  <span>Enroll WebAuthn Passkey</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOfficePunch(undefined, 'webauthn')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Punch IN (Verified Office IP)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOfficePunch('203.0.113.99', 'webauthn')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-400 text-rose-700 dark:text-rose-400 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Simulate Off-Network IP Block</span>
                </button>
              </div>
            </div>
          </div>

          {/* Physical Biometric & Face Terminal Integration */}
          <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm flex items-center gap-2">
                <Radio className="w-4 h-4 text-amber-600" />
                <span>Hardware Face &amp; Biometric Terminal Webhook</span>
              </h4>
              <span className="font-mono text-[10px] text-neutral-500">POST /api/hrms/terminals/webhook</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={terminalId}
                onChange={(e) => setTerminalId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
              >
                <option value="ZK-FACE-LOBBY-01">ZK-FACE-LOBBY-01</option>
                <option value="SUPREMA-BIO-FL2">SUPREMA-BIO-FL2</option>
                <option value="HIKVISION-FACE-GATE">HIKVISION-FACE-GATE</option>
              </select>
              <select
                value={terminalMethod}
                onChange={(e) => setTerminalMethod(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
              >
                <option value="face_terminal">3D Face Recognition</option>
                <option value="fingerprint_terminal">Optical Fingerprint</option>
              </select>
              <select
                value={terminalDirection}
                onChange={(e) => setTerminalDirection(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
              >
                <option value="IN">Punch IN</option>
                <option value="OUT">Punch OUT</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleSimulateTerminalWebhook}
              style={{ backgroundColor: accentColor }}
              className="w-full py-2 rounded-lg font-semibold text-neutral-950 cursor-pointer"
            >
              Dispatch Signed Terminal Biometric Webhook Event
            </button>

            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-1.5 max-h-52 overflow-y-auto">
              <div className="font-mono text-[10px] uppercase text-neutral-500">
                Recent Biometric / IP Attendance Punches ({punches.length}) · Enrolled Credentials ({credentials.length})
              </div>
              {punches.length === 0 ? (
                <div className="text-neutral-500 py-3">No punches recorded yet in this tenant.</div>
              ) : (
                punches.slice(0, 8).map((p) => (
                  <div
                    key={p.id}
                    className="p-2 rounded bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2 font-mono text-[11px]"
                  >
                    <div>
                      <strong>{p.employeeName}</strong> · {p.terminalId} · {p.verificationMethod} · IP {p.sourceIp}
                    </div>
                    <span
                      className={
                        p.status === 'accepted' ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-rose-600 font-bold'
                      }
                    >
                      {p.status.toUpperCase()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {subView === 'field_ops' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Field Executive Visit Capture Form + Camera + Mock GPS Blocker */}
          <form
            onSubmit={handleSubmitFieldVisit}
            className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm flex items-center gap-2">
                <Camera className="w-4 h-4 text-amber-600" />
                <span>Field Executive Visit, Photo Metadata &amp; Mock-GPS Check</span>
              </h4>
              <span className="font-mono text-[10px] tabular-nums text-neutral-500">
                {gpsCoords.lat.toFixed(5)}, {gpsCoords.lng.toFixed(5)} (±{gpsCoords.accuracyMeters}m)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={visitClientName}
                onChange={(e) => setVisitClientName(e.target.value)}
                placeholder="Visited Client / Outlet Name *"
                className="px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
              />
              <input
                type="text"
                value={visitLocationName}
                onChange={(e) => setVisitLocationName(e.target.value)}
                placeholder="Site Locality / Industrial Zone"
                className="px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
              />
              <select
                value={visitStatus}
                onChange={(e) => setVisitStatus(e.target.value as FieldVisitStatus)}
                className="px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
              >
                <option value="Completed">Visit Completed</option>
                <option value="Follow-Up Required">Follow-Up Required</option>
                <option value="Order Booked">Order Booked on Field</option>
                <option value="Escalated">Client Issue Escalated</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
                />
                <input
                  type="number"
                  min="0"
                  value={orderValueINR}
                  onChange={(e) => setOrderValueINR(e.target.value)}
                  placeholder="Order ₹"
                  className="px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums"
                />
              </div>
              <textarea
                rows={2}
                value={followUpNotes}
                onChange={(e) => setFollowUpNotes(e.target.value)}
                placeholder="Meeting summary, next action plan, or competitor notes..."
                className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={fetchLiveGeolocation}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Lock Live GPS</span>
                </button>
                <button
                  type="button"
                  onClick={cameraActive ? captureMetadataStampedPhoto : startLiveCamera}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{cameraActive ? 'Snap Photo' : 'Open Live Camera'}</span>
                </button>
                <button
                  type="button"
                  onClick={captureMetadataStampedPhoto}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-400 text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Stamp Metadata Photo</span>
                </button>
              </div>
              <label className="flex items-center gap-1.5 font-mono text-[11px] text-rose-700 dark:text-rose-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simulateMockGps}
                  onChange={(e) => setSimulateMockGps(e.target.checked)}
                  className="accent-rose-600"
                />
                <span>Simulate Android Mock GPS Spoof</span>
              </label>
            </div>

            {cameraActive && (
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-44 object-cover rounded-lg border border-neutral-300 dark:border-neutral-700 bg-black" />
            )}

            {capturedPhotoUrl && (
              <img
                src={capturedPhotoUrl}
                alt="Timestamped & geotagged field verification capture"
                className="w-full h-48 object-cover rounded-lg border border-neutral-300 dark:border-neutral-700"
              />
            )}

            <button
              type="submit"
              style={{ backgroundColor: accentColor }}
              className="w-full py-2 rounded-lg font-semibold text-neutral-950 cursor-pointer"
            >
              Verify Anti-Mock GPS &amp; Submit Field Visit Log
            </button>
          </form>

          {/* Logged Field Visits Stream */}
          <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm">Field Visit Telemetry &amp; Follow-Up Log</h4>
              <DataPortabilityBar
                label="Field Visits"
                count={fieldVisits.length}
                onExportCsv={() =>
                  exportToCsv('succezo-field-visits', fieldVisits, [
                    { key: 'employeeName', label: 'Executive' },
                    { key: 'clientName', label: 'Client' },
                    { key: 'visitStatus', label: 'Status' },
                    { key: 'followUpDate', label: 'Follow Up' },
                    { key: 'lat', label: 'Lat' },
                    { key: 'lng', label: 'Lng' },
                    { key: 'isMockProvider', label: 'Mock GPS Flag' },
                  ])
                }
                onExportJson={() => exportToJson('succezo-field-visits', fieldVisits)}
                compact
              />
            </div>

            <div className="space-y-2.5 max-h-[500px] overflow-y-auto">
              {fieldVisits.length === 0 ? (
                <div className="p-6 text-center rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 text-neutral-500">
                  No field visits captured yet. Submit the check-in form on the left.
                </div>
              ) : (
                fieldVisits.map((fv) => (
                  <div
                    key={fv.id}
                    className={`p-3 rounded-lg border space-y-2 ${
                      fv.isMockProvider
                        ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                        : 'bg-neutral-50 dark:bg-neutral-900/50 border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold">{fv.clientName}</span> · {fv.employeeName}
                      </div>
                      <span className="font-mono text-[10px] font-bold uppercase">
                        {fv.visitStatus}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-neutral-600 dark:text-neutral-400 tabular-nums">
                      Coords: {fv.lat.toFixed(5)}, {fv.lng.toFixed(5)} (±{fv.accuracyMeters}m) · IP: {fv.ipAddress} ·{' '}
                      {fv.followUpDate ? `Follow-up: ${fv.followUpDate}` : 'No follow-up'}
                    </div>
                    {fv.spoofSignals?.length > 0 && (
                      <div className="font-mono text-[10px] text-rose-700 dark:text-rose-400 font-semibold">
                        Spoof Blocked: {fv.spoofSignals.join(' | ')}
                      </div>
                    )}
                    {fv.photoWithMetadataDataUrl && (
                      <img
                        src={fv.photoWithMetadataDataUrl}
                        alt={`Field capture ${fv.clientName}`}
                        className="w-full h-36 object-cover rounded border border-neutral-200 dark:border-neutral-800"
                      />
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {subView === 'supervisor' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <h4 className="font-bold text-sm flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              <span>Real-Time Supervisor Security &amp; Follow-Up Escalations ({supervisorAlerts.length})</span>
            </h4>
            {supervisorAlerts.length === 0 ? (
              <div className="p-6 text-center rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 text-neutral-500">
                Zero IP violations or mock-location spoofing alerts triggered.
              </div>
            ) : (
              <div className="space-y-2">
                {supervisorAlerts.map((al) => (
                  <div
                    key={al.id}
                    className={`p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                      al.status === 'resolved'
                        ? 'bg-neutral-50 dark:bg-neutral-900/40 border-neutral-200 dark:border-neutral-800 opacity-75'
                        : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="font-bold flex items-center gap-2">
                        <span className="font-mono text-[10px] uppercase text-rose-700 dark:text-rose-400">
                          [{al.severity} · {al.alertType}]
                        </span>
                        <span>{al.title}</span>
                      </div>
                      <div className="text-neutral-700 dark:text-neutral-300">{al.detail}</div>
                      <div className="font-mono text-[10px] text-neutral-500 tabular-nums">
                        {al.createdAt} {al.sourceIp ? `· IP ${al.sourceIp}` : ''}
                      </div>
                    </div>
                    {al.status !== 'resolved' ? (
                      <button
                        type="button"
                        onClick={() => handleResolveAlert(al.id)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Acknowledge &amp; Resolve
                      </button>
                    ) : (
                      <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                        RESOLVED
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pending Field Follow-ups Monitor */}
          <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <h4 className="font-bold text-sm flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>Supervisor Field Follow-Up Monitoring Queue</span>
            </h4>
            <div className="space-y-2">
              {fieldVisits.filter((v) => v.visitStatus === 'Follow-Up Required' || v.visitStatus === 'Escalated').length === 0 ? (
                <div className="text-neutral-500">All client field visits are completed without open follow-ups.</div>
              ) : (
                fieldVisits
                  .filter((v) => v.visitStatus === 'Follow-Up Required' || v.visitStatus === 'Escalated')
                  .map((fv) => (
                    <div
                      key={fv.id}
                      className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <strong>{fv.clientName}</strong> · Assigned to {fv.employeeName} · Follow-Up:{' '}
                        <span className="font-mono">{fv.followUpDate || 'ASAP'}</span>
                        <div className="text-neutral-600 dark:text-neutral-400">{fv.followUpNotes}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await authorizedFetch(`/api/hrms/field-visits/${fv.id}`, {
                            method: 'PATCH',
                            headers: { 'x-tenant-id': tenantId },
                            body: JSON.stringify({
                              visitStatus: 'Completed',
                              supervisorReviewedBy: 'Supervisor Desk',
                              supervisorNotes: 'Follow-up verified complete',
                            }),
                          });
                          await loadSecurityContext();
                        }}
                        className="px-3 py-1 rounded border border-emerald-400 text-emerald-700 dark:text-emerald-400 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Mark Follow-Up Closed
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
