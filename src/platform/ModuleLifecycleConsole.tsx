import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Box,
  CheckCircle2,
  Database,
  GitBranch,
  History,
  Layers,
  Power,
  RefreshCw,
  ShieldCheck,
  Sliders,
  AlertTriangle,
} from 'lucide-react';
import {
  moduleRegistryClient,
  type RegistryAuditLogItem,
  type RegistryHealthReportItem,
  type RegistryModuleItem,
} from './moduleClient';
import {
  clientModuleRegistry,
  type RegisteredModuleEntry,
} from './ModuleRegistry';
import { bootstrapClientModuleRegistry } from './moduleManifests';
import { appServices } from '../services';

interface ModuleLifecycleConsoleProps {
  tenantId?: string;
}

export const ModuleLifecycleConsole: React.FC<ModuleLifecycleConsoleProps> = ({ tenantId }) => {
  const [activePlane, setActivePlane] = useState<'client32' | 'backend15'>('client32');
  const [modules, setModules] = useState<RegistryModuleItem[]>([]);
  const [clientModules, setClientModules] = useState<RegisteredModuleEntry[]>(() =>
    clientModuleRegistry.listAll()
  );
  const [platformVersion, setPlatformVersion] = useState<string>('2.0.0');
  const [healthById, setHealthById] = useState<Record<string, RegistryHealthReportItem>>({});
  const [auditLogs, setAuditLogs] = useState<RegistryAuditLogItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyModuleId, setBusyModuleId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    void bootstrapClientModuleRegistry(clientModuleRegistry, appServices).then(() => {
      setClientModules(clientModuleRegistry.listAll());
    });
    const unsub = clientModuleRegistry.subscribe(() => {
      setClientModules(clientModuleRegistry.listAll());
    });
    return unsub;
  }, []);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const catalog = await moduleRegistryClient.getCatalog(tenantId);
      setModules(catalog.modules || []);
      setPlatformVersion(catalog.platformVersion || '2.0.0');

      const [healthRes, auditRes] = await Promise.allSettled([
        moduleRegistryClient.getHealth(tenantId),
        moduleRegistryClient.getAuditLogs(undefined, tenantId),
      ]);

      if (healthRes.status === 'fulfilled' && healthRes.value?.modules) {
        const map: Record<string, RegistryHealthReportItem> = {};
        for (const item of healthRes.value.modules) {
          map[item.moduleId] = item;
        }
        setHealthById(map);
      }
      if (auditRes.status === 'fulfilled' && auditRes.value?.logs) {
        setAuditLogs(auditRes.value.logs.slice(0, 12));
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Unable to load Module Registry snapshot.' });
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const handleToggleState = async (mod: RegistryModuleItem) => {
    setBusyModuleId(mod.id);
    setFeedback(null);
    try {
      if (mod.state === 'active') {
        await moduleRegistryClient.deactivate(mod.id, false, tenantId);
        setFeedback({ type: 'ok', text: `Deactivated '${mod.name}'. Gateway now enforces HTTP 503.` });
      } else {
        await moduleRegistryClient.activate(mod.id, tenantId);
        setFeedback({ type: 'ok', text: `Activated '${mod.name}' v${mod.version}.` });
      }
      await loadSnapshot();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Lifecycle action rejected by registry policy.' });
    } finally {
      setBusyModuleId(null);
    }
  };

  const handleToggleClientModule = async (entry: RegisteredModuleEntry) => {
    setBusyModuleId(entry.manifest.id);
    setFeedback(null);
    try {
      if (entry.status === 'active') {
        await clientModuleRegistry.deactivate(entry.manifest.id);
        setFeedback({
          type: 'ok',
          text: `Deactivated Blueprint module '${entry.manifest.name}' (${entry.manifest.id}).`,
        });
      } else {
        await clientModuleRegistry.activate(entry.manifest.id, { autoActivateDependencies: true });
        setFeedback({
          type: 'ok',
          text: `Activated Blueprint module '${entry.manifest.name}' (${entry.manifest.id}).`,
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Dependency guard rejected module lifecycle transition.',
      });
    } finally {
      setBusyModuleId(null);
    }
  };

  const handleToggleClientAutoSync = async (entry: RegisteredModuleEntry) => {
    const current = Boolean(entry.config.autoSyncEnabled);
    try {
      await clientModuleRegistry.updateConfig(entry.manifest.id, { autoSyncEnabled: !current });
      setFeedback({
        type: 'ok',
        text: `Updated '${entry.manifest.shortName}' autoSyncEnabled = ${!current}.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Unable to update module config.' });
    }
  };

  const activeCount = modules.filter((m) => m.state === 'active').length;
  const activeClientCount = clientModules.filter((m) => m.status === 'active').length;
  const totalOwnedBuckets = modules.reduce((acc, m) => acc + m.ownedBuckets.length, 0);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-300">
            <Layers className="w-4 h-4" />
            Centralized Module Registry · Platform v{platformVersion}
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
            32-Module Client Registry & Microservices Lifecycle Control Plane
          </h3>
          <p className="text-xs text-slate-600 dark:text-sky-200/80 mt-1">
            Interface-driven domain service containers, DAG dependency enforcement across all 32 Blueprint modules, and versioned API Gateway isolation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-blue-200/80 dark:border-sky-300/20 p-1 bg-slate-50 dark:bg-slate-900/50">
            <button
              type="button"
              onClick={() => setActivePlane('client32')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activePlane === 'client32'
                  ? 'bg-[#FF6B1A] text-white'
                  : 'text-slate-600 dark:text-sky-200 hover:bg-white/70 dark:hover:bg-sky-900/40'
              }`}
            >
              32 Blueprint Modules
            </button>
            <button
              type="button"
              onClick={() => setActivePlane('backend15')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activePlane === 'backend15'
                  ? 'bg-[#FF6B1A] text-white'
                  : 'text-slate-600 dark:text-sky-200 hover:bg-white/70 dark:hover:bg-sky-900/40'
              }`}
            >
              15 Gateway Services
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FF6B1A] hover:bg-[#e85d10] text-white font-semibold text-xs px-4 py-2.5 shadow-sm transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-sky-200/70">Active Blueprint Modules</div>
          <div className="text-2xl font-bold text-teal-600 dark:text-teal-300 mt-1">
            {activeClientCount} / {clientModules.length}
          </div>
        </div>
        <div className="rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-sky-200/70">Active Backend Services</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {activeCount} / {modules.length} ({totalOwnedBuckets} buckets)
          </div>
        </div>
        <div className="rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-sky-200/70">Gateway Contract</div>
          <div className="text-2xl font-bold text-[#FF6B1A] mt-1">/api/v1</div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'border-teal-400/40 bg-teal-500/10 text-teal-800 dark:text-teal-200'
              : 'border-amber-400/50 bg-amber-500/10 text-amber-800 dark:text-amber-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {activePlane === 'client32' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {clientModules.map((entry) => {
            const isActive = entry.status === 'active';
            const dependents = clientModuleRegistry.getDependents(entry.manifest.id);
            const autoSync = Boolean(entry.config.autoSyncEnabled);
            return (
              <div
                key={entry.manifest.id}
                className="rounded-2xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md p-4 shadow-sm flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-sky-950 text-slate-700 dark:text-sky-200">
                          #{entry.manifest.blueprintNumber}
                        </span>
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {entry.manifest.name}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-sky-300/70 mt-0.5">
                        {entry.manifest.id} · container:{entry.manifest.serviceContainerId} · v{entry.manifest.version}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
                        isActive
                          ? 'border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {entry.status.toUpperCase()}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-sky-100/80 mt-2">
                    {entry.manifest.description}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-900/40 p-2 border border-slate-200/70 dark:border-sky-300/10">
                      <div className="flex items-center gap-1 font-semibold text-slate-700 dark:text-sky-200">
                        <GitBranch className="w-3.5 h-3.5 text-[#FF6B1A]" />
                        Depends On ({entry.manifest.dependencies.length})
                      </div>
                      <div className="text-slate-500 dark:text-sky-200/70 truncate mt-0.5">
                        {entry.manifest.dependencies.length > 0
                          ? entry.manifest.dependencies.join(', ')
                          : 'Foundation module'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-900/40 p-2 border border-slate-200/70 dark:border-sky-300/10">
                      <div className="flex items-center gap-1 font-semibold text-slate-700 dark:text-sky-200">
                        <Box className="w-3.5 h-3.5 text-teal-500" />
                        Dependents ({dependents.length})
                      </div>
                      <div className="text-slate-500 dark:text-sky-200/70 truncate mt-0.5">
                        {dependents.length > 0 ? dependents.join(', ') : 'Leaf module'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/70 dark:border-sky-300/15 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleClientAutoSync(entry)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-sky-200 hover:text-slate-900 dark:hover:text-white"
                  >
                    <Sliders className="w-3.5 h-3.5 text-teal-500" />
                    Auto-Sync: {autoSync ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    disabled={busyModuleId === entry.manifest.id}
                    onClick={() => void handleToggleClientModule(entry)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      isActive
                        ? 'border border-slate-300 dark:border-sky-300/30 text-slate-700 dark:text-sky-100 hover:bg-slate-100 dark:hover:bg-sky-900/50'
                        : 'bg-[#FF6B1A] hover:bg-[#e85d10] text-white'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {/* Microservices Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {modules.map((mod) => {
              const health = healthById[mod.id];
              const isActive = mod.state === 'active';
              return (
                <div
                  key={mod.id}
                  className="rounded-2xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md p-4 shadow-sm flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {mod.name}
                          </span>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-100 dark:bg-sky-900/60 text-blue-800 dark:text-sky-200">
                            v{mod.version}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-sky-300/70 mt-0.5">
                          {mod.id} · {mod.domain} · contract {mod.contract.apiVersion}/{mod.contract.contractVersion}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
                          isActive
                            ? 'border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300'
                            : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {mod.state.toUpperCase()}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-sky-100/80 mt-2">{mod.description}</p>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-900/40 p-2 border border-slate-200/70 dark:border-sky-300/10">
                        <div className="flex items-center gap-1 font-semibold text-slate-700 dark:text-sky-200">
                          <Database className="w-3.5 h-3.5 text-teal-500" />
                          Owned Buckets ({mod.ownedBuckets.length})
                        </div>
                        <div className="text-slate-500 dark:text-sky-200/70 truncate mt-0.5">
                          {mod.ownedBuckets.length > 0 ? mod.ownedBuckets.join(', ') : 'Stateless service'}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-900/40 p-2 border border-slate-200/70 dark:border-sky-300/10">
                        <div className="flex items-center gap-1 font-semibold text-slate-700 dark:text-sky-200">
                          <GitBranch className="w-3.5 h-3.5 text-[#FF6B1A]" />
                          Dependencies ({mod.dependencies.length})
                        </div>
                        <div className="text-slate-500 dark:text-sky-200/70 truncate mt-0.5">
                          {mod.dependencies.length > 0
                            ? mod.dependencies.map((d) => `${d.moduleId}@${d.versionRange}`).join(', ')
                            : 'Root module'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 dark:border-sky-300/15 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-sky-200/70">
                      <Activity className="w-3.5 h-3.5 text-teal-500" />
                      <span>
                        {health
                          ? `${health.healthy ? 'Healthy' : 'Degraded'} (${health.latencyMs}ms)`
                          : `Mounts: ${mod.contract.mountPrefixes.slice(0, 3).join(', ')}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={busyModuleId === mod.id || (mod.critical && isActive)}
                      onClick={() => void handleToggleState(mod)}
                      title={mod.critical && isActive ? 'Critical platform service protected from deactivation' : undefined}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        isActive
                          ? 'border border-slate-300 dark:border-sky-300/30 text-slate-700 dark:text-sky-100 hover:bg-slate-100 dark:hover:bg-sky-900/50'
                          : 'bg-[#FF6B1A] hover:bg-[#e85d10] text-white'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      {mod.critical && isActive ? 'Core Protected' : isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recent Lifecycle Audit Trail */}
          {auditLogs.length > 0 && (
            <div className="rounded-2xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white mb-3">
                <History className="w-4 h-4 text-[#FF6B1A]" />
                Immutable Module Lifecycle Audit Log
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200/60 dark:border-sky-300/10"
                  >
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                      <span className="font-mono font-semibold text-slate-800 dark:text-white">
                        {log.moduleId}
                      </span>
                      <span className="text-slate-600 dark:text-sky-200/80">{log.action}</span>
                      {log.toVersion && (
                        <span className="font-mono text-[11px] text-teal-600 dark:text-teal-300">
                          v{log.toVersion}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-sky-300/70">
                      <span>{log.actorUid}</span>
                      <span>·</span>
                      <span>{log.outcome}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

