import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  Layers,
  Package,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ChainLiveStateTracker } from './ChainLiveStateTracker';
import { CrossFunctionalDependencyMap } from './CrossFunctionalDependencyMap';
import { MicroserviceTelemetryDashboard } from './MicroserviceTelemetryDashboard';
import type { ModuleServiceId } from '../modules/moduleRegistry';
import {
  approveHeldSagaRequest,
  CrossFunctionalChainId,
  CrossFunctionalFlowOverview,
  CrossFunctionalSagaRun,
  dispatchStockTransferOrder,
  fetchCrossFunctionalOverview,
  fetchUnifiedCustomer360,
  FlowTrackingStageId,
  MicroservicesTelemetrySnapshot,
  receiveStockTransferOrderRequest,
  reverseSagaVoucherRequest,
  triggerArDunningSweep,
  triggerBookingCompleteToInvoice,
  triggerCommerceOmnichannelFlow,
  triggerHireToPayFlow,
  triggerLeadToCashFlow,
  triggerLowStockAutoReorder,
  triggerMicroservicesHealthProbe,
  triggerProcureToPayFlow,
  UnifiedCustomer360Profile,
  useCrossFunctionalFlowStream,
} from '../utils/crossFunctionalFlowClient';

interface CrossFunctionalFlowHubProps {
  tenantId: string;
  onNavigateModule?: (moduleId: ModuleServiceId) => void;
}

const CHAIN_META: Array<{
  id: CrossFunctionalChainId;
  label: string;
  shortSteps: string[];
  leaderRef: string;
  ownerModule: ModuleServiceId;
}> = [
  {
    id: 'lead_to_cash',
    label: 'Lead-to-Cash',
    shortSteps: ['CRM Deal', 'CPQ Quote', 'Sales Order', 'GST Invoice & AR GL', 'LTV + Dunning'],
    leaderRef: 'Salesforce Revenue Cloud · Zoho CRM + Books',
    ownerModule: 'crm',
  },
  {
    id: 'procure_to_pay',
    label: 'Procure-to-Pay',
    shortSteps: ['Low-Stock Auto-PO', 'Warehouse STO', 'GRN Receipt', '3-Way Match Gate', 'AP GL Voucher'],
    leaderRef: 'Odoo Purchase 3-Way Match · Zoho Inventory',
    ownerModule: 'inventory',
  },
  {
    id: 'hire_to_pay',
    label: 'Hire-to-Pay',
    shortSteps: ['Onboarding Complete', 'HR & Asset Setup', 'Attendance + Leave', 'Payroll Run', 'Balanced Payroll GL'],
    leaderRef: 'Odoo HR Accounting · Zoho People + Payroll',
    ownerModule: 'hr-hcm',
  },
  {
    id: 'commerce_omnichannel',
    label: 'Commerce & Omnichannel',
    shortSteps: ['Order / Booking', 'SLA Support Case', 'Warehouse Restock', 'Credit Note GL', 'Customer 360 Reply'],
    leaderRef: 'Salesforce Service Cloud · Zoho Desk + Commerce',
    ownerModule: 'commerce',
  },
];

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatShortTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const CrossFunctionalFlowHub: React.FC<CrossFunctionalFlowHubProps> = ({
  tenantId,
  onNavigateModule,
}) => {
  const [overview, setOverview] = useState<CrossFunctionalFlowOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [revalidating, setRevalidating] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const [activeChain, setActiveChain] = useState<CrossFunctionalChainId>('lead_to_cash');
  const [selectedMapNodeId, setSelectedMapNodeId] = useState<string>('shared_gl');
  const [lastUpdatedStageId, setLastUpdatedStageId] = useState<FlowTrackingStageId | null>(null);
  const [lastUpdatedNodeId, setLastUpdatedNodeId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'awaiting_approval' | 'failed_dlq'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSaga, setSelectedSaga] = useState<CrossFunctionalSagaRun | null>(null);

  // Unified Customer 360 search & CRM index telemetry
  const [c360Query, setC360Query] = useState('');
  const [c360Profiles, setC360Profiles] = useState<UnifiedCustomer360Profile[]>([]);
  const [c360IndexMeta, setC360IndexMeta] = useState<{
    indexedLookup: boolean;
    elapsedMs: number;
    strategy: string[];
  } | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<UnifiedCustomer360Profile | null>(null);

  // Editable quick-launch parameters per chain
  const [l2cDiscount, setL2cDiscount] = useState(10);
  const [p2pVarianceMode, setP2pVarianceMode] = useState<'matched' | 'variance_hold'>('matched');
  const [stoSource, setStoSource] = useState('Mumbai BKC Central Vault');
  const [stoDest, setStoDest] = useState('Bengaluru Regional Hub');
  const [h2pBasic, setH2pBasic] = useState(48000);
  const [h2pExpense, setH2pExpense] = useState(2400);
  const [omniSourceType, setOmniSourceType] = useState<'commerce_order' | 'booking_appointment'>('commerce_order');

  const busyActionRef = useRef<string | null>(null);
  busyActionRef.current = busyAction;
  const streamRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshOverview = useCallback(
    async (isInitial = false) => {
      if (isInitial) setLoading(true);
      else setRevalidating(true);
      try {
        const data = await fetchCrossFunctionalOverview(tenantId);
        setOverview(data);
        setC360Profiles(data.customer360 || []);
        if (selectedSaga) {
          const updated = data.sagas.find((s) => s.id === selectedSaga.id);
          if (updated) setSelectedSaga(updated);
        }
      } catch (err: any) {
        setNotice({ tone: 'err', text: err?.message || 'Unable to load Cross-Functional Flow Hub.' });
      } finally {
        setLoading(false);
        setRevalidating(false);
      }
    },
    [tenantId, selectedSaga]
  );

  useEffect(() => {
    void refreshOverview(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  useEffect(() => {
    return () => {
      if (streamRefreshTimerRef.current) clearTimeout(streamRefreshTimerRef.current);
    };
  }, []);

  const [probingTelemetry, setProbingTelemetry] = useState(false);
  const [probedTelemetry, setProbedTelemetry] = useState<MicroservicesTelemetrySnapshot | null>(null);

  const {
    connectionState: streamConnectionState,
    liveState: streamLiveState,
    telemetry: streamTelemetry,
    recentEvents: streamRecentEvents,
  } = useCrossFunctionalFlowStream({
    tenantId,
    enabled: true,
    onStateUpdate: (ev) => {
      setLastUpdatedStageId(ev.stageId);
      setLastUpdatedNodeId(ev.topologyNodeId);
      if (busyActionRef.current === null) {
        if (streamRefreshTimerRef.current) clearTimeout(streamRefreshTimerRef.current);
        streamRefreshTimerRef.current = setTimeout(() => {
          void refreshOverview(false);
        }, 300);
      }
    },
    onTelemetrySnapshot: (snap) => {
      setProbedTelemetry(snap);
    },
  });

  const effectiveLiveState = streamLiveState || overview?.liveState || null;
  const effectiveTelemetry =
    streamTelemetry || probedTelemetry || overview?.microserviceTelemetry || null;
  const effectiveRecentEvents =
    streamRecentEvents.length > 0
      ? streamRecentEvents
      : overview?.liveState?.recentEvents || [];

  const handleRunMicroserviceProbe = useCallback(async () => {
    setProbingTelemetry(true);
    try {
      const res = await triggerMicroservicesHealthProbe(tenantId);
      if (res.telemetry) {
        setProbedTelemetry(res.telemetry);
      }
    } catch (err: any) {
      setNotice({
        tone: 'err',
        text: err?.message || 'Unable to run live microservice health probe.',
      });
    } finally {
      setProbingTelemetry(false);
    }
  }, [tenantId]);

  const handleCustomer360Search = async (query: string) => {
    setC360Query(query);
    try {
      const res = await fetchUnifiedCustomer360(query, tenantId);
      setC360Profiles(res.profiles || []);
      if (res.indexStats) {
        setC360IndexMeta(res.indexStats);
      }
      if (res.profiles.length > 0 && !selectedCustomer) {
        setSelectedCustomer(res.profiles[0]);
      }
    } catch {
      // Keep existing list on transient error
    }
  };

  const runAction = async (key: string, fn: () => Promise<string>) => {
    setBusyAction(key);
    setNotice(null);
    try {
      const msg = await fn();
      setNotice({ tone: 'ok', text: msg });
      await refreshOverview(false);
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Action failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const filteredSagas = useMemo(() => {
    const list = overview?.sagas || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.flowName.toLowerCase().includes(q) ||
        s.correlationId.toLowerCase().includes(q) ||
        s.triggerEntity.label.toLowerCase().includes(q) ||
        s.postedVoucherNumbers.some((v) => v.toLowerCase().includes(q))
      );
    });
  }, [overview?.sagas, statusFilter, searchQuery]);

  const activeChainMeta = CHAIN_META.find((c) => c.id === activeChain) || CHAIN_META[0];
  const shimmerClass = revalidating ? 'workspace-shimmer-surface' : '';

  const renderStatusIndicator = (status: string) => {
    if (status === 'completed' || status === 'matched_auto_post' || status === 'approved_override' || status === 'received' || status === 'posted' || status === 'active_verified') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-700 dark:text-emerald-400">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
          {status.replace(/_/g, ' ')}
        </span>
      );
    }
    if (status === 'awaiting_approval' || status === 'variance_hold' || status === 'in_transit' || status === 'ready_entitled' || status === 'sent') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-700 dark:text-amber-400">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-600 dark:bg-amber-400 shrink-0" />
          {status.replace(/_/g, ' ')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-mono text-red-700 dark:text-red-400">
        <span className="w-1.5 h-1.5 rounded-full bg-red-600 dark:bg-red-400 shrink-0" />
        {status.replace(/_/g, ' ')}
      </span>
    );
  };

  if (loading && !overview) {
    return (
      <div data-testid="cross-functional-flow-hub-loading" className="p-4 sm:p-6 space-y-5 max-w-[1440px] mx-auto">
        <div className="h-10 w-80 rounded-lg border border-neutral-200 dark:border-neutral-800 workspace-shimmer-surface" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-lg border border-neutral-200 dark:border-neutral-800 workspace-shimmer-surface" />
          ))}
        </div>
        <div className="h-72 rounded-lg border border-neutral-200 dark:border-neutral-800 workspace-shimmer-surface" />
      </div>
    );
  }

  const summary = overview?.summary;

  return (
    <div
      data-testid="cross-functional-flow-hub"
      className="p-4 sm:p-6 space-y-6 max-w-[1440px] mx-auto text-neutral-900 dark:text-neutral-100"
    >
      {/* Top Bar Contract: Breadcrumb + At Most 2 Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono text-neutral-500 dark:text-neutral-400">
            <GitBranch className="w-3.5 h-3.5 shrink-0" />
            <span>Business OS / Cross-Functional Flow Hub</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            End-to-End ERP &amp; CRM Saga Orchestrator
          </h1>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Unified multi-hop transactions across Lead-to-Cash, Procure-to-Pay, Hire-to-Pay, and Commerce &amp; Omnichannel benchmarked against Odoo, Zoho One, and Salesforce.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="flow-hub-refresh-btn"
            onClick={() => void refreshOverview(false)}
            disabled={revalidating}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${revalidating ? 'animate-spin' : ''}`} />
            Sync Telemetry
          </button>
          <button
            type="button"
            data-testid="flow-hub-run-all-btn"
            disabled={busyAction !== null}
            onClick={() =>
              void runAction('verify-all-chains', async () => {
                const ts = Date.now().toString(36);
                await triggerLeadToCashFlow(
                  {
                    customerName: 'Aarav Mehta',
                    customerEmail: 'aarav.mehta@meridian-corp.in',
                    company: 'Meridian Industrial Systems',
                    dealTitle: `Annual ERP Rollout (${ts})`,
                    items: [{ title: 'Succezo Enterprise Suite License', quantity: 2, unitPriceINR: 18500, gstRatePercent: 18 }],
                    discountPercent: 8,
                    collectImmediatePayment: true,
                    paymentMethod: 'upi',
                    idempotencyKey: `suite-l2c-${ts}`,
                  },
                  tenantId
                );
                await triggerProcureToPayFlow(
                  {
                    vendorName: 'Kaveri Precision Components',
                    orderedQty: 6,
                    poUnitCostINR: 1400,
                    grnAcceptedQty: 6,
                    billedQty: 6,
                    billedUnitCostINR: 1410,
                    tolerancePercent: 2,
                    idempotencyKey: `suite-p2p-${ts}`,
                  },
                  tenantId
                );
                await triggerHireToPayFlow(
                  {
                    candidateName: 'Divya Krishnan',
                    candidateEmail: 'divya.krishnan@succezo.in',
                    department: 'Product Engineering',
                    designation: 'Staff Architect',
                    monthlyBasicINR: 52000,
                    approvedExpenseReimbursementINR: 1800,
                    idempotencyKey: `suite-h2p-${ts}`,
                  },
                  tenantId
                );
                await triggerCommerceOmnichannelFlow(
                  {
                    sourceType: 'commerce_order',
                    customerName: 'Aarav Mehta',
                    customerEmail: 'aarav.mehta@meridian-corp.in',
                    refundAmountINR: 3540,
                    reason: 'Transit box seal dented — replacement & credit note',
                    resellableRestock: true,
                    replyChannel: 'whatsapp',
                    idempotencyKey: `suite-omni-${ts}`,
                  },
                  tenantId
                );
                return 'Verified all 4 end-to-end cross-functional chains with balanced double-entry GL vouchers.';
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {busyAction === 'verify-all-chains' ? 'Running 4 Chains…' : 'Verify All 4 Chains'}
          </button>
        </div>
      </div>

      {notice && (
        <div
          data-testid="flow-hub-notice"
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs ${
            notice.tone === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : notice.tone === 'warn'
              ? 'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
              : 'border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 hover:opacity-75 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Single-Elevation 4-Column Operational Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 ${shimmerClass}`}>
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Orchestrated Sagas</span>
            <Layers className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {summary?.totalSagas ?? 0}
            </span>
            <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {summary?.completedCount ?? 0} completed
            </span>
          </div>
        </div>

        <div className={`p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 ${shimmerClass}`}>
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Auto-Posted GL Vouchers</span>
            <Wallet className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {summary?.postedVouchersCount ?? 0}
            </span>
            <span className="text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
              {formatInr(summary?.totalOrchestratedVolumeINR ?? 0)}
            </span>
          </div>
        </div>

        <div className={`p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 ${shimmerClass}`}>
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Finance &amp; Variance Holds</span>
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {summary?.awaitingApprovalCount ?? 0}
            </span>
            <span className="text-xs font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {summary?.inTransitTransfersCount ?? 0} STO in transit
            </span>
          </div>
        </div>

        <div className={`p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 ${shimmerClass}`}>
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Leader Parity Verified</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {summary?.verifiedParityCount ?? 0}/{summary?.totalParityCapabilities ?? 6}
            </span>
            <span className="text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
              {summary?.customer360ProfilesCount ?? 0} C360 profiles
            </span>
          </div>
        </div>
      </div>

      {/* Real-Time Microservice Health, Response Latencies & Cache Hit Ratios (CRM, Payroll, HR/HCM) */}
      <MicroserviceTelemetryDashboard
        telemetry={effectiveTelemetry}
        connectionState={streamConnectionState}
        probing={probingTelemetry}
        revalidating={revalidating}
        onRunProbe={() => void handleRunMicroserviceProbe()}
        onNavigateModule={onNavigateModule}
      />

      {/* D3-Based Interactive Lifecycle Dependency Graph & Stagnant Workflow Monitor */}
      <CrossFunctionalDependencyMap
        overview={overview}
        liveState={effectiveLiveState}
        activeChain={activeChain}
        onSelectChain={setActiveChain}
        selectedNodeId={selectedMapNodeId}
        onSelectNodeId={setSelectedMapNodeId}
        highlightedNodeId={lastUpdatedNodeId}
        onApproveSaga={(sagaId) =>
          void runAction(`d3-approve-${sagaId}`, async () => {
            const res = await approveHeldSagaRequest(
              sagaId,
              'Approved stagnant hold directly from D3 Lifecycle Dependency Inspector',
              tenantId
            );
            setSelectedSaga(res.saga);
            return `Approved hold on ${sagaId} → Posted balanced GL ${res.saga.postedVoucherNumbers.join(', ')}.`;
          })
        }
        onReceiveSto={(transferId) =>
          void runAction(`d3-receive-${transferId}`, async () => {
            const res = await receiveStockTransferOrderRequest(transferId, {}, tenantId);
            return `Confirmed receipt of ${res.transfer.transferNumber} at ${res.transfer.destinationWarehouse}.`;
          })
        }
        onNavigateModule={onNavigateModule}
        revalidating={revalidating}
      />

      {/* Real-Time Interactive State Tracking for Procure-to-Pay & Hire-to-Pay */}
      <ChainLiveStateTracker
        liveState={effectiveLiveState}
        overview={overview}
        connectionState={streamConnectionState}
        recentEvents={effectiveRecentEvents}
        lastUpdatedStageId={lastUpdatedStageId}
        busyAction={busyAction}
        revalidating={revalidating}
        onSelectStageNode={(topologyNodeId, chainId) => {
          setSelectedMapNodeId(topologyNodeId);
          setActiveChain(chainId);
        }}
        onApproveSaga={(sagaId) =>
          void runAction(`tracker-approve-${sagaId}`, async () => {
            const res = await approveHeldSagaRequest(
              sagaId,
              'Verified variance & approved via Live State Tracker',
              tenantId
            );
            setSelectedSaga(res.saga);
            return `Approved hold on ${sagaId} → Posted balanced GL ${res.saga.postedVoucherNumbers.join(', ')}.`;
          })
        }
        onReceiveSto={(transferId) =>
          void runAction(`tracker-receive-${transferId}`, async () => {
            const res = await receiveStockTransferOrderRequest(transferId, {}, tenantId);
            return `Confirmed receipt of ${res.transfer.transferNumber} at ${res.transfer.destinationWarehouse}.`;
          })
        }
        onReverseSaga={(sagaId) =>
          void runAction(`tracker-reverse-${sagaId}`, async () => {
            const res = await reverseSagaVoucherRequest(
              sagaId,
              'Payroll GL audit reversal via Live State Tracker',
              tenantId
            );
            return `Posted balanced reversal voucher ${String((res.reversalJournal as any)?.entryNumber || '')}.`;
          })
        }
        onTriggerP2PQuick={(mode) =>
          void runAction('tracker-p2p-quick', async () => {
            const res = await triggerProcureToPayFlow(
              {
                vendorName: 'Deccan Precision Industrial Supply',
                orderedQty: 8,
                poUnitCostINR: 1500,
                grnAcceptedQty: 8,
                billedQty: mode === 'variance_hold' ? 9 : 8,
                billedUnitCostINR: mode === 'variance_hold' ? 1680 : 1515,
                tolerancePercent: 2,
              },
              tenantId
            );
            setSelectedSaga(res.saga);
            setActiveChain('procure_to_pay');
            setSelectedMapNodeId('p2p_3wm');
            return res.matchAudit.matchDecision === 'variance_hold'
              ? `3-Way Match Variance Hold active (${res.matchAudit.billNumber}) — approve directly in Live State Tracker or Saga Ledger.`
              : `3-Way Match verified (${res.matchAudit.billNumber}) → Posted AP GL ${res.matchAudit.apVoucherNumber}.`;
          })
        }
        onTriggerH2PQuick={() =>
          void runAction('tracker-h2p-quick', async () => {
            const res = await triggerHireToPayFlow(
              {
                candidateName: 'Ananya Sundaram',
                candidateEmail: 'ananya.sundaram@succezo.in',
                department: 'Finance & Operations',
                designation: 'Operations Controller',
                monthlyBasicINR: h2pBasic,
                verifiedPresentDays: 24,
                approvedLeaveDays: 2,
                lossOfPayDays: 0,
                approvedExpenseReimbursementINR: h2pExpense,
              },
              tenantId
            );
            setSelectedSaga(res.saga);
            setActiveChain('hire_to_pay');
            setSelectedMapNodeId('h2p_payroll');
            return `Hire-to-Pay completed → Posted balanced Payroll GL ${res.payrollGl.voucherNumber} (Net ${formatInr(res.payrollGl.netPayableINR)}).`;
          })
        }
        onNavigateModule={onNavigateModule}
      />

      {/* 4-Chain Interactive Explorer & Live Flow Launchpad */}
      <section className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Cross-functional value chains">
            {CHAIN_META.map((chain) => {
              const active = activeChain === chain.id;
              const runCount = overview?.chainCounts?.[chain.id] ?? 0;
              return (
                <button
                  key={chain.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`chain-tab-${chain.id}`}
                  onClick={() => setActiveChain(chain.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                      : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200/60 dark:hover:bg-neutral-800'
                  }`}
                >
                  {chain.label}
                  <span className="ml-1.5 font-mono text-[11px] opacity-75 tabular-nums">{runCount}</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
            <span className="hidden md:inline font-mono">{activeChainMeta.leaderRef}</span>
            {onNavigateModule && (
              <button
                type="button"
                onClick={() => onNavigateModule(activeChainMeta.ownerModule)}
                className="inline-flex items-center gap-1 text-neutral-900 dark:text-neutral-100 hover:underline cursor-pointer whitespace-nowrap"
              >
                Open Native Module
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Horizontal Step-by-Step Pipeline Strip */}
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 overflow-x-auto">
          <div className="flex items-center gap-2 min-w-max">
            {activeChainMeta.shortSteps.map((step, idx) => (
              <React.Fragment key={step}>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs">
                  <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    0{idx + 1}
                  </span>
                  <span className="font-medium text-neutral-900 dark:text-neutral-100">{step}</span>
                </div>
                {idx < activeChainMeta.shortSteps.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Chain-Specific Live Action Panel */}
        <div className="p-4">
          {activeChain === 'lead_to_cash' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 space-y-3">
                <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                  Execute Deal → Quote → Order → GST Invoice &amp; Balanced AR GL
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs space-y-1">
                    <span className="block text-neutral-500 dark:text-neutral-400">CPQ Discount % (Auto-cap 15%)</span>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={l2cDiscount}
                      onChange={(e) => setL2cDiscount(Number(e.target.value))}
                      className="w-32 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    data-testid="launch-l2c-btn"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAction('l2c-run', async () => {
                        const res = await triggerLeadToCashFlow(
                          {
                            customerName: 'Vikramaditya Rao',
                            customerEmail: 'vikram.rao@solaris-infra.in',
                            company: 'Solaris Infra Holdings',
                            dealTitle: 'Multi-Branch ERP Implementation',
                            items: [
                              { title: 'Succezo Enterprise Platform License', quantity: 3, unitPriceINR: 15000, gstRatePercent: 18 },
                            ],
                            discountPercent: l2cDiscount,
                            maxAutoApproveDiscountPercent: 15,
                            collectImmediatePayment: l2cDiscount <= 15,
                            paymentMethod: 'upi',
                          },
                          tenantId
                        );
                        setSelectedSaga(res.saga);
                        return res.saga.status === 'awaiting_approval'
                          ? `Discount ${l2cDiscount}% exceeded 15% CPQ cap — routed to Finance Approval Hold (${res.saga.id}).`
                          : `Lead-to-Cash completed: Posted GL ${res.saga.postedVoucherNumbers.join(', ')} and updated CRM LTV.`;
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3 h-3" />
                    {l2cDiscount > 15 ? 'Run with CPQ Hold (>15%)' : 'Run Auto-Post Lead-to-Cash'}
                  </button>
                  <button
                    type="button"
                    data-testid="launch-dunning-btn"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAction('dunning-sweep', async () => {
                        const res = await triggerArDunningSweep({ includeUnpaidDemoFallback: true }, tenantId);
                        return `AR Dunning Sweep scanned ${res.scannedInvoices} invoice(s) and dispatched ${res.dunningRecords.length} staged reminder(s) + CRM follow-up task(s).`;
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer"
                  >
                    <Clock className="w-3 h-3" />
                    Run AR Dunning Sweep (T+3/15/30)
                  </button>
                </div>
              </div>
              <div className="border-t lg:border-t-0 lg:border-l border-neutral-200 dark:border-neutral-800 pt-3 lg:pt-0 lg:pl-4 space-y-1.5 text-xs">
                <div className="font-semibold text-neutral-900 dark:text-white">Recent AR Dunning Dispatches</div>
                {(overview?.dunningRecords || []).length === 0 ? (
                  <p className="text-neutral-500 dark:text-neutral-400">No overdue reminders dispatched yet. Run AR Dunning Sweep above.</p>
                ) : (
                  (overview?.dunningRecords || []).slice(0, 3).map((d) => (
                    <div key={d.id} className="flex items-center justify-between py-1 border-b border-neutral-100 dark:border-neutral-900 last:border-0">
                      <span className="truncate font-mono">{d.invoiceNumber} · {d.stage}</span>
                      <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">{formatInr(d.balanceDueINR)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeChain === 'procure_to_pay' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                  3-Way Match Engine (PO ↔ GRN ↔ Vendor Bill) &amp; Low-Stock Auto-PO
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={p2pVarianceMode}
                    onChange={(e) => setP2pVarianceMode(e.target.value as 'matched' | 'variance_hold')}
                    className="px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                  >
                    <option value="matched">Within Tolerance (≤2% → Auto-Post AP GL)</option>
                    <option value="variance_hold">Over-Billed Variance (+12% → Finance Hold)</option>
                  </select>
                  <button
                    type="button"
                    data-testid="launch-p2p-btn"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAction('p2p-run', async () => {
                        const res = await triggerProcureToPayFlow(
                          {
                            vendorName: 'Deccan Precision Industrial Supply',
                            orderedQty: 8,
                            poUnitCostINR: 1500,
                            grnAcceptedQty: 8,
                            billedQty: p2pVarianceMode === 'variance_hold' ? 9 : 8,
                            billedUnitCostINR: p2pVarianceMode === 'variance_hold' ? 1680 : 1515,
                            tolerancePercent: 2,
                          },
                          tenantId
                        );
                        setSelectedSaga(res.saga);
                        return res.matchAudit.matchDecision === 'variance_hold'
                          ? `3-Way Match Variance Hold triggered (${res.matchAudit.billNumber}) — approve in Saga table to release AP GL.`
                          : `3-Way Match passed (${res.matchAudit.billNumber}) → Posted AP GL ${res.matchAudit.apVoucherNumber}.`;
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium cursor-pointer"
                  >
                    <Package className="w-3 h-3" />
                    Execute 3-Way Match
                  </button>
                  <button
                    type="button"
                    data-testid="launch-auto-po-btn"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAction('auto-po', async () => {
                        const res = await triggerLowStockAutoReorder(
                          { reorderThreshold: 30, targetStockLevel: 60 },
                          tenantId
                        );
                        return `Scanned low-stock catalog: ${res.lowStockCount} SKU(s) below threshold, drafted ${res.generatedPurchaseOrders.length} Auto-PO(s).`;
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer"
                  >
                    Auto-Reorder Low Stock
                  </button>
                </div>
              </div>

              <div className="space-y-3 border-t lg:border-t-0 lg:border-l border-neutral-200 dark:border-neutral-800 pt-3 lg:pt-0 lg:pl-5">
                <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                  Inter-Warehouse Stock Transfer Order (STO)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={stoSource}
                    onChange={(e) => setStoSource(e.target.value)}
                    aria-label="Source warehouse"
                    className="w-40 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                  />
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                  <input
                    type="text"
                    value={stoDest}
                    onChange={(e) => setStoDest(e.target.value)}
                    aria-label="Destination warehouse"
                    className="w-40 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                  />
                  <button
                    type="button"
                    data-testid="launch-sto-btn"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAction('sto-dispatch', async () => {
                        const res = await dispatchStockTransferOrder(
                          {
                            sourceWarehouse: stoSource,
                            destinationWarehouse: stoDest,
                            items: [{ skuOrProductId: 'SUC-SKU-001', quantity: 2 }],
                            notes: 'Regional replenishment dispatch',
                          },
                          tenantId
                        );
                        return `Dispatched ${res.transfer.transferNumber} (${res.transfer.sourceWarehouse} → ${res.transfer.destinationWarehouse}, status: in_transit).`;
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer"
                  >
                    <Truck className="w-3 h-3" />
                    Dispatch STO
                  </button>
                </div>
                {(overview?.stockTransfers || []).length > 0 && (
                  <div className="space-y-1 pt-1">
                    {(overview?.stockTransfers || []).slice(0, 3).map((sto) => (
                      <div key={sto.id} className="flex items-center justify-between gap-2 text-xs py-1 border-b border-neutral-100 dark:border-neutral-900 last:border-0">
                        <span className="font-mono truncate">{sto.transferNumber} · {sto.sourceWarehouse} → {sto.destinationWarehouse}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          {renderStatusIndicator(sto.status)}
                          {sto.status === 'in_transit' && (
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(`sto-rec-${sto.id}`, async () => {
                                  const res = await receiveStockTransferOrderRequest(sto.id, {}, tenantId);
                                  return `Confirmed receipt of ${res.transfer.transferNumber} at ${res.transfer.destinationWarehouse}.`;
                                })
                              }
                              className="px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 text-[11px] cursor-pointer"
                            >
                              Receive
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeChain === 'hire_to_pay' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 space-y-3">
                <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                  Onboarding Completion → HR Provisioning → Attendance/Leave/Expense Sync → Balanced Payroll GL
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs space-y-1">
                    <span className="block text-neutral-500 dark:text-neutral-400">Monthly Basic (INR)</span>
                    <input
                      type="number"
                      min={10000}
                      step={1000}
                      value={h2pBasic}
                      onChange={(e) => setH2pBasic(Number(e.target.value))}
                      className="w-32 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono tabular-nums"
                    />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="block text-neutral-500 dark:text-neutral-400">Approved Field Expenses (INR)</span>
                    <input
                      type="number"
                      min={0}
                      step={250}
                      value={h2pExpense}
                      onChange={(e) => setH2pExpense(Number(e.target.value))}
                      className="w-36 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    data-testid="launch-h2p-btn"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAction('h2p-run', async () => {
                        const res = await triggerHireToPayFlow(
                          {
                            candidateName: 'Ananya Sundaram',
                            candidateEmail: 'ananya.sundaram@succezo.in',
                            department: 'Finance & Operations',
                            designation: 'Operations Controller',
                            monthlyBasicINR: h2pBasic,
                            verifiedPresentDays: 24,
                            approvedLeaveDays: 2,
                            lossOfPayDays: 0,
                            approvedExpenseReimbursementINR: h2pExpense,
                          },
                          tenantId
                        );
                        setSelectedSaga(res.saga);
                        return `Hire-to-Pay completed: Provisioned HR employee, synced attendance/expenses, posted balanced Payroll GL ${res.payrollGl.voucherNumber} (Net ${formatInr(res.payrollGl.netPayableINR)}).`;
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium cursor-pointer"
                  >
                    <UserCheck className="w-3 h-3" />
                    Run Hire-to-Pay &amp; Post GL
                  </button>
                </div>
              </div>
              <div className="border-t lg:border-t-0 lg:border-l border-neutral-200 dark:border-neutral-800 pt-3 lg:pt-0 lg:pl-4 space-y-1.5 text-xs">
                <div className="font-semibold text-neutral-900 dark:text-white">Recent Payroll GL Vouchers</div>
                {(overview?.payrollGlPostings || []).length === 0 ? (
                  <p className="text-neutral-500 dark:text-neutral-400">No payroll batches posted to GL yet.</p>
                ) : (
                  (overview?.payrollGlPostings || []).slice(0, 3).map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-1 border-b border-neutral-100 dark:border-neutral-900 last:border-0">
                      <span className="font-mono">{p.voucherNumber} ({p.payrollPeriod})</span>
                      <span className="font-mono tabular-nums">{formatInr(p.netPayableINR)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeChain === 'commerce_omnichannel' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                  Order Return / Booking Cancellation → SLA Support Case → Restock → Credit Note GL → Omnichannel Reply
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Orchestrates post-sale exceptions and service booking completions into Customer 360 and balanced Accounting ledgers.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={omniSourceType}
                  onChange={(e) => setOmniSourceType(e.target.value as 'commerce_order' | 'booking_appointment')}
                  className="px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                >
                  <option value="commerce_order">Commerce Order Return (RMA + Restock)</option>
                  <option value="booking_appointment">Booking Cancellation (Credit Note)</option>
                </select>
                <button
                  type="button"
                  data-testid="launch-omni-btn"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction('omni-run', async () => {
                      const res = await triggerCommerceOmnichannelFlow(
                        {
                          sourceType: omniSourceType,
                          customerName: 'Vikramaditya Rao',
                          customerEmail: 'vikram.rao@solaris-infra.in',
                          refundAmountINR: 2950,
                          reason:
                            omniSourceType === 'booking_appointment'
                              ? 'Client rescheduled — partial deposit credit note'
                              : 'Variant exchange requested — sealed pack returned',
                          resellableRestock: omniSourceType === 'commerce_order',
                          replyChannel: 'whatsapp',
                        },
                        tenantId
                      );
                      setSelectedSaga(res.saga);
                      return `Resolved exception end-to-end: SLA Support Case opened, Credit Note GL ${res.saga.postedVoucherNumbers.join(', ')} posted & Customer 360 notified.`;
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium cursor-pointer"
                >
                  Run Exception &amp; Credit Note
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction('booking-complete', async () => {
                      const res = await triggerBookingCompleteToInvoice(
                        {
                          clientName: 'Vikramaditya Rao',
                          clientEmail: 'vikram.rao@solaris-infra.in',
                          serviceTitle: 'On-Site ERP Architecture Review',
                          feeINR: 6500,
                          gstRatePercent: 18,
                        },
                        tenantId
                      );
                      setSelectedSaga(res.saga);
                      return `Booking completed → Auto-generated GST Invoice & GL ${res.saga.postedVoucherNumbers.join(', ')} + post-visit review invite.`;
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer"
                >
                  Complete Booking → Auto-Invoice
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Main Split Grid: Saga Execution Log + Inline Hop Trace Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-8 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-neutral-200 dark:border-neutral-800">
            <h2 className="text-sm font-semibold">Live Saga Execution Ledger</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search flow, voucher, ID…"
                  className="pl-8 pr-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs w-48"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                aria-label="Filter sagas by status"
                className="px-2 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="completed">Completed</option>
                <option value="awaiting_approval">Awaiting Approval</option>
                <option value="failed_dlq">Failed / DLQ</option>
              </select>
            </div>
          </div>

          {filteredSagas.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                No cross-functional saga runs recorded yet for this filter.
              </p>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="text-xs font-medium underline text-neutral-900 dark:text-neutral-100 cursor-pointer"
              >
                Clear filters or launch a chain above
              </button>
            </div>
          ) : (
            <div className={`overflow-x-auto ${shimmerClass}`}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 bg-neutral-50/70 dark:bg-neutral-900/40">
                    <th className="py-2.5 px-3 font-medium">Flow / Correlation</th>
                    <th className="py-2.5 px-3 font-medium">Chain</th>
                    <th className="py-2.5 px-3 font-medium">GL Vouchers</th>
                    <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSagas.map((saga) => {
                    const isSelected = selectedSaga?.id === saga.id;
                    return (
                      <tr
                        key={saga.id}
                        onClick={() => setSelectedSaga(saga)}
                        className={`border-b border-neutral-100 dark:border-neutral-900 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-neutral-100/80 dark:bg-neutral-900/90'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/40'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate max-w-[240px]">
                            {saga.flowName}
                          </div>
                          <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                            {saga.correlationId} · {formatShortTime(saga.startedAt)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                          {saga.chainId.replace(/_/g, '-')}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                          {saga.postedVoucherNumbers.length > 0 ? saga.postedVoucherNumbers.join(', ') : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right whitespace-nowrap">
                          {formatInr(saga.monetaryAmountINR)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{renderStatusIndicator(saga.status)}</td>
                        <td
                          className="py-2.5 px-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {saga.status === 'awaiting_approval' && (
                            <button
                              type="button"
                              data-testid={`approve-saga-${saga.id}`}
                              disabled={busyAction !== null}
                              onClick={() =>
                                void runAction(`approve-${saga.id}`, async () => {
                                  const res = await approveHeldSagaRequest(
                                    saga.id,
                                    'Verified variance & approved by Finance Controller',
                                    tenantId
                                  );
                                  setSelectedSaga(res.saga);
                                  return `Approved hold on ${saga.id} → Posted balanced GL ${res.saga.postedVoucherNumbers.join(', ')}.`;
                                })
                              }
                              className="px-2 py-1 rounded border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium cursor-pointer"
                            >
                              Approve Hold
                            </button>
                          )}
                          {saga.status === 'completed' && saga.postedVoucherIds.length > 0 && (
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() =>
                                void runAction(`reverse-${saga.id}`, async () => {
                                  const res = await reverseSagaVoucherRequest(
                                    saga.id,
                                    'Controller audit reversal',
                                    tenantId
                                  );
                                  return `Posted safe double-entry reversal voucher ${String((res.reversalJournal as any)?.entryNumber || '')}.`;
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 text-[11px] cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reverse GL
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Panel: Selected Saga Hop-by-Hop Trace Inspector */}
        <section className="xl:col-span-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
            <h2 className="text-sm font-semibold">Hop-by-Hop Trace Inspector</h2>
            {selectedSaga && (
              <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                {selectedSaga.hops.length} hops
              </span>
            )}
          </div>

          {!selectedSaga ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 py-8 text-center">
              Select any saga row on the left to inspect every cross-module hop, posted voucher number, and execution latency.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-neutral-950 dark:text-white">{selectedSaga.flowName}</div>
                <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 font-mono text-[11px]">
                  <span>{selectedSaga.correlationId}</span>
                  <span>{formatInr(selectedSaga.monetaryAmountINR)}</span>
                </div>
                {selectedSaga.approvalHoldReason && (
                  <div className="mt-2 p-2.5 rounded-md border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs">
                    {selectedSaga.approvalHoldReason}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {selectedSaga.hops.map((hop) => (
                  <div
                    key={`${hop.hopIndex}-${hop.action}`}
                    className="p-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100">
                        0{hop.hopIndex} · {hop.moduleId}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-neutral-500">
                        {hop.latencyMs}ms
                      </span>
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">{hop.summary}</p>
                    <div className="flex items-center justify-between pt-1 text-[11px] font-mono text-neutral-500">
                      <span>{hop.voucherNumber ? `GL: ${hop.voucherNumber}` : hop.documentNumber || hop.action}</span>
                      {onNavigateModule && (
                        <button
                          type="button"
                          onClick={() => onNavigateModule(hop.moduleId)}
                          className="text-neutral-900 dark:text-neutral-100 hover:underline cursor-pointer"
                        >
                          Inspect →
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Unified Customer 360 & Omnichannel Timeline Panel */}
      <section className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-neutral-500 shrink-0" />
              <h2 className="text-sm font-semibold">Unified Customer 360 &amp; Omnichannel Context</h2>
            </div>
            {overview?.crmIndexTelemetry && (
              <div
                data-testid="crm-profile-index-telemetry"
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400"
              >
                <span className="text-emerald-700 dark:text-emerald-400">CRM Profile Index Active</span>
                <span aria-hidden="true">·</span>
                <span>
                  {overview.crmIndexTelemetry.counts.uniqueEmailKeys} email / {overview.crmIndexTelemetry.counts.uniquePhoneKeys} phone / {overview.crmIndexTelemetry.counts.uniqueCompanyKeys} company keys
                </span>
                <span aria-hidden="true">·</span>
                <span>{overview.crmIndexTelemetry.performance.avgLookupMs}ms avg</span>
                <span aria-hidden="true">·</span>
                <span>
                  {overview.crmIndexTelemetry.performance.scanRowsAvoided.toLocaleString('en-IN')} scan rows avoided
                </span>
                {c360IndexMeta && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Last lookup {c360IndexMeta.elapsedMs}ms ({c360IndexMeta.strategy.join('+')})
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={c360Query}
              onChange={(e) => void handleCustomer360Search(e.target.value)}
              placeholder="Indexed lookup: email, phone, company…"
              className="pl-8 pr-3 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs w-64"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 dark:divide-neutral-800">
          <div className="lg:col-span-5 divide-y divide-neutral-100 dark:divide-neutral-900 max-h-72 overflow-y-auto">
            {c360Profiles.length === 0 ? (
              <div className="p-6 text-xs text-neutral-500 dark:text-neutral-400">
                No unified customer profiles yet. Run a Lead-to-Cash or Commerce flow above to populate live Customer 360 records.
              </div>
            ) : (
              c360Profiles.map((profile) => {
                const active = selectedCustomer?.customerKey === profile.customerKey;
                return (
                  <button
                    key={profile.customerKey}
                    type="button"
                    onClick={() => setSelectedCustomer(profile)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      active ? 'bg-neutral-100 dark:bg-neutral-900' : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                        {profile.name}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold">
                        {formatInr(profile.lifetimeValueINR)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
                      <span className="truncate">{profile.email || profile.company}</span>
                      <span className="tabular-nums shrink-0">
                        {profile.counts.orders} ord · {profile.counts.invoices} inv · {profile.counts.omnichannelMessages} msg
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-7 p-4 max-h-72 overflow-y-auto space-y-2">
            {!(selectedCustomer || c360Profiles[0]) ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Select a customer to view their cross-module Orders, Bookings, AR Invoices, Support Cases, and Omnichannel replies in one chronological timeline.
              </p>
            ) : (
              (() => {
                const activeProfile = selectedCustomer || c360Profiles[0];
                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800 text-xs">
                      <div>
                        <span className="font-semibold">{activeProfile.name}</span>
                        <span className="ml-2 font-mono text-neutral-500">{activeProfile.email}</span>
                      </div>
                      <div className="flex items-center gap-4 font-mono tabular-nums">
                        <span>LTV {formatInr(activeProfile.lifetimeValueINR)}</span>
                        <span className={activeProfile.openReceivablesINR > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}>
                          Open AR {formatInr(activeProfile.openReceivablesINR)}
                        </span>
                      </div>
                    </div>
                    {activeProfile.timeline.map((ev) => (
                      <div key={ev.id} className="flex items-start justify-between gap-3 py-1.5 border-b border-neutral-100 dark:border-neutral-900 last:border-0 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] uppercase text-neutral-500">{ev.category}</span>
                            <span className="font-medium text-neutral-900 dark:text-neutral-100 truncate">{ev.title}</span>
                          </div>
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate">{ev.detail}</p>
                        </div>
                        <span className="font-mono text-[11px] text-neutral-400 shrink-0 tabular-nums">
                          {formatShortTime(ev.timestamp)}
                        </span>
                      </div>
                    ))}
                  </>
                );
              })()
            )}
          </div>
        </div>
      </section>

      {/* Runtime-Verified Industry-Leader Capability Benchmark Matrix (Odoo / Zoho One / Salesforce) */}
      <section className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Industry-Leader Cross-Functional Benchmark Matrix</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Live status computed directly from tenant module entitlements and executed cross-functional runs.
            </p>
          </div>
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 bg-neutral-50/70 dark:bg-neutral-900/40">
                <th className="py-2.5 px-3 font-medium">Cross-Functional Capability</th>
                <th className="py-2.5 px-3 font-medium">Odoo Benchmark</th>
                <th className="py-2.5 px-3 font-medium">Zoho One Benchmark</th>
                <th className="py-2.5 px-3 font-medium">Salesforce Benchmark</th>
                <th className="py-2.5 px-3 font-medium text-right">Verified Runs</th>
                <th className="py-2.5 px-3 font-medium">Runtime Status</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.parityMatrix || []).map((row) => (
                <tr key={row.id} className="border-b border-neutral-100 dark:border-neutral-900 last:border-0">
                  <td className="py-2.5 px-3 font-medium text-neutral-900 dark:text-neutral-100">{row.capability}</td>
                  <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400">{row.odooRef}</td>
                  <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400">{row.zohoOneRef}</td>
                  <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400">{row.salesforceRef}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right">{row.executedRunsCount}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">{renderStatusIndicator(row.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
