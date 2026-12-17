import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Package,
  Radio,
  RotateCcw,
  ShieldAlert,
  Truck,
  UserCheck,
} from 'lucide-react';
import type { ModuleServiceId } from '../modules/moduleRegistry';
import type {
  CrossFunctionalChainId,
  CrossFunctionalFlowOverview,
  CrossFunctionalLiveStateSnapshot,
  FlowStageLiveStatus,
  FlowStageStateSnapshot,
  FlowStateUpdateEvent,
  FlowStreamConnectionState,
  FlowTrackingStageId,
} from '../utils/crossFunctionalFlowClient';

interface ChainLiveStateTrackerProps {
  liveState: CrossFunctionalLiveStateSnapshot | null;
  overview: CrossFunctionalFlowOverview | null;
  connectionState: FlowStreamConnectionState;
  recentEvents: FlowStateUpdateEvent[];
  lastUpdatedStageId?: FlowTrackingStageId | null;
  busyAction: string | null;
  revalidating?: boolean;
  onSelectStageNode?: (topologyNodeId: string, chainId: CrossFunctionalChainId) => void;
  onApproveSaga?: (sagaId: string) => void;
  onReceiveSto?: (transferId: string) => void;
  onReverseSaga?: (sagaId: string) => void;
  onTriggerP2PQuick?: (mode: 'matched' | 'variance_hold') => void;
  onTriggerH2PQuick?: () => void;
  onNavigateModule?: (moduleId: ModuleServiceId) => void;
}

function getStatusClasses(status: FlowStageLiveStatus): {
  text: string;
  border: string;
  indicatorBg: string;
} {
  switch (status) {
    case 'completed':
    case 'nominal':
      return {
        text: 'text-emerald-700 dark:text-emerald-400',
        border: 'border-emerald-300/80 dark:border-emerald-800/80',
        indicatorBg: 'bg-emerald-600 dark:bg-emerald-400',
      };
    case 'in_transit':
    case 'awaiting_approval':
      return {
        text: 'text-amber-700 dark:text-amber-400',
        border: 'border-amber-300/80 dark:border-amber-800/80',
        indicatorBg: 'bg-amber-600 dark:bg-amber-400',
      };
    case 'attention':
    case 'reversed':
      return {
        text: 'text-red-700 dark:text-red-400',
        border: 'border-red-300/80 dark:border-red-800/80',
        indicatorBg: 'bg-red-600 dark:bg-red-400',
      };
    default:
      return {
        text: 'text-neutral-500 dark:text-neutral-400',
        border: 'border-neutral-200 dark:border-neutral-800',
        indicatorBg: 'bg-neutral-400 dark:bg-neutral-600',
      };
  }
}

function formatEventTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const ChainLiveStateTracker: React.FC<ChainLiveStateTrackerProps> = ({
  liveState,
  overview,
  connectionState,
  recentEvents,
  lastUpdatedStageId,
  busyAction,
  revalidating = false,
  onSelectStageNode,
  onApproveSaga,
  onReceiveSto,
  onReverseSaga,
  onTriggerP2PQuick,
  onTriggerH2PQuick,
  onNavigateModule,
}) => {
  const [selectedStageId, setSelectedStageId] = useState<FlowTrackingStageId>('p2p_3wm');

  const p2p = liveState?.procureToPay;
  const h2p = liveState?.hireToPay;

  const allStages = useMemo<FlowStageStateSnapshot[]>(() => {
    return [...(p2p?.stages || []), ...(h2p?.stages || [])];
  }, [p2p?.stages, h2p?.stages]);

  const selectedStage = useMemo(() => {
    return allStages.find((s) => s.stageId === selectedStageId) || allStages[0] || null;
  }, [allStages, selectedStageId]);

  const stageEvents = useMemo(() => {
    if (!selectedStage) return recentEvents.slice(0, 5);
    const matching = recentEvents.filter(
      (ev) => ev.stageId === selectedStage.stageId || ev.chainId === selectedStage.chainId
    );
    return matching.slice(0, 5);
  }, [recentEvents, selectedStage]);

  const pendingP2pHolds = useMemo(
    () =>
      (overview?.sagas || []).filter(
        (s) => s.chainId === 'procure_to_pay' && s.status === 'awaiting_approval'
      ),
    [overview?.sagas]
  );

  const inTransitStos = useMemo(
    () => (overview?.stockTransfers || []).filter((t) => t.status === 'in_transit'),
    [overview?.stockTransfers]
  );

  const latestCompletedH2pSaga = useMemo(
    () =>
      (overview?.sagas || []).find(
        (s) => s.chainId === 'hire_to_pay' && s.status === 'completed' && s.postedVoucherIds.length > 0
      ) || null,
    [overview?.sagas]
  );

  const handleStageSelect = (stage: FlowStageStateSnapshot) => {
    setSelectedStageId(stage.stageId);
    if (stage.chainId !== 'shared_gl') {
      onSelectStageNode?.(stage.topologyNodeId, stage.chainId);
    }
  };

  const renderStagePipeline = (
    title: string,
    chainId: 'procure_to_pay' | 'hire_to_pay',
    overallStatus: FlowStageLiveStatus,
    overallLabel: string,
    metricSummary: string,
    stages: FlowStageStateSnapshot[]
  ) => {
    const overallTone = getStatusClasses(overallStatus);

    return (
      <div
        data-testid={`live-chain-tracker-${chainId}`}
        className="p-4 flex flex-col justify-between gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">{title}</h3>
              <span className={`inline-flex items-center gap-1.5 text-xs font-mono ${overallTone.text}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${overallTone.indicatorBg}`} />
                {overallLabel}
              </span>
            </div>
            <p className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
              {metricSummary}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {chainId === 'procure_to_pay' && onTriggerP2PQuick && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => onTriggerP2PQuick('variance_hold')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-900 text-[11px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Package className="w-3 h-3" />
                Test Variance Hold
              </button>
            )}
            {chainId === 'hire_to_pay' && onTriggerH2PQuick && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={onTriggerH2PQuick}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-900 text-[11px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <UserCheck className="w-3 h-3" />
                Run Payrun GL
              </button>
            )}
          </div>
        </div>

        {/* Interactive Stage-by-Stage State Indicators */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {stages.map((stage, idx) => {
            const isSelected = selectedStage?.stageId === stage.stageId;
            const isFresh = lastUpdatedStageId === stage.stageId;
            const tone = getStatusClasses(stage.status);

            return (
              <button
                key={stage.stageId}
                type="button"
                data-testid={`state-indicator-${stage.stageId}`}
                aria-pressed={isSelected}
                onClick={() => handleStageSelect(stage)}
                className={`group text-left p-2.5 rounded-md border transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? 'border-neutral-950 dark:border-white bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                    : `${tone.border} bg-white dark:bg-neutral-950 hover:bg-neutral-50 dark:hover:bg-neutral-900/60 text-neutral-900 dark:text-neutral-100`
                } ${isFresh && !isSelected ? 'ring-1 ring-emerald-500/70' : ''}`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-mono">
                  <span className={isSelected ? 'opacity-75' : 'text-neutral-500 dark:text-neutral-400'}>
                    0{idx + 1} · {stage.moduleId}
                  </span>
                  <span className="tabular-nums font-semibold">
                    {stage.activeCount}
                  </span>
                </div>

                <div className="text-xs font-semibold truncate">{stage.label}</div>

                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-current/10">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-mono truncate ${
                      isSelected ? 'text-current' : tone.text
                    }`}
                  >
                    {stage.status === 'awaiting_approval' || stage.status === 'attention' ? (
                      <ShieldAlert className="w-3 h-3 shrink-0" />
                    ) : stage.status === 'in_transit' ? (
                      <Truck className="w-3 h-3 shrink-0" />
                    ) : stage.status === 'completed' || stage.status === 'nominal' ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : stage.status === 'reversed' ? (
                      <RotateCcw className="w-3 h-3 shrink-0" />
                    ) : (
                      <Clock className="w-3 h-3 shrink-0" />
                    )}
                    <span className="truncate">{stage.statusLabel}</span>
                  </span>
                  {idx < stages.length - 1 && (
                    <ArrowRight className="w-3 h-3 opacity-40 shrink-0 hidden sm:block" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const connectionTone =
    connectionState === 'connected'
      ? 'text-emerald-700 dark:text-emerald-400'
      : connectionState === 'reconnecting'
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-neutral-500 dark:text-neutral-400';

  const connectionLabel =
    connectionState === 'connected'
      ? 'Live SSE Connected'
      : connectionState === 'connecting'
      ? 'Connecting Stream…'
      : connectionState === 'reconnecting'
      ? 'Reconnecting Stream…'
      : 'Stream Standby';

  return (
    <section
      data-testid="chain-live-state-tracker"
      className={`rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden ${
        revalidating ? 'workspace-shimmer-surface' : ''
      }`}
    >
      {/* Header Bar with Real SSE Connection Telemetry */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-neutral-500 shrink-0" />
          <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
            Real-Time Chain State Tracking · Procure-to-Pay &amp; Hire-to-Pay
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <span
            data-testid="flow-stream-status"
            className={`inline-flex items-center gap-1.5 ${connectionTone}`}
          >
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span>{connectionLabel}</span>
          </span>
          <span className="text-neutral-400" aria-hidden="true">
            ·
          </span>
          <span className="text-neutral-500 dark:text-neutral-400 tabular-nums">
            Seq #{liveState?.sequence ?? 0}
          </span>
          <span className="text-neutral-400" aria-hidden="true">
            ·
          </span>
          <span className="text-neutral-500 dark:text-neutral-400 tabular-nums">
            Updated {formatEventTime(liveState?.generatedAt)}
          </span>
        </div>
      </div>

      {/* Side-by-Side Interactive P2P & H2P State Pipelines */}
      <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-neutral-200 dark:divide-neutral-800 items-stretch">
        {renderStagePipeline(
          'Procure-to-Pay Live State',
          'procure_to_pay',
          p2p?.overallStatus || 'idle',
          p2p?.overallLabel || 'Ready',
          `${p2p?.totalRuns ?? 0} sagas · ${p2p?.openHolds ?? 0} holds · ${p2p?.inTransitStos ?? 0} STO in transit · ${p2p?.postedApVouchers ?? 0} AP GL`,
          p2p?.stages || []
        )}

        {renderStagePipeline(
          'Hire-to-Pay Live State',
          'hire_to_pay',
          h2p?.overallStatus || 'idle',
          h2p?.overallLabel || 'Ready',
          `${h2p?.totalRuns ?? 0} sagas · ${h2p?.activeEmployees ?? 0} active staff · ${h2p?.postedPayrollBatches ?? 0} posted GL · ${h2p?.reversedPayrollBatches ?? 0} reversed`,
          h2p?.stages || []
        )}
      </div>

      {/* Interactive Selected Stage Action & Live Transition Log */}
      {selectedStage && (
        <div
          data-testid="live-stage-inspector"
          className="border-t border-neutral-200 dark:border-neutral-800 px-4 py-3 bg-neutral-50/40 dark:bg-neutral-900/30 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
        >
          <div className="lg:col-span-6 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-neutral-950 dark:text-white">
                {selectedStage.label}
              </span>
              <span className="text-neutral-400" aria-hidden="true">
                ·
              </span>
              <span className={`font-mono ${getStatusClasses(selectedStage.status).text}`}>
                {selectedStage.statusLabel}
              </span>
              {selectedStage.lastRef && (
                <>
                  <span className="text-neutral-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-neutral-500 dark:text-neutral-400">
                    Ref {selectedStage.lastRef}
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              {selectedStage.lastSummary}
            </p>

            {/* Context-Aware Immediate Stage Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {selectedStage.stageId === 'p2p_3wm' &&
                pendingP2pHolds.length > 0 &&
                onApproveSaga && (
                  <button
                    type="button"
                    data-testid="tracker-approve-p2p-hold-btn"
                    disabled={busyAction !== null}
                    onClick={() => onApproveSaga(pendingP2pHolds[0].id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve Hold ({pendingP2pHolds[0].triggerEntity.label})
                  </button>
                )}

              {selectedStage.stageId === 'p2p_grn' &&
                inTransitStos.length > 0 &&
                onReceiveSto && (
                  <button
                    type="button"
                    data-testid="tracker-receive-sto-btn"
                    disabled={busyAction !== null}
                    onClick={() => onReceiveSto(inTransitStos[0].id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    Confirm Receipt ({inTransitStos[0].transferNumber})
                  </button>
                )}

              {selectedStage.stageId === 'h2p_payroll_gl' &&
                latestCompletedH2pSaga &&
                onReverseSaga && (
                  <button
                    type="button"
                    data-testid="tracker-reverse-h2p-gl-btn"
                    disabled={busyAction !== null}
                    onClick={() => onReverseSaga(latestCompletedH2pSaga.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reverse Latest Payroll GL
                  </button>
                )}

              {onNavigateModule && (
                <button
                  type="button"
                  onClick={() => onNavigateModule(selectedStage.moduleId)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer"
                >
                  Open {selectedStage.moduleId}
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 lg:border-l border-neutral-200 dark:border-neutral-800 lg:pl-4 space-y-1.5">
            <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              Live State Transitions ({stageEvents.length})
            </div>
            {stageEvents.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Listening on authenticated SSE stream. Execute or approve a Procure-to-Pay or Hire-to-Pay workflow to observe real-time stage transitions here.
              </p>
            ) : (
              <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
                {stageEvents.map((ev) => (
                  <div
                    key={`${ev.sequence}-${ev.stageId}`}
                    className="py-1.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="text-neutral-500 tabular-nums">#{ev.sequence}</span>
                        <span className={getStatusClasses(ev.status).text}>{ev.statusLabel}</span>
                        {ev.entityRef && (
                          <span className="text-neutral-500 truncate">{ev.entityRef}</span>
                        )}
                      </div>
                      <p className="text-neutral-600 dark:text-neutral-400 truncate">{ev.summary}</p>
                    </div>
                    <span className="font-mono text-[11px] text-neutral-400 tabular-nums shrink-0">
                      {formatEventTime(ev.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
