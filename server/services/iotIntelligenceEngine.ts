import crypto from 'crypto';

// ============================================================================
// IoT (#30) — Device Registry, Telemetry, Predictive Maintenance, OTA & Twin Engine
// ============================================================================

export type IotDeviceStatus = 'provisioned' | 'online' | 'degraded' | 'offline' | 'decommissioned';
export type IotDataQualityFlag = 'valid' | 'clock_skew_adjusted' | 'out_of_range' | 'stale' | 'buffered_offline';
export type IotRolloutRing = 'canary' | 'pilot' | 'production';

export interface IotSiteLocation {
  id: string;
  tenantId: string;
  kind: 'site';
  name: string;
  code: string;
  region: string;
  address: string;
  timezone: string;
  edgeGatewayCount?: number;
  createdAt: string;
  [key: string]: unknown;
}

export interface IotEdgeGateway {
  id: string;
  tenantId: string;
  kind: 'edge_gateway';
  name: string;
  siteId: string;
  firmwareVersion: string;
  status: 'online' | 'buffering_offline' | 'degraded';
  storeAndForwardEnabled: boolean;
  offlineBufferCount: number;
  maxBufferCapacity: number;
  lastSyncAt: string;
  [key: string]: unknown;
}

export interface IotDeviceCertificate {
  serialNumber: string;
  thumbprintSha256: string;
  issuedAt: string;
  expiresAt: string;
  rotatedCount: number;
  status: 'active' | 'revoked';
}

export interface IotDigitalTwin {
  desired: Record<string, string | number | boolean>;
  reported: Record<string, string | number | boolean>;
  deltaKeys: string[];
  inSync: boolean;
  version: number;
  lastReconciledAt: string;
}

export interface IotDevice {
  id: string;
  tenantId: string;
  kind: 'device';
  deviceUid: string;
  name: string;
  deviceClass: 'environmental_sensor' | 'industrial_motor' | 'smart_kiosk' | 'access_controller' | 'edge_appliance';
  hardwareModel: string;
  bootloaderVersion: string;
  vendor: string;
  siteId: string;
  gatewayId?: string;
  rolloutRing: IotRolloutRing;
  firmwareVersion: string;
  previousFirmwareVersion?: string;
  status: IotDeviceStatus;
  healthScore: number; // 0..100
  batteryPercent?: number;
  signalRssiDbm?: number;
  lastHeartbeatAt: string;
  certificate: IotDeviceCertificate;
  metadata: Record<string, string>;
  twin: IotDigitalTwin;
  decommissionedAt?: string;
  decommissionReason?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface IotTelemetryEvent {
  id: string;
  tenantId: string;
  kind: 'telemetry';
  eventId: string;
  deviceId: string;
  siteId: string;
  gatewayId?: string;
  metric: string;
  value: number;
  unit: string;
  rawTimestamp: string;
  normalizedTimestamp: string;
  receivedAt: string;
  clockSkewSec: number;
  outOfOrder: boolean;
  bufferedAtEdge: boolean;
  qualityFlags: IotDataQualityFlag[];
  anomalyScoreZ?: number;
  isAnomaly: boolean;
  [key: string]: unknown;
}

export interface IotThresholdRule {
  id: string;
  tenantId: string;
  kind: 'threshold_rule';
  name: string;
  metric: string;
  deviceClass?: IotDevice['deviceClass'];
  operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq';
  thresholdValue: number;
  unit: string;
  severity: 'info' | 'warning' | 'critical';
  routeToChannel: string;
  routeToOwner: string;
  enabled: boolean;
  [key: string]: unknown;
}

export interface IotAlertRecord {
  id: string;
  tenantId: string;
  kind: 'alert';
  ruleId?: string;
  deviceId: string;
  siteId: string;
  metric: string;
  observedValue: number;
  unit: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  routedChannel: string;
  routedOwner: string;
  status: 'open' | 'acknowledged' | 'resolved';
  createdAt: string;
  [key: string]: unknown;
}

export interface IotMaintenanceRecommendation {
  id: string;
  tenantId: string;
  kind: 'maintenance_recommendation';
  deviceId: string;
  siteId: string;
  metric: string;
  predictedFailureHorizonDays: number;
  confidencePercent: number;
  anomalyCount: number;
  rationale: string;
  recommendedAction: string;
  status: 'pending_operator_confirmation' | 'confirmed_ticket_created' | 'dismissed';
  confirmedBy?: string;
  confirmedAt?: string;
  maintenanceTicketId?: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface IotMaintenanceTicket {
  id: string;
  tenantId: string;
  kind: 'maintenance_ticket';
  deviceId: string;
  siteId: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  source: 'manual' | 'threshold_alert' | 'predictive_confirmed';
  recommendationId?: string;
  operatorConfirmedBy?: string;
  assignedTo: string;
  status: 'open' | 'in_progress' | 'completed';
  crossModuleEventId?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface IotFirmwareArtifact {
  id: string;
  tenantId: string;
  kind: 'firmware_artifact';
  version: string;
  compatibleModels: string[];
  minBootloaderVersion: string;
  sha256Digest: string;
  signature: string;
  signedByKeyId: string;
  signatureVerified: boolean;
  releaseNotes: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface IotFirmwareRollout {
  id: string;
  tenantId: string;
  kind: 'firmware_rollout';
  artifactId: string;
  targetVersion: string;
  currentRing: IotRolloutRing;
  completedRings: IotRolloutRing[];
  minFleetHealthPercent: number;
  status: 'staged' | 'rolling_out' | 'paused_health_gate' | 'completed' | 'rolled_back';
  affectedDeviceIds: string[];
  incompatibleDeviceIds: string[];
  lastGateHealthPercent: number;
  rollbackReason?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface IotCommandRecord {
  id: string;
  tenantId: string;
  kind: 'device_command';
  deviceId: string;
  commandName: string;
  parameters: Record<string, string | number | boolean>;
  impactLevel: 'safe' | 'elevated' | 'high_impact';
  operatorConfirmed: boolean;
  issuedBy: string;
  status: 'queued' | 'executing' | 'succeeded' | 'failed' | 'blocked_policy';
  exitCode?: number;
  resultMessage?: string;
  latencyMs?: number;
  issuedAt: string;
  completedAt?: string;
  [key: string]: unknown;
}

export interface IotTenantSettings {
  id: string;
  tenantId: string;
  kind: 'iot_settings';
  retentionDays: number;
  maxClockSkewSec: number;
  defaultFleetHealthGatePercent: number;
  safeCommandAllowlist: Record<string, string[]>;
  highImpactCommands: string[];
  maxCommandsPerDevicePerMinute: number;
  updatedAt: string;
  [key: string]: unknown;
}

// ============================================================================
// Cryptographic Helpers, Timestamp Normalization & Telemetry Analytics
// ============================================================================

const FIRMWARE_SIGNING_SALT = process.env.IOT_FIRMWARE_SIGNING_KEY || 'succezo-iot-ota-verify-v1';

export function generateIotId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}

export function issueDeviceCertificate(deviceUid: string, prevRotated = 0): IotDeviceCertificate {
  const now = new Date();
  const expires = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
  const serialNumber = `CERT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const thumbprintSha256 = crypto
    .createHash('sha256')
    .update(`${deviceUid}:${serialNumber}:${now.toISOString()}`)
    .digest('hex');
  return {
    serialNumber,
    thumbprintSha256,
    issuedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    rotatedCount: prevRotated,
    status: 'active',
  };
}

export function computeFirmwareSignature(version: string, sha256Digest: string, keyId: string): string {
  return crypto
    .createHmac('sha256', FIRMWARE_SIGNING_SALT)
    .update(`${version}:${sha256Digest}:${keyId}`)
    .digest('hex');
}

export function verifyFirmwareArtifactSignature(artifact: {
  version: string;
  sha256Digest: string;
  signature: string;
  signedByKeyId: string;
}): boolean {
  if (!artifact.sha256Digest || artifact.sha256Digest.length < 32) return false;
  if (!artifact.signature || !artifact.signedByKeyId) return false;
  const expected = computeFirmwareSignature(artifact.version, artifact.sha256Digest, artifact.signedByKeyId);
  try {
    return crypto.timingSafeEqual(Buffer.from(artifact.signature, 'utf8'), Buffer.from(expected, 'utf8'));
  } catch {
    return false;
  }
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function normalizeTelemetryTimestamp(
  rawTs: string | number | undefined,
  maxClockSkewSec: number,
  bufferedAtEdge = false
): {
  rawTimestamp: string;
  normalizedTimestamp: string;
  receivedAt: string;
  clockSkewSec: number;
  skewAdjusted: boolean;
} {
  const nowMs = Date.now();
  const receivedAt = new Date(nowMs).toISOString();
  let parsedMs = nowMs;
  let rawStr = receivedAt;

  if (typeof rawTs === 'number' && Number.isFinite(rawTs)) {
    parsedMs = rawTs < 1e12 ? rawTs * 1000 : rawTs;
    rawStr = new Date(parsedMs).toISOString();
  } else if (typeof rawTs === 'string' && rawTs.trim()) {
    rawStr = rawTs.trim();
    const numeric = Number(rawStr);
    if (Number.isFinite(numeric) && /^\d+(\.\d+)?$/.test(rawStr)) {
      parsedMs = numeric < 1e12 ? numeric * 1000 : numeric;
    } else {
      const p = Date.parse(rawStr);
      if (Number.isFinite(p)) parsedMs = p;
    }
  }

  const clockSkewSec = Math.round((parsedMs - nowMs) / 1000);
  const maxOfflineBufferAgeSec = 30 * 24 * 3600;
  const skewAdjusted = bufferedAtEdge
    ? clockSkewSec > maxClockSkewSec || clockSkewSec < -maxOfflineBufferAgeSec
    : Math.abs(clockSkewSec) > maxClockSkewSec;
  const normalizedMs = skewAdjusted ? nowMs : parsedMs;

  return {
    rawTimestamp: rawStr,
    normalizedTimestamp: new Date(normalizedMs).toISOString(),
    receivedAt,
    clockSkewSec,
    skewAdjusted,
  };
}

export function evaluateZScoreAnomaly(
  historyValues: number[],
  currentValue: number
): { zScore: number; isAnomaly: boolean } {
  if (historyValues.length < 3) {
    return { zScore: 0, isAnomaly: false };
  }
  const mean = historyValues.reduce((s, v) => s + v, 0) / historyValues.length;
  const variance =
    historyValues.reduce((s, v) => s + (v - mean) * (v - mean), 0) / historyValues.length;
  const stdDev = Math.sqrt(variance);
  if (stdDev < 1e-6) {
    const diff = Math.abs(currentValue - mean);
    return { zScore: diff > 0 ? 4.0 : 0, isAnomaly: diff > Math.max(1, Math.abs(mean) * 0.15) };
  }
  const z = (currentValue - mean) / stdDev;
  return {
    zScore: Math.round(z * 100) / 100,
    isAnomaly: Math.abs(z) >= 2.2,
  };
}

export function evaluateThresholdCondition(
  operator: IotThresholdRule['operator'],
  value: number,
  threshold: number
): boolean {
  switch (operator) {
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
    case 'eq':
      return value === threshold;
    default:
      return false;
  }
}

export function computeDigitalTwinDelta(
  desired: Record<string, string | number | boolean>,
  reported: Record<string, string | number | boolean>
): { deltaKeys: string[]; inSync: boolean } {
  const deltaKeys: string[] = [];
  for (const [key, val] of Object.entries(desired)) {
    if (reported[key] !== val) {
      deltaKeys.push(key);
    }
  }
  return { deltaKeys, inSync: deltaKeys.length === 0 };
}

export function aggregateTelemetrySeries(
  events: IotTelemetryEvent[],
  deviceId?: string,
  metric?: string
): Array<{
  deviceId: string;
  metric: string;
  unit: string;
  count: number;
  min: number;
  max: number;
  avg: number;
  p95: number;
  anomalyCount: number;
  latestValue: number;
  latestTimestamp: string;
}> {
  const filtered = events.filter(
    (e) => (!deviceId || e.deviceId === deviceId) && (!metric || e.metric === metric)
  );
  const groups = new Map<string, IotTelemetryEvent[]>();
  for (const ev of filtered) {
    const key = `${ev.deviceId}::${ev.metric}`;
    const arr = groups.get(key) || [];
    arr.push(ev);
    groups.set(key, arr);
  }

  const results: Array<{
    deviceId: string;
    metric: string;
    unit: string;
    count: number;
    min: number;
    max: number;
    avg: number;
    p95: number;
    anomalyCount: number;
    latestValue: number;
    latestTimestamp: string;
  }> = [];

  for (const list of groups.values()) {
    const sortedByTime = list.slice().sort((a, b) => a.normalizedTimestamp.localeCompare(b.normalizedTimestamp));
    const vals = list.map((e) => e.value).sort((a, b) => a - b);
    const sum = vals.reduce((s, v) => s + v, 0);
    const p95Idx = Math.min(vals.length - 1, Math.floor(vals.length * 0.95));
    const latest = sortedByTime[sortedByTime.length - 1];
    results.push({
      deviceId: latest.deviceId,
      metric: latest.metric,
      unit: latest.unit,
      count: vals.length,
      min: vals[0],
      max: vals[vals.length - 1],
      avg: Math.round((sum / vals.length) * 100) / 100,
      p95: vals[p95Idx],
      anomalyCount: list.filter((e) => e.isAnomaly).length,
      latestValue: latest.value,
      latestTimestamp: latest.normalizedTimestamp,
    });
  }
  return results;
}

export function evaluatePredictiveMaintenance(params: {
  device: IotDevice;
  metric: string;
  recentEvents: IotTelemetryEvent[];
}): {
  shouldRecommend: boolean;
  confidencePercent: number;
  predictedFailureHorizonDays: number;
  rationale: string;
  recommendedAction: string;
} {
  const anomalyEvents = params.recentEvents.filter((e) => e.isAnomaly);
  const latest = params.recentEvents[params.recentEvents.length - 1];
  if (anomalyEvents.length === 0 && params.device.healthScore >= 75) {
    return {
      shouldRecommend: false,
      confidencePercent: 18,
      predictedFailureHorizonDays: 90,
      rationale: 'Telemetry remains within nominal operating bands.',
      recommendedAction: 'No intervention required.',
    };
  }

  const confidencePercent = Math.min(
    97,
    Math.max(58, 52 + anomalyEvents.length * 14 + (params.device.healthScore < 75 ? 18 : 0))
  );
  const horizonDays = Math.max(2, 21 - anomalyEvents.length * 4 - (params.device.healthScore < 70 ? 6 : 0));
  return {
    shouldRecommend: true,
    confidencePercent,
    predictedFailureHorizonDays: horizonDays,
    rationale: `Detected ${anomalyEvents.length} statistical anomalies on "${params.metric}" (latest ${latest?.value ?? 'n/a'} ${latest?.unit ?? ''}) with device health ${params.device.healthScore}/100.`,
    recommendedAction: `Schedule preventive inspection and bearing/sensor recalibration for ${params.device.name} within ${horizonDays} days.`,
  };
}
