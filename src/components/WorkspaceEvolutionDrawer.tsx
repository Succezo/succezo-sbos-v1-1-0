import React from 'react';
import {
  Activity,
  ArrowRight,
  Compass,
  RotateCcw,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type { BusinessOsTabId } from './BusinessOsWorkspace';
import {
  dispatchWorkspaceHandoff,
  EvolutionPlanPhase,
  WorkspaceBehaviorSummary,
} from '../utils/workspaceFlowEngine';

interface WorkspaceEvolutionDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  summary: WorkspaceBehaviorSummary;
  industryLabel: string;
  accentColor?: string;
  contrastTextColor?: string;
  onNavigateTab: (tab: BusinessOsTabId, viaHandoff?: boolean) => void;
  onOpenCommandPalette: () => void;
  onOpenClientScanner: () => void;
  onResetTelemetry: () => void;
}

export const WorkspaceEvolutionDrawer: React.FC<WorkspaceEvolutionDrawerProps> = ({
  isOpen,
  onClose,
  summary,
  industryLabel,
  accentColor = '#d97706',
  contrastTextColor = '#ffffff',
  onNavigateTab,
  onOpenCommandPalette,
  onOpenClientScanner,
  onResetTelemetry,
}) => {
  if (!isOpen) return null;

  const frictionTone =
    summary.frictionLabel === 'Streamlined'
      ? 'text-emerald-700 dark:text-emerald-400'
      : summary.frictionLabel === 'Moderate Friction'
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-rose-700 dark:text-rose-400';

  const handleRunPhaseAction = (phase: EvolutionPlanPhase) => {
    if (phase.commandAction === 'open_command_palette') {
      onClose();
      onOpenCommandPalette();
      return;
    }
    if (phase.commandAction === 'open_scanner') {
      onClose();
      onOpenClientScanner();
      return;
    }
    onNavigateTab(phase.targetTab, false);
    onClose();
  };

  return (
    <div
      data-testid="workspace-evolution-modal"
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
              <h2 className="text-base font-bold text-neutral-950 dark:text-white truncate">
                User Behavior Insights &amp; Adaptive Evolution Plan
              </h2>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
              Live workflow telemetry for {industryLabel} — turning manual multi-tab habits into connected 1-click flows.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="reset-behavior-telemetry-btn"
              onClick={onResetTelemetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Telemetry</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Evolution Plan"
              className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 4-Column Behavioral Metrics Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40">
              <div className="text-[11px] font-mono text-neutral-500">Workflow Friction Index</div>
              <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${frictionTone}`}>
                {summary.frictionScore}/100
              </div>
              <div className={`text-xs font-medium mt-0.5 ${frictionTone}`}>
                {summary.frictionLabel}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40">
              <div className="text-[11px] font-mono text-neutral-500">Connected Handoffs</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
                {summary.handoffsCompleted}
              </div>
              <div className="text-xs text-neutral-500 mt-0.5">
                Est. {summary.estimatedMinutesSaved} min manual entry saved
              </div>
            </div>

            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40">
              <div className="text-[11px] font-mono text-neutral-500">Module Activity</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
                {summary.totalVisits}
              </div>
              <div className="text-xs text-neutral-500 mt-0.5 font-mono tabular-nums">
                {summary.totalTransitions} transitions · {summary.commandPaletteUses} Cmd+K jumps
              </div>
            </div>

            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40">
              <div className="text-[11px] font-mono text-neutral-500">QR Lead Captures</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
                {summary.qrScansCompleted}
              </div>
              <div className="text-xs text-neutral-500 mt-0.5">
                {summary.quickActionUses} contextual Quick Actions
              </div>
            </div>
          </div>

          {/* Two-Column Observed Behavior Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Activity className="w-4 h-4" style={{ color: accentColor }} />
                  <span>Most Visited Modules</span>
                </h3>
                <span className="text-[11px] font-mono text-neutral-500">Live Usage</span>
              </div>

              <div className="divide-y divide-neutral-100 dark:divide-neutral-900 text-xs">
                {summary.topModules.map((mod) => (
                  <button
                    key={mod.tabId}
                    type="button"
                    onClick={() => {
                      onNavigateTab(mod.tabId, false);
                      onClose();
                    }}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-900/50 px-2 rounded cursor-pointer"
                  >
                    <span className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                      {mod.label}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-neutral-500 shrink-0">
                      {mod.visits} visits · ~{mod.avgDwellSeconds}s avg
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Compass className="w-4 h-4" style={{ color: accentColor }} />
                  <span>Observed Module Transitions</span>
                </h3>
                <span className="text-[11px] font-mono text-neutral-500">Habit Chains</span>
              </div>

              {summary.topTransitions.length === 0 ? (
                <div className="py-4 text-xs text-neutral-500 space-y-2">
                  <p>
                    Switch between CRM, Billing, Inventory, or Tasks—your recurring cross-module paths appear here automatically.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {summary.nextSuggestedFlows.map((flow) => (
                      <button
                        key={flow.id}
                        type="button"
                        onClick={() => {
                          if (flow.handoff) {
                            dispatchWorkspaceHandoff(flow.handoff);
                            onNavigateTab(flow.targetTab, true);
                          } else {
                            onNavigateTab(flow.targetTab, false);
                          }
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-mono text-neutral-800 dark:text-neutral-200 hover:border-neutral-500 cursor-pointer"
                      >
                        <span>Try: {flow.label}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-neutral-100 dark:divide-neutral-900 text-xs">
                  {summary.topTransitions.map((tr) => (
                    <button
                      key={`${tr.fromTab}->${tr.toTab}`}
                      type="button"
                      onClick={() => {
                        onNavigateTab(tr.toTab, false);
                        onClose();
                      }}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-900/50 px-2 rounded cursor-pointer"
                    >
                      <span className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                        {tr.fromLabel} → {tr.toLabel}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-neutral-500 shrink-0">
                        {tr.count}x
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* 5-Phase Adaptive Evolve Plan */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <Zap className="w-4 h-4" style={{ color: accentColor }} />
                <span>5-Phase Adaptive Workspace Evolve Plan</span>
              </h3>
              <span className="text-[11px] font-mono text-neutral-500">
                Prioritized from live session signals
              </span>
            </div>

            <div className="space-y-2.5">
              {summary.adaptiveEvolvePlan.map((phase) => {
                const statusLabel =
                  phase.status === 'active_now'
                    ? 'Active & Verified'
                    : phase.status === 'recommended_next'
                    ? 'Recommended Next'
                    : 'Next Evolution';
                const statusClass =
                  phase.status === 'active_now'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : phase.status === 'recommended_next'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-neutral-500';

                return (
                  <div
                    key={phase.id}
                    data-testid={`evolution-phase-${phase.id}`}
                    className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-neutral-400 tabular-nums">
                          {phase.phaseNumber}.
                        </span>
                        <span className="font-bold text-neutral-950 dark:text-white">
                          {phase.title}
                        </span>
                        <span aria-hidden="true" className="text-neutral-400">
                          ·
                        </span>
                        <span className={`font-mono text-[11px] font-semibold ${statusClass}`}>
                          {statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300">
                        {phase.frictionReductionImpact}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-neutral-500">
                        <span>Signal: {phase.detectedBehaviorSignal}</span>
                        <span aria-hidden="true">/</span>
                        <span>Flow: {phase.connectedFlowChain}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRunPhaseAction(phase)}
                      style={
                        phase.status === 'recommended_next'
                          ? { backgroundColor: accentColor, color: contrastTextColor }
                          : undefined
                      }
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-mono font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                        phase.status === 'recommended_next'
                          ? 'hover:opacity-90'
                          : 'border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                      }`}
                    >
                      <span>{phase.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
