import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Play,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import {
  clientModuleRegistry,
  type RegisteredModuleEntry,
} from '../platform/ModuleRegistry';
import { bootstrapClientModuleRegistry } from '../platform/moduleManifests';
import {
  platformEventBus,
  type CanonicalEventEnvelope,
  type DeadLetterEventEntry,
  type EventBusMetrics,
  type RegisteredEventSubscription,
} from '../platform/EventBus';
import { appServices } from '../services';
import type { ModuleDomainCategory } from '../modules/moduleRegistry';

interface ModuleDiagnosticDashboardProps {
  tenantId?: string;
}

type DiagnosticView = 'graph' | 'matrix' | 'event_bus';

interface DagNodePosition {
  id: string;
  entry: RegisteredModuleEntry;
  layer: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

const CATEGORY_LABELS: Record<ModuleDomainCategory, string> = {
  commercial_cx: 'Commercial & CX',
  enterprise_ops: 'Enterprise Ops',
  content_growth: 'Content & Growth',
  platform_data: 'Platform & Data',
  industry_solutions: 'Industry Solutions',
  specialized_addons: 'Specialized Add-Ons',
};

const LAYER_TITLES = [
  'Layer 0 · Foundation',
  'Layer 1 · Core Domains',
  'Layer 2 · Operations & Commerce',
  'Layer 3 · Industry & Edge',
];

function computeLayeredDagLayout(entries: RegisteredModuleEntry[]): {
  nodes: DagNodePosition[];
  nodeMap: Map<string, DagNodePosition>;
  edges: Array<{ from: string; to: string }>;
  svgWidth: number;
  svgHeight: number;
} {
  const byId = new Map(entries.map((e) => [e.manifest.id, e]));
  const depthMemo = new Map<string, number>();

  const computeDepth = (id: string, visiting = new Set<string>()): number => {
    if (depthMemo.has(id)) return depthMemo.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const entry = byId.get(id);
    if (!entry || entry.manifest.dependencies.length === 0) {
      depthMemo.set(id, 0);
      return 0;
    }
    let maxParent = 0;
    for (const dep of entry.manifest.dependencies) {
      if (byId.has(dep)) {
        maxParent = Math.max(maxParent, computeDepth(dep, visiting) + 1);
      }
    }
    depthMemo.set(id, maxParent);
    return maxParent;
  };

  entries.forEach((e) => computeDepth(e.manifest.id));

  const layers = new Map<number, RegisteredModuleEntry[]>();
  let maxLayer = 0;
  for (const entry of entries) {
    const rawDepth = depthMemo.get(entry.manifest.id) ?? 0;
    const clampedLayer = Math.min(rawDepth, 3);
    maxLayer = Math.max(maxLayer, clampedLayer);
    if (!layers.has(clampedLayer)) layers.set(clampedLayer, []);
    layers.get(clampedLayer)!.push(entry);
  }

  const colWidth = 236;
  const colGap = 76;
  const nodeWidth = 212;
  const nodeHeight = 52;
  const rowGap = 14;
  const padX = 28;
  const padY = 56;

  const nodes: DagNodePosition[] = [];
  const nodeMap = new Map<string, DagNodePosition>();
  let maxRows = 1;

  for (let layer = 0; layer <= maxLayer; layer++) {
    const colItems = (layers.get(layer) || []).sort((a, b) =>
      a.manifest.blueprintNumber.localeCompare(b.manifest.blueprintNumber)
    );
    maxRows = Math.max(maxRows, colItems.length);
    colItems.forEach((entry, rowIdx) => {
      const x = padX + layer * (colWidth + colGap);
      const y = padY + rowIdx * (nodeHeight + rowGap);
      const pos: DagNodePosition = {
        id: entry.manifest.id,
        entry,
        layer,
        x,
        y,
        width: nodeWidth,
        height: nodeHeight,
      };
      nodes.push(pos);
      nodeMap.set(entry.manifest.id, pos);
    });
  }

  const edges: Array<{ from: string; to: string }> = [];
  for (const entry of entries) {
    for (const dep of entry.manifest.dependencies) {
      if (nodeMap.has(dep)) {
        edges.push({ from: dep, to: entry.manifest.id });
      }
    }
  }

  const svgWidth = padX * 2 + (maxLayer + 1) * colWidth + maxLayer * colGap;
  const svgHeight = Math.max(460, padY + maxRows * (nodeHeight + rowGap) + 32);

  return { nodes, nodeMap, edges, svgWidth, svgHeight };
}

function formatTimeShort(iso?: string): string {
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

export const ModuleDiagnosticDashboard: React.FC<ModuleDiagnosticDashboardProps> = ({
  tenantId = 'default-workspace',
}) => {
  const [activeView, setActiveView] = useState<DiagnosticView>('graph');
  const [modules, setModules] = useState<RegisteredModuleEntry[]>(() =>
    clientModuleRegistry.listAll()
  );
  const [selectedModuleId, setSelectedModuleId] = useState<string>('commerce');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [autoMonitor, setAutoMonitor] = useState<boolean>(true);
  const [lastProbeAt, setLastProbeAt] = useState<string>(() => new Date().toISOString());
  const [busyModuleId, setBusyModuleId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Live Event Bus telemetry state
  const [eventHistory, setEventHistory] = useState<CanonicalEventEnvelope[]>(() =>
    platformEventBus.getHistory(60)
  );
  const [subscriptions, setSubscriptions] = useState<RegisteredEventSubscription[]>(() =>
    platformEventBus.getSubscriptions()
  );
  const [deadLetters, setDeadLetters] = useState<DeadLetterEventEntry[]>(() =>
    platformEventBus.getDeadLetters()
  );
  const [busMetrics, setBusMetrics] = useState<EventBusMetrics>(() =>
    platformEventBus.getMetrics()
  );

  const syncBusSnapshot = useCallback(() => {
    setEventHistory(platformEventBus.getHistory(60));
    setSubscriptions(platformEventBus.getSubscriptions());
    setDeadLetters(platformEventBus.getDeadLetters());
    setBusMetrics(platformEventBus.getMetrics());
  }, []);

  const syncRegistrySnapshot = useCallback(() => {
    setModules(clientModuleRegistry.listAll());
  }, []);

  // Bootstrap all 32 modules & subscribe to live registry + event bus updates
  useEffect(() => {
    void bootstrapClientModuleRegistry(clientModuleRegistry, appServices).then(() => {
      clientModuleRegistry.runAllHealthChecks();
      syncRegistrySnapshot();
      syncBusSnapshot();
      setLastProbeAt(new Date().toISOString());
    });

    const unsubRegistry = clientModuleRegistry.subscribe(() => {
      syncRegistrySnapshot();
    });
    const unsubBus = platformEventBus.subscribeAll(() => {
      syncBusSnapshot();
    });

    return () => {
      unsubRegistry();
      unsubBus();
    };
  }, [syncBusSnapshot, syncRegistrySnapshot]);

  // Live status polling loop when Auto-Monitor is enabled
  useEffect(() => {
    if (!autoMonitor) return;
    const interval = window.setInterval(() => {
      clientModuleRegistry.runAllHealthChecks();
      setLastProbeAt(new Date().toISOString());
      syncRegistrySnapshot();
      syncBusSnapshot();
    }, 3000);
    return () => window.clearInterval(interval);
  }, [autoMonitor, syncBusSnapshot, syncRegistrySnapshot]);

  const handleRunFullHealthProbe = () => {
    clientModuleRegistry.runAllHealthChecks();
    setLastProbeAt(new Date().toISOString());
    syncRegistrySnapshot();
    setFeedback({
      type: 'ok',
      text: `Completed live health & dependency probes across all ${clientModuleRegistry.listAll().length} registered modules.`,
    });
  };

  const handleSimulateOrderCreatedEvent = () => {
    const orderNum = `ORD-DIAG-${Math.floor(1000 + Math.random() * 9000)}`;
    const envelope = platformEventBus.publish(
      'orderCreated',
      {
        orderId: `ord-diag-${Date.now().toString(36)}`,
        orderNumber: orderNum,
        tenantId,
        baseCurrency: 'INR',
        clientName: 'Arjun Deshmukh (Diagnostic Probe)',
        clientEmail: 'arjun.deshmukh@diagnostic-verify.in',
        shippingAddress: 'Nariman Point, Mumbai 400021',
        paymentMethod: 'upi_qr',
        totalAmount: 14160,
        lineItems: [{ title: 'Succezo Enterprise Node License', quantity: 1, price: 14160 }],
        actorEmail: 'diagnostics@platform',
      },
      {
        sourceModule: 'commerce',
        tenantId,
        idempotencyKey: `orderCreated:${tenantId}:${orderNum}`,
      }
    );
    syncBusSnapshot();
    const targets = envelope.deliveries.map((d) => `${d.subscriberModule} (${d.status})`).join(', ');
    setFeedback({
      type: envelope.status === 'failed' ? 'err' : 'ok',
      text: `Published 'orderCreated' (${orderNum}) · Delivered to: ${targets || 'no active subscribers'} in ${envelope.totalDurationMs}ms.`,
    });
  };

  const handleToggleModuleLifecycle = async (entry: RegisteredModuleEntry) => {
    setBusyModuleId(entry.manifest.id);
    setFeedback(null);
    try {
      if (entry.status === 'active') {
        await clientModuleRegistry.deactivate(entry.manifest.id);
        setFeedback({
          type: 'ok',
          text: `Deactivated ${entry.manifest.name} (${entry.manifest.id}).`,
        });
      } else {
        await clientModuleRegistry.activate(entry.manifest.id, {
          autoActivateDependencies: true,
        });
        setFeedback({
          type: 'ok',
          text: `Activated ${entry.manifest.name} (${entry.manifest.id}) with dependency verification.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lifecycle transition blocked by dependency rules.',
      });
    } finally {
      setBusyModuleId(null);
    }
  };

  const handleProbeSingleModule = (moduleId: string) => {
    const snap = clientModuleRegistry.runHealthCheck(moduleId);
    setLastProbeAt(snap.checkedAt);
    setFeedback({
      type: snap.healthy ? 'ok' : 'err',
      text: `Probed '${moduleId}': ${snap.state.toUpperCase()} (${snap.latencyMs}ms) — ${snap.message}`,
    });
  };

  const handleReplayDlq = (dlqId: string) => {
    const ok = platformEventBus.replayDeadLetter(dlqId);
    syncBusSnapshot();
    setFeedback({
      type: ok ? 'ok' : 'err',
      text: ok
        ? `Replayed dead-letter entry ${dlqId} successfully.`
        : `Replay failed for dead-letter entry ${dlqId}.`,
    });
  };

  // Summary KPIs
  const summary = useMemo(() => {
    const total = modules.length;
    const active = modules.filter((m) => m.status === 'active').length;
    const healthy = modules.filter((m) => m.health?.state === 'healthy').length;
    const degraded = modules.filter((m) => m.health?.state === 'degraded').length;
    const offline = modules.filter(
      (m) => m.status === 'deactivated' || m.status === 'error' || m.health?.state === 'offline'
    ).length;
    const latencies = modules
      .map((m) => m.health?.latencyMs)
      .filter((v): v is number => typeof v === 'number');
    const avgLatencyMs =
      latencies.length > 0
        ? Math.round((latencies.reduce((a, b) => a + b, 0) / latencies.length) * 100) / 100
        : 0;
    return { total, active, healthy, degraded, offline, avgLatencyMs };
  }, [modules]);

  // Dependency DAG layout
  const dag = useMemo(() => computeLayeredDagLayout(modules), [modules]);

  const selectedEntry = useMemo(
    () => modules.find((m) => m.manifest.id === selectedModuleId) || modules[0],
    [modules, selectedModuleId]
  );

  const selectedUpstream = useMemo(() => {
    if (!selectedEntry) return new Set<string>();
    return new Set(selectedEntry.manifest.dependencies);
  }, [selectedEntry]);

  const selectedDownstream = useMemo(() => {
    if (!selectedEntry) return new Set<string>();
    return new Set(clientModuleRegistry.getDependents(selectedEntry.manifest.id));
  }, [selectedEntry, modules]);

  // Filtered matrix rows
  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return modules.filter((entry) => {
      if (categoryFilter !== 'all' && entry.manifest.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.manifest.name.toLowerCase().includes(q) ||
        entry.manifest.id.toLowerCase().includes(q) ||
        entry.manifest.serviceContainerId.toLowerCase().includes(q) ||
        entry.manifest.blueprintNumber.includes(q)
      );
    });
  }, [modules, searchQuery, categoryFilter, statusFilter]);

  // Grouped Event Bus subscriptions by topic
  const subscriptionsByEvent = useMemo(() => {
    const grouped = new Map<string, RegisteredEventSubscription[]>();
    for (const sub of subscriptions) {
      if (!grouped.has(sub.event)) grouped.set(sub.event, []);
      grouped.get(sub.event)!.push(sub);
    }
    return Array.from(grouped.entries());
  }, [subscriptions]);

  return (
    <div
      data-testid="module-diagnostic-dashboard"
      className="space-y-6 text-slate-900 dark:text-slate-100"
    >
      {/* Top Control Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Business OS Infrastructure</span>
            <span aria-hidden="true">/</span>
            <span>ModuleRegistry & Canonical Event Bus</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Last probe {formatTimeShort(lastProbeAt)}</span>
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            32-Module Diagnostic & Live Telemetry Console
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Monitor initialization status, real-time health probes, topological dependency edges, and decoupled cross-module event deliveries across all 32 registered Blueprint modules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="diag-toggle-auto-monitor"
            onClick={() => setAutoMonitor((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              autoMonitor
                ? 'border-emerald-600/40 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            Live Polling: {autoMonitor ? 'On (3s)' : 'Paused'}
          </button>

          <button
            type="button"
            data-testid="diag-simulate-order-event-btn"
            onClick={handleSimulateOrderCreatedEvent}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Publish Test orderCreated
          </button>

          <button
            type="button"
            data-testid="diag-run-health-probes-btn"
            onClick={handleRunFullHealthProbe}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#FF6B1A] hover:bg-[#e85d10] text-white transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Run Health Probes
          </button>
        </div>
      </div>

      {/* KPI Strip — Single-Elevation Flat Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Registered & Active Modules
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {summary.active} / {summary.total}
            </span>
            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              {summary.total > 0 ? Math.round((summary.active / summary.total) * 100) : 0}% online
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Health Breakdown
          </div>
          <div className="mt-1.5 flex items-center gap-3 text-xs font-mono tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
              {summary.healthy} Healthy
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-amber-700 dark:text-amber-400 font-semibold">
              {summary.degraded} Degraded
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-rose-700 dark:text-rose-400 font-semibold">
              {summary.offline} Offline
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Mean Dependency Probe Latency
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {summary.avgLatencyMs.toFixed(2)} ms
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {dag.edges.length} DAG edges
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Canonical Event Bus
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {busMetrics.totalDelivered}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              deliveries · {busMetrics.activeSubscribers} subscribers · {busMetrics.dlqSize} DLQ
            </span>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-lg px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border ${
            feedback.type === 'ok'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
              : 'border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-75 hover:opacity-100 whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Segmented View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            data-testid="diag-tab-graph"
            onClick={() => setActiveView('graph')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'graph'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Dependency Graph (32 Modules)
          </button>
          <button
            type="button"
            data-testid="diag-tab-matrix"
            onClick={() => setActiveView('matrix')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'matrix'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Live Health Matrix
          </button>
          <button
            type="button"
            data-testid="diag-tab-event-bus"
            onClick={() => setActiveView('event_bus')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'event_bus'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Canonical Event Bus ({busMetrics.totalPublished})
          </button>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-sky-500 inline-block" /> Upstream dependency
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-orange-500 inline-block" /> Downstream dependent
          </span>
        </div>
      </div>

      {/* VIEW 1: INTERACTIVE 32-MODULE DEPENDENCY GRAPH + MODULE INSPECTOR */}
      {activeView === 'graph' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Interactive Layered DAG SVG Canvas */}
          <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-slate-500" />
                Topological Dependency Graph · Select any node to inspect lineage
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {dag.nodes.length} nodes · {dag.edges.length} directed edges
              </div>
            </div>

            <div className="overflow-x-auto p-3 bg-slate-50/60 dark:bg-slate-950/60">
              <svg
                data-testid="module-dependency-dag-svg"
                width={dag.svgWidth}
                height={dag.svgHeight}
                viewBox={`0 0 ${dag.svgWidth} ${dag.svgHeight}`}
                className="block select-none"
                role="img"
                aria-label="32-Module Topological Dependency Graph"
              >
                <defs>
                  <marker
                    id="arrow-neutral"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
                  </marker>
                  <marker
                    id="arrow-upstream"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284C7" />
                  </marker>
                  <marker
                    id="arrow-downstream"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#EA580C" />
                  </marker>
                </defs>

                {/* Column Layer Headers */}
                {LAYER_TITLES.map((title, idx) => (
                  <text
                    key={title}
                    x={28 + idx * (236 + 76)}
                    y={28}
                    className="fill-slate-500 dark:fill-slate-400 text-[11px] font-semibold"
                  >
                    {title}
                  </text>
                ))}

                {/* Directed Dependency Curves */}
                {dag.edges.map((edge) => {
                  const source = dag.nodeMap.get(edge.from);
                  const target = dag.nodeMap.get(edge.to);
                  if (!source || !target) return null;

                  const isUpstreamEdge =
                    selectedEntry && edge.to === selectedEntry.manifest.id;
                  const isDownstreamEdge =
                    selectedEntry && edge.from === selectedEntry.manifest.id;
                  const isHighlighted = isUpstreamEdge || isDownstreamEdge;

                  const x1 = source.x + source.width;
                  const y1 = source.y + source.height / 2;
                  const x2 = target.x;
                  const y2 = target.y + target.height / 2;
                  const ctrlOffset = Math.max(36, (x2 - x1) * 0.45);
                  const d = `M ${x1} ${y1} C ${x1 + ctrlOffset} ${y1}, ${x2 - ctrlOffset} ${y2}, ${x2} ${y2}`;

                  return (
                    <path
                      key={`${edge.from}->${edge.to}`}
                      d={d}
                      fill="none"
                      stroke={
                        isUpstreamEdge
                          ? '#0284C7'
                          : isDownstreamEdge
                            ? '#EA580C'
                            : '#CBD5E1'
                      }
                      strokeOpacity={isHighlighted ? 0.95 : 0.35}
                      strokeWidth={isHighlighted ? 2.2 : 1.1}
                      markerEnd={
                        isUpstreamEdge
                          ? 'url(#arrow-upstream)'
                          : isDownstreamEdge
                            ? 'url(#arrow-downstream)'
                            : 'url(#arrow-neutral)'
                      }
                    />
                  );
                })}

                {/* Module Nodes */}
                {dag.nodes.map((node) => {
                  const isSelected = selectedEntry?.manifest.id === node.id;
                  const isUpstream = selectedUpstream.has(node.id);
                  const isDownstream = selectedDownstream.has(node.id);
                  const isRelated = isSelected || isUpstream || isDownstream;
                  const status = node.entry.status;

                  const strokeColor = isSelected
                    ? '#FF6B1A'
                    : isUpstream
                      ? '#0284C7'
                      : isDownstream
                        ? '#EA580C'
                        : status === 'active'
                          ? '#16A34A'
                          : status === 'error'
                            ? '#DC2626'
                            : '#94A3B8';

                  const statusLabel =
                    status === 'active'
                      ? 'Active'
                      : status === 'deactivated'
                        ? 'Paused'
                        : status === 'error'
                          ? 'Error'
                          : status;

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onClick={() => setSelectedModuleId(node.id)}
                      className="cursor-pointer"
                      style={{ opacity: isRelated ? 1 : 0.52 }}
                    >
                      <rect
                        width={node.width}
                        height={node.height}
                        rx={8}
                        className="fill-white dark:fill-slate-900"
                        stroke={strokeColor}
                        strokeWidth={isSelected ? 2.2 : 1.2}
                      />
                      <text
                        x={10}
                        y={21}
                        className="fill-slate-900 dark:fill-slate-100 text-[11px] font-semibold"
                      >
                        {node.entry.manifest.blueprintNumber}.{' '}
                        {node.entry.manifest.shortName.length > 20
                          ? `${node.entry.manifest.shortName.slice(0, 19)}…`
                          : node.entry.manifest.shortName}
                      </text>
                      <text
                        x={10}
                        y={39}
                        className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                      >
                        {node.entry.manifest.serviceContainerId} · {statusLabel} ·{' '}
                        {(node.entry.health?.latencyMs ?? 0.1).toFixed(2)}ms
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Selected Module Detail Inspector */}
          <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            {selectedEntry ? (
              <>
                <div className="space-y-1">
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    Module {selectedEntry.manifest.blueprintNumber} · {selectedEntry.manifest.id} · v
                    {selectedEntry.manifest.version}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {selectedEntry.manifest.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {selectedEntry.manifest.description}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs border-y border-slate-200 dark:border-slate-800 py-4">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Lifecycle Status</dt>
                    <dd
                      className={`mt-0.5 font-semibold ${
                        selectedEntry.status === 'active'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : selectedEntry.status === 'error'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {selectedEntry.status.toUpperCase()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Health Probe</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {selectedEntry.health
                        ? `${selectedEntry.health.state.toUpperCase()} (${selectedEntry.health.latencyMs}ms)`
                        : 'Pending probe'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Service Container</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                      {selectedEntry.manifest.serviceContainerId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Domain</dt>
                    <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                      {CATEGORY_LABELS[selectedEntry.manifest.category]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Initialized At</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatTimeShort(selectedEntry.initializedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Activated At</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatTimeShort(selectedEntry.activatedAt)}
                    </dd>
                  </div>
                </dl>

                {selectedEntry.health?.message && (
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      Probe detail:{' '}
                    </span>
                    {selectedEntry.health.message}
                  </div>
                )}

                {/* Upstream & Downstream Links */}
                <div className="space-y-3">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                      Upstream Dependencies ({selectedEntry.manifest.dependencies.length})
                    </div>
                    {selectedEntry.manifest.dependencies.length === 0 ? (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Foundation module (no upstream dependencies)
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedEntry.manifest.dependencies.map((depId) => (
                          <button
                            key={depId}
                            type="button"
                            onClick={() => setSelectedModuleId(depId)}
                            className="px-2.5 py-1 rounded-md text-xs font-mono border border-sky-300/60 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors"
                          >
                            {depId}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                      Downstream Dependents ({selectedDownstream.size})
                    </div>
                    {selectedDownstream.size === 0 ? (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Leaf module (no dependent modules)
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {Array.from(selectedDownstream).map((depId) => (
                          <button
                            key={depId}
                            type="button"
                            onClick={() => setSelectedModuleId(depId)}
                            className="px-2.5 py-1 rounded-md text-xs font-mono border border-orange-300/60 dark:border-orange-700 bg-orange-50/70 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-900/50 transition-colors"
                          >
                            {depId}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Controls */}
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleProbeSingleModule(selectedEntry.manifest.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    Probe Health
                  </button>
                  <button
                    type="button"
                    disabled={busyModuleId === selectedEntry.manifest.id}
                    onClick={() => void handleToggleModuleLifecycle(selectedEntry)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                      selectedEntry.status === 'active'
                        ? 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                        : 'bg-[#FF6B1A] hover:bg-[#e85d10] text-white'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {selectedEntry.status === 'active' ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-500">Select a module node to inspect details.</div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: HIGH-DENSITY 32-MODULE LIVE HEALTH MATRIX */}
      {activeView === 'matrix' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by name, ID, or container..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6B1A]/40"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by domain"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                <option value="all">All Domains</option>
                <option value="commercial_cx">Commercial & CX</option>
                <option value="enterprise_ops">Enterprise Ops</option>
                <option value="content_growth">Content & Growth</option>
                <option value="platform_data">Platform & Data</option>
                <option value="industry_solutions">Industry Solutions</option>
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="deactivated">Deactivated</option>
                <option value="initialized">Initialized</option>
                <option value="error">Error</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 font-medium">#</th>
                  <th className="py-2.5 px-4 font-medium">Module</th>
                  <th className="py-2.5 px-4 font-medium">Domain</th>
                  <th className="py-2.5 px-4 font-medium">Service Container</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Health & Latency</th>
                  <th className="py-2.5 px-4 font-medium">Dependencies</th>
                  <th className="py-2.5 px-4 font-medium text-right">Initialized</th>
                  <th className="py-2.5 px-4 font-medium text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredModules.map((entry) => (
                  <tr
                    key={entry.manifest.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {entry.manifest.blueprintNumber}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {entry.manifest.name}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.manifest.id}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                      {CATEGORY_LABELS[entry.manifest.category]}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700 dark:text-slate-300">
                      {entry.manifest.serviceContainerId}
                    </td>
                    <td className="py-2.5 px-4 font-medium">
                      <span
                        className={
                          entry.status === 'active'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : entry.status === 'error'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {entry.status === 'active'
                          ? 'Active'
                          : entry.status === 'deactivated'
                            ? 'Deactivated'
                            : entry.status === 'error'
                              ? 'Error'
                              : entry.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {entry.health
                        ? `${entry.health.state} · ${entry.health.latencyMs.toFixed(2)}ms`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 max-w-[180px] truncate">
                      {entry.manifest.dependencies.length > 0
                        ? entry.manifest.dependencies.join(', ')
                        : 'Foundation'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatTimeShort(entry.initializedAt)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedModuleId(entry.manifest.id);
                          setActiveView('graph');
                        }}
                        className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        disabled={busyModuleId === entry.manifest.id}
                        onClick={() => void handleToggleModuleLifecycle(entry)}
                        className="text-xs font-medium text-slate-700 dark:text-slate-200 hover:underline disabled:opacity-40"
                      >
                        {entry.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredModules.length === 0 && (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      No registered modules match the current filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: CANONICAL CROSS-MODULE EVENT BUS MONITOR */}
      {activeView === 'event_bus' && (
        <div className="space-y-5">
          {/* Active Subscriber Routing Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Active Cross-Module Event Subscriptions ({subscriptions.length})
              </div>
              <button
                type="button"
                onClick={handleSimulateOrderCreatedEvent}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF6B1A] hover:underline"
              >
                <Play className="w-3.5 h-3.5" />
                Dispatch sample orderCreated
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {subscriptionsByEvent.map(([eventName, subs]) => (
                <div
                  key={eventName}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="font-mono font-semibold text-slate-900 dark:text-white">
                    {eventName}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 font-mono">
                    Subscribers:{' '}
                    {Array.from(new Set(subs.map((s) => s.subscriberModule))).join(' · ')}
                  </div>
                </div>
              ))}
              {subscriptionsByEvent.length === 0 && (
                <div className="px-4 py-6 text-xs text-slate-500">
                  No active subscriptions registered on the canonical Event Bus yet.
                </div>
              )}
            </div>
          </div>

          {/* Live Event Delivery Log */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Live Event Delivery Stream
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {busMetrics.totalPublished} published · {busMetrics.totalDelivered} delivered ·{' '}
                {busMetrics.deduplicatedCount} deduplicated
              </div>
            </div>

            {eventHistory.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  No cross-module events recorded yet
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Publish a test orderCreated event or run a module health probe to observe decoupled Finance and CRM delivery traces in real time.
                </p>
                <button
                  type="button"
                  onClick={handleSimulateOrderCreatedEvent}
                  className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#FF6B1A] hover:bg-[#e85d10] text-white transition-colors"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Publish Test orderCreated
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4 font-medium">Time</th>
                      <th className="py-2.5 px-4 font-medium">Event Topic</th>
                      <th className="py-2.5 px-4 font-medium">Source</th>
                      <th className="py-2.5 px-4 font-medium">Subscriber Deliveries</th>
                      <th className="py-2.5 px-4 font-medium">Outcome</th>
                      <th className="py-2.5 px-4 font-medium text-right">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {eventHistory.slice(0, 25).map((env) => (
                      <tr key={env.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatTimeShort(env.timestamp)}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {env.event}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {env.sourceModule}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {env.deliveries.length > 0
                            ? env.deliveries
                                .map(
                                  (d) =>
                                    `${d.subscriberModule}: ${d.status} (${d.durationMs.toFixed(2)}ms)`
                                )
                                .join(' · ')
                            : 'No active subscribers'}
                        </td>
                        <td className="py-2.5 px-4 font-medium whitespace-nowrap">
                          <span
                            className={
                              env.status === 'delivered'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : env.status === 'failed'
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {env.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {env.totalDurationMs.toFixed(2)} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Dead-Letter Queue */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-slate-500" />
                Dead-Letter Queue (Fault-Isolated Failures)
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {deadLetters.filter((d) => !d.replayed).length} pending replay
              </span>
            </div>

            {deadLetters.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Zero dead-letter failures recorded. All subscriber deliveries succeeded cleanly.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {deadLetters.map((dlq) => (
                  <div
                    key={dlq.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {dlq.event}
                      </span>{' '}
                      <span className="text-slate-500">→ {dlq.subscriberModule}</span>
                      <div className="text-rose-700 dark:text-rose-400 mt-0.5">
                        {dlq.errorMessage}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={dlq.replayed}
                      onClick={() => handleReplayDlq(dlq.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {dlq.replayed ? 'Replayed' : 'Replay'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
