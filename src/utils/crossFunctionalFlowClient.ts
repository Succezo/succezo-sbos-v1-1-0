import { useEffect, useRef, useState } from 'react';
import { authorizedFetch } from './apiClient';
import type { ModuleServiceId } from '../modules/moduleRegistry';

export type CrossFunctionalChainId =
  | 'lead_to_cash'
  | 'procure_to_pay'
  | 'hire_to_pay'
  | 'commerce_omnichannel';

export type SagaRunStatus = 'running' | 'completed' | 'awaiting_approval' | 'failed_dlq';

export interface SagaHopTrace {
  hopIndex: number;
  moduleId: ModuleServiceId;
  action: string;
  status: 'completed' | 'awaiting_approval' | 'skipped' | 'failed';
  entityType?: string;
  entityId?: string;
  documentNumber?: string;
  voucherId?: string;
  voucherNumber?: string;
  summary: string;
  latencyMs: number;
  completedAt: string;
}

export interface CrossFunctionalSagaRun {
  id: string;
  tenantId: string;
  chainId: CrossFunctionalChainId;
  flowName: string;
  correlationId: string;
  idempotencyKey?: string;
  status: SagaRunStatus;
  actorUid: string;
  triggerEntity: {
    moduleId: ModuleServiceId;
    entityType: string;
    entityId: string;
    label: string;
  };
  monetaryAmountINR: number;
  postedVoucherIds: string[];
  postedVoucherNumbers: string[];
  approvalHoldReason?: string;
  approvalResolvedBy?: string;
  approvalResolvedAt?: string;
  errorMessage?: string;
  hops: SagaHopTrace[];
  startedAt: string;
  completedAt?: string;
}

export interface StockTransferOrder {
  id: string;
  tenantId: string;
  transferNumber: string;
  sourceWarehouse: string;
  destinationWarehouse: string;
  status: 'draft' | 'in_transit' | 'received' | 'discrepancy';
  items: Array<{
    sku: string;
    productId: string;
    title: string;
    dispatchedQty: number;
    receivedQty?: number;
    discrepancyQty?: number;
    discrepancyReason?: string;
  }>;
  dispatchedBy: string;
  dispatchedAt: string;
  receivedBy?: string;
  receivedAt?: string;
  notes?: string;
}

export interface ThreeWayMatchAudit {
  id: string;
  tenantId: string;
  sagaId?: string;
  purchaseOrderId: string;
  poNumber: string;
  grnReference: string;
  vendorBillId?: string;
  billNumber: string;
  vendorName: string;
  poTotalINR: number;
  grnAcceptedTotalINR: number;
  billTotalINR: number;
  qtyVarianceTotal: number;
  priceVariancePercent: number;
  tolerancePercent: number;
  matchDecision: 'matched_auto_post' | 'variance_hold' | 'approved_override';
  holdReason?: string;
  apVoucherId?: string;
  apVoucherNumber?: string;
  approvedBy?: string;
  approvedAt?: string;
  vendorScorecardImpact: {
    onTimeDelivery: boolean;
    invoiceAccuracyScore: number;
  };
}

export interface PayrollGlPosting {
  id: string;
  tenantId: string;
  sagaId?: string;
  payrollPeriod: string;
  employeeCount: number;
  syncedAttendancePunches: number;
  syncedApprovedLeaves: number;
  syncedExpenseClaimsINR: number;
  grossEarningsINR: number;
  employerEpfINR: number;
  employeeEpfINR: number;
  employeeEsiINR: number;
  tdsWithheldINR: number;
  netPayableINR: number;
  journalId: string;
  voucherNumber: string;
  status: 'posted' | 'reversed';
  reversalVoucherNumber?: string;
  postedBy: string;
  postedAt: string;
}

export interface ArDunningRecord {
  id: string;
  tenantId: string;
  invoiceId: string;
  invoiceNumber: string;
  clientName: string;
  clientEmail?: string;
  daysOverdue: number;
  stage: 'T+3' | 'T+15' | 'T+30';
  balanceDueINR: number;
  channelDispatched: 'email' | 'whatsapp' | 'omnichannel';
  crmTaskId?: string;
  status: 'sent' | 'escalated' | 'settled';
  sentAt: string;
}

export interface UnifiedCustomer360Profile {
  tenantId: string;
  customerKey: string;
  customerId?: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  stage: string;
  lifetimeValueINR: number;
  openReceivablesINR: number;
  counts: {
    orders: number;
    bookings: number;
    invoices: number;
    openTickets: number;
    dunningAlerts: number;
    omnichannelMessages: number;
  };
  orders: Array<{ id: string; orderNumber: string; totalINR: number; status: string; createdAt: string }>;
  bookings: Array<{ id: string; title: string; date: string; status: string; feeINR: number }>;
  invoices: Array<{ id: string; invoiceNumber: string; totalINR: number; balanceDueINR: number; status: string; dueDate: string }>;
  tickets: Array<{ id: string; ticketNumber: string; subject: string; priority: string; status: string; slaDeadline: string }>;
  timeline: Array<{
    id: string;
    sourceModule: string;
    category: 'crm' | 'order' | 'booking' | 'invoice' | 'support' | 'omnichannel';
    title: string;
    detail: string;
    timestamp: string;
  }>;
}

export interface LeaderParityCapability {
  id: string;
  chainId: CrossFunctionalChainId;
  capability: string;
  odooRef: string;
  zohoOneRef: string;
  salesforceRef: string;
  status: 'active_verified' | 'ready_entitled' | 'entitlement_restricted';
  executedRunsCount: number;
  lastExecutedAt?: string;
  requiredModules: ModuleServiceId[];
}

export type FlowTrackingStageId =
  | 'l2c_crm'
  | 'l2c_cpq'
  | 'l2c_order'
  | 'p2p_reorder'
  | 'p2p_grn'
  | 'p2p_3wm'
  | 'p2p_ap_gl'
  | 'h2p_onboard'
  | 'h2p_hr'
  | 'h2p_payroll'
  | 'h2p_payroll_gl'
  | 'shared_gl';

export type FlowStageLiveStatus =
  | 'idle'
  | 'nominal'
  | 'in_transit'
  | 'awaiting_approval'
  | 'completed'
  | 'reversed'
  | 'attention';

export interface FlowStageStateSnapshot {
  stageId: FlowTrackingStageId;
  topologyNodeId: string;
  chainId: CrossFunctionalChainId | 'shared_gl';
  label: string;
  moduleId: ModuleServiceId;
  status: FlowStageLiveStatus;
  statusLabel: string;
  activeCount: number;
  pendingCount: number;
  completedCount: number;
  lastRef?: string;
  lastSummary: string;
  updatedAt?: string;
}

export interface FlowStateUpdateEvent {
  sequence: number;
  tenantId: string;
  chainId: CrossFunctionalChainId;
  stageId: FlowTrackingStageId;
  topologyNodeId: string;
  status: FlowStageLiveStatus;
  statusLabel: string;
  sagaId?: string;
  entityRef?: string;
  summary: string;
  timestamp: string;
  snapshot?: CrossFunctionalLiveStateSnapshot;
}

export interface CrossFunctionalLiveStateSnapshot {
  tenantId: string;
  sequence: number;
  generatedAt: string;
  observerCount: number;
  procureToPay: {
    overallStatus: FlowStageLiveStatus;
    overallLabel: string;
    totalRuns: number;
    openHolds: number;
    inTransitStos: number;
    discrepancyStos: number;
    postedApVouchers: number;
    stages: FlowStageStateSnapshot[];
  };
  hireToPay: {
    overallStatus: FlowStageLiveStatus;
    overallLabel: string;
    totalRuns: number;
    activeEmployees: number;
    offboardedEmployees: number;
    postedPayrollBatches: number;
    reversedPayrollBatches: number;
    stages: FlowStageStateSnapshot[];
  };
  recentEvents: FlowStateUpdateEvent[];
}

export interface CrmProfileIndexTelemetry {
  tenantId: string;
  indexedFields: string[];
  counts: {
    accounts: number;
    customers: number;
    leads: number;
    uniqueEmailKeys: number;
    uniquePhoneKeys: number;
    uniqueCompanyKeys: number;
    invertedTokens: number;
    territoryBuckets: number;
    lifecycleBuckets: number;
  };
  performance: {
    totalLookups: number;
    indexHits: number;
    hitRatePercent: number;
    rebuildCount: number;
    lastBuildDurationMs: number;
    avgLookupMs: number;
    scanRowsAvoided: number;
    crossModuleJoinBuilds: number;
    crossModuleScansAvoided: number;
  };
  lastBuiltAt: string;
}

export interface CrmIndexedProfileLookupResponse {
  ok: boolean;
  tenantId: string;
  indexStrategy: string[];
  elapsedMs: number;
  candidateCount: number;
  scannedAvoided: number;
  accounts: Array<Record<string, unknown>>;
  customers: Array<Record<string, unknown>>;
  leads: Array<Record<string, unknown>>;
}

export type FlowStreamConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting';

export type TrackedMicroserviceId = 'crm' | 'payroll' | 'hr-hcm';
export type MicroserviceHealthStatus = 'healthy' | 'degraded' | 'unhealthy';

export interface MicroserviceLatencySample {
  timestamp: string;
  latencyMs: number;
  statusCode: number;
  path: string;
  method: string;
  cacheHit?: boolean;
}

export interface MicroserviceCacheTelemetry {
  layerName: string;
  policy: string;
  hits: number;
  misses: number;
  hitRatioPercent: number;
  size: number;
  maxEntries: number;
  ttlMs: number | null;
  ttlEvictions: number;
  invalidations: number;
  extraMetricLabel: string;
  extraMetricValue: string;
}

export interface MicroserviceHealthMetrics {
  serviceId: TrackedMicroserviceId;
  displayName: string;
  registryModuleId: string;
  moduleVersion: string;
  lifecycleState: string;
  entitled: boolean;
  healthStatus: MicroserviceHealthStatus;
  healthReason: string;
  latency: {
    lastMs: number;
    avgMs: number;
    p50Ms: number;
    p95Ms: number;
    p99Ms: number;
    sampleCount: number;
    sloTargetMs: number;
  };
  cache: MicroserviceCacheTelemetry;
  traffic: {
    totalRequests: number;
    errorCount: number;
    errorRatePercent: number;
    lastRequestAt: string | null;
  };
  latencyHistory: MicroserviceLatencySample[];
}

export interface MicroservicesTelemetrySnapshot {
  tenantId: string;
  generatedAt: string;
  overallStatus: MicroserviceHealthStatus;
  services: MicroserviceHealthMetrics[];
}

export interface CrossFunctionalFlowOverview {
  ok: boolean;
  tenantId: string;
  generatedAt: string;
  summary: {
    totalSagas: number;
    completedCount: number;
    awaitingApprovalCount: number;
    failedDlqCount: number;
    postedVouchersCount: number;
    totalOrchestratedVolumeINR: number;
    inTransitTransfersCount: number;
    threeWayHoldsCount: number;
    payrollGlBatchesCount: number;
    dunningDispatchedCount: number;
    customer360ProfilesCount: number;
    verifiedParityCount: number;
    totalParityCapabilities: number;
  };
  chainCounts: Record<CrossFunctionalChainId, number>;
  sagas: CrossFunctionalSagaRun[];
  stockTransfers: StockTransferOrder[];
  threeWayMatches: ThreeWayMatchAudit[];
  payrollGlPostings: PayrollGlPosting[];
  dunningRecords: ArDunningRecord[];
  customer360: UnifiedCustomer360Profile[];
  parityMatrix: LeaderParityCapability[];
  liveState?: CrossFunctionalLiveStateSnapshot;
  crmIndexTelemetry?: CrmProfileIndexTelemetry;
  microserviceTelemetry?: MicroservicesTelemetrySnapshot;
}

async function parseFlowResponse<T>(resp: Response): Promise<T> {
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || `Flow API failed (HTTP ${resp.status})`);
  }
  return data as T;
}

export async function fetchCrossFunctionalOverview(
  tenantId?: string
): Promise<CrossFunctionalFlowOverview> {
  const resp = await authorizedFetch('/api/services/platform/flows/overview', {
    headers: tenantId ? { 'X-Tenant-ID': tenantId } : undefined,
  });
  return parseFlowResponse<CrossFunctionalFlowOverview>(resp);
}

export async function fetchUnifiedCustomer360(
  query?: string,
  tenantId?: string
): Promise<{
  ok: boolean;
  tenantId: string;
  profiles: UnifiedCustomer360Profile[];
  indexStats?: { indexedLookup: boolean; elapsedMs: number; strategy: string[] };
}> {
  const qs = query ? `?q=${encodeURIComponent(query)}` : '';
  const resp = await authorizedFetch(`/api/services/platform/flows/customer-360${qs}`, {
    headers: tenantId ? { 'X-Tenant-ID': tenantId } : undefined,
  });
  return parseFlowResponse(resp);
}

export async function fetchCrmProfileIndexStats(
  tenantId?: string
): Promise<{ ok: boolean; telemetry: CrmProfileIndexTelemetry }> {
  const resp = await authorizedFetch('/api/services/crm/index-stats', {
    headers: tenantId ? { 'X-Tenant-ID': tenantId } : undefined,
  });
  return parseFlowResponse(resp);
}

export async function fetchMicroservicesTelemetry(
  tenantId?: string
): Promise<{ ok: boolean; telemetry: MicroservicesTelemetrySnapshot }> {
  const resp = await authorizedFetch('/api/services/platform/flows/microservices-health', {
    headers: tenantId ? { 'X-Tenant-ID': tenantId } : undefined,
  });
  return parseFlowResponse(resp);
}

export async function triggerMicroservicesHealthProbe(
  tenantId?: string
): Promise<{ ok: boolean; telemetry: MicroservicesTelemetrySnapshot }> {
  const resp = await authorizedFetch('/api/services/platform/flows/microservices-health/probe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
    },
    body: JSON.stringify({}),
  });
  return parseFlowResponse(resp);
}

export async function lookupIndexedCrmProfiles(
  params: {
    q?: string;
    email?: string;
    phone?: string;
    company?: string;
    territory?: string;
    lifecycleTier?: string;
    limit?: number;
  },
  tenantId?: string
): Promise<CrmIndexedProfileLookupResponse> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && String(v).trim()) qs.set(k, String(v).trim());
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const resp = await authorizedFetch(`/api/services/crm/profiles/lookup${suffix}`, {
    headers: tenantId ? { 'X-Tenant-ID': tenantId } : undefined,
  });
  return parseFlowResponse(resp);
}

export async function triggerLeadToCashFlow(
  payload: {
    customerName: string;
    customerEmail: string;
    customerPhone?: string;
    company?: string;
    dealTitle: string;
    items: Array<{ sku?: string; title: string; quantity: number; unitPriceINR: number; gstRatePercent?: number }>;
    discountPercent?: number;
    maxAutoApproveDiscountPercent?: number;
    collectImmediatePayment?: boolean;
    paymentMethod?: 'upi' | 'bank_transfer' | 'card' | 'cash';
    idempotencyKey?: string;
  },
  tenantId?: string
): Promise<{ ok: boolean; saga: CrossFunctionalSagaRun; duplicateReplay?: boolean }> {
  const resp = await authorizedFetch('/api/services/platform/flows/lead-to-cash', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
    },
    body: JSON.stringify(payload),
  });
  return parseFlowResponse(resp);
}

export async function triggerArDunningSweep(
  payload?: { includeUnpaidDemoFallback?: boolean },
  tenantId?: string
): Promise<{ ok: boolean; scannedInvoices: number; dunningRecords: ArDunningRecord[] }> {
  const resp = await authorizedFetch('/api/services/platform/flows/dunning/sweep', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
    },
    body: JSON.stringify(payload || { includeUnpaidDemoFallback: true }),
  });
  return parseFlowResponse(resp);
}

export async function triggerProcureToPayFlow(
  payload: {
    vendorName: string;
    skuOrProductId?: string;
    orderedQty: number;
    poUnitCostINR: number;
    grnAcceptedQty?: number;
    billedQty?: number;
    billedUnitCostINR?: number;
    tolerancePercent?: number;
    idempotencyKey?: string;
  },
  tenantId?: string
): Promise<{ ok: boolean; saga: CrossFunctionalSagaRun; matchAudit: ThreeWayMatchAudit }> {
  const resp = await authorizedFetch('/api/services/platform/flows/procure-to-pay', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
    },
    body: JSON.stringify(payload),
  });
  return parseFlowResponse(resp);
}

export async function triggerLowStockAutoReorder(
  payload?: { reorderThreshold?: number; targetStockLevel?: number; preferredVendorName?: string },
  tenantId?: string
): Promise<{ ok: boolean; lowStockCount: number; generatedPurchaseOrders: Array<Record<string, unknown>> }> {
  const resp = await authorizedFetch('/api/services/platform/flows/inventory/auto-reorder', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
    },
    body: JSON.stringify(payload || { reorderThreshold: 25, targetStockLevel: 50 }),
  });
  return parseFlowResponse(resp);
}

export async function dispatchStockTransferOrder(
  payload: {
    sourceWarehouse: string;
    destinationWarehouse: string;
    items: Array<{ skuOrProductId: string; quantity: number }>;
    notes?: string;
  },
  tenantId?: string
): Promise<{ ok: boolean; transfer: StockTransferOrder }> {
  const resp = await authorizedFetch('/api/services/platform/flows/inventory/transfers', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
    },
    body: JSON.stringify(payload),
  });
  return parseFlowResponse(resp);
}

export async function receiveStockTransferOrderRequest(
  transferId: string,
  payload?: { receivedQuantities?: Record<string, number>; discrepancyReason?: string },
  tenantId?: string
): Promise<{ ok: boolean; transfer: StockTransferOrder }> {
  const resp = await authorizedFetch(
    `/api/services/platform/flows/inventory/transfers/${encodeURIComponent(transferId)}/receive`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
      },
      body: JSON.stringify(payload || {}),
    }
  );
  return parseFlowResponse(resp);
}

export async function triggerHireToPayFlow(
  payload: {
    candidateName: string;
    candidateEmail: string;
    department?: string;
    designation?: string;
    monthlyBasicINR: number;
    payrollPeriod?: string;
    verifiedPresentDays?: number;
    approvedLeaveDays?: number;
    lossOfPayDays?: number;
    approvedExpenseReimbursementINR?: number;
    idempotencyKey?: string;
  },
  tenantId?: string
): Promise<{ ok: boolean; saga: CrossFunctionalSagaRun; payrollGl: PayrollGlPosting }> {
  const resp = await authorizedFetch('/api/services/platform/flows/hire-to-pay', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
    },
    body: JSON.stringify(payload),
  });
  return parseFlowResponse(resp);
}

export async function triggerCommerceOmnichannelFlow(
  payload: {
    sourceType: 'commerce_order' | 'booking_appointment';
    customerName: string;
    customerEmail: string;
    referenceNumber?: string;
    skuOrProductId?: string;
    quantity?: number;
    refundAmountINR: number;
    reason: string;
    resellableRestock?: boolean;
    replyChannel?: 'whatsapp' | 'email' | 'sms';
    idempotencyKey?: string;
  },
  tenantId?: string
): Promise<{ ok: boolean; saga: CrossFunctionalSagaRun }> {
  const resp = await authorizedFetch('/api/services/platform/flows/commerce-omnichannel', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
    },
    body: JSON.stringify(payload),
  });
  return parseFlowResponse(resp);
}

export async function triggerBookingCompleteToInvoice(
  payload: {
    bookingId?: string;
    clientName: string;
    clientEmail: string;
    serviceTitle: string;
    feeINR: number;
    gstRatePercent?: number;
  },
  tenantId?: string
): Promise<{ ok: boolean; saga: CrossFunctionalSagaRun }> {
  const resp = await authorizedFetch('/api/services/platform/flows/booking-complete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
    },
    body: JSON.stringify(payload),
  });
  return parseFlowResponse(resp);
}

export async function approveHeldSagaRequest(
  sagaId: string,
  approvalNote?: string,
  tenantId?: string
): Promise<{ ok: boolean; saga: CrossFunctionalSagaRun }> {
  const resp = await authorizedFetch(
    `/api/services/platform/flows/sagas/${encodeURIComponent(sagaId)}/approve`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
      },
      body: JSON.stringify({ approvalNote }),
    }
  );
  return parseFlowResponse(resp);
}

export async function reverseSagaVoucherRequest(
  sagaId: string,
  reason?: string,
  tenantId?: string
): Promise<{ ok: boolean; reversalJournal: Record<string, unknown> }> {
  const resp = await authorizedFetch(
    `/api/services/platform/flows/sagas/${encodeURIComponent(sagaId)}/reverse-voucher`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tenantId ? { 'X-Tenant-ID': tenantId } : {}),
      },
      body: JSON.stringify({ reason }),
    }
  );
  return parseFlowResponse(resp);
}

/**
 * Authenticated real-time SSE stream hook for Cross-Functional Flow Hub state tracking.
 * Uses `authorizedFetch` to preserve Bearer auth tokens, `X-Tenant-ID`, and strict
 * HSTS/CSP security header verification across reconnects, with idempotent sequence dedup.
 */
export function useCrossFunctionalFlowStream(options: {
  tenantId?: string;
  enabled?: boolean;
  onSnapshot?: (snapshot: CrossFunctionalLiveStateSnapshot) => void;
  onStateUpdate?: (event: FlowStateUpdateEvent) => void;
  onTelemetrySnapshot?: (telemetry: MicroservicesTelemetrySnapshot) => void;
}) {
  const { tenantId, enabled = true, onSnapshot, onStateUpdate, onTelemetrySnapshot } = options;
  const [connectionState, setConnectionState] = useState<FlowStreamConnectionState>('idle');
  const [liveState, setLiveState] = useState<CrossFunctionalLiveStateSnapshot | null>(null);
  const [telemetry, setTelemetry] = useState<MicroservicesTelemetrySnapshot | null>(null);
  const [recentEvents, setRecentEvents] = useState<FlowStateUpdateEvent[]>([]);
  const [lastSequence, setLastSequence] = useState<number>(0);

  const onSnapshotRef = useRef(onSnapshot);
  const onStateUpdateRef = useRef(onStateUpdate);
  const onTelemetrySnapshotRef = useRef(onTelemetrySnapshot);
  const seenSequencesRef = useRef<Set<number>>(new Set());
  onSnapshotRef.current = onSnapshot;
  onStateUpdateRef.current = onStateUpdate;
  onTelemetrySnapshotRef.current = onTelemetrySnapshot;

  useEffect(() => {
    if (!enabled) {
      setConnectionState('idle');
      return;
    }

    let cancelled = false;
    let activeAbort: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = async () => {
      if (cancelled) return;
      setConnectionState(attempt === 0 ? 'connecting' : 'reconnecting');

      const controller = new AbortController();
      activeAbort = controller;

      try {
        const headers: Record<string, string> = { Accept: 'text/event-stream' };
        if (tenantId) headers['X-Tenant-ID'] = tenantId;

        const resp = await authorizedFetch('/api/services/platform/flows/stream', {
          method: 'GET',
          headers,
          signal: controller.signal,
        });

        if (!resp.ok || !resp.body) {
          throw new Error(`HTTP ${resp.status}`);
        }

        attempt = 0;
        if (!cancelled) setConnectionState('connected');

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';

          for (const frame of frames) {
            const trimmed = frame.trim();
            if (!trimmed || trimmed.startsWith(':')) continue;

            let eventName = 'message';
            const dataLines: string[] = [];
            for (const line of trimmed.split('\n')) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }
            if (dataLines.length === 0) continue;

            try {
              const parsed = JSON.parse(dataLines.join('\n'));
              if (eventName === 'state_snapshot' && parsed?.state) {
                const snap = parsed.state as CrossFunctionalLiveStateSnapshot;
                setLiveState(snap);
                setLastSequence(snap.sequence);
                if (Array.isArray(snap.recentEvents)) {
                  setRecentEvents(snap.recentEvents.slice(0, 20));
                }
                onSnapshotRef.current?.(snap);
              } else if (eventName === 'flow_state_update' && typeof parsed?.sequence === 'number') {
                const ev = parsed as FlowStateUpdateEvent;
                if (seenSequencesRef.current.has(ev.sequence)) continue;
                seenSequencesRef.current.add(ev.sequence);
                if (seenSequencesRef.current.size > 200) {
                  const oldest = seenSequencesRef.current.values().next().value;
                  if (typeof oldest === 'number') seenSequencesRef.current.delete(oldest);
                }
                setLastSequence(ev.sequence);
                setRecentEvents((prev) => [ev, ...prev.filter((p) => p.sequence !== ev.sequence)].slice(0, 20));
                if (ev.snapshot) {
                  setLiveState(ev.snapshot);
                }
                onStateUpdateRef.current?.(ev);
              } else if (eventName === 'telemetry_snapshot' && parsed?.telemetry) {
                const snap = parsed.telemetry as MicroservicesTelemetrySnapshot;
                setTelemetry(snap);
                onTelemetrySnapshotRef.current?.(snap);
              }
            } catch {
              // Ignore malformed SSE frames
            }
          }
        }
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
      }

      if (!cancelled) {
        attempt += 1;
        const backoffMs = Math.min(15000, 1500 * Math.pow(1.6, Math.min(attempt, 6)));
        setConnectionState('reconnecting');
        reconnectTimer = setTimeout(() => {
          void connect();
        }, backoffMs);
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (activeAbort) activeAbort.abort();
    };
  }, [tenantId, enabled]);

  return {
    connectionState,
    liveState,
    telemetry,
    recentEvents,
    lastSequence,
  };
}

