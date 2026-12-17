import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Grid,
  Layers,
  Power,
  Radio,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  clientModuleRegistry,
  type DependencyValidationResult,
  type RegisteredModuleEntry,
} from '../platform/ModuleRegistry';
import { bootstrapClientModuleRegistry } from '../platform/moduleManifests';
import { appServices } from '../services';
import type { ModuleDomainCategory } from '../modules/moduleRegistry';
import { authorizedFetch } from '../utils/apiClient';
import { SnapshotSafetyPanel } from './SnapshotSafetyPanel';
import { PlatformHealthAuditReportPanel } from './PlatformHealthAuditReportPanel';

interface ServerBlueprintHealthSnapshot {
  id: string;
  backendServiceId: string;
  backendHealthy: boolean;
  entitled: boolean;
  status: 'healthy' | 'degraded' | 'unhealthy' | 'disabled';
  latencyMs: number;
  diagnostic: string;
}

interface ServerFleetTelemetrySummary {
  overallGrade: string;
  readinessScore: number;
  releaseVerdict?: string;
  backendHealthy: number;
  backendTotal: number;
  blueprintHealthy: number;
  blueprintTotal: number;
  fleetAvailabilityPct: number;
  p95BackendLatencyMs: number;
  byModuleId: Record<string, ServerBlueprintHealthSnapshot>;
}

interface ModuleHealthDashboardProps {
  tenantId?: string;
}

type HeatmapLayoutMode = 'unified' | 'by_domain';

interface EnrichedModuleCell {
  entry: RegisteredModuleEntry;
  validation: DependencyValidationResult;
  dependents: string[];
  resolvedDepCount: number;
  totalDepCount: number;
  heatTier: 'nominal' | 'degraded' | 'paused' | 'critical';
}

const DOMAIN_ORDER: ModuleDomainCategory[] = [
  'commercial_cx',
  'enterprise_ops',
  'content_growth',
  'platform_data',
  'industry_solutions',
];

const DOMAIN_LABELS: Record<ModuleDomainCategory, string> = {
  commercial_cx: 'Commercial & CX',
  enterprise_ops: 'Enterprise Ops',
  content_growth: 'Content & Growth',
  platform_data: 'Platform & Data',
  industry_solutions: 'Industry Solutions',
  specialized_addons: 'Specialized Add-Ons',
};

function formatClock(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

function resolveHeatTier(
  entry: RegisteredModuleEntry,
  validation: DependencyValidationResult
): EnrichedModuleCell['heatTier'] {
  if (entry.status === 'error' || validation.missingDependencies.length > 0 || Boolean(validation.circularPath)) {
    return 'critical';
  }
  if (entry.status === 'deactivated') {
    return 'paused';
  }
  if (!validation.valid || entry.status !== 'active' || entry.health?.state === 'degraded') {
    return 'degraded';
  }
  return 'nominal';
}

function getHeatTileClasses(
  tier: EnrichedModuleCell['heatTier'],
  isSelected: boolean,
  isUpstream: boolean,
  isDownstream: boolean
): string {
  const baseByTier: Record<EnrichedModuleCell['heatTier'], string> = {
    nominal:
      'bg-emerald-50/85 dark:bg-emerald-950/45 border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/50',
    degraded:
      'bg-amber-50/90 dark:bg-amber-950/45 border-amber-300 dark:border-amber-700/70 hover:bg-amber-100/80 dark:hover:bg-amber-900/50',
    paused:
      'bg-slate-100/90 dark:bg-slate-800/60 border-slate-300 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-800',
    critical:
      'bg-rose-50/90 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 hover:bg-rose-100/80 dark:hover:bg-rose-900/50',
  };

  const ringClass = isSelected
    ? 'ring-2 ring-[#FF6B1A] ring-offset-1 ring-offset-white dark:ring-offset-slate-900'
    : isUpstream
      ? 'ring-2 ring-sky-500/80'
      : isDownstream
        ? 'ring-2 ring-orange-500/80'
        : '';

  return `${baseByTier[tier]} ${ringClass}`;
}

export const ModuleHealthDashboard: React.FC<ModuleHealthDashboardProps> = ({
  tenantId = 'default-workspace',
}) => {
  const [dashboardSection, setDashboardSection] = useState<'heatmap' | 'audit_report'>('heatmap');
  const [modules, setModules] = useState<RegisteredModuleEntry[]>(() =>
    clientModuleRegistry.listAll()
  );
  const [layoutMode, setLayoutMode] = useState<HeatmapLayoutMode>('unified');
  const [selectedModuleId, setSelectedModuleId] = useState<string>('database');
  const [hoveredModuleId, setHoveredModuleId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>(() => new Date().toISOString());
  const [busyModuleId, setBusyModuleId] = useState<string | null>(null);
  const [healingAll, setHealingAll] = useState<boolean>(false);
  const [serverFleet, setServerFleet] = useState<ServerFleetTelemetrySummary | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const syncFromRegistry = useCallback(() => {
    setModules(clientModuleRegistry.listAll());
    setLastUpdatedAt(new Date().toISOString());
  }, []);

  const syncServerFleetHealth = useCallback(async () => {
    try {
      const resp = await authorizedFetch('/api/platform/health-report', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (!resp.ok) return;
      const json = await resp.json();
      const rep = json?.report;
      if (!rep?.moduleHealthSummary) return;
      const byModuleId: Record<string, ServerBlueprintHealthSnapshot> = {};
      if (Array.isArray(rep.blueprintModules)) {
        for (const item of rep.blueprintModules) {
          byModuleId[item.id] = {
            id: item.id,
            backendServiceId: item.backendServiceId,
            backendHealthy: Boolean(item.backendHealthy),
            entitled: Boolean(item.entitled),
            status: item.status,
            latencyMs: Number(item.latencyMs) || 0,
            diagnostic: String(item.diagnostic || ''),
          };
        }
      }
      setServerFleet({
        overallGrade: rep.overallGrade || 'A',
        readinessScore: Number(rep.readinessScore) || 0,
        releaseVerdict: rep.releaseVerdict,
        backendHealthy: Number(rep.moduleHealthSummary.backendHealthy) || 0,
        backendTotal: Number(rep.moduleHealthSummary.backendTotal) || 15,
        blueprintHealthy: Number(rep.moduleHealthSummary.blueprintHealthy) || 0,
        blueprintTotal: Number(rep.moduleHealthSummary.blueprintTotal) || 39,
        fleetAvailabilityPct: Number(rep.moduleHealthSummary.fleetAvailabilityPct) || 100,
        p95BackendLatencyMs: Number(rep.moduleHealthSummary.p95BackendLatencyMs) || 0,
        byModuleId,
      });
    } catch {
      // Keep client-side live heatmap unaffected if offline or unauthenticated
    }
  }, [tenantId]);

  // Subscribe to centralized ModuleRegistry for real-time updates + load server fleet snapshot
  useEffect(() => {
    void bootstrapClientModuleRegistry(clientModuleRegistry, appServices).then(() => {
      clientModuleRegistry.runAllHealthChecks();
      syncFromRegistry();
    });
    void syncServerFleetHealth();

    const unsubscribe = clientModuleRegistry.subscribe(() => {
      syncFromRegistry();
    });
    return unsubscribe;
  }, [syncFromRegistry, syncServerFleetHealth]);

  // Periodic live health verification when Auto-Refresh is enabled
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      clientModuleRegistry.runAllHealthChecks();
      syncFromRegistry();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, syncFromRegistry]);

  const enrichedCells: EnrichedModuleCell[] = useMemo(() => {
    return modules.map((entry) => {
      const validation = clientModuleRegistry.validateDependencies(entry.manifest.id);
      const dependents = clientModuleRegistry.getDependents(entry.manifest.id);
      const totalDepCount = entry.manifest.dependencies.length;
      const unresolvedCount =
        validation.missingDependencies.length + validation.inactiveDependencies.length;
      const resolvedDepCount = Math.max(0, totalDepCount - unresolvedCount);
      const heatTier = resolveHeatTier(entry, validation);
      return {
        entry,
        validation,
        dependents,
        resolvedDepCount,
        totalDepCount,
        heatTier,
      };
    });
  }, [modules]);

  const filteredCells = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedCells.filter((cell) => {
      if (statusFilter !== 'all' && cell.heatTier !== statusFilter) return false;
      if (!q) return true;
      return (
        cell.entry.manifest.name.toLowerCase().includes(q) ||
        cell.entry.manifest.shortName.toLowerCase().includes(q) ||
        cell.entry.manifest.id.toLowerCase().includes(q) ||
        cell.entry.manifest.blueprintNumber.includes(q) ||
        cell.entry.manifest.serviceContainerId.toLowerCase().includes(q)
      );
    });
  }, [enrichedCells, searchQuery, statusFilter]);

  const focusId = hoveredModuleId || selectedModuleId;
  const focusCell = useMemo(
    () =>
      enrichedCells.find((c) => c.entry.manifest.id === focusId) ||
      enrichedCells.find((c) => c.entry.manifest.id === selectedModuleId) ||
      enrichedCells[0],
    [enrichedCells, focusId, selectedModuleId]
  );

  const selectedCell = useMemo(
    () =>
      enrichedCells.find((c) => c.entry.manifest.id === selectedModuleId) ||
      enrichedCells[0],
    [enrichedCells, selectedModuleId]
  );

  const focusUpstream = useMemo(
    () => new Set(focusCell?.entry.manifest.dependencies || []),
    [focusCell]
  );
  const focusDownstream = useMemo(
    () => new Set(focusCell?.dependents || []),
    [focusCell]
  );

  const metrics = useMemo(() => {
    const total = enrichedCells.length;
    const nominal = enrichedCells.filter((c) => c.heatTier === 'nominal').length;
    const degraded = enrichedCells.filter((c) => c.heatTier === 'degraded').length;
    const paused = enrichedCells.filter((c) => c.heatTier === 'paused').length;
    const critical = enrichedCells.filter((c) => c.heatTier === 'critical').length;
    const totalEdges = enrichedCells.reduce((acc, c) => acc + c.totalDepCount, 0);
    const resolvedEdges = enrichedCells.reduce((acc, c) => acc + c.resolvedDepCount, 0);
    const resolutionPct = totalEdges > 0 ? Math.round((resolvedEdges / totalEdges) * 100) : 100;
    const versions = Array.from(new Set(enrichedCells.map((c) => c.entry.manifest.version)));
    return {
      total,
      nominal,
      degraded,
      paused,
      critical,
      totalEdges,
      resolvedEdges,
      resolutionPct,
      versionSummary: versions.length === 1 ? `v${versions[0]}` : `${versions.length} versions`,
    };
  }, [enrichedCells]);

  const handleProbeAll = () => {
    clientModuleRegistry.runAllHealthChecks();
    syncFromRegistry();
    void syncServerFleetHealth();
    setNotice({
      type: 'ok',
      text: `Verified initialization status, versions, dependency resolution, and server fleet telemetry across all ${modules.length} modules.`,
    });
  };

  const handleHealInactiveModules = async () => {
    const inactive = enrichedCells.filter((c) => c.heatTier !== 'nominal');
    if (inactive.length === 0) {
      setNotice({ type: 'ok', text: 'All 32 modules are already in nominal active health.' });
      return;
    }
    setHealingAll(true);
    setNotice(null);
    let restored = 0;
    try {
      for (const cell of inactive) {
        await clientModuleRegistry.activate(cell.entry.manifest.id, {
          autoActivateDependencies: true,
        });
        restored += 1;
      }
      clientModuleRegistry.runAllHealthChecks();
      syncFromRegistry();
      void syncServerFleetHealth();
      setNotice({
        type: 'ok',
        text: `Self-healing activation completed: restored ${restored} module(s) back to nominal health.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to restore one or more degraded modules.',
      });
    } finally {
      setHealingAll(false);
    }
  };

  const handleToggleModule = async (cell: EnrichedModuleCell) => {
    const id = cell.entry.manifest.id;
    setBusyModuleId(id);
    setNotice(null);
    try {
      if (cell.entry.status === 'active') {
        await clientModuleRegistry.deactivate(id);
        setNotice({ type: 'ok', text: `Deactivated ${cell.entry.manifest.name} (${id}).` });
      } else {
        await clientModuleRegistry.activate(id, { autoActivateDependencies: true });
        setNotice({ type: 'ok', text: `Activated ${cell.entry.manifest.name} (${id}).` });
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dependency guard rejected status change.',
      });
    } finally {
      setBusyModuleId(null);
    }
  };

  const handleProbeSingle = (moduleId: string) => {
    const result = clientModuleRegistry.runHealthCheck(moduleId);
    setNotice({
      type: result.healthy ? 'ok' : 'err',
      text: `${moduleId} health probe: ${result.state.toUpperCase()} (${result.latencyMs}ms) — ${result.message}`,
    });
  };

  const renderTile = (cell: EnrichedModuleCell) => {
    const id = cell.entry.manifest.id;
    const isSelected = selectedModuleId === id;
    const isUpstream = focusUpstream.has(id);
    const isDownstream = focusDownstream.has(id);
    const dimUnrelated =
      Boolean(hoveredModuleId) &&
      hoveredModuleId !== id &&
      !isUpstream &&
      !isDownstream;

    const statusText =
      cell.heatTier === 'nominal'
        ? 'Active'
        : cell.heatTier === 'degraded'
          ? 'Degraded'
          : cell.heatTier === 'paused'
            ? 'Paused'
            : 'Error';

    const statusColor =
      cell.heatTier === 'nominal'
        ? 'text-emerald-800 dark:text-emerald-300'
        : cell.heatTier === 'degraded'
          ? 'text-amber-800 dark:text-amber-300'
          : cell.heatTier === 'paused'
            ? 'text-slate-600 dark:text-slate-400'
            : 'text-rose-800 dark:text-rose-300';

    return (
      <button
        key={id}
        type="button"
        data-testid={`heatmap-cell-${id}`}
        onClick={() => setSelectedModuleId(id)}
        onMouseEnter={() => setHoveredModuleId(id)}
        onMouseLeave={() => setHoveredModuleId(null)}
        style={{ opacity: dimUnrelated ? 0.45 : 1 }}
        className={`text-left rounded-lg border p-3 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B1A] ${getHeatTileClasses(
          cell.heatTier,
          isSelected,
          isUpstream,
          isDownstream
        )}`}
      >
        <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>{cell.entry.manifest.blueprintNumber}</span>
          <span>v{cell.entry.manifest.version}</span>
        </div>

        <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-white truncate">
          {cell.entry.manifest.shortName}
        </div>

        <div className="mt-2 flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
          <span className={`font-semibold ${statusColor}`}>{statusText}</span>
          <span className="text-slate-600 dark:text-slate-400">
            {cell.totalDepCount === 0
              ? 'Root'
              : `${cell.resolvedDepCount}/${cell.totalDepCount} deps`}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div
      data-testid="module-health-dashboard"
      className="space-y-6 text-slate-900 dark:text-slate-100"
    >
      {/* Top Workspace Section Switcher: 32-Module Heatmap vs. Full Health Log, Security & Stress Audit Report */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            data-testid="health-section-heatmap-btn"
            onClick={() => setDashboardSection('heatmap')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              dashboardSection === 'heatmap'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            32-Module Health Heatmap
          </button>
          <button
            type="button"
            data-testid="health-section-audit-report-btn"
            onClick={() => setDashboardSection('audit_report')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              dashboardSection === 'audit_report'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Health Log, Security &amp; Stress Audit Report
          </button>
        </div>
      </div>

      {dashboardSection === 'audit_report' ? (
        <PlatformHealthAuditReportPanel tenantId={tenantId} />
      ) : (
        <>
      {/* Header Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Business OS Workspace</span>
            <span aria-hidden="true">/</span>
            <span>ModuleRegistry Live Subscription</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Updated {formatClock(lastUpdatedAt)}</span>
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            32-Module Health & Dependency Resolution Heatmap
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Real-time thermal map of initialization status, semantic versioning, and upstream/downstream dependency resolution across all 32 Blueprint modules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="heatmap-auto-refresh-toggle"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              autoRefresh
                ? 'border-emerald-600/40 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            Live Sync: {autoRefresh ? 'On' : 'Paused'}
          </button>

          {metrics.nominal < metrics.total && (
            <button
              type="button"
              data-testid="heatmap-heal-all-btn"
              disabled={healingAll}
              onClick={() => void handleHealInactiveModules()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {healingAll ? 'Restoring...' : 'Restore All Modules'}
            </button>
          )}

          <button
            type="button"
            data-testid="heatmap-open-stress-audit-btn"
            onClick={() => setDashboardSection('audit_report')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-[#FF6B1A]" />
            Stress &amp; Audit Report
          </button>

          <button
            type="button"
            data-testid="heatmap-probe-all-btn"
            onClick={handleProbeAll}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#FF6B1A] hover:bg-[#e85d10] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Re-Verify All 32
          </button>
        </div>
      </div>

      {/* Live Server-Side Fleet Sync Summary Strip */}
      {serverFleet && (
        <div
          data-testid="heatmap-server-fleet-strip"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2.5 text-slate-600 dark:text-slate-300">
            <Server className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="font-semibold text-slate-900 dark:text-white">
              Server Microservice Fleet Synced
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {serverFleet.backendHealthy}/{serverFleet.backendTotal} backend services healthy
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {serverFleet.blueprintHealthy}/{serverFleet.blueprintTotal} Blueprint + Add-Ons nominal
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              p95 probe {serverFleet.p95BackendLatencyMs}ms
            </span>
          </div>
          <div className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
            Grade {serverFleet.overallGrade} ({serverFleet.readinessScore}/100) ·{' '}
            {serverFleet.fleetAvailabilityPct}% availability
          </div>
        </div>
      )}

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Nominal Modules
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
              {metrics.nominal} / {metrics.total}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {metrics.versionSummary}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Dependency Resolution Rate
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900 dark:text-white">
              {metrics.resolutionPct}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {metrics.resolvedEdges}/{metrics.totalEdges} edges resolved
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Thermal State Counts
          </div>
          <div className="mt-1.5 flex items-center gap-2.5 text-xs font-mono tabular-nums">
            <span className="text-amber-700 dark:text-amber-400 font-semibold">
              {metrics.degraded} Degraded
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-slate-600 dark:text-slate-400 font-semibold">
              {metrics.paused} Paused
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-rose-700 dark:text-rose-400 font-semibold">
              {metrics.critical} Error
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Heatmap Highlight Legend
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm border-2 border-sky-500 inline-block" />
              Upstream
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm border-2 border-orange-500 inline-block" />
              Dependent
            </span>
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-lg px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border ${
            notice.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
              : 'border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter & Layout Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[220px] max-w-xs flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search module, ID, or container..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6B1A]/40"
            />
          </div>

          <select
            aria-label="Filter heatmap by health state"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
          >
            <option value="all">All Health States ({enrichedCells.length})</option>
            <option value="nominal">Nominal ({metrics.nominal})</option>
            <option value="degraded">Degraded ({metrics.degraded})</option>
            <option value="paused">Paused ({metrics.paused})</option>
            <option value="critical">Error / Unresolved ({metrics.critical})</option>
          </select>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setLayoutMode('unified')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              layoutMode === 'unified'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            Unified 32-Cell Grid
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('by_domain')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              layoutMode === 'by_domain'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            By Domain
          </button>
        </div>
      </div>

      {/* Main Split: Interactive Heatmap + Live Telemetry Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Interactive 32-Module Heatmap Surface */}
        <div
          data-testid="module-health-heatmap-grid"
          className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-5"
        >
          {filteredCells.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No modules match the active heatmap filters.
            </div>
          ) : layoutMode === 'unified' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {filteredCells.map((cell) => renderTile(cell))}
            </div>
          ) : (
            <div className="space-y-5">
              {DOMAIN_ORDER.map((domain) => {
                const groupCells = filteredCells.filter(
                  (c) => c.entry.manifest.category === domain
                );
                if (groupCells.length === 0) return null;
                return (
                  <div key={domain} className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-1.5">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {DOMAIN_LABELS[domain]}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {groupCells.filter((c) => c.heatTier === 'nominal').length}/{groupCells.length}{' '}
                        nominal
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {groupCells.map((cell) => renderTile(cell))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Module Telemetry Inspector */}
        <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          {selectedCell ? (
            <>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                  <span>Module {selectedCell.entry.manifest.blueprintNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedCell.entry.manifest.id}</span>
                  <span aria-hidden="true">·</span>
                  <span>v{selectedCell.entry.manifest.version}</span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {selectedCell.entry.manifest.name}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {selectedCell.entry.manifest.description}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs border-y border-slate-200 dark:border-slate-800 py-4">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Initialization</dt>
                  <dd
                    className={`mt-0.5 font-semibold ${
                      selectedCell.entry.status === 'active'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : selectedCell.entry.status === 'error'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {selectedCell.entry.status.toUpperCase()}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Dependency Health</dt>
                  <dd
                    className={`mt-0.5 font-mono font-semibold ${
                      selectedCell.validation.valid
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {selectedCell.validation.valid ? 'RESOLVED' : 'UNRESOLVED'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Service Container</dt>
                  <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                    {selectedCell.entry.manifest.serviceContainerId}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Probe Latency</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {(selectedCell.entry.health?.latencyMs ?? 0.05).toFixed(2)} ms
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Initialized At</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatClock(selectedCell.entry.initializedAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Activated At</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatClock(selectedCell.entry.activatedAt)}
                  </dd>
                </div>
                {serverFleet?.byModuleId[selectedCell.entry.manifest.id] && (
                  <>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Backend Microservice</dt>
                      <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                        {serverFleet.byModuleId[selectedCell.entry.manifest.id].backendServiceId}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Server Probe Health</dt>
                      <dd
                        className={`mt-0.5 font-mono font-semibold uppercase ${
                          serverFleet.byModuleId[selectedCell.entry.manifest.id].status === 'healthy'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {serverFleet.byModuleId[selectedCell.entry.manifest.id].status} (
                        {serverFleet.byModuleId[selectedCell.entry.manifest.id].latencyMs.toFixed(2)}ms)
                      </dd>
                    </div>
                  </>
                )}
              </dl>

              {/* Dependency Resolution Breakdown */}
              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Dependency Resolution ({selectedCell.resolvedDepCount}/{selectedCell.totalDepCount})
                </div>

                {selectedCell.entry.manifest.dependencies.length === 0 ? (
                  <div className="text-slate-500 dark:text-slate-400">
                    Zero upstream dependencies (platform foundation).
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedCell.entry.manifest.dependencies.map((depId) => {
                      const isMissing = selectedCell.validation.missingDependencies.includes(depId);
                      const isInactive = selectedCell.validation.inactiveDependencies.includes(depId);
                      return (
                        <button
                          key={depId}
                          type="button"
                          onClick={() => setSelectedModuleId(depId)}
                          className={`px-2.5 py-1 rounded-md font-mono border transition-colors ${
                            isMissing || isInactive
                              ? 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300'
                              : 'border-sky-300/70 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50'
                          }`}
                        >
                          {depId} {isMissing ? '(missing)' : isInactive ? '(inactive)' : '✓'}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="pt-1">
                  <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                    Downstream Dependents ({selectedCell.dependents.length})
                  </div>
                  {selectedCell.dependents.length === 0 ? (
                    <div className="text-slate-500 dark:text-slate-400">Leaf module.</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedCell.dependents.map((depId) => (
                        <button
                          key={depId}
                          type="button"
                          onClick={() => setSelectedModuleId(depId)}
                          className="px-2.5 py-1 rounded-md font-mono border border-orange-300/70 dark:border-orange-700 bg-orange-50/70 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-900/50 transition-colors"
                        >
                          {depId}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleProbeSingle(selectedCell.entry.manifest.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors"
                >
                  <Activity className="w-3.5 h-3.5" />
                  Run Probe
                </button>
                <button
                  type="button"
                  disabled={busyModuleId === selectedCell.entry.manifest.id}
                  onClick={() => void handleToggleModule(selectedCell)}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                    selectedCell.entry.status === 'active'
                      ? 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                      : 'bg-[#FF6B1A] hover:bg-[#e85d10] text-white'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  {selectedCell.entry.status === 'active' ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500">Select a module tile on the heatmap.</div>
          )}
        </div>
      </div>

      {/* Periodic Background State Snapshot Safety Vault */}
      <SnapshotSafetyPanel />
        </>
      )}
    </div>
  );
};
