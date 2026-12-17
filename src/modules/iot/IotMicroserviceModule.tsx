import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  Cpu,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Wrench,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';

type IotTabId = 'registry' | 'telemetry' | 'alerts_maintenance' | 'firmware_commands';

interface IotMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const IotMicroserviceModule: React.FC<IotMicroserviceModuleProps> = ({
  enabledSubmodules,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<IotTabId>('registry');

  // Provision device form
  const [devName, setDevName] = useState('');
  const [devUid, setDevUid] = useState('');
  const [devClass, setDevClass] = useState('environmental_sensor');
  const [devRing, setDevRing] = useState('canary');

  // Telemetry ingestion simulator
  const [telDeviceId, setTelDeviceId] = useState('');
  const [telMetric, setTelMetric] = useState('motor_temp_c');
  const [telValue, setTelValue] = useState('84.5');
  const [telUnit, setTelUnit] = useState('°C');
  const [telBuffered, setTelBuffered] = useState(false);

  // Command execution
  const [cmdDeviceId, setCmdDeviceId] = useState('');
  const [cmdName, setCmdName] = useState('run_diagnostics');
  const [cmdConfirm, setCmdConfirm] = useState(false);

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch('/api/services/iot/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load IoT fleet workspace.');
      setData(json);
      if (!telDeviceId && json.devices?.length > 0) setTelDeviceId(json.devices[0].id);
      if (!cmdDeviceId && json.devices?.length > 0) setCmdDeviceId(json.devices[0].id);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach IoT microservice.');
    } finally {
      setLoading(false);
    }
  }, [telDeviceId, cmdDeviceId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleProvisionDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devName.trim()) return;
    const res = await authorizedFetch('/api/services/iot/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: devName,
        deviceUid: devUid || undefined,
        deviceClass: devClass,
        rolloutRing: devRing,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to provision device.');
    setDevName('');
    setDevUid('');
    notify(`Provisioned ${json.device.name} (${json.device.deviceUid}) with X.509 cert ${json.device.certificate.serialNumber}.`);
    void loadOverview();
  };

  const handleRotateCert = async (deviceId: string) => {
    const res = await authorizedFetch(`/api/services/iot/devices/${deviceId}/rotate-certificate`, {
      method: 'POST',
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Certificate rotation failed.');
    notify(`Rotated certificate to ${json.certificate.serialNumber} (rotation #${json.certificate.rotatedCount}).`);
    void loadOverview();
  };

  const handleReconcileTwin = async (deviceId: string) => {
    const res = await authorizedFetch(`/api/services/iot/devices/${deviceId}/twin/reconcile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Twin reconciliation failed.');
    notify(`Digital twin reconciled to v${json.twin.version} (inSync: ${String(json.twin.inSync)}).`);
    void loadOverview();
  };

  const handleDecommission = async (deviceId: string) => {
    const res = await authorizedFetch(`/api/services/iot/devices/${deviceId}/decommission`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Scheduled hardware retirement' }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Decommission failed.');
    notify(`Decommissioned ${json.device.name} and revoked active certificate.`);
    void loadOverview();
  };

  const handleIngestTelemetry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telDeviceId) return;
    const res = await authorizedFetch('/api/services/iot/telemetry/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: telDeviceId,
        metric: telMetric,
        value: Number(telValue),
        unit: telUnit,
        bufferedAtEdge: telBuffered,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Telemetry ingestion failed.');
    notify(
      `Ingested ${json.ingestedCount} reading(s) · Alerts: ${json.triggeredAlerts?.length || 0} · Predictive recs: ${json.createdRecommendations?.length || 0}.`
    );
    void loadOverview();
  };

  const handleConfirmRecommendation = async (recId: string) => {
    const res = await authorizedFetch(`/api/services/iot/alerts/recommendations/${recId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operatorConfirmed: true }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to confirm recommendation.');
    notify(`Operator confirmed maintenance ticket ${json.ticket.id} and notified Projects.`);
    void loadOverview();
  };

  const handleStartRollout = async (artifactId: string) => {
    const res = await authorizedFetch('/api/services/iot/firmware/rollouts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ artifactId }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Firmware rollout blocked.');
    notify(`Started staged Canary rollout for v${json.rollout.targetVersion} (${json.rollout.affectedDeviceIds.length} updated).`);
    void loadOverview();
  };

  const handleAdvanceRollout = async (rolloutId: string) => {
    const res = await authorizedFetch(`/api/services/iot/firmware/rollouts/${rolloutId}/advance`, {
      method: 'POST',
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Rollout advancement paused by fleet health gate.');
    notify(`Advanced rollout to ring "${json.rollout.currentRing}" (status: ${json.rollout.status}).`);
    void loadOverview();
  };

  const handleRollbackRollout = async (rolloutId: string) => {
    const res = await authorizedFetch(`/api/services/iot/firmware/rollouts/${rolloutId}/rollback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Operator-initiated OTA rollback' }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Rollback failed.');
    notify(`Rolled back ${json.rolledBackCount} device(s) to previous firmware.`);
    void loadOverview();
  };

  const handleIssueCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdDeviceId || !cmdName.trim()) return;
    const res = await authorizedFetch('/api/services/iot/firmware/commands', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: cmdDeviceId,
        commandName: cmdName,
        operatorConfirmed: cmdConfirm,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Command blocked by safe command policy.');
    notify(`Issued safe command "${json.command.commandName}" (${json.command.id}).`);
    void loadOverview();
  };

  const handleRecordCommandResult = async (commandId: string) => {
    const res = await authorizedFetch(`/api/services/iot/firmware/commands/${commandId}/result`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'succeeded', exitCode: 0, latencyMs: 118 }),
    });
    if (res.ok) {
      notify('Recorded device command acknowledgement (exitCode 0).');
      void loadOverview();
    }
  };

  if (loading && !data) {
    return <div className="p-6 text-sm text-slate-600 dark:text-slate-300">Loading IoT Fleet Console...</div>;
  }

  const summary = data?.summary;
  const devices: any[] = data?.devices || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            IoT Fleet Connectivity, Telemetry & Edge Operations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Device registry & cert rotation · Edge store-and-forward telemetry · Predictive maintenance · Signed OTA rollout rings & safe commands
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline ml-3">Dismiss</button>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Fleet Health', value: `${summary?.fleetHealthPercent ?? 100}%` },
          { label: 'Online Devices', value: `${summary?.onlineDevices ?? 0}/${summary?.totalDevices ?? 0}` },
          { label: 'Sites / Gateways', value: `${summary?.totalSites ?? 0} / ${summary?.edgeGateways ?? 0}` },
          { label: 'Edge Buffered', value: summary?.bufferedEventsAtEdge ?? 0 },
          { label: 'Open Alerts', value: summary?.openAlerts ?? 0 },
          { label: 'Twins Drifted', value: summary?.twinsOutOfSync ?? 0 },
        ].map((kpi) => (
          <div key={kpi.label} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Submodule Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'registry' as const, sub: 'iot.registry', label: 'Registry, Sites, Certs & Twins', icon: Cpu },
          { id: 'telemetry' as const, sub: 'iot.telemetry', label: 'Telemetry, Edge Buffer & Aggregates', icon: Activity },
          { id: 'alerts_maintenance' as const, sub: 'iot.alerts_maintenance', label: 'Thresholds & Predictive Maintenance', icon: Bell },
          { id: 'firmware_commands' as const, sub: 'iot.firmware_commands', label: 'Signed OTA Rings & Safe Commands', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const enabled = isSubEnabled(tab.sub);
          return (
            <button
              key={tab.id}
              type="button"
              disabled={!enabled}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              } ${!enabled ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Registry, Sites, Gateways, Cert Rotation & Digital Twin */}
      {activeTab === 'registry' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-4">
            <form
              onSubmit={handleProvisionDevice}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Provision New Device</div>
              <input
                value={devName}
                onChange={(e) => setDevName(e.target.value)}
                placeholder="Device name (e.g. Cold-Room Sensor C4)"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                required
              />
              <input
                value={devUid}
                onChange={(e) => setDevUid(e.target.value)}
                placeholder="Unique Device UID (optional)"
                className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={devClass}
                  onChange={(e) => setDevClass(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="environmental_sensor">Environmental Sensor</option>
                  <option value="industrial_motor">Industrial Motor</option>
                  <option value="smart_kiosk">Smart Kiosk</option>
                  <option value="access_controller">Access Controller</option>
                  <option value="edge_appliance">Edge Appliance</option>
                </select>
                <select
                  value={devRing}
                  onChange={(e) => setDevRing(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="canary">Ring: Canary</option>
                  <option value="pilot">Ring: Pilot</option>
                  <option value="production">Ring: Production</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Provision & Issue Cert
              </button>
            </form>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Sites & Edge Gateways</div>
              {(data?.sites || []).map((s: any) => (
                <div key={s.id} className="text-xs border-b border-slate-100 dark:border-slate-800 pb-2 last:border-b-0">
                  <div className="font-medium text-slate-900 dark:text-white">{s.name} ({s.code})</div>
                  <div className="text-slate-500 font-mono tabular-nums">
                    {s.onlineCount}/{s.deviceCount} online · avg health {s.avgHealthScore}% · {s.openAlertCount} alerts
                  </div>
                </div>
              ))}
              {(data?.gateways || []).map((g: any) => (
                <div key={g.id} className="text-xs pt-1 text-slate-600 dark:text-slate-300 font-mono">
                  Gateway {g.name} · store-and-forward: {g.storeAndForwardEnabled ? 'ON' : 'OFF'} · buffer: {g.offlineBufferCount}/{g.maxBufferCapacity}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
              Registered Fleet Devices, Certificates & Digital Twins ({devices.length})
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {devices.map((dev) => (
                <div key={dev.id} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {dev.name} <span className="font-mono text-xs text-slate-500">({dev.deviceUid})</span>
                      </div>
                      <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                        {dev.hardwareModel} · fw v{dev.firmwareVersion} · ring:{dev.rolloutRing} · health {dev.healthScore}/100 · status:{dev.status}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={dev.status === 'decommissioned'}
                        onClick={() => void handleRotateCert(dev.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 whitespace-nowrap"
                      >
                        <KeyRound className="w-3 h-3" /> Rotate Cert
                      </button>
                      <button
                        type="button"
                        disabled={dev.status === 'decommissioned'}
                        onClick={() => void handleReconcileTwin(dev.id)}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 whitespace-nowrap"
                      >
                        Reconcile Twin ({dev.twin?.inSync ? 'Synced' : `${dev.twin?.deltaKeys?.length || 0} delta`})
                      </button>
                      {dev.status !== 'decommissioned' && (
                        <button
                          type="button"
                          onClick={() => void handleDecommission(dev.id)}
                          className="px-2.5 py-1 rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 whitespace-nowrap"
                        >
                          Decommission
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    Cert: {dev.certificate?.serialNumber} ({dev.certificate?.status}, rotated {dev.certificate?.rotatedCount}x) · Twin v{dev.twin?.version}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Telemetry Ingestion, Quality Flags & Aggregations */}
      {activeTab === 'telemetry' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleIngestTelemetry}
            className="lg:col-span-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 h-fit"
          >
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Ingest Telemetry / Edge Buffer Flush
            </div>
            <select
              value={telDeviceId}
              onChange={(e) => setTelDeviceId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>{d.name} ({d.deviceUid})</option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input
                value={telMetric}
                onChange={(e) => setTelMetric(e.target.value)}
                placeholder="metric"
                className="col-span-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                type="number"
                step="0.1"
                value={telValue}
                onChange={(e) => setTelValue(e.target.value)}
                className="col-span-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                value={telUnit}
                onChange={(e) => setTelUnit(e.target.value)}
                placeholder="unit"
                className="col-span-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={telBuffered} onChange={(e) => setTelBuffered(e.target.checked)} />
              <span>Store-and-forward offline edge buffer flush</span>
            </label>
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
            >
              Ingest & Run Anomaly/Threshold Engine
            </button>
            <div className="text-[11px] font-mono text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">
              Retention: {data?.settings?.retentionDays}d · Clock-Skew Tolerance: ±{data?.settings?.maxClockSkewSec}s
            </div>
          </form>

          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
                Time-Series Aggregations (Min / Avg / P95 / Max)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Metric</th>
                      <th className="text-right px-3 py-2 font-medium">Count</th>
                      <th className="text-right px-3 py-2 font-medium">Min</th>
                      <th className="text-right px-3 py-2 font-medium">Avg</th>
                      <th className="text-right px-3 py-2 font-medium">P95</th>
                      <th className="text-right px-3 py-2 font-medium">Max</th>
                      <th className="text-right px-3 py-2 font-medium">Anomalies</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                    {(data?.aggregations || []).map((agg: any) => (
                      <tr key={`${agg.deviceId}-${agg.metric}`}>
                        <td className="px-3 py-2 font-sans font-medium text-slate-900 dark:text-white">
                          {agg.metric} ({agg.unit})
                        </td>
                        <td className="px-3 py-2 text-right">{agg.count}</td>
                        <td className="px-3 py-2 text-right">{agg.min}</td>
                        <td className="px-3 py-2 text-right">{agg.avg}</td>
                        <td className="px-3 py-2 text-right">{agg.p95}</td>
                        <td className="px-3 py-2 text-right">{agg.max}</td>
                        <td className="px-3 py-2 text-right text-amber-700 dark:text-amber-400">{agg.anomalyCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Threshold Rules, Alerts & Operator-Confirmed Predictive Maintenance */}
      {activeTab === 'alerts_maintenance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Wrench className="w-4 h-4" /> Predictive Maintenance Recommendations (Operator Confirmation Gate)
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {(data?.recommendations || []).length === 0 ? (
                <div className="p-4 text-slate-500">No pending predictive recommendations. Ingest an anomalous telemetry spike to trigger analysis.</div>
              ) : (
                (data?.recommendations || []).map((rec: any) => (
                  <div key={rec.id} className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {rec.metric} · Horizon: {rec.predictedFailureHorizonDays}d
                      </span>
                      <span className="font-mono tabular-nums text-amber-700 dark:text-amber-300">
                        {rec.confidencePercent}% confidence · {rec.status}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">{rec.rationale}</div>
                    <div className="text-slate-500">{rec.recommendedAction}</div>
                    {rec.status === 'pending_operator_confirmation' && (
                      <button
                        type="button"
                        onClick={() => void handleConfirmRecommendation(rec.id)}
                        className="px-3 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                      >
                        Confirm & Open Maintenance Ticket
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
                Threshold Alerts ({data?.alerts?.length || 0}) & Maintenance Tickets ({data?.maintenanceTickets?.length || 0})
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {(data?.alerts || []).slice(0, 6).map((a: any) => (
                  <div key={a.id} className="p-3.5">
                    <div className="font-medium text-slate-900 dark:text-white">{a.message}</div>
                    <div className="text-slate-500 font-mono mt-0.5">
                      severity:{a.severity} · routed:{a.routedChannel} ({a.routedOwner})
                    </div>
                  </div>
                ))}
                {(data?.maintenanceTickets || []).map((t: any) => (
                  <div key={t.id} className="p-3.5 bg-slate-50/70 dark:bg-slate-950/60">
                    <div className="font-medium text-slate-900 dark:text-white">{t.title}</div>
                    <div className="text-slate-500 font-mono mt-0.5">
                      source:{t.source} · priority:{t.priority} · assigned:{t.assignedTo}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Signed Firmware Rollout Rings & Safe Command Policies */}
      {activeTab === 'firmware_commands' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Signed Firmware Artifacts & Staged Rollout Rings
              </div>
              {(data?.firmwareArtifacts || []).map((fw: any) => (
                <div key={fw.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">Firmware v{fw.version}</span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-400">
                      {fw.signatureVerified ? 'Signature Verified' : 'Unverified'}
                    </span>
                  </div>
                  <div className="text-slate-500 font-mono">
                    models: {(fw.compatibleModels || []).join(', ')} · minBootloader: v{fw.minBootloaderVersion}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleStartRollout(fw.id)}
                    className="px-3 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                  >
                    Launch Canary Ring Rollout
                  </button>
                </div>
              ))}

              {(data?.rollouts || []).map((r: any) => (
                <div key={r.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      OTA v{r.targetVersion} · Ring: {r.currentRing}
                    </span>
                    <span className="font-mono">{r.status} · Health {r.lastGateHealthPercent}%</span>
                  </div>
                  <div className="flex gap-2">
                    {r.status !== 'completed' && r.status !== 'rolled_back' && (
                      <button
                        type="button"
                        onClick={() => void handleAdvanceRollout(r.id)}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                      >
                        Advance Next Ring
                      </button>
                    )}
                    {r.status !== 'rolled_back' && (
                      <button
                        type="button"
                        onClick={() => void handleRollbackRollout(r.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300"
                      >
                        <RotateCcw className="w-3 h-3" /> Rollback
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleIssueCommand}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Terminal className="w-4 h-4" /> Authorized Safe Command Execution
              </div>
              <select
                value={cmdDeviceId}
                onChange={(e) => setCmdDeviceId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.deviceClass})</option>
                ))}
              </select>
              <input
                value={cmdName}
                onChange={(e) => setCmdName(e.target.value)}
                placeholder="Allowed command (e.g. ping, run_diagnostics, safe_stop)"
                className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={cmdConfirm} onChange={(e) => setCmdConfirm(e.target.checked)} />
                <span>Explicit operator confirmation (required for high-impact commands)</span>
              </label>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
              >
                Execute Safe Command
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
                Command Execution & Result Ledger ({data?.commands?.length || 0})
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {(data?.commands || []).map((c: any) => (
                  <div key={c.id} className="p-3.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-medium text-slate-900 dark:text-white">{c.commandName}</div>
                      <div className="text-slate-500 font-mono">
                        status:{c.status} · impact:{c.impactLevel} {c.latencyMs ? `· ${c.latencyMs}ms` : ''}
                      </div>
                    </div>
                    {c.status === 'queued' && (
                      <button
                        type="button"
                        onClick={() => void handleRecordCommandResult(c.id)}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 whitespace-nowrap"
                      >
                        Acknowledge Result
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
