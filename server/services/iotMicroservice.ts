import { Router } from 'express';
import crypto from 'crypto';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  aggregateTelemetrySeries,
  compareSemver,
  computeDigitalTwinDelta,
  computeFirmwareSignature,
  evaluatePredictiveMaintenance,
  evaluateThresholdCondition,
  evaluateZScoreAnomaly,
  generateIotId,
  IotAlertRecord,
  IotCommandRecord,
  IotDataQualityFlag,
  IotDevice,
  IotEdgeGateway,
  IotFirmwareArtifact,
  IotFirmwareRollout,
  IotMaintenanceRecommendation,
  IotMaintenanceTicket,
  IotRolloutRing,
  IotSiteLocation,
  IotTelemetryEvent,
  IotTenantSettings,
  IotThresholdRule,
  issueDeviceCertificate,
  normalizeTelemetryTimestamp,
  verifyFirmwareArtifactSignature,
} from './iotIntelligenceEngine';

// ============================================================================
// IoT (#30) — Isolated Microservice Router (`/api/services/iot/*`)
// Single-owner bucket: `iotData` (owned by `inventory-procurement` manifest)
// ============================================================================

const commandRateBuckets = new Map<string, number[]>();

function listIotKind<T extends { id: string; tenantId: string; kind: string }>(
  tenantId: string,
  kind: string
): T[] {
  return persistence.listByTenant<T>('iotData', tenantId).filter((r) => r.kind === kind);
}

function getIotRecord<T extends { id: string; tenantId: string }>(
  tenantId: string,
  id: string
): T | null {
  const rec = persistence.getInTenant<T>('iotData', tenantId, id);
  if (!rec || rec.tenantId !== tenantId) return null;
  return rec;
}

function getOrInitIotSettings(tenantId: string): IotTenantSettings {
  const id = `iot-settings-${tenantId}`;
  const existing = getIotRecord<IotTenantSettings>(tenantId, id);
  if (existing && existing.kind === 'iot_settings') return existing;
  const settings: IotTenantSettings = {
    id,
    tenantId,
    kind: 'iot_settings',
    retentionDays: 90,
    maxClockSkewSec: 120,
    defaultFleetHealthGatePercent: 85,
    safeCommandAllowlist: {
      environmental_sensor: ['ping', 'calibrate_sensor', 'set_sampling_interval', 'soft_reboot'],
      industrial_motor: ['ping', 'run_diagnostics', 'throttle_rpm', 'safe_stop', 'soft_reboot'],
      smart_kiosk: ['ping', 'refresh_config', 'clear_cache', 'soft_reboot', 'factory_reset'],
      access_controller: ['ping', 'sync_access_list', 'unlock_pulse', 'soft_reboot'],
      edge_appliance: ['ping', 'flush_offline_buffer', 'sync_twin', 'soft_reboot'],
    },
    highImpactCommands: ['safe_stop', 'factory_reset', 'unlock_pulse'],
    maxCommandsPerDevicePerMinute: 10,
    updatedAt: new Date().toISOString(),
  };
  persistence.upsertInTenant('iotData', settings);
  return settings;
}

function ensureSeededIotData(tenantId: string): void {
  getOrInitIotSettings(tenantId);
  if (listIotKind<IotDevice>(tenantId, 'device').length > 0) return;

  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  // 1. Sites & Locations
  const siteA: IotSiteLocation = {
    id: `iotsite-${tenantId}-blr`,
    tenantId,
    kind: 'site',
    name: 'Bengaluru Cold-Chain Hub',
    code: 'BLR-HUB-01',
    region: 'IN-South',
    address: 'Peenya Industrial Area, Phase 3, Bengaluru',
    timezone: 'Asia/Kolkata',
    createdAt: nowIso,
  };
  const siteB: IotSiteLocation = {
    id: `iotsite-${tenantId}-mum`,
    tenantId,
    kind: 'site',
    name: 'Mumbai Retail Flagship & Kiosk Wing',
    code: 'MUM-FLG-02',
    region: 'IN-West',
    address: 'Bandra Kurla Complex, Mumbai',
    timezone: 'Asia/Kolkata',
    createdAt: nowIso,
  };
  persistence.upsertInTenant('iotData', siteA);
  persistence.upsertInTenant('iotData', siteB);

  // 2. Edge Gateway (Store-and-Forward + Offline Buffering)
  const gw1: IotEdgeGateway = {
    id: `iotgw-${tenantId}-edge1`,
    tenantId,
    kind: 'edge_gateway',
    name: 'Peenya Edge Gateway #1',
    siteId: siteA.id,
    firmwareVersion: '3.2.0',
    status: 'online',
    storeAndForwardEnabled: true,
    offlineBufferCount: 14,
    maxBufferCapacity: 5000,
    lastSyncAt: nowIso,
  };
  persistence.upsertInTenant('iotData', gw1);

  // 3. Registered Devices (Canary, Pilot, Production rings + Digital Twins + Certs)
  const dev1: IotDevice = {
    id: `iotdev-${tenantId}-motor1`,
    tenantId,
    kind: 'device',
    deviceUid: 'DEV-MTR-9001',
    name: 'Chiller Compressor Motor A1',
    deviceClass: 'industrial_motor',
    hardwareModel: 'IND-MTR-X4',
    bootloaderVersion: '2.1.0',
    vendor: 'Siemens-Edge',
    siteId: siteA.id,
    gatewayId: gw1.id,
    rolloutRing: 'canary',
    firmwareVersion: '2.4.0',
    status: 'online',
    healthScore: 94,
    signalRssiDbm: -58,
    lastHeartbeatAt: nowIso,
    certificate: issueDeviceCertificate('DEV-MTR-9001', 1),
    metadata: { bay: 'Cold-Room-01', assetTag: 'AST-CH-01', criticality: 'high' },
    twin: {
      desired: { samplingSec: 30, maxTempC: 72, diagnosticMode: false },
      reported: { samplingSec: 30, maxTempC: 72, diagnosticMode: false },
      deltaKeys: [],
      inSync: true,
      version: 3,
      lastReconciledAt: nowIso,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const dev2: IotDevice = {
    id: `iotdev-${tenantId}-temp1`,
    tenantId,
    kind: 'device',
    deviceUid: 'DEV-TMP-4102',
    name: 'Cold-Vault Temperature Sensor B2',
    deviceClass: 'environmental_sensor',
    hardwareModel: 'ENV-PRO-S2',
    bootloaderVersion: '2.0.0',
    vendor: 'Sensirion',
    siteId: siteA.id,
    gatewayId: gw1.id,
    rolloutRing: 'pilot',
    firmwareVersion: '2.4.0',
    status: 'online',
    healthScore: 98,
    batteryPercent: 87,
    signalRssiDbm: -62,
    lastHeartbeatAt: nowIso,
    certificate: issueDeviceCertificate('DEV-TMP-4102', 0),
    metadata: { bay: 'Vault-B2', calibrationDue: '2027-02-15' },
    twin: {
      desired: { samplingSec: 60, alertLed: true },
      reported: { samplingSec: 120, alertLed: true },
      deltaKeys: ['samplingSec'],
      inSync: false,
      version: 2,
      lastReconciledAt: nowIso,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const dev3: IotDevice = {
    id: `iotdev-${tenantId}-kiosk1`,
    tenantId,
    kind: 'device',
    deviceUid: 'DEV-KSK-7703',
    name: 'BKC Self-Checkout Kiosk #3',
    deviceClass: 'smart_kiosk',
    hardwareModel: 'KSK-PRO-G3',
    bootloaderVersion: '1.8.0',
    vendor: 'Zebra-Retail',
    siteId: siteB.id,
    rolloutRing: 'production',
    firmwareVersion: '2.3.5',
    status: 'online',
    healthScore: 91,
    signalRssiDbm: -51,
    lastHeartbeatAt: nowIso,
    certificate: issueDeviceCertificate('DEV-KSK-7703', 2),
    metadata: { lane: 'Express-03', displaySize: '27in' },
    twin: {
      desired: { kioskMode: 'checkout', brightness: 85 },
      reported: { kioskMode: 'checkout', brightness: 85 },
      deltaKeys: [],
      inSync: true,
      version: 5,
      lastReconciledAt: nowIso,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('iotData', dev1);
  persistence.upsertInTenant('iotData', dev2);
  persistence.upsertInTenant('iotData', dev3);

  // 4. Baseline Telemetry (for Z-score anomaly detection & aggregation)
  const baselineTemps = [61.2, 62.0, 61.8, 62.4, 61.9];
  baselineTemps.forEach((val, idx) => {
    const ts = new Date(now - (baselineTemps.length - idx) * 60_000).toISOString();
    const ev: IotTelemetryEvent = {
      id: `iottel-${tenantId}-seed-${idx}`,
      tenantId,
      kind: 'telemetry',
      eventId: `seed-evt-${tenantId}-${idx}`,
      deviceId: dev1.id,
      siteId: siteA.id,
      gatewayId: gw1.id,
      metric: 'motor_temp_c',
      value: val,
      unit: '°C',
      rawTimestamp: ts,
      normalizedTimestamp: ts,
      receivedAt: ts,
      clockSkewSec: 0,
      outOfOrder: false,
      bufferedAtEdge: false,
      qualityFlags: ['valid'],
      anomalyScoreZ: 0,
      isAnomaly: false,
    };
    persistence.upsertInTenant('iotData', ev);
  });

  // 5. Threshold Rule
  const rule1: IotThresholdRule = {
    id: `iotrule-${tenantId}-overtemp`,
    tenantId,
    kind: 'threshold_rule',
    name: 'Chiller Motor Over-Temperature Alert',
    metric: 'motor_temp_c',
    deviceClass: 'industrial_motor',
    operator: 'gt',
    thresholdValue: 75,
    unit: '°C',
    severity: 'critical',
    routeToChannel: 'ops-pager-facilities',
    routeToOwner: 'Plant Reliability Lead',
    enabled: true,
  };
  persistence.upsertInTenant('iotData', rule1);

  // 6. Signed Firmware Artifact
  const sha = crypto.createHash('sha256').update('firmware-v2.5.0-ind-mtr-x4-binary').digest('hex');
  const keyId = 'kms-ota-prod-2026';
  const fw1: IotFirmwareArtifact = {
    id: `iotfw-${tenantId}-250`,
    tenantId,
    kind: 'firmware_artifact',
    version: '2.5.0',
    compatibleModels: ['IND-MTR-X4', 'ENV-PRO-S2'],
    minBootloaderVersion: '2.0.0',
    sha256Digest: sha,
    signature: computeFirmwareSignature('2.5.0', sha, keyId),
    signedByKeyId: keyId,
    signatureVerified: true,
    releaseNotes: 'Hardened TLS 1.3 mTLS session resumption and improved vibration telemetry precision.',
    createdAt: nowIso,
  };
  persistence.upsertInTenant('iotData', fw1);
}

export function attachIotMicroserviceRoutes(router: Router): void {
  // Overview & Device/Site Dashboard
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededIotData(tenantId);

    const settings = getOrInitIotSettings(tenantId);
    const sites = listIotKind<IotSiteLocation>(tenantId, 'site');
    const gateways = listIotKind<IotEdgeGateway>(tenantId, 'edge_gateway');
    const devices = listIotKind<IotDevice>(tenantId, 'device');
    const telemetry = listIotKind<IotTelemetryEvent>(tenantId, 'telemetry').sort((a, b) =>
      b.normalizedTimestamp.localeCompare(a.normalizedTimestamp)
    );
    const rules = listIotKind<IotThresholdRule>(tenantId, 'threshold_rule');
    const alerts = listIotKind<IotAlertRecord>(tenantId, 'alert').sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const recommendations = listIotKind<IotMaintenanceRecommendation>(
      tenantId,
      'maintenance_recommendation'
    ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const maintenanceTickets = listIotKind<IotMaintenanceTicket>(tenantId, 'maintenance_ticket').sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    );
    const firmwareArtifacts = listIotKind<IotFirmwareArtifact>(tenantId, 'firmware_artifact');
    const rollouts = listIotKind<IotFirmwareRollout>(tenantId, 'firmware_rollout');
    const commands = listIotKind<IotCommandRecord>(tenantId, 'device_command').sort((a, b) =>
      b.issuedAt.localeCompare(a.issuedAt)
    );

    const activeDevices = devices.filter((d) => d.status !== 'decommissioned');
    const healthyCount = activeDevices.filter((d) => d.status === 'online' && d.healthScore >= 80).length;
    const fleetHealthPercent =
      activeDevices.length > 0 ? Math.round((healthyCount / activeDevices.length) * 1000) / 10 : 100;

    const siteRollups = sites.map((s) => {
      const siteDevs = devices.filter((d) => d.siteId === s.id);
      const siteGws = gateways.filter((g) => g.siteId === s.id);
      const siteAlerts = alerts.filter((a) => a.siteId === s.id && a.status === 'open');
      return {
        ...s,
        deviceCount: siteDevs.length,
        onlineCount: siteDevs.filter((d) => d.status === 'online').length,
        gatewayCount: siteGws.length,
        openAlertCount: siteAlerts.length,
        avgHealthScore:
          siteDevs.length > 0
            ? Math.round(siteDevs.reduce((sum, d) => sum + d.healthScore, 0) / siteDevs.length)
            : 100,
      };
    });

    return res.json({
      ok: true,
      tenantId,
      settings,
      sites: siteRollups,
      gateways,
      devices,
      telemetry: telemetry.slice(0, 80),
      aggregations: aggregateTelemetrySeries(telemetry),
      rules,
      alerts,
      recommendations,
      maintenanceTickets,
      firmwareArtifacts,
      rollouts,
      commands: commands.slice(0, 50),
      summary: {
        totalDevices: devices.length,
        onlineDevices: devices.filter((d) => d.status === 'online').length,
        decommissionedDevices: devices.filter((d) => d.status === 'decommissioned').length,
        fleetHealthPercent,
        totalSites: sites.length,
        edgeGateways: gateways.length,
        bufferedEventsAtEdge: gateways.reduce((s, g) => s + (g.offlineBufferCount || 0), 0),
        openAlerts: alerts.filter((a) => a.status === 'open').length,
        pendingRecommendations: recommendations.filter((r) => r.status === 'pending_operator_confirmation').length,
        openMaintenanceTickets: maintenanceTickets.filter((t) => t.status !== 'completed').length,
        twinsOutOfSync: devices.filter((d) => d.status !== 'decommissioned' && !d.twin?.inSync).length,
      },
    });
  });

  // ==========================================================================
  // SUBMODULE 1: `iot.registry` — Sites, Gateways, Provisioning, Cert Rotation, Metadata, Decommission, Digital Twin
  // ==========================================================================

  router.post(
    '/sites',
    requireModuleEntitlement('iot', 'iot.registry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Site name is required.' });
      const site: IotSiteLocation = {
        id: generateIotId('iotsite'),
        tenantId,
        kind: 'site',
        name,
        code: String(body.code || `SITE-${Date.now().toString().slice(-4)}`).toUpperCase(),
        region: String(body.region || 'Global'),
        address: String(body.address || 'Unassigned location'),
        timezone: String(body.timezone || 'UTC'),
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('iotData', site);
      return res.status(201).json({ ok: true, site });
    }
  );

  router.post(
    '/gateways',
    requireModuleEntitlement('iot', 'iot.registry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const siteId = String(body.siteId || '').trim();
      if (!name || !siteId) return res.status(400).json({ error: 'name and siteId are required.' });
      const gw: IotEdgeGateway = {
        id: generateIotId('iotgw'),
        tenantId,
        kind: 'edge_gateway',
        name,
        siteId,
        firmwareVersion: String(body.firmwareVersion || '3.2.0'),
        status: 'online',
        storeAndForwardEnabled: body.storeAndForwardEnabled !== false,
        offlineBufferCount: Math.max(0, Number(body.offlineBufferCount || 0)),
        maxBufferCapacity: Math.max(100, Number(body.maxBufferCapacity || 5000)),
        lastSyncAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('iotData', gw);
      return res.status(201).json({ ok: true, gateway: gw });
    }
  );

  router.post(
    '/devices',
    requireModuleEntitlement('iot', 'iot.registry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const deviceUid = String(body.deviceUid || `DEV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`).trim();
      if (!name) return res.status(400).json({ error: 'Device name is required.' });

      const duplicateUid = listIotKind<IotDevice>(tenantId, 'device').find(
        (d) => d.deviceUid.toLowerCase() === deviceUid.toLowerCase()
      );
      if (duplicateUid) {
        return res.status(409).json({ code: 'DUPLICATE_DEVICE_IDENTITY', error: `Device UID "${deviceUid}" already exists.` });
      }

      const sites = listIotKind<IotSiteLocation>(tenantId, 'site');
      const siteId = String(body.siteId || sites[0]?.id || 'default-site');
      const nowIso = new Date().toISOString();
      const device: IotDevice = {
        id: generateIotId('iotdev'),
        tenantId,
        kind: 'device',
        deviceUid,
        name,
        deviceClass: [
          'environmental_sensor',
          'industrial_motor',
          'smart_kiosk',
          'access_controller',
          'edge_appliance',
        ].includes(body.deviceClass)
          ? body.deviceClass
          : 'environmental_sensor',
        hardwareModel: String(body.hardwareModel || 'ENV-PRO-S2'),
        bootloaderVersion: String(body.bootloaderVersion || '2.0.0'),
        vendor: String(body.vendor || 'Generic-IoT'),
        siteId,
        gatewayId: typeof body.gatewayId === 'string' && body.gatewayId.trim() ? body.gatewayId.trim() : undefined,
        rolloutRing: ['canary', 'pilot', 'production'].includes(body.rolloutRing)
          ? body.rolloutRing
          : 'canary',
        firmwareVersion: String(body.firmwareVersion || '2.4.0'),
        status: 'online',
        healthScore: Number.isFinite(Number(body.healthScore)) ? Math.max(0, Math.min(100, Number(body.healthScore))) : 100,
        batteryPercent: body.batteryPercent !== undefined ? Number(body.batteryPercent) : undefined,
        signalRssiDbm: body.signalRssiDbm !== undefined ? Number(body.signalRssiDbm) : -60,
        lastHeartbeatAt: nowIso,
        certificate: issueDeviceCertificate(deviceUid, 0),
        metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
        twin: {
          desired: { samplingSec: 60 },
          reported: { samplingSec: 60 },
          deltaKeys: [],
          inSync: true,
          version: 1,
          lastReconciledAt: nowIso,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('iotData', device);
      return res.status(201).json({ ok: true, device });
    }
  );

  router.patch(
    '/devices/:deviceId',
    requireModuleEntitlement('iot', 'iot.registry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const dev = getIotRecord<IotDevice>(tenantId, String(req.params.deviceId || ''));
      if (!dev || dev.kind !== 'device') return res.status(404).json({ error: 'Device not found.' });
      const body = req.body || {};
      const updated: IotDevice = {
        ...dev,
        name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : dev.name,
        siteId: typeof body.siteId === 'string' && body.siteId.trim() ? body.siteId.trim() : dev.siteId,
        rolloutRing: ['canary', 'pilot', 'production'].includes(body.rolloutRing) ? body.rolloutRing : dev.rolloutRing,
        healthScore: Number.isFinite(Number(body.healthScore))
          ? Math.max(0, Math.min(100, Number(body.healthScore)))
          : dev.healthScore,
        status: ['provisioned', 'online', 'degraded', 'offline'].includes(body.status) ? body.status : dev.status,
        metadata: body.metadata && typeof body.metadata === 'object' ? { ...dev.metadata, ...body.metadata } : dev.metadata,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('iotData', updated);
      return res.json({ ok: true, device: updated });
    }
  );

  router.post(
    '/devices/:deviceId/rotate-certificate',
    requireModuleEntitlement('iot', 'iot.registry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const dev = getIotRecord<IotDevice>(tenantId, String(req.params.deviceId || ''));
      if (!dev || dev.kind !== 'device') return res.status(404).json({ error: 'Device not found.' });
      if (dev.status === 'decommissioned') {
        return res.status(409).json({ code: 'DEVICE_DECOMMISSIONED', error: 'Cannot rotate certificate on decommissioned device.' });
      }
      const previousSerial = dev.certificate.serialNumber;
      const newCert = issueDeviceCertificate(dev.deviceUid, (dev.certificate.rotatedCount || 0) + 1);
      const updated: IotDevice = {
        ...dev,
        certificate: newCert,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('iotData', updated);
      return res.json({ ok: true, previousSerial, certificate: newCert, device: updated });
    }
  );

  router.post(
    '/devices/:deviceId/decommission',
    requireModuleEntitlement('iot', 'iot.registry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const dev = getIotRecord<IotDevice>(tenantId, String(req.params.deviceId || ''));
      if (!dev || dev.kind !== 'device') return res.status(404).json({ error: 'Device not found.' });
      const nowIso = new Date().toISOString();
      const updated: IotDevice = {
        ...dev,
        status: 'decommissioned',
        certificate: { ...dev.certificate, status: 'revoked' },
        decommissionedAt: nowIso,
        decommissionReason: String(req.body?.reason || 'End of hardware lifecycle'),
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('iotData', updated);
      return res.json({ ok: true, device: updated });
    }
  );

  // Digital Twin desired update & state reconciliation
  router.put(
    '/devices/:deviceId/twin/desired',
    requireModuleEntitlement('iot', 'iot.registry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const dev = getIotRecord<IotDevice>(tenantId, String(req.params.deviceId || ''));
      if (!dev || dev.kind !== 'device') return res.status(404).json({ error: 'Device not found.' });
      const desiredPatch = req.body?.desired && typeof req.body.desired === 'object' ? req.body.desired : {};
      const nextDesired = { ...dev.twin.desired, ...desiredPatch };
      const { deltaKeys, inSync } = computeDigitalTwinDelta(nextDesired, dev.twin.reported);
      const updated: IotDevice = {
        ...dev,
        twin: {
          ...dev.twin,
          desired: nextDesired,
          deltaKeys,
          inSync,
          version: (dev.twin.version || 1) + 1,
        },
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('iotData', updated);
      return res.json({ ok: true, twin: updated.twin, device: updated });
    }
  );

  router.post(
    '/devices/:deviceId/twin/reconcile',
    requireModuleEntitlement('iot', 'iot.registry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const dev = getIotRecord<IotDevice>(tenantId, String(req.params.deviceId || ''));
      if (!dev || dev.kind !== 'device') return res.status(404).json({ error: 'Device not found.' });
      const nowIso = new Date().toISOString();
      const nextReported =
        req.body?.reported && typeof req.body.reported === 'object'
          ? { ...dev.twin.reported, ...req.body.reported }
          : { ...dev.twin.reported, ...dev.twin.desired };
      const { deltaKeys, inSync } = computeDigitalTwinDelta(dev.twin.desired, nextReported);
      const updated: IotDevice = {
        ...dev,
        twin: {
          ...dev.twin,
          reported: nextReported,
          deltaKeys,
          inSync,
          version: (dev.twin.version || 1) + 1,
          lastReconciledAt: nowIso,
        },
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('iotData', updated);
      return res.json({ ok: true, twin: updated.twin, device: updated });
    }
  );

  // ==========================================================================
  // SUBMODULE 2: `iot.telemetry` — Ingest, Store-and-Forward Buffer Flush, Dedup, Out-of-Order, Clock-Skew, Anomaly, Aggregation, Retention
  // ==========================================================================

  router.post(
    '/telemetry/ingest',
    requireModuleEntitlement('iot', 'iot.telemetry'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const settings = getOrInitIotSettings(tenantId);
      const body = req.body || {};
      const items: any[] = Array.isArray(body.events) ? body.events : [body];

      const existingTelemetry = listIotKind<IotTelemetryEvent>(tenantId, 'telemetry');
      const seenEventIds = new Set(existingTelemetry.map((e) => e.eventId));
      const rules = listIotKind<IotThresholdRule>(tenantId, 'threshold_rule').filter((r) => r.enabled);

      const ingested: IotTelemetryEvent[] = [];
      let duplicatesSkipped = 0;
      let outOfOrderCount = 0;
      let clockSkewAdjustedCount = 0;
      const triggeredAlerts: IotAlertRecord[] = [];
      const createdRecommendations: IotMaintenanceRecommendation[] = [];

      for (const item of items) {
        const deviceId = String(item.deviceId || '').trim();
        const metric = String(item.metric || '').trim();
        const value = Number(item.value);
        if (!deviceId || !metric || !Number.isFinite(value)) continue;

        const dev = getIotRecord<IotDevice>(tenantId, deviceId);
        if (!dev || dev.kind !== 'device') continue;
        if (dev.status === 'decommissioned') {
          if (items.length === 1) {
            return res.status(409).json({
              code: 'DEVICE_DECOMMISSIONED',
              error: `Device "${dev.deviceUid}" is decommissioned and cannot ingest telemetry.`,
            });
          }
          continue;
        }

        const eventId = String(item.eventId || generateIotId('evt'));
        if (seenEventIds.has(eventId)) {
          duplicatesSkipped += 1;
          continue;
        }
        seenEventIds.add(eventId);

        const norm = normalizeTelemetryTimestamp(
          item.timestamp,
          settings.maxClockSkewSec,
          Boolean(item.bufferedAtEdge)
        );
        const deviceMetricHistory = existingTelemetry
          .concat(ingested)
          .filter((e) => e.deviceId === dev.id && e.metric === metric)
          .sort((a, b) => a.normalizedTimestamp.localeCompare(b.normalizedTimestamp));

        const latestSeenTs = deviceMetricHistory[deviceMetricHistory.length - 1]?.normalizedTimestamp;
        const outOfOrder = Boolean(latestSeenTs && norm.normalizedTimestamp < latestSeenTs);
        if (outOfOrder) outOfOrderCount += 1;
        if (norm.skewAdjusted) clockSkewAdjustedCount += 1;

        const qualityFlags: IotDataQualityFlag[] = [];
        if (norm.skewAdjusted) qualityFlags.push('clock_skew_adjusted');
        if (Boolean(item.bufferedAtEdge)) qualityFlags.push('buffered_offline');
        if (value < -273.15 || value > 100000) qualityFlags.push('out_of_range');
        if (qualityFlags.length === 0) qualityFlags.push('valid');

        const anomaly = evaluateZScoreAnomaly(
          deviceMetricHistory.slice(-20).map((e) => e.value),
          value
        );

        const ev: IotTelemetryEvent = {
          id: generateIotId('iottel'),
          tenantId,
          kind: 'telemetry',
          eventId,
          deviceId: dev.id,
          siteId: dev.siteId,
          gatewayId: typeof item.gatewayId === 'string' ? item.gatewayId : dev.gatewayId,
          metric,
          value,
          unit: String(item.unit || 'units'),
          rawTimestamp: norm.rawTimestamp,
          normalizedTimestamp: norm.normalizedTimestamp,
          receivedAt: norm.receivedAt,
          clockSkewSec: norm.clockSkewSec,
          outOfOrder,
          bufferedAtEdge: Boolean(item.bufferedAtEdge),
          qualityFlags,
          anomalyScoreZ: anomaly.zScore,
          isAnomaly: anomaly.isAnomaly,
        };
        persistence.upsertInTenant('iotData', ev);
        ingested.push(ev);

        // Update device heartbeat & health score
        const nextHealth = anomaly.isAnomaly ? Math.max(45, dev.healthScore - 8) : Math.min(100, dev.healthScore + 1);
        const updatedDev: IotDevice = {
          ...dev,
          lastHeartbeatAt: norm.receivedAt,
          healthScore: nextHealth,
          status: nextHealth < 70 ? 'degraded' : 'online',
          updatedAt: norm.receivedAt,
        };
        persistence.upsertInTenant('iotData', updatedDev);

        // If gateway buffer flushed, decrement offline buffer count
        if (ev.bufferedAtEdge && ev.gatewayId) {
          const gw = getIotRecord<IotEdgeGateway>(tenantId, ev.gatewayId);
          if (gw && gw.kind === 'edge_gateway') {
            persistence.upsertInTenant('iotData', {
              ...gw,
              offlineBufferCount: Math.max(0, (gw.offlineBufferCount || 0) - 1),
              status: 'online',
              lastSyncAt: norm.receivedAt,
            });
          }
        }

        // Evaluate Threshold Rules & Route Alerts
        for (const rule of rules) {
          if (rule.metric !== metric) continue;
          if (rule.deviceClass && rule.deviceClass !== dev.deviceClass) continue;
          if (evaluateThresholdCondition(rule.operator, value, rule.thresholdValue)) {
            const alert: IotAlertRecord = {
              id: generateIotId('iotalert'),
              tenantId,
              kind: 'alert',
              ruleId: rule.id,
              deviceId: dev.id,
              siteId: dev.siteId,
              metric,
              observedValue: value,
              unit: ev.unit,
              severity: rule.severity,
              message: `${rule.name}: ${dev.name} reported ${value} ${ev.unit} (${rule.operator} ${rule.thresholdValue} ${rule.unit})`,
              routedChannel: rule.routeToChannel,
              routedOwner: rule.routeToOwner,
              status: 'open',
              createdAt: norm.receivedAt,
            };
            persistence.upsertInTenant('iotData', alert);
            triggeredAlerts.push(alert);

            await crossModuleEventBus.publish({
              tenantId,
              sourceModule: 'iot',
              targetModule: 'projects',
              eventType: 'iot.threshold.breached',
              summary: alert.message,
              payload: { alertId: alert.id, deviceId: dev.id, metric, value, severity: alert.severity },
              idempotencyKey: `iot-alert-${alert.id}`,
              actorUid: req.auth?.email || req.auth?.uid || 'iot-telemetry',
            });
          }
        }

        // Predictive Maintenance Recommendation (requires operator confirmation before creating ticket)
        const pred = evaluatePredictiveMaintenance({
          device: updatedDev,
          metric,
          recentEvents: [...deviceMetricHistory.slice(-19), ev],
        });
        if (pred.shouldRecommend) {
          const existingPending = listIotKind<IotMaintenanceRecommendation>(
            tenantId,
            'maintenance_recommendation'
          ).find(
            (r) =>
              r.deviceId === dev.id &&
              r.metric === metric &&
              r.status === 'pending_operator_confirmation'
          );
          if (!existingPending) {
            const rec: IotMaintenanceRecommendation = {
              id: generateIotId('iotrec'),
              tenantId,
              kind: 'maintenance_recommendation',
              deviceId: dev.id,
              siteId: dev.siteId,
              metric,
              predictedFailureHorizonDays: pred.predictedFailureHorizonDays,
              confidencePercent: pred.confidencePercent,
              anomalyCount: [...deviceMetricHistory, ev].filter((e) => e.isAnomaly).length,
              rationale: pred.rationale,
              recommendedAction: pred.recommendedAction,
              status: 'pending_operator_confirmation',
              createdAt: norm.receivedAt,
            };
            persistence.upsertInTenant('iotData', rec);
            createdRecommendations.push(rec);
          }
        }
      }

      return res.status(201).json({
        ok: true,
        ingestedCount: ingested.length,
        duplicatesSkipped,
        outOfOrderCount,
        clockSkewAdjustedCount,
        ingested,
        triggeredAlerts,
        createdRecommendations,
      });
    }
  );

  router.get(
    '/telemetry/aggregate',
    requireModuleEntitlement('iot', 'iot.telemetry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const telemetry = listIotKind<IotTelemetryEvent>(tenantId, 'telemetry');
      const deviceId = typeof req.query.deviceId === 'string' && req.query.deviceId.trim() ? req.query.deviceId.trim() : undefined;
      const metric = typeof req.query.metric === 'string' && req.query.metric.trim() ? req.query.metric.trim() : undefined;
      return res.json({
        ok: true,
        aggregations: aggregateTelemetrySeries(telemetry, deviceId, metric),
      });
    }
  );

  router.patch(
    '/telemetry/retention',
    requireModuleEntitlement('iot', 'iot.telemetry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const settings = getOrInitIotSettings(tenantId);
      const retentionDays = Math.max(1, Math.min(3650, Number(req.body?.retentionDays ?? settings.retentionDays)));
      const maxClockSkewSec = Math.max(5, Math.min(3600, Number(req.body?.maxClockSkewSec ?? settings.maxClockSkewSec)));
      const updated: IotTenantSettings = {
        ...settings,
        retentionDays,
        maxClockSkewSec,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('iotData', updated);

      // Prune telemetry older than retentionDays
      const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
      const telemetry = listIotKind<IotTelemetryEvent>(tenantId, 'telemetry');
      let prunedCount = 0;
      for (const ev of telemetry) {
        if (Date.parse(ev.normalizedTimestamp) < cutoffMs) {
          persistence.deleteInTenant('iotData', tenantId, ev.id);
          prunedCount += 1;
        }
      }
      return res.json({ ok: true, settings: updated, prunedCount });
    }
  );

  // ==========================================================================
  // SUBMODULE 3: `iot.alerts_maintenance` — Thresholds, Alert Routing, Operator-Confirmed Predictive Maintenance & Tickets
  // ==========================================================================

  router.post(
    '/alerts/rules',
    requireModuleEntitlement('iot', 'iot.alerts_maintenance'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const metric = String(body.metric || '').trim();
      if (!name || !metric || !Number.isFinite(Number(body.thresholdValue))) {
        return res.status(400).json({ error: 'name, metric, and numeric thresholdValue are required.' });
      }
      const rule: IotThresholdRule = {
        id: generateIotId('iotrule'),
        tenantId,
        kind: 'threshold_rule',
        name,
        metric,
        deviceClass: body.deviceClass || undefined,
        operator: ['gt', 'gte', 'lt', 'lte', 'eq'].includes(body.operator) ? body.operator : 'gt',
        thresholdValue: Number(body.thresholdValue),
        unit: String(body.unit || 'units'),
        severity: ['info', 'warning', 'critical'].includes(body.severity) ? body.severity : 'warning',
        routeToChannel: String(body.routeToChannel || 'ops-alerts'),
        routeToOwner: String(body.routeToOwner || 'Site Operations Lead'),
        enabled: body.enabled !== false,
      };
      persistence.upsertInTenant('iotData', rule);
      return res.status(201).json({ ok: true, rule });
    }
  );

  // Operator Confirmation Gate before creating maintenance ticket from predictive recommendation
  router.post(
    '/alerts/recommendations/:recId/confirm',
    requireModuleEntitlement('iot', 'iot.alerts_maintenance'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const rec = getIotRecord<IotMaintenanceRecommendation>(tenantId, String(req.params.recId || ''));
      if (!rec || rec.kind !== 'maintenance_recommendation') {
        return res.status(404).json({ error: 'Recommendation not found.' });
      }
      if (req.body?.operatorConfirmed !== true) {
        return res.status(400).json({
          code: 'OPERATOR_CONFIRMATION_REQUIRED',
          error: 'Explicit operator confirmation (operatorConfirmed: true) is required before executing maintenance action.',
        });
      }
      const actor = req.auth?.email || req.auth?.uid || 'reliability-operator';
      const nowIso = new Date().toISOString();
      const dev = getIotRecord<IotDevice>(tenantId, rec.deviceId);
      const ticketId = generateIotId('iotmnt');

      const busRes = await crossModuleEventBus.publish({
        tenantId,
        sourceModule: 'iot',
        targetModule: 'projects',
        eventType: 'iot.threshold.breached',
        summary: `Operator-confirmed predictive maintenance for ${dev?.name || rec.deviceId} (${rec.confidencePercent}% confidence)`,
        payload: { ticketId, recommendationId: rec.id, deviceId: rec.deviceId, metric: rec.metric },
        idempotencyKey: `iot-maint-${ticketId}`,
        actorUid: actor,
      });

      const ticket: IotMaintenanceTicket = {
        id: ticketId,
        tenantId,
        kind: 'maintenance_ticket',
        deviceId: rec.deviceId,
        siteId: rec.siteId,
        title: `Preventive Maintenance: ${dev?.name || rec.deviceId} (${rec.metric})`,
        description: `${rec.rationale} Action: ${rec.recommendedAction}`,
        priority: rec.confidencePercent >= 80 ? 'high' : 'medium',
        source: 'predictive_confirmed',
        recommendationId: rec.id,
        operatorConfirmedBy: actor,
        assignedTo: String(req.body?.assignedTo || 'Field Reliability Crew'),
        status: 'open',
        crossModuleEventId: busRes.event?.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('iotData', ticket);

      const updatedRec: IotMaintenanceRecommendation = {
        ...rec,
        status: 'confirmed_ticket_created',
        confirmedBy: actor,
        confirmedAt: nowIso,
        maintenanceTicketId: ticket.id,
      };
      persistence.upsertInTenant('iotData', updatedRec);

      return res.status(201).json({ ok: true, recommendation: updatedRec, ticket });
    }
  );

  router.post(
    '/alerts/maintenance',
    requireModuleEntitlement('iot', 'iot.alerts_maintenance'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const body = req.body || {};
      const deviceId = String(body.deviceId || '').trim();
      const title = String(body.title || '').trim();
      if (!deviceId || !title) return res.status(400).json({ error: 'deviceId and title are required.' });
      const dev = getIotRecord<IotDevice>(tenantId, deviceId);
      const nowIso = new Date().toISOString();
      const ticket: IotMaintenanceTicket = {
        id: generateIotId('iotmnt'),
        tenantId,
        kind: 'maintenance_ticket',
        deviceId,
        siteId: dev?.siteId || 'default-site',
        title,
        description: String(body.description || 'Scheduled device inspection.'),
        priority: ['low', 'medium', 'high', 'critical'].includes(body.priority) ? body.priority : 'medium',
        source: 'manual',
        assignedTo: String(body.assignedTo || 'Site Maintenance Team'),
        status: 'open',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('iotData', ticket);
      return res.status(201).json({ ok: true, ticket });
    }
  );

  // ==========================================================================
  // SUBMODULE 4: `iot.firmware_commands` — Signed Firmware, Staged Rings, Compatibility, Fleet Health Gate, Rollback & Safe Commands
  // ==========================================================================

  router.post(
    '/firmware/artifacts',
    requireModuleEntitlement('iot', 'iot.firmware_commands'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const body = req.body || {};
      const version = String(body.version || '').trim();
      if (!version) return res.status(400).json({ error: 'Firmware version is required.' });
      const sha256Digest =
        typeof body.sha256Digest === 'string' && body.sha256Digest.trim().length >= 32
          ? body.sha256Digest.trim()
          : crypto.createHash('sha256').update(`fw-${version}-${Date.now()}`).digest('hex');
      const signedByKeyId = String(body.signedByKeyId || 'kms-ota-prod-2026');
      const signature =
        typeof body.signature === 'string' && body.signature.trim()
          ? body.signature.trim()
          : computeFirmwareSignature(version, sha256Digest, signedByKeyId);

      const signatureVerified = verifyFirmwareArtifactSignature({
        version,
        sha256Digest,
        signature,
        signedByKeyId,
      });
      if (!signatureVerified) {
        return res.status(422).json({
          code: 'INVALID_FIRMWARE_SIGNATURE',
          error: 'Firmware artifact signature verification failed. Unsigned or tampered packages are rejected.',
        });
      }

      const artifact: IotFirmwareArtifact = {
        id: generateIotId('iotfw'),
        tenantId,
        kind: 'firmware_artifact',
        version,
        compatibleModels: Array.isArray(body.compatibleModels) && body.compatibleModels.length > 0
          ? body.compatibleModels.map(String)
          : ['IND-MTR-X4', 'ENV-PRO-S2'],
        minBootloaderVersion: String(body.minBootloaderVersion || '2.0.0'),
        sha256Digest,
        signature,
        signedByKeyId,
        signatureVerified: true,
        releaseNotes: String(body.releaseNotes || 'Signed OTA firmware release'),
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('iotData', artifact);
      return res.status(201).json({ ok: true, artifact });
    }
  );

  router.post(
    '/firmware/rollouts',
    requireModuleEntitlement('iot', 'iot.firmware_commands'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const settings = getOrInitIotSettings(tenantId);
      const artifactId = String(req.body?.artifactId || '').trim();
      const artifact = getIotRecord<IotFirmwareArtifact>(tenantId, artifactId);
      if (!artifact || artifact.kind !== 'firmware_artifact') {
        return res.status(404).json({ error: 'Signed firmware artifact not found.' });
      }
      if (!verifyFirmwareArtifactSignature(artifact)) {
        return res.status(422).json({ code: 'INVALID_FIRMWARE_SIGNATURE', error: 'Artifact signature invalid.' });
      }

      const minFleetHealthPercent = Number(req.body?.minFleetHealthPercent ?? settings.defaultFleetHealthGatePercent);
      const activeDevices = listIotKind<IotDevice>(tenantId, 'device').filter((d) => d.status !== 'decommissioned');
      const healthyCount = activeDevices.filter((d) => d.status === 'online' && d.healthScore >= 80).length;
      const fleetHealthPercent =
        activeDevices.length > 0 ? Math.round((healthyCount / activeDevices.length) * 1000) / 10 : 100;

      if (fleetHealthPercent < minFleetHealthPercent) {
        return res.status(409).json({
          code: 'FLEET_HEALTH_GATE_BLOCKED',
          error: `Fleet health ${fleetHealthPercent}% is below minimum rollout gate ${minFleetHealthPercent}%.`,
          fleetHealthPercent,
          minFleetHealthPercent,
        });
      }

      // Apply to Canary ring first with hardware model & bootloader compatibility checks
      const canaryDevices = activeDevices.filter((d) => d.rolloutRing === 'canary');
      const affectedDeviceIds: string[] = [];
      const incompatibleDeviceIds: string[] = [];
      const nowIso = new Date().toISOString();

      for (const dev of canaryDevices) {
        const modelOk = artifact.compatibleModels.includes(dev.hardwareModel);
        const bootOk = compareSemver(dev.bootloaderVersion, artifact.minBootloaderVersion) >= 0;
        if (!modelOk || !bootOk) {
          incompatibleDeviceIds.push(dev.id);
          continue;
        }
        persistence.upsertInTenant('iotData', {
          ...dev,
          previousFirmwareVersion: dev.firmwareVersion,
          firmwareVersion: artifact.version,
          updatedAt: nowIso,
        });
        affectedDeviceIds.push(dev.id);
      }

      const rollout: IotFirmwareRollout = {
        id: generateIotId('iotota'),
        tenantId,
        kind: 'firmware_rollout',
        artifactId: artifact.id,
        targetVersion: artifact.version,
        currentRing: 'canary',
        completedRings: ['canary'],
        minFleetHealthPercent,
        status: 'rolling_out',
        affectedDeviceIds,
        incompatibleDeviceIds,
        lastGateHealthPercent: fleetHealthPercent,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('iotData', rollout);
      return res.status(201).json({ ok: true, rollout });
    }
  );

  router.post(
    '/firmware/rollouts/:rolloutId/advance',
    requireModuleEntitlement('iot', 'iot.firmware_commands'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const rollout = getIotRecord<IotFirmwareRollout>(tenantId, String(req.params.rolloutId || ''));
      if (!rollout || rollout.kind !== 'firmware_rollout') return res.status(404).json({ error: 'Rollout not found.' });
      const artifact = getIotRecord<IotFirmwareArtifact>(tenantId, rollout.artifactId);
      if (!artifact) return res.status(404).json({ error: 'Artifact not found.' });

      const nextRing: IotRolloutRing | null =
        rollout.currentRing === 'canary' ? 'pilot' : rollout.currentRing === 'pilot' ? 'production' : null;
      if (!nextRing) {
        return res.json({ ok: true, rollout: { ...rollout, status: 'completed' } });
      }

      const activeDevices = listIotKind<IotDevice>(tenantId, 'device').filter((d) => d.status !== 'decommissioned');
      const healthyCount = activeDevices.filter((d) => d.status === 'online' && d.healthScore >= 80).length;
      const fleetHealthPercent =
        activeDevices.length > 0 ? Math.round((healthyCount / activeDevices.length) * 1000) / 10 : 100;

      if (fleetHealthPercent < rollout.minFleetHealthPercent) {
        const paused: IotFirmwareRollout = {
          ...rollout,
          status: 'paused_health_gate',
          lastGateHealthPercent: fleetHealthPercent,
          updatedAt: new Date().toISOString(),
        };
        persistence.upsertInTenant('iotData', paused);
        return res.status(409).json({
          code: 'FLEET_HEALTH_GATE_BLOCKED',
          error: `Rollout paused: fleet health ${fleetHealthPercent}% < gate ${rollout.minFleetHealthPercent}%.`,
          rollout: paused,
        });
      }

      const ringDevs = activeDevices.filter((d) => d.rolloutRing === nextRing);
      const newlyAffected: string[] = [];
      const newlyIncompat: string[] = [];
      const nowIso = new Date().toISOString();

      for (const dev of ringDevs) {
        const modelOk = artifact.compatibleModels.includes(dev.hardwareModel);
        const bootOk = compareSemver(dev.bootloaderVersion, artifact.minBootloaderVersion) >= 0;
        if (!modelOk || !bootOk) {
          newlyIncompat.push(dev.id);
          continue;
        }
        persistence.upsertInTenant('iotData', {
          ...dev,
          previousFirmwareVersion: dev.firmwareVersion,
          firmwareVersion: artifact.version,
          updatedAt: nowIso,
        });
        newlyAffected.push(dev.id);
      }

      const updated: IotFirmwareRollout = {
        ...rollout,
        currentRing: nextRing,
        completedRings: Array.from(new Set([...rollout.completedRings, nextRing])),
        status: nextRing === 'production' ? 'completed' : 'rolling_out',
        affectedDeviceIds: Array.from(new Set([...rollout.affectedDeviceIds, ...newlyAffected])),
        incompatibleDeviceIds: Array.from(new Set([...rollout.incompatibleDeviceIds, ...newlyIncompat])),
        lastGateHealthPercent: fleetHealthPercent,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('iotData', updated);
      return res.json({ ok: true, rollout: updated });
    }
  );

  router.post(
    '/firmware/rollouts/:rolloutId/rollback',
    requireModuleEntitlement('iot', 'iot.firmware_commands'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const rollout = getIotRecord<IotFirmwareRollout>(tenantId, String(req.params.rolloutId || ''));
      if (!rollout || rollout.kind !== 'firmware_rollout') return res.status(404).json({ error: 'Rollout not found.' });

      const nowIso = new Date().toISOString();
      let rolledBackCount = 0;
      for (const devId of rollout.affectedDeviceIds) {
        const dev = getIotRecord<IotDevice>(tenantId, devId);
        if (dev && dev.previousFirmwareVersion) {
          persistence.upsertInTenant('iotData', {
            ...dev,
            firmwareVersion: dev.previousFirmwareVersion,
            updatedAt: nowIso,
          });
          rolledBackCount += 1;
        }
      }

      const updated: IotFirmwareRollout = {
        ...rollout,
        status: 'rolled_back',
        rollbackReason: String(req.body?.reason || 'Operator initiated firmware rollback'),
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('iotData', updated);
      return res.json({ ok: true, rolledBackCount, rollout: updated });
    }
  );

  // Safe Command Execution + Policy Enforcement + Result Tracking
  router.post(
    '/firmware/commands',
    requireModuleEntitlement('iot', 'iot.firmware_commands'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const settings = getOrInitIotSettings(tenantId);
      const body = req.body || {};
      const deviceId = String(body.deviceId || '').trim();
      const commandName = String(body.commandName || '').trim();
      if (!deviceId || !commandName) {
        return res.status(400).json({ error: 'deviceId and commandName are required.' });
      }
      const dev = getIotRecord<IotDevice>(tenantId, deviceId);
      if (!dev || dev.kind !== 'device') return res.status(404).json({ error: 'Device not found.' });
      if (dev.status === 'decommissioned') {
        return res.status(409).json({ code: 'DEVICE_DECOMMISSIONED', error: 'Cannot issue commands to a decommissioned device.' });
      }

      // Safe Command Policy: Allowlist check
      const allowedForClass = settings.safeCommandAllowlist[dev.deviceClass] || ['ping'];
      if (!allowedForClass.includes(commandName)) {
        return res.status(403).json({
          code: 'COMMAND_POLICY_BLOCKED',
          error: `Command "${commandName}" is not permitted by Safe Command Policy for device class "${dev.deviceClass}".`,
          allowedCommands: allowedForClass,
        });
      }

      const isHighImpact = settings.highImpactCommands.includes(commandName);
      if (isHighImpact && body.operatorConfirmed !== true) {
        return res.status(409).json({
          code: 'HIGH_IMPACT_CONFIRMATION_REQUIRED',
          error: `High-impact command "${commandName}" requires explicit operator confirmation (operatorConfirmed: true).`,
        });
      }

      // Rate limit per device
      const rateKey = `${tenantId}:${dev.id}`;
      const nowMs = Date.now();
      const recent = (commandRateBuckets.get(rateKey) || []).filter((ts) => ts >= nowMs - 60_000);
      if (recent.length >= settings.maxCommandsPerDevicePerMinute) {
        return res.status(429).json({ code: 'COMMAND_RATE_LIMITED', error: 'Per-device command rate limit reached.' });
      }
      recent.push(nowMs);
      commandRateBuckets.set(rateKey, recent);

      const cmd: IotCommandRecord = {
        id: generateIotId('iotcmd'),
        tenantId,
        kind: 'device_command',
        deviceId: dev.id,
        commandName,
        parameters: body.parameters && typeof body.parameters === 'object' ? body.parameters : {},
        impactLevel: isHighImpact ? 'high_impact' : commandName === 'soft_reboot' ? 'elevated' : 'safe',
        operatorConfirmed: Boolean(body.operatorConfirmed),
        issuedBy: req.auth?.email || req.auth?.uid || 'iot-operator',
        status: 'queued',
        issuedAt: new Date(nowMs).toISOString(),
      };
      persistence.upsertInTenant('iotData', cmd);
      return res.status(201).json({ ok: true, command: cmd });
    }
  );

  router.post(
    '/firmware/commands/:commandId/result',
    requireModuleEntitlement('iot', 'iot.firmware_commands'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededIotData(tenantId);
      const cmd = getIotRecord<IotCommandRecord>(tenantId, String(req.params.commandId || ''));
      if (!cmd || cmd.kind !== 'device_command') return res.status(404).json({ error: 'Command not found.' });
      const nowIso = new Date().toISOString();
      const updated: IotCommandRecord = {
        ...cmd,
        status: req.body?.status === 'failed' ? 'failed' : 'succeeded',
        exitCode: Number.isFinite(Number(req.body?.exitCode)) ? Number(req.body.exitCode) : 0,
        resultMessage: String(req.body?.resultMessage || 'Command acknowledged and executed cleanly.'),
        latencyMs: Math.max(1, Number(req.body?.latencyMs || 145)),
        completedAt: nowIso,
      };
      persistence.upsertInTenant('iotData', updated);
      return res.json({ ok: true, command: updated });
    }
  );
}
