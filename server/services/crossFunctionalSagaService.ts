import crypto from 'crypto';
import { persistence } from '../persistence';
import { validateDoubleEntryLines } from '../accounting';
import {
  allocateInvoicePayment,
  issueInvoiceCreditNote,
  issuePersistentInvoice,
  receivePurchaseOrderGoods,
  recordAndMatchVendorBill,
} from '../erpOperations';
import {
  resolveEffectiveEntitlementsForTenant,
} from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  clampFiniteNumber,
  isValidEmail,
  sanitizeTrimmedString,
} from '../../src/utils/fieldValidation';
import type { JournalLine } from '../../src/types';
import {
  checkModuleEntitlement,
  type ModuleServiceId,
} from '../../src/modules/moduleRegistry';
import {
  crmProfileIndex,
  normalizeEmailIndexKey,
} from './crmProfileIndex';
import {
  broadcastTelemetrySnapshot,
  getMicroservicesTelemetrySnapshot,
  invalidatePayrollServerCache,
  recordMicroserviceRequest,
  runMicroserviceHealthProbe,
} from './microserviceTelemetry';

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
  pendingPayload?: Record<string, unknown>;
  errorMessage?: string;
  hops: SagaHopTrace[];
  startedAt: string;
  completedAt?: string;
  createdAt?: string;
  updatedAt?: string;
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
  movementIds: string[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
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
  createdAt?: string;
  updatedAt?: string;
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
  reversalJournalId?: string;
  reversalVoucherNumber?: string;
  lines: JournalLine[];
  postedBy: string;
  postedAt: string;
  createdAt?: string;
  updatedAt?: string;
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
  createdAt?: string;
  updatedAt?: string;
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
  orders: Array<{
    id: string;
    orderNumber: string;
    totalINR: number;
    status: string;
    createdAt: string;
  }>;
  bookings: Array<{
    id: string;
    title: string;
    date: string;
    status: string;
    feeINR: number;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    totalINR: number;
    balanceDueINR: number;
    status: string;
    dueDate: string;
  }>;
  tickets: Array<{
    id: string;
    ticketNumber: string;
    subject: string;
    priority: string;
    status: string;
    slaDeadline: string;
  }>;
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

type FlowStreamObserver = {
  id: string;
  tenantId: string;
  listener: (event: FlowStateUpdateEvent) => void;
};

class CrossFunctionalFlowStateBroadcaster {
  private sequence = 0;
  private readonly observers = new Map<string, FlowStreamObserver>();
  private readonly recentByTenant = new Map<string, FlowStateUpdateEvent[]>();

  getSequence(): number {
    return this.sequence;
  }

  getObserverCount(tenantId?: string): number {
    if (!tenantId) return this.observers.size;
    let count = 0;
    this.observers.forEach((obs) => {
      if (obs.tenantId === tenantId) count += 1;
    });
    return count;
  }

  getRecentEvents(tenantId: string): FlowStateUpdateEvent[] {
    return [...(this.recentByTenant.get(tenantId) || [])];
  }

  observe(tenantId: string, listener: (event: FlowStateUpdateEvent) => void): () => void {
    const id = `flow-obs-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    this.observers.set(id, { id, tenantId, listener });
    return () => {
      this.observers.delete(id);
    };
  }

  publish(input: Omit<FlowStateUpdateEvent, 'sequence' | 'timestamp' | 'snapshot'>): FlowStateUpdateEvent {
    this.sequence += 1;
    const baseEvent: FlowStateUpdateEvent = {
      ...input,
      sequence: this.sequence,
      timestamp: nowIso(),
    };
    const existing = this.recentByTenant.get(input.tenantId) || [];
    this.recentByTenant.set(input.tenantId, [baseEvent, ...existing].slice(0, 40));

    const snapshot = computeCrossFunctionalStateSnapshot(input.tenantId);
    const fullEvent: FlowStateUpdateEvent = {
      ...baseEvent,
      snapshot,
    };

    this.observers.forEach((obs) => {
      if (obs.tenantId !== input.tenantId) return;
      try {
        obs.listener(fullEvent);
      } catch {
        // Isolate subscriber callback errors from authoritative state mutations
      }
    });

    return fullEvent;
  }
}

export const crossFunctionalFlowStream = new CrossFunctionalFlowStateBroadcaster();

export function computeCrossFunctionalStateSnapshot(
  tenantIdRaw: string
): CrossFunctionalLiveStateSnapshot {
  const tenantId = sanitizeTrimmedString(tenantIdRaw, 80, 'default-workspace');
  const sagas = (
    persistence.listByTenant('crossFunctionalSagas', tenantId) as unknown as CrossFunctionalSagaRun[]
  ).sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  const purchaseOrders = persistence.listByTenant('purchaseOrders', tenantId);
  const stockTransfers = (
    persistence.listByTenant('stockTransferOrders', tenantId) as unknown as StockTransferOrder[]
  ).sort((a, b) => new Date(b.dispatchedAt).getTime() - new Date(a.dispatchedAt).getTime());
  const threeWayMatches = (
    persistence.listByTenant('threeWayMatches', tenantId) as unknown as ThreeWayMatchAudit[]
  ).sort(
    (a, b) =>
      new Date(String(b.updatedAt || b.createdAt || '')).getTime() -
      new Date(String(a.updatedAt || a.createdAt || '')).getTime()
  );
  const payrollGlPostings = (
    persistence.listByTenant('payrollGlPostings', tenantId) as unknown as PayrollGlPosting[]
  ).sort((a, b) => new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime());
  const employees = persistence.listByTenant('employees', tenantId);
  const onboardingRecords = persistence.listByTenant('onboardingData', tenantId);

  // Procure-to-Pay stage states
  const p2pSagas = sagas.filter((s) => s.chainId === 'procure_to_pay');
  const p2pHolds = p2pSagas.filter((s) => s.status === 'awaiting_approval');
  const autoPos = purchaseOrders.filter((p) => String(p.triggerSource || '') === 'low_stock_threshold');
  const inTransitStos = stockTransfers.filter((t) => t.status === 'in_transit');
  const discrepancyStos = stockTransfers.filter((t) => t.status === 'discrepancy');
  const receivedStos = stockTransfers.filter((t) => t.status === 'received');
  const varianceHoldMatches = threeWayMatches.filter((m) => m.matchDecision === 'variance_hold');
  const postedApMatches = threeWayMatches.filter(
    (m) => m.matchDecision === 'matched_auto_post' || m.matchDecision === 'approved_override'
  );
  const p2pVouchersCount = p2pSagas.reduce((sum, s) => sum + (s.postedVoucherIds?.length || 0), 0);

  const p2pReorderStage: FlowStageStateSnapshot = {
    stageId: 'p2p_reorder',
    topologyNodeId: 'p2p_reorder',
    chainId: 'procure_to_pay',
    label: 'Auto-PO Reorder',
    moduleId: 'inventory',
    status: purchaseOrders.length > 0 ? 'nominal' : 'idle',
    statusLabel: autoPos.length > 0 ? `${autoPos.length} Auto-PO Drafted` : purchaseOrders.length > 0 ? 'Nominal' : 'Idle',
    activeCount: purchaseOrders.length,
    pendingCount: autoPos.length,
    completedCount: p2pSagas.length,
    lastRef: String(purchaseOrders[0]?.poNumber || ''),
    lastSummary:
      autoPos.length > 0
        ? `${autoPos.length} low-stock Auto-PO draft(s) and ${purchaseOrders.length} total PO(s) tracked.`
        : purchaseOrders.length > 0
        ? `${purchaseOrders.length} Purchase Order(s) issued to vendors.`
        : 'Awaiting low-stock scan or Purchase Order trigger.',
    updatedAt: String(purchaseOrders[0]?.updatedAt || purchaseOrders[0]?.createdAt || '') || undefined,
  };

  const p2pGrnStatus: FlowStageLiveStatus =
    discrepancyStos.length > 0
      ? 'attention'
      : inTransitStos.length > 0
      ? 'in_transit'
      : receivedStos.length > 0 || p2pSagas.length > 0
      ? 'completed'
      : 'idle';
  const p2pGrnStage: FlowStageStateSnapshot = {
    stageId: 'p2p_grn',
    topologyNodeId: 'p2p_grn',
    chainId: 'procure_to_pay',
    label: 'Warehouse STO & GRN',
    moduleId: 'inventory',
    status: p2pGrnStatus,
    statusLabel:
      discrepancyStos.length > 0
        ? `${discrepancyStos.length} Discrepancy`
        : inTransitStos.length > 0
        ? `${inTransitStos.length} In Transit`
        : receivedStos.length > 0 || p2pSagas.length > 0
        ? 'Received'
        : 'Idle',
    activeCount: stockTransfers.length + p2pSagas.length,
    pendingCount: inTransitStos.length + discrepancyStos.length,
    completedCount: receivedStos.length + p2pSagas.length,
    lastRef: stockTransfers[0]?.transferNumber || threeWayMatches[0]?.grnReference,
    lastSummary:
      inTransitStos.length > 0
        ? `${inTransitStos.length} inter-warehouse transfer(s) in transit (${inTransitStos[0].transferNumber}).`
        : discrepancyStos.length > 0
        ? `${discrepancyStos.length} warehouse receipt discrepancy flagged for reconciliation.`
        : p2pSagas.length > 0
        ? `All ${receivedStos.length} STO(s) and ${p2pSagas.length} GRN receipt(s) reconciled.`
        : 'Ready for GRN receipt or inter-warehouse STO dispatch.',
    updatedAt: stockTransfers[0]?.receivedAt || stockTransfers[0]?.dispatchedAt || p2pSagas[0]?.startedAt,
  };

  const p2p3wmStatus: FlowStageLiveStatus =
    varianceHoldMatches.length > 0 || p2pHolds.length > 0
      ? 'awaiting_approval'
      : postedApMatches.length > 0
      ? 'completed'
      : 'idle';
  const p2p3wmStage: FlowStageStateSnapshot = {
    stageId: 'p2p_3wm',
    topologyNodeId: 'p2p_3wm',
    chainId: 'procure_to_pay',
    label: '3-Way Match Gate',
    moduleId: 'accounting',
    status: p2p3wmStatus,
    statusLabel:
      varianceHoldMatches.length > 0 || p2pHolds.length > 0
        ? `${Math.max(varianceHoldMatches.length, p2pHolds.length)} Variance Hold`
        : postedApMatches.length > 0
        ? 'Matched'
        : 'Idle',
    activeCount: threeWayMatches.length,
    pendingCount: Math.max(varianceHoldMatches.length, p2pHolds.length),
    completedCount: postedApMatches.length,
    lastRef: threeWayMatches[0]?.billNumber,
    lastSummary:
      varianceHoldMatches.length > 0
        ? `${varianceHoldMatches.length} vendor bill(s) held by 2% variance tolerance gate awaiting Finance override.`
        : postedApMatches.length > 0
        ? `${postedApMatches.length} vendor bill(s) verified against PO & GRN.`
        : 'Monitoring PO ↔ GRN ↔ Vendor Bill tolerance (≤2%).',
    updatedAt: String(threeWayMatches[0]?.updatedAt || threeWayMatches[0]?.createdAt || '') || undefined,
  };

  const p2pApGlStage: FlowStageStateSnapshot = {
    stageId: 'p2p_ap_gl',
    topologyNodeId: 'shared_gl',
    chainId: 'procure_to_pay',
    label: 'AP General Ledger',
    moduleId: 'accounting',
    status: p2pVouchersCount > 0 ? 'completed' : p2pHolds.length > 0 ? 'awaiting_approval' : 'idle',
    statusLabel:
      p2pVouchersCount > 0 ? `${p2pVouchersCount} AP Posted` : p2pHolds.length > 0 ? 'Blocked by Hold' : 'Idle',
    activeCount: p2pVouchersCount,
    pendingCount: p2pHolds.length,
    completedCount: p2pVouchersCount,
    lastRef: postedApMatches[0]?.apVoucherNumber || p2pSagas[0]?.postedVoucherNumbers?.[0],
    lastSummary:
      p2pVouchersCount > 0
        ? `${p2pVouchersCount} balanced Accounts Payable double-entry voucher(s) posted to GL.`
        : 'Awaiting matched vendor bill to post AP liability journal.',
    updatedAt: p2pSagas[0]?.completedAt || p2pSagas[0]?.startedAt,
  };

  const p2pOverallStatus: FlowStageLiveStatus =
    discrepancyStos.length > 0
      ? 'attention'
      : p2pHolds.length > 0 || varianceHoldMatches.length > 0
      ? 'awaiting_approval'
      : inTransitStos.length > 0
      ? 'in_transit'
      : p2pSagas.length > 0 || stockTransfers.length > 0
      ? 'completed'
      : 'idle';

  // Hire-to-Pay stage states
  const h2pSagas = sagas.filter((s) => s.chainId === 'hire_to_pay');
  const activeEmployees = employees.filter((e) => String(e.status || 'active') !== 'offboarded');
  const offboardedEmployees = employees.filter((e) => String(e.status || '') === 'offboarded');
  const postedPayrolls = payrollGlPostings.filter((p) => p.status === 'posted');
  const reversedPayrolls = payrollGlPostings.filter((p) => p.status === 'reversed');

  const h2pOnboardStage: FlowStageStateSnapshot = {
    stageId: 'h2p_onboard',
    topologyNodeId: 'h2p_onboard',
    chainId: 'hire_to_pay',
    label: 'Onboarding KYC',
    moduleId: 'onboarding',
    status: onboardingRecords.length > 0 || h2pSagas.length > 0 ? 'completed' : 'idle',
    statusLabel:
      onboardingRecords.length > 0 || h2pSagas.length > 0 ? 'Checklist Verified' : 'Idle',
    activeCount: Math.max(onboardingRecords.length, h2pSagas.length),
    pendingCount: 0,
    completedCount: Math.max(onboardingRecords.length, h2pSagas.length),
    lastRef: h2pSagas[0]?.triggerEntity?.label,
    lastSummary:
      h2pSagas.length > 0
        ? `${h2pSagas.length} candidate onboarding checklist(s) handed off to HR Core.`
        : 'Ready to provision new hires from completed onboarding checklists.',
    updatedAt: h2pSagas[0]?.startedAt,
  };

  const h2pHrStage: FlowStageStateSnapshot = {
    stageId: 'h2p_hr',
    topologyNodeId: 'h2p_hr',
    chainId: 'hire_to_pay',
    label: 'HR Core & QR Assets',
    moduleId: 'hr-hcm',
    status:
      offboardedEmployees.length > 0
        ? 'nominal'
        : activeEmployees.length > 0 || h2pSagas.length > 0
        ? 'completed'
        : 'idle',
    statusLabel:
      activeEmployees.length > 0
        ? `${activeEmployees.length} Active Staff`
        : h2pSagas.length > 0
        ? 'Provisioned'
        : 'Idle',
    activeCount: activeEmployees.length,
    pendingCount: offboardedEmployees.length,
    completedCount: activeEmployees.length + offboardedEmployees.length,
    lastRef: String(employees[0]?.employeeCode || employees[0]?.name || ''),
    lastSummary:
      employees.length > 0
        ? `${activeEmployees.length} active employee(s) provisioned${offboardedEmployees.length > 0 ? `, ${offboardedEmployees.length} offboarded with asset reclamation` : ''}.`
        : 'Awaiting onboarding trigger to create employee record and QR asset tag.',
    updatedAt: String(employees[0]?.updatedAt || employees[0]?.createdAt || '') || h2pSagas[0]?.startedAt,
  };

  const h2pPayrollStage: FlowStageStateSnapshot = {
    stageId: 'h2p_payroll',
    topologyNodeId: 'h2p_payroll',
    chainId: 'hire_to_pay',
    label: 'Attendance & Payroll',
    moduleId: 'payroll',
    status: payrollGlPostings.length > 0 ? 'completed' : h2pSagas.length > 0 ? 'nominal' : 'idle',
    statusLabel:
      payrollGlPostings.length > 0
        ? `${payrollGlPostings[0].payrollPeriod} Synced`
        : h2pSagas.length > 0
        ? 'In Progress'
        : 'Idle',
    activeCount: payrollGlPostings.length,
    pendingCount: 0,
    completedCount: payrollGlPostings.length,
    lastRef: payrollGlPostings[0]?.payrollPeriod,
    lastSummary:
      payrollGlPostings.length > 0
        ? `Synced ${payrollGlPostings[0].syncedAttendancePunches} punches, ${payrollGlPostings[0].syncedApprovedLeaves} leaves & ₹${payrollGlPostings[0].syncedExpenseClaimsINR.toLocaleString('en-IN')} field expenses.`
        : 'Awaiting attendance, leave, and field expense synchronization.',
    updatedAt: payrollGlPostings[0]?.postedAt,
  };

  const h2pGlStatus: FlowStageLiveStatus =
    reversedPayrolls.length > 0 && postedPayrolls.length === 0
      ? 'reversed'
      : postedPayrolls.length > 0
      ? 'completed'
      : 'idle';
  const h2pGlStage: FlowStageStateSnapshot = {
    stageId: 'h2p_payroll_gl',
    topologyNodeId: 'shared_gl',
    chainId: 'hire_to_pay',
    label: 'Payroll GL Posting',
    moduleId: 'accounting',
    status: h2pGlStatus,
    statusLabel:
      reversedPayrolls.length > 0 && postedPayrolls.length === 0
        ? `${reversedPayrolls.length} Reversed`
        : postedPayrolls.length > 0
        ? `${postedPayrolls.length} Posted`
        : 'Idle',
    activeCount: postedPayrolls.length,
    pendingCount: reversedPayrolls.length,
    completedCount: postedPayrolls.length,
    lastRef: payrollGlPostings[0]?.reversalVoucherNumber || payrollGlPostings[0]?.voucherNumber,
    lastSummary:
      payrollGlPostings.length > 0
        ? `${postedPayrolls.length} active posted batch(es)${reversedPayrolls.length > 0 ? ` · ${reversedPayrolls.length} audited reversal(s)` : ''}.`
        : 'Awaiting payroll accrual batch to post balanced Dr = Cr journal.',
    updatedAt: payrollGlPostings[0]?.postedAt,
  };

  const h2pOverallStatus: FlowStageLiveStatus =
    reversedPayrolls.length > 0 && postedPayrolls.length === 0
      ? 'reversed'
      : postedPayrolls.length > 0
      ? 'completed'
      : h2pSagas.length > 0
      ? 'nominal'
      : 'idle';

  return {
    tenantId,
    sequence: crossFunctionalFlowStream.getSequence(),
    generatedAt: nowIso(),
    observerCount: crossFunctionalFlowStream.getObserverCount(tenantId),
    procureToPay: {
      overallStatus: p2pOverallStatus,
      overallLabel:
        p2pOverallStatus === 'attention'
          ? 'Discrepancy Attention'
          : p2pOverallStatus === 'awaiting_approval'
          ? `${Math.max(varianceHoldMatches.length, p2pHolds.length)} Hold Pending`
          : p2pOverallStatus === 'in_transit'
          ? `${inTransitStos.length} STO In Transit`
          : p2pOverallStatus === 'completed'
          ? 'Nominal · Posted'
          : 'Ready',
      totalRuns: p2pSagas.length,
      openHolds: Math.max(varianceHoldMatches.length, p2pHolds.length),
      inTransitStos: inTransitStos.length,
      discrepancyStos: discrepancyStos.length,
      postedApVouchers: p2pVouchersCount,
      stages: [p2pReorderStage, p2pGrnStage, p2p3wmStage, p2pApGlStage],
    },
    hireToPay: {
      overallStatus: h2pOverallStatus,
      overallLabel:
        h2pOverallStatus === 'reversed'
          ? 'Voucher Reversed'
          : h2pOverallStatus === 'completed'
          ? 'Nominal · Posted'
          : h2pOverallStatus === 'nominal'
          ? 'In Progress'
          : 'Ready',
      totalRuns: h2pSagas.length,
      activeEmployees: activeEmployees.length,
      offboardedEmployees: offboardedEmployees.length,
      postedPayrollBatches: postedPayrolls.length,
      reversedPayrollBatches: reversedPayrolls.length,
      stages: [h2pOnboardStage, h2pHrStage, h2pPayrollStage, h2pGlStage],
    },
    recentEvents: crossFunctionalFlowStream.getRecentEvents(tenantId).slice(0, 15),
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function assertModulesEntitled(
  tenantId: string,
  requiredModules: ModuleServiceId[]
): { ok: true } | { ok: false; blockedModule: ModuleServiceId; reason: string } {
  const snapshot = resolveEffectiveEntitlementsForTenant(tenantId);
  for (const modId of requiredModules) {
    const check = checkModuleEntitlement(snapshot, modId);
    if (!check.allowed) {
      return {
        ok: false,
        blockedModule: modId,
        reason: check.reason || `Module '${modId}' is disabled for tenant '${tenantId}'.`,
      };
    }
  }
  return { ok: true };
}

function postBalancedApVendorBillJournal(params: {
  tenantId: string;
  actorUid: string;
  billNumber: string;
  vendorName: string;
  subtotalINR: number;
  gstInputINR: number;
  totalBillINR: number;
}) {
  const subtotal = Number(params.subtotalINR.toFixed(2));
  const gstInput = Number(params.gstInputINR.toFixed(2));
  const total = Number((subtotal + gstInput).toFixed(2));
  const apLines: JournalLine[] = [
    {
      id: makeId('jl-ap-pur'),
      accountId: 'acc-5000',
      accountCode: '5000',
      accountName: 'Inventory & Direct Purchases',
      accountType: 'expense',
      debit: subtotal,
      credit: 0,
      memo: `Vendor Bill ${params.billNumber} — ${params.vendorName}`,
    },
  ];
  if (gstInput > 0) {
    apLines.push({
      id: makeId('jl-ap-gst'),
      accountId: 'acc-1250',
      accountCode: '1250',
      accountName: 'GST Input Tax Credit',
      accountType: 'asset',
      debit: gstInput,
      credit: 0,
      memo: `Input GST credit on ${params.billNumber}`,
    });
  }
  apLines.push({
    id: makeId('jl-ap-cr'),
    accountId: 'acc-2000',
    accountCode: '2000',
    accountName: 'Accounts Payable (Vendors)',
    accountType: 'liability',
    debit: 0,
    credit: total,
    memo: `AP Liability recognized for ${params.vendorName} (${params.billNumber})`,
  });

  const check = validateDoubleEntryLines(apLines);
  if (!check.valid) {
    throw new Error(check.error || 'AP Vendor Bill journal failed double-entry balance check.');
  }

  return persistence.upsertInTenant('journals', {
    id: makeId('je-ap'),
    tenantId: params.tenantId,
    entryNumber: `JE-AP-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    entryDate: nowIso().slice(0, 10),
    description: `AP Vendor Bill ${params.billNumber} — ${params.vendorName}`,
    referenceType: 'vendor_bill',
    referenceId: params.billNumber,
    referenceNumber: params.billNumber,
    status: 'posted',
    lines: apLines,
    totalDebit: check.totalDebit,
    totalCredit: check.totalCredit,
    gstAmountINR: gstInput,
    createdBy: params.actorUid,
  });
}

function logSagaAudit(
  tenantId: string,
  capabilityId: string,
  actorUid: string,
  resourceId: string,
  detail: Record<string, unknown>,
  outcome: 'allowed' | 'pending_approval' | 'failed' = 'allowed'
): void {
  persistence.appendAuditLog({
    tenantId,
    actorUid,
    actorRole: 'admin',
    actorType: 'workflow',
    capabilityId,
    riskTier: 'medium',
    resourceType: 'cross_functional_saga',
    resourceId,
    outcome,
    detail,
  });
}

async function emitBestEffortBusEvent(params: {
  tenantId: string;
  sourceModule: ModuleServiceId;
  targetModule: ModuleServiceId;
  eventType: string;
  correlationId: string;
  actorUid: string;
  entityType: string;
  entityId: string;
  payload: Record<string, unknown>;
}) {
  try {
    await crossModuleEventBus.publish({
      tenantId: params.tenantId,
      sourceModule: params.sourceModule,
      targetModule: params.targetModule,
      eventType: params.eventType,
      summary: `${params.eventType} (${params.entityType}:${params.entityId})`,
      correlationId: params.correlationId,
      actorUid: params.actorUid,
      payload: {
        ...params.payload,
        entityType: params.entityType,
        entityId: params.entityId,
      },
    });
  } catch {
    // Non-blocking secondary fanout; core saga state is already durably persisted
  }
}

function resolvePrimaryStageForSaga(saga: CrossFunctionalSagaRun): {
  stageId: FlowTrackingStageId;
  topologyNodeId: string;
  status: FlowStageLiveStatus;
  statusLabel: string;
} {
  if (saga.chainId === 'procure_to_pay') {
    if (saga.status === 'awaiting_approval') {
      return {
        stageId: 'p2p_3wm',
        topologyNodeId: 'p2p_3wm',
        status: 'awaiting_approval',
        statusLabel: 'Variance Hold',
      };
    }
    return {
      stageId: 'p2p_ap_gl',
      topologyNodeId: 'shared_gl',
      status: saga.status === 'completed' ? 'completed' : 'attention',
      statusLabel: saga.status === 'completed' ? 'AP GL Posted' : 'Attention',
    };
  }
  if (saga.chainId === 'hire_to_pay') {
    return {
      stageId: 'h2p_payroll_gl',
      topologyNodeId: 'shared_gl',
      status: saga.status === 'completed' ? 'completed' : 'nominal',
      statusLabel: saga.status === 'completed' ? 'Payroll GL Posted' : 'Syncing',
    };
  }
  if (saga.chainId === 'lead_to_cash') {
    if (saga.status === 'awaiting_approval') {
      return {
        stageId: 'l2c_cpq',
        topologyNodeId: 'l2c_cpq',
        status: 'awaiting_approval',
        statusLabel: 'CPQ Hold',
      };
    }
    return {
      stageId: 'l2c_order',
      topologyNodeId: 'shared_gl',
      status: saga.status === 'completed' ? 'completed' : 'attention',
      statusLabel: saga.status === 'completed' ? 'AR GL Posted' : 'Attention',
    };
  }
  return {
    stageId: 'shared_gl',
    topologyNodeId: 'shared_gl',
    status: saga.status === 'completed' ? 'completed' : 'nominal',
    statusLabel: saga.status === 'completed' ? 'Completed' : 'Running',
  };
}

function persistSaga(saga: CrossFunctionalSagaRun): CrossFunctionalSagaRun {
  const saved = persistence.upsertInTenant(
    'crossFunctionalSagas',
    saga as unknown as Record<string, unknown> & { id: string; tenantId: string }
  ) as unknown as CrossFunctionalSagaRun;

  const stageInfo = resolvePrimaryStageForSaga(saved);
  const lastHop = saved.hops?.[saved.hops.length - 1];

  // Propagate real saga hop latencies into microservice telemetry & invalidate Payroll cache on H2P
  if (saved.chainId === 'hire_to_pay') {
    invalidatePayrollServerCache(saved.tenantId);
  }
  for (const hop of saved.hops || []) {
    if (hop.moduleId === 'crm' || hop.moduleId === 'payroll' || hop.moduleId === 'hr-hcm') {
      recordMicroserviceRequest({
        serviceId: hop.moduleId,
        tenantId: saved.tenantId,
        path: `saga:${saved.chainId}/${hop.action}`,
        method: 'POST',
        statusCode: hop.status === 'failed' ? 500 : 200,
        latencyMs: Math.max(0.2, Number(hop.latencyMs) || 1),
      });
    }
  }
  broadcastTelemetrySnapshot(saved.tenantId);

  crossFunctionalFlowStream.publish({
    tenantId: saved.tenantId,
    chainId: saved.chainId,
    stageId: stageInfo.stageId,
    topologyNodeId: stageInfo.topologyNodeId,
    status: stageInfo.status,
    statusLabel: stageInfo.statusLabel,
    sagaId: saved.id,
    entityRef: saved.postedVoucherNumbers?.[0] || saved.triggerEntity?.label,
    summary: lastHop?.summary || `${saved.flowName} (${saved.status})`,
  });

  return saved;
}

// =============================================================================
// CHAIN 1: LEAD-TO-CASH (CRM -> Sales -> Billing -> Accounting -> Omnichannel)
// =============================================================================

export interface LeadToCashInput {
  tenantId: string;
  actorUid: string;
  idempotencyKey?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  company?: string;
  dealTitle: string;
  items: Array<{
    sku?: string;
    title: string;
    quantity: number;
    unitPriceINR: number;
    gstRatePercent?: number;
  }>;
  discountPercent?: number;
  maxAutoApproveDiscountPercent?: number;
  collectImmediatePayment?: boolean;
  paymentMethod?: 'upi' | 'bank_transfer' | 'card' | 'cash';
}

export async function executeLeadToCashSaga(input: LeadToCashInput): Promise<{
  ok: boolean;
  httpStatus: number;
  duplicateReplay?: boolean;
  error?: string;
  saga?: CrossFunctionalSagaRun;
  artifacts?: Record<string, unknown>;
}> {
  const tenantId = sanitizeTrimmedString(input.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(input.actorUid, 120, 'operator');
  const cleanName = sanitizeTrimmedString(input.customerName, 120);
  const cleanEmail = sanitizeTrimmedString(input.customerEmail, 150).toLowerCase();
  const cleanDealTitle = sanitizeTrimmedString(input.dealTitle, 160, 'Enterprise Software & Services Deal');

  if (!cleanName || !cleanEmail || !isValidEmail(cleanEmail)) {
    return { ok: false, httpStatus: 400, error: 'Valid customerName and customerEmail are required.' };
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, httpStatus: 400, error: 'At least one deal line item is required.' };
  }

  const ent = assertModulesEntitled(tenantId, ['crm', 'sales', 'accounting']);
  if (!ent.ok) {
    return { ok: false, httpStatus: 403, error: ent.reason };
  }

  const idemKey = sanitizeTrimmedString(input.idempotencyKey, 120);
  if (idemKey) {
    const existing = persistence.checkIdempotency(tenantId, 'saga_lead_to_cash', idemKey);
    if (existing) {
      return {
        ok: true,
        httpStatus: 200,
        duplicateReplay: true,
        ...(existing.body as { saga?: CrossFunctionalSagaRun; artifacts?: Record<string, unknown> }),
      };
    }
  }

  const startedAt = nowIso();
  const sagaId = makeId('saga-l2c');
  const correlationId = makeId('corr-l2c');
  const hops: SagaHopTrace[] = [];

  const discountPct = clampFiniteNumber(input.discountPercent ?? 0, 0, 60, 0);
  const autoCap = clampFiniteNumber(input.maxAutoApproveDiscountPercent ?? 15, 0, 50, 15);

  const normalizedItems = input.items.map((item, idx) => {
    const qty = Math.max(1, Math.min(10000, Math.round(Number(item.quantity) || 1)));
    const rawUnit = Math.max(1, Number(item.unitPriceINR) || 0);
    const discountedUnit = Number((rawUnit * (1 - discountPct / 100)).toFixed(2));
    const gstRatePercent = clampFiniteNumber(item.gstRatePercent ?? 18, 0, 28, 18);
    return {
      sku: sanitizeTrimmedString(item.sku, 40, `SKU-L2C-${idx + 1}`),
      title: sanitizeTrimmedString(item.title, 140, `Service Item ${idx + 1}`),
      quantity: qty,
      unitPriceINR: discountedUnit,
      rawUnitPriceINR: rawUnit,
      gstRatePercent,
    };
  });

  const estimatedSubtotal = Number(
    normalizedItems.reduce((acc, it) => acc + it.unitPriceINR * it.quantity, 0).toFixed(2)
  );
  const estimatedGst = Number(
    normalizedItems
      .reduce((acc, it) => acc + (it.unitPriceINR * it.quantity * it.gstRatePercent) / 100, 0)
      .toFixed(2)
  );
  const estimatedTotal = Number((estimatedSubtotal + estimatedGst).toFixed(2));

  // Hop 1: CRM Account / Customer 360 indexed O(1) resolution
  const hop1Start = Date.now();
  const existingCustomer = crmProfileIndex.findCustomerByEmailOrPhone(tenantId, {
    email: cleanEmail,
    phone: input.customerPhone,
  });
  const matchedCrmAccount = crmProfileIndex.findAccountsByProfileKey(tenantId, {
    email: cleanEmail,
    phone: input.customerPhone,
    company: input.company,
  })[0];
  const customerId = existingCustomer ? String(existingCustomer.id) : makeId('cust');
  const priorLtv = Number(existingCustomer?.lifetimeValue || 0);
  const customerRecord = persistence.upsertInTenant('customers', {
    ...(existingCustomer || {}),
    id: customerId,
    tenantId,
    crmAccountId: matchedCrmAccount?.id || existingCustomer?.crmAccountId,
    name: cleanName,
    email: cleanEmail,
    phone: sanitizeTrimmedString(
      input.customerPhone,
      32,
      String(existingCustomer?.phone || matchedCrmAccount?.primaryContactPhone || '+91 98000 00000')
    ),
    company: sanitizeTrimmedString(
      input.company,
      120,
      String(existingCustomer?.company || matchedCrmAccount?.companyName || cleanName)
    ),
    stage: discountPct > autoCap ? 'proposal' : 'won',
    dealValue: estimatedTotal,
    lifetimeValue: priorLtv,
    lastContact: nowIso(),
  });
  crmProfileIndex.invalidateTenant(tenantId);
  hops.push({
    hopIndex: 1,
    moduleId: 'crm',
    action: 'crm.deal.qualified',
    status: 'completed',
    entityType: 'customer',
    entityId: customerId,
    documentNumber: customerId,
    summary: `Linked CRM 360 account "${cleanName}" for deal "${cleanDealTitle}" (Discount ${discountPct}%).`,
    latencyMs: Math.max(1, Date.now() - hop1Start),
    completedAt: nowIso(),
  });

  // Hop 2: Sales Quote & Sales Order generation
  const hop2Start = Date.now();
  const quoteNumber = `QT-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const quoteId = makeId('sq');
  const quote = persistence.upsertInTenant('salesQuotes', {
    id: quoteId,
    tenantId,
    quoteNumber,
    customerId,
    clientName: cleanName,
    clientEmail: cleanEmail,
    dealTitle: cleanDealTitle,
    discountPercent: discountPct,
    subtotalINR: estimatedSubtotal,
    gstAmountINR: estimatedGst,
    totalINR: estimatedTotal,
    items: normalizedItems,
    status: discountPct > autoCap ? 'pending_discount_approval' : 'converted_to_order',
    correlationId,
    createdBy: actorUid,
  });

  if (discountPct > autoCap) {
    hops.push({
      hopIndex: 2,
      moduleId: 'sales',
      action: 'sales.quote.discount_hold',
      status: 'awaiting_approval',
      entityType: 'sales_quote',
      entityId: quoteId,
      documentNumber: quoteNumber,
      summary: `Quote ${quoteNumber} held: discount ${discountPct}% exceeds auto-approval cap of ${autoCap}%.`,
      latencyMs: Math.max(1, Date.now() - hop2Start),
      completedAt: nowIso(),
    });

    const heldSaga = persistSaga({
      id: sagaId,
      tenantId,
      chainId: 'lead_to_cash',
      flowName: `Lead-to-Cash · ${cleanDealTitle}`,
      correlationId,
      idempotencyKey: idemKey || undefined,
      status: 'awaiting_approval',
      actorUid,
      triggerEntity: {
        moduleId: 'crm',
        entityType: 'deal',
        entityId: customerId,
        label: `${cleanName} — ${cleanDealTitle}`,
      },
      monetaryAmountINR: estimatedTotal,
      postedVoucherIds: [],
      postedVoucherNumbers: [],
      approvalHoldReason: `Discount ${discountPct}% exceeds CPQ policy cap (${autoCap}%). Finance/Admin approval required before invoicing & AR GL posting.`,
      pendingPayload: {
        customerId,
        customerName: cleanName,
        customerEmail: cleanEmail,
        quoteId,
        quoteNumber,
        dealTitle: cleanDealTitle,
        normalizedItems,
        collectImmediatePayment: Boolean(input.collectImmediatePayment),
        paymentMethod: input.paymentMethod || 'upi',
      },
      hops,
      startedAt,
    });

    logSagaAudit(
      tenantId,
      'saga.lead_to_cash.approval_hold',
      actorUid,
      sagaId,
      {
        quoteNumber,
        discountPct,
        autoCap,
      },
      'pending_approval'
    );

    const responseBody = { saga: heldSaga, artifacts: { customer: customerRecord, quote } };
    if (idemKey) {
      persistence.saveIdempotency(tenantId, 'saga_lead_to_cash', idemKey, 200, responseBody);
    }
    return { ok: true, httpStatus: 200, ...responseBody };
  }

  const orderNumber = `SO-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const salesOrder = persistence.upsertInTenant('salesOrders', {
    id: makeId('so'),
    tenantId,
    orderNumber,
    quoteId,
    quoteNumber,
    customerId,
    clientName: cleanName,
    clientEmail: cleanEmail,
    items: normalizedItems,
    totalINR: estimatedTotal,
    status: 'invoiced',
    correlationId,
    createdBy: actorUid,
  });

  hops.push({
    hopIndex: 2,
    moduleId: 'sales',
    action: 'sales.quote_to_order.converted',
    status: 'completed',
    entityType: 'sales_order',
    entityId: String(salesOrder.id),
    documentNumber: `${quoteNumber} -> ${orderNumber}`,
    summary: `Issued Quote ${quoteNumber} and converted to Sales Order ${orderNumber} (₹${estimatedTotal.toLocaleString('en-IN')}).`,
    latencyMs: Math.max(1, Date.now() - hop2Start),
    completedAt: nowIso(),
  });

  // Hop 3: Billing & Accounting AR GL Posting (+ optional immediate payment settlement)
  const hop3Start = Date.now();
  const issued = issuePersistentInvoice({
    tenantId,
    actorUid,
    clientName: cleanName,
    clientEmail: cleanEmail,
    notes: `Auto-generated via Lead-to-Cash Saga (${correlationId}) from ${orderNumber}`,
    items: normalizedItems.map((it) => ({
      description: it.title,
      quantity: it.quantity,
      unitPriceINR: it.unitPriceINR,
      taxRatePercent: it.gstRatePercent,
    })),
  });

  const postedVoucherIds: string[] = [String(issued.journalEntry.id)];
  const postedVoucherNumbers: string[] = [String(issued.journalEntry.entryNumber)];
  let paymentResult: ReturnType<typeof allocateInvoicePayment> | null = null;

  if (input.collectImmediatePayment) {
    paymentResult = allocateInvoicePayment({
      tenantId,
      invoiceId: String(issued.invoice.id),
      amountINR: Number(issued.invoice.totalINR || estimatedTotal),
      method: input.paymentMethod || 'upi',
      referenceNumber: `L2C-${Date.now().toString(36).toUpperCase()}`,
      actorUid,
    });
    if (paymentResult.journalEntry?.id) {
      postedVoucherIds.push(String(paymentResult.journalEntry.id));
      postedVoucherNumbers.push(String(paymentResult.journalEntry.entryNumber));
    }
  }

  hops.push({
    hopIndex: 3,
    moduleId: 'accounting',
    action: paymentResult ? 'accounting.invoice_and_payment.posted' : 'accounting.ar_invoice.posted',
    status: 'completed',
    entityType: 'invoice',
    entityId: String(issued.invoice.id),
    documentNumber: String(issued.invoice.invoiceNumber),
    voucherId: String(issued.journalEntry.id),
    voucherNumber: String(issued.journalEntry.entryNumber),
    summary: paymentResult
      ? `Issued GST Invoice ${issued.invoice.invoiceNumber}, posted AR voucher ${issued.journalEntry.entryNumber} & settled via ${input.paymentMethod || 'upi'} (${paymentResult.journalEntry.entryNumber}).`
      : `Issued GST Invoice ${issued.invoice.invoiceNumber} and posted balanced AR double-entry voucher ${issued.journalEntry.entryNumber}.`,
    latencyMs: Math.max(1, Date.now() - hop3Start),
    completedAt: nowIso(),
  });

  // Hop 4: CRM LTV Feedback & Omnichannel Receipt Dispatch
  const hop4Start = Date.now();
  const updatedLtv = Number((priorLtv + Number(issued.invoice.totalINR || estimatedTotal)).toFixed(2));
  const updatedCustomer = persistence.upsertInTenant('customers', {
    ...customerRecord,
    id: customerId,
    tenantId,
    stage: 'won',
    lifetimeValue: updatedLtv,
    outstandingArINR: paymentResult ? 0 : Number(issued.invoice.balanceDueINR || estimatedTotal),
    lastInvoiceNumber: String(issued.invoice.invoiceNumber),
    lastContact: nowIso(),
  });
  crmProfileIndex.invalidateTenant(tenantId);

  const timelineEvt = persistence.upsertInTenant('timeline', {
    id: makeId('tl'),
    tenantId,
    customerId,
    customerEmail: cleanEmail,
    type: 'invoice',
    title: `Lead-to-Cash Settled · ${issued.invoice.invoiceNumber}`,
    detail: `${orderNumber} invoiced for ₹${Number(issued.invoice.totalINR).toLocaleString('en-IN')} (GL ${postedVoucherNumbers.join(', ')}). Updated LTV: ₹${updatedLtv.toLocaleString('en-IN')}.`,
    actor: actorUid,
    correlationId,
  });

  const commsMsg = persistence.upsertInTenant('communicationHubData', {
    id: makeId('msg'),
    tenantId,
    customerId,
    customerEmail: cleanEmail,
    customerName: cleanName,
    channel: 'email',
    direction: 'outbound',
    subject: `Invoice ${issued.invoice.invoiceNumber} — ${cleanDealTitle}`,
    body: paymentResult
      ? `Thank you ${cleanName}. Payment of ₹${Number(issued.invoice.totalINR).toLocaleString('en-IN')} for ${issued.invoice.invoiceNumber} has been confirmed.`
      : `Invoice ${issued.invoice.invoiceNumber} for ₹${Number(issued.invoice.totalINR).toLocaleString('en-IN')} has been issued and linked to your portal account.`,
    status: 'dispatched',
    correlationId,
  });

  hops.push({
    hopIndex: 4,
    moduleId: 'communication-hub',
    action: 'omnichannel.crm_ltv_and_receipt.synced',
    status: 'completed',
    entityType: 'message',
    entityId: String(commsMsg.id),
    documentNumber: String(issued.invoice.invoiceNumber),
    summary: `Updated CRM 360 LTV to ₹${updatedLtv.toLocaleString('en-IN')} and dispatched Omnichannel invoice confirmation.`,
    latencyMs: Math.max(1, Date.now() - hop4Start),
    completedAt: nowIso(),
  });

  const completedSaga = persistSaga({
    id: sagaId,
    tenantId,
    chainId: 'lead_to_cash',
    flowName: `Lead-to-Cash · ${cleanDealTitle}`,
    correlationId,
    idempotencyKey: idemKey || undefined,
    status: 'completed',
    actorUid,
    triggerEntity: {
      moduleId: 'crm',
      entityType: 'deal',
      entityId: customerId,
      label: `${cleanName} — ${cleanDealTitle}`,
    },
    monetaryAmountINR: Number(issued.invoice.totalINR || estimatedTotal),
    postedVoucherIds,
    postedVoucherNumbers,
    hops,
    startedAt,
    completedAt: nowIso(),
  });

  await emitBestEffortBusEvent({
    tenantId,
    sourceModule: 'sales',
    targetModule: 'accounting',
    eventType: 'sales.order.invoiced',
    correlationId,
    actorUid,
    entityType: 'invoice',
    entityId: String(issued.invoice.id),
    payload: {
      sagaId,
      invoiceNumber: issued.invoice.invoiceNumber,
      voucherNumbers: postedVoucherNumbers,
      totalINR: issued.invoice.totalINR,
    },
  });

  logSagaAudit(tenantId, 'saga.lead_to_cash.completed', actorUid, sagaId, {
    quoteNumber,
    orderNumber,
    invoiceNumber: issued.invoice.invoiceNumber,
    voucherNumbers: postedVoucherNumbers,
    totalINR: issued.invoice.totalINR,
  });

  const responseBody = {
    saga: completedSaga,
    artifacts: {
      customer: updatedCustomer,
      quote,
      salesOrder,
      invoice: issued.invoice,
      journalEntry: issued.journalEntry,
      payment: paymentResult?.payment || null,
      timelineEvent: timelineEvt,
      omnichannelMessage: commsMsg,
    },
  };

  if (idemKey) {
    persistence.saveIdempotency(tenantId, 'saga_lead_to_cash', idemKey, 200, responseBody);
  }
  return { ok: true, httpStatus: 200, ...responseBody };
}

export async function runArDunningSweep(params: {
  tenantId: string;
  actorUid: string;
  asOfDateIso?: string;
  includeUnpaidDemoFallback?: boolean;
}): Promise<{
  ok: boolean;
  httpStatus: number;
  error?: string;
  scannedInvoices: number;
  dunningRecords: ArDunningRecord[];
}> {
  const tenantId = sanitizeTrimmedString(params.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(params.actorUid, 120, 'operator');
  const ent = assertModulesEntitled(tenantId, ['accounting', 'crm']);
  if (!ent.ok) {
    return { ok: false, httpStatus: 403, error: ent.reason, scannedInvoices: 0, dunningRecords: [] };
  }

  const refDateMs = params.asOfDateIso ? new Date(params.asOfDateIso).getTime() : Date.now();
  const invoices = persistence.listByTenant('invoices', tenantId);
  const createdRecords: ArDunningRecord[] = [];

  for (const inv of invoices) {
    const balance = Number(inv.balanceDueINR ?? inv.totalINR ?? 0);
    const status = String(inv.status || 'issued');
    if (balance <= 0 || status === 'paid' || status === 'void' || status === 'credited') continue;

    const dueMs = inv.dueDate ? new Date(String(inv.dueDate)).getTime() : refDateMs - 5 * 86_400_000;
    const rawDays = Math.floor((refDateMs - dueMs) / 86_400_000);
    const daysOverdue = rawDays >= 3 ? rawDays : params.includeUnpaidDemoFallback ? 4 : 0;
    if (daysOverdue < 3) continue;

    const stage: ArDunningRecord['stage'] =
      daysOverdue >= 30 ? 'T+30' : daysOverdue >= 15 ? 'T+15' : 'T+3';

    const existing = persistence
      .listByTenant('arDunningRecords', tenantId)
      .find((d) => String(d.invoiceId) === String(inv.id) && String(d.stage) === stage);
    if (existing) {
      createdRecords.push(existing as unknown as ArDunningRecord);
      continue;
    }

    const crmTask = persistence.upsertInTenant('tasks', {
      id: makeId('task-dun'),
      tenantId,
      title: `[AR Dunning ${stage}] Follow up ${String(inv.invoiceNumber)} — ${String(inv.clientName)}`,
      description: `Invoice ${String(inv.invoiceNumber)} has ₹${balance.toLocaleString('en-IN')} overdue (${daysOverdue} days).`,
      status: 'open',
      priority: stage === 'T+30' ? 'High' : 'Medium',
      sourceModule: 'accounting',
      linkedInvoiceId: String(inv.id),
    });

    persistence.upsertInTenant('communicationHubData', {
      id: makeId('msg-dun'),
      tenantId,
      customerEmail: String(inv.clientEmail || ''),
      customerName: String(inv.clientName || 'Customer'),
      channel: stage === 'T+30' ? 'whatsapp' : 'email',
      direction: 'outbound',
      subject: `Payment Reminder (${stage}) — Invoice ${String(inv.invoiceNumber)}`,
      body: `Friendly reminder: Invoice ${String(inv.invoiceNumber)} balance ₹${balance.toLocaleString('en-IN')} is ${daysOverdue} days past due.`,
      status: 'dispatched',
    });

    const record = persistence.upsertInTenant('arDunningRecords', {
      id: makeId('dun'),
      tenantId,
      invoiceId: String(inv.id),
      invoiceNumber: String(inv.invoiceNumber || inv.id),
      clientName: String(inv.clientName || 'Client'),
      clientEmail: inv.clientEmail ? String(inv.clientEmail) : undefined,
      daysOverdue,
      stage,
      balanceDueINR: balance,
      channelDispatched: stage === 'T+30' ? 'omnichannel' : 'email',
      crmTaskId: String(crmTask.id),
      status: stage === 'T+30' ? 'escalated' : 'sent',
      sentAt: nowIso(),
    }) as unknown as ArDunningRecord;

    createdRecords.push(record);
  }

  logSagaAudit(tenantId, 'ar.dunning.sweep', actorUid, `dunning-${Date.now()}`, {
    scannedInvoices: invoices.length,
    dispatchedCount: createdRecords.length,
  });

  return {
    ok: true,
    httpStatus: 200,
    scannedInvoices: invoices.length,
    dunningRecords: createdRecords,
  };
}

// =============================================================================
// CHAIN 2: PROCURE-TO-PAY (Inventory -> Procurement/Vendors -> Warehouse -> Finance)
// =============================================================================

export async function scanLowStockAutoReorder(params: {
  tenantId: string;
  actorUid: string;
  reorderThreshold?: number;
  targetStockLevel?: number;
  preferredVendorName?: string;
}): Promise<{
  ok: boolean;
  httpStatus: number;
  error?: string;
  lowStockCount: number;
  generatedPurchaseOrders: Array<Record<string, unknown>>;
}> {
  const tenantId = sanitizeTrimmedString(params.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(params.actorUid, 120, 'operator');
  const ent = assertModulesEntitled(tenantId, ['inventory']);
  if (!ent.ok) {
    return { ok: false, httpStatus: 403, error: ent.reason, lowStockCount: 0, generatedPurchaseOrders: [] };
  }

  const threshold = clampFiniteNumber(params.reorderThreshold ?? 12, 1, 500, 12);
  const targetStock = clampFiniteNumber(params.targetStockLevel ?? Math.max(threshold * 2, 25), 2, 2000, 25);
  const vendorName = sanitizeTrimmedString(params.preferredVendorName, 120, 'Apex Strategic Supply Partners');

  const catalog = persistence.listCatalogItems(tenantId);
  const lowItems = catalog.filter((item) => Number(item.stock) <= threshold);
  const generatedPurchaseOrders: Array<Record<string, unknown>> = [];

  if (lowItems.length > 0) {
    const poNumber = `PO-AUTO-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const poItems = lowItems.slice(0, 8).map((item) => {
      const reorderQty = Math.max(5, targetStock - Number(item.stock));
      const unitCostINR = Number((Number(item.unitPriceINR || 1000) * 0.62).toFixed(2));
      return {
        productId: item.id,
        sku: item.sku,
        title: item.title,
        quantity: reorderQty,
        receivedQty: 0,
        unitCostINR,
        lineTotalINR: Number((reorderQty * unitCostINR).toFixed(2)),
      };
    });
    const subtotalINR = Number(poItems.reduce((sum, l) => sum + l.lineTotalINR, 0).toFixed(2));
    const po = persistence.upsertInTenant('purchaseOrders', {
      id: makeId('po-auto'),
      tenantId,
      poNumber,
      vendorName,
      status: 'draft_auto_reorder',
      triggerSource: 'low_stock_threshold',
      reorderThreshold: threshold,
      items: poItems,
      subtotalINR,
      totalINR: Number((subtotalINR * 1.18).toFixed(2)),
      createdBy: actorUid,
    });
    generatedPurchaseOrders.push(po);

    logSagaAudit(tenantId, 'inventory.low_stock.auto_po', actorUid, String(po.id), {
      poNumber,
      itemCount: poItems.length,
      threshold,
    });

    crossFunctionalFlowStream.publish({
      tenantId,
      chainId: 'procure_to_pay',
      stageId: 'p2p_reorder',
      topologyNodeId: 'p2p_reorder',
      status: 'nominal',
      statusLabel: 'Auto-PO Drafted',
      entityRef: poNumber,
      summary: `Low-stock scan drafted ${poNumber} for ${poItems.length} SKU(s) below threshold ${threshold}.`,
    });
  }

  return {
    ok: true,
    httpStatus: 200,
    lowStockCount: lowItems.length,
    generatedPurchaseOrders,
  };
}

export function createStockTransferOrder(params: {
  tenantId: string;
  actorUid: string;
  sourceWarehouse: string;
  destinationWarehouse: string;
  items: Array<{ skuOrProductId: string; quantity: number }>;
  notes?: string;
}): { ok: boolean; httpStatus: number; error?: string; transfer?: StockTransferOrder } {
  const tenantId = sanitizeTrimmedString(params.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(params.actorUid, 120, 'operator');
  const src = sanitizeTrimmedString(params.sourceWarehouse, 100, 'Mumbai BKC Central Vault');
  const dst = sanitizeTrimmedString(params.destinationWarehouse, 100, 'Bengaluru Regional Hub');

  if (!src || !dst || src.toLowerCase() === dst.toLowerCase()) {
    return {
      ok: false,
      httpStatus: 400,
      error: 'Distinct sourceWarehouse and destinationWarehouse are required.',
    };
  }
  if (!Array.isArray(params.items) || params.items.length === 0) {
    return { ok: false, httpStatus: 400, error: 'At least one SKU item is required for transfer.' };
  }

  const ent = assertModulesEntitled(tenantId, ['inventory']);
  if (!ent.ok) {
    return { ok: false, httpStatus: 403, error: ent.reason };
  }

  const transferNumber = `STO-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const transferItems: StockTransferOrder['items'] = [];
  const movementIds: string[] = [];

  for (const row of params.items) {
    const qty = Math.round(Number(row.quantity) || 0);
    if (qty <= 0 || qty > 5000) {
      return { ok: false, httpStatus: 400, error: `Invalid transfer quantity for ${row.skuOrProductId}.` };
    }
    const cat = persistence.resolveCatalogItem(String(row.skuOrProductId || ''), tenantId);
    if (!cat) {
      return { ok: false, httpStatus: 404, error: `Catalog SKU '${row.skuOrProductId}' not found.` };
    }
    const deduct = persistence.adjustCatalogStock({
      tenantId,
      itemIdOrSku: cat.id,
      deltaQuantity: -qty,
      movementType: 'manual_out',
      sourceRefId: transferNumber,
      actorUid,
      notes: `Inter-warehouse dispatch ${src} -> ${dst}`,
    });
    if (!deduct.ok) {
      return { ok: false, httpStatus: 409, error: deduct.error || `Insufficient stock for ${cat.sku}.` };
    }
    if (deduct.movement?.id) movementIds.push(String(deduct.movement.id));
    transferItems.push({
      sku: cat.sku,
      productId: cat.id,
      title: cat.title,
      dispatchedQty: qty,
    });
  }

  const transfer = persistence.upsertInTenant('stockTransferOrders', {
    id: makeId('sto'),
    tenantId,
    transferNumber,
    sourceWarehouse: src,
    destinationWarehouse: dst,
    status: 'in_transit',
    items: transferItems,
    dispatchedBy: actorUid,
    dispatchedAt: nowIso(),
    movementIds,
    notes: sanitizeTrimmedString(params.notes, 240) || undefined,
  }) as unknown as StockTransferOrder;

  logSagaAudit(tenantId, 'inventory.sto.dispatched', actorUid, transfer.id, {
    transferNumber,
    sourceWarehouse: src,
    destinationWarehouse: dst,
    itemCount: transferItems.length,
  });

  crossFunctionalFlowStream.publish({
    tenantId,
    chainId: 'procure_to_pay',
    stageId: 'p2p_grn',
    topologyNodeId: 'p2p_grn',
    status: 'in_transit',
    statusLabel: 'STO In Transit',
    entityRef: transferNumber,
    summary: `Dispatched ${transferNumber} (${src} → ${dst}) with ${transferItems.length} SKU line(s).`,
  });

  return { ok: true, httpStatus: 201, transfer };
}

export function receiveStockTransferOrder(params: {
  tenantId: string;
  actorUid: string;
  transferId: string;
  receivedQuantities?: Record<string, number>;
  discrepancyReason?: string;
}): { ok: boolean; httpStatus: number; error?: string; transfer?: StockTransferOrder } {
  const tenantId = sanitizeTrimmedString(params.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(params.actorUid, 120, 'operator');
  const existing = persistence.getInTenant('stockTransferOrders', tenantId, params.transferId) as unknown as StockTransferOrder | null;
  if (!existing) {
    return { ok: false, httpStatus: 404, error: 'Stock Transfer Order not found in active tenant.' };
  }
  if (existing.status === 'received' || existing.status === 'discrepancy') {
    return { ok: false, httpStatus: 409, error: `Stock Transfer ${existing.transferNumber} already closed.` };
  }

  let hasDiscrepancy = false;
  const movementIds = [...(existing.movementIds || [])];
  const updatedItems = existing.items.map((item) => {
    const rawRec = params.receivedQuantities?.[item.sku] ?? params.receivedQuantities?.[item.productId];
    const receivedQty =
      rawRec !== undefined ? Math.max(0, Math.min(item.dispatchedQty, Math.round(Number(rawRec)))) : item.dispatchedQty;
    const discrepancyQty = item.dispatchedQty - receivedQty;
    if (discrepancyQty !== 0) hasDiscrepancy = true;

    if (receivedQty > 0) {
      const credit = persistence.adjustCatalogStock({
        tenantId,
        itemIdOrSku: item.productId,
        deltaQuantity: receivedQty,
        movementType: 'manual_in',
        sourceRefId: existing.transferNumber,
        actorUid,
        notes: `Inter-warehouse receipt at ${existing.destinationWarehouse}`,
      });
      if (credit.movement?.id) movementIds.push(String(credit.movement.id));
    }

    return {
      ...item,
      receivedQty,
      discrepancyQty,
      discrepancyReason: discrepancyQty !== 0 ? sanitizeTrimmedString(params.discrepancyReason, 160, 'In-transit shortage') : undefined,
    };
  });

  const updated = persistence.upsertInTenant('stockTransferOrders', {
    ...existing,
    id: existing.id,
    tenantId,
    status: hasDiscrepancy ? 'discrepancy' : 'received',
    items: updatedItems,
    receivedBy: actorUid,
    receivedAt: nowIso(),
    movementIds,
  }) as unknown as StockTransferOrder;

  logSagaAudit(tenantId, 'inventory.sto.received', actorUid, updated.id, {
    transferNumber: updated.transferNumber,
    status: updated.status,
  });

  crossFunctionalFlowStream.publish({
    tenantId,
    chainId: 'procure_to_pay',
    stageId: 'p2p_grn',
    topologyNodeId: 'p2p_grn',
    status: updated.status === 'discrepancy' ? 'attention' : 'completed',
    statusLabel: updated.status === 'discrepancy' ? 'Discrepancy' : 'STO Received',
    entityRef: updated.transferNumber,
    summary:
      updated.status === 'discrepancy'
        ? `Received ${updated.transferNumber} at ${updated.destinationWarehouse} with shortage discrepancy.`
        : `Confirmed full receipt of ${updated.transferNumber} at ${updated.destinationWarehouse}.`,
  });

  return { ok: true, httpStatus: 200, transfer: updated };
}

export interface ProcureToPayInput {
  tenantId: string;
  actorUid: string;
  idempotencyKey?: string;
  vendorName: string;
  skuOrProductId?: string;
  orderedQty: number;
  poUnitCostINR: number;
  grnAcceptedQty?: number;
  billedQty?: number;
  billedUnitCostINR?: number;
  tolerancePercent?: number;
  tdsSection?: 'None' | '194C (1%)' | '194C (2%)' | '194J (10%)' | '194H (5%)';
}

export async function executeProcureToPaySaga(input: ProcureToPayInput): Promise<{
  ok: boolean;
  httpStatus: number;
  duplicateReplay?: boolean;
  error?: string;
  saga?: CrossFunctionalSagaRun;
  matchAudit?: ThreeWayMatchAudit;
  artifacts?: Record<string, unknown>;
}> {
  const tenantId = sanitizeTrimmedString(input.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(input.actorUid, 120, 'operator');
  const vendorName = sanitizeTrimmedString(input.vendorName, 120, 'Bharat Precision Suppliers Pvt Ltd');

  const ent = assertModulesEntitled(tenantId, ['inventory', 'accounting']);
  if (!ent.ok) {
    return { ok: false, httpStatus: 403, error: ent.reason };
  }

  const idemKey = sanitizeTrimmedString(input.idempotencyKey, 120);
  if (idemKey) {
    const cached = persistence.checkIdempotency(tenantId, 'saga_procure_to_pay', idemKey);
    if (cached) {
      return {
        ok: true,
        httpStatus: 200,
        duplicateReplay: true,
        ...(cached.body as Record<string, unknown>),
      };
    }
  }

  const catalog = persistence.listCatalogItems(tenantId);
  const item =
    (input.skuOrProductId ? persistence.resolveCatalogItem(input.skuOrProductId, tenantId) : null) ||
    catalog[0];
  if (!item) {
    return { ok: false, httpStatus: 400, error: 'No catalog SKU available for procurement.' };
  }

  const orderedQty = Math.max(1, Math.min(5000, Math.round(Number(input.orderedQty) || 10)));
  const poUnitCostINR = Math.max(1, Number(input.poUnitCostINR) || Number((item.unitPriceINR * 0.6).toFixed(2)));
  const grnAcceptedQty = Math.max(
    1,
    Math.min(orderedQty, Math.round(Number(input.grnAcceptedQty ?? orderedQty)))
  );
  const billedQty = Math.max(1, Math.round(Number(input.billedQty ?? grnAcceptedQty)));
  const billedUnitCostINR = Math.max(1, Number(input.billedUnitCostINR ?? poUnitCostINR));
  const tolerancePercent = clampFiniteNumber(input.tolerancePercent ?? 2, 0, 20, 2);

  const startedAt = nowIso();
  const sagaId = makeId('saga-p2p');
  const correlationId = makeId('corr-p2p');
  const hops: SagaHopTrace[] = [];

  // Hop 1: Purchase Order issuance
  const hop1Start = Date.now();
  const poNumber = `PO-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const poTotalINR = Number((orderedQty * poUnitCostINR).toFixed(2));
  const po = persistence.upsertInTenant('purchaseOrders', {
    id: makeId('po'),
    tenantId,
    poNumber,
    vendorName,
    status: 'ordered',
    items: [
      {
        productId: item.id,
        sku: item.sku,
        title: item.title,
        quantity: orderedQty,
        receivedQty: 0,
        unitCostINR: poUnitCostINR,
        lineTotalINR: poTotalINR,
      },
    ],
    subtotalINR: poTotalINR,
    totalINR: Number((poTotalINR * 1.18).toFixed(2)),
    correlationId,
    createdBy: actorUid,
  });

  hops.push({
    hopIndex: 1,
    moduleId: 'inventory',
    action: 'procurement.po.issued',
    status: 'completed',
    entityType: 'purchase_order',
    entityId: String(po.id),
    documentNumber: poNumber,
    summary: `Issued PO ${poNumber} to ${vendorName} for ${orderedQty} × ${item.sku} @ ₹${poUnitCostINR.toLocaleString('en-IN')}.`,
    latencyMs: Math.max(1, Date.now() - hop1Start),
    completedAt: nowIso(),
  });

  // Hop 2: Warehouse GRN Receipt
  const hop2Start = Date.now();
  const grnReference = `GRN-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const grnResult = receivePurchaseOrderGoods({
    tenantId,
    poId: String(po.id),
    grnReference,
    actorUid,
    receivedQuantities: { [item.sku]: grnAcceptedQty },
  });
  const grnAcceptedTotalINR = Number((grnAcceptedQty * poUnitCostINR).toFixed(2));

  hops.push({
    hopIndex: 2,
    moduleId: 'inventory',
    action: 'warehouse.grn.received',
    status: 'completed',
    entityType: 'grn',
    entityId: grnReference,
    documentNumber: grnReference,
    summary: `Warehouse GRN ${grnReference} accepted ${grnAcceptedQty}/${orderedQty} units of ${item.sku} into stock.`,
    latencyMs: Math.max(1, Date.now() - hop2Start),
    completedAt: nowIso(),
  });

  // Hop 3: 3-Way Match Variance Engine (PO vs GRN vs Vendor Bill)
  const hop3Start = Date.now();
  const billNumber = `VB-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const billTotalINR = Number((billedQty * billedUnitCostINR).toFixed(2));
  const qtyVarianceTotal = billedQty - grnAcceptedQty;
  const priceVariancePercent = Number(
    (Math.abs(billedUnitCostINR - poUnitCostINR) / Math.max(1, poUnitCostINR) * 100).toFixed(2)
  );
  const exceedsTolerance = qtyVarianceTotal > 0 || priceVariancePercent > tolerancePercent;
  const accuracyScore = Math.max(
    0,
    Math.round(100 - priceVariancePercent * 4 - Math.abs(qtyVarianceTotal) * 10)
  );

  if (exceedsTolerance) {
    const holdReason =
      qtyVarianceTotal > 0
        ? `3-Way Match Variance Hold: Vendor billed ${billedQty} units vs GRN accepted ${grnAcceptedQty} units (+${qtyVarianceTotal} qty overrun).`
        : `3-Way Match Variance Hold: Billed unit price variance ${priceVariancePercent}% exceeds tolerance (${tolerancePercent}%).`;

    const matchAudit = persistence.upsertInTenant('threeWayMatches', {
      id: makeId('3wm'),
      tenantId,
      sagaId,
      purchaseOrderId: String(po.id),
      poNumber,
      grnReference,
      billNumber,
      vendorName,
      poTotalINR,
      grnAcceptedTotalINR,
      billTotalINR,
      qtyVarianceTotal,
      priceVariancePercent,
      tolerancePercent,
      matchDecision: 'variance_hold',
      holdReason,
      vendorScorecardImpact: {
        onTimeDelivery: grnAcceptedQty >= orderedQty,
        invoiceAccuracyScore: accuracyScore,
      },
    }) as unknown as ThreeWayMatchAudit;

    hops.push({
      hopIndex: 3,
      moduleId: 'accounting',
      action: 'finance.three_way_match.variance_hold',
      status: 'awaiting_approval',
      entityType: 'three_way_match',
      entityId: matchAudit.id,
      documentNumber: billNumber,
      summary: holdReason,
      latencyMs: Math.max(1, Date.now() - hop3Start),
      completedAt: nowIso(),
    });

    const heldSaga = persistSaga({
      id: sagaId,
      tenantId,
      chainId: 'procure_to_pay',
      flowName: `Procure-to-Pay · ${vendorName} (${poNumber})`,
      correlationId,
      idempotencyKey: idemKey || undefined,
      status: 'awaiting_approval',
      actorUid,
      triggerEntity: {
        moduleId: 'inventory',
        entityType: 'purchase_order',
        entityId: String(po.id),
        label: `${poNumber} · ${vendorName}`,
      },
      monetaryAmountINR: billTotalINR,
      postedVoucherIds: [],
      postedVoucherNumbers: [],
      approvalHoldReason: holdReason,
      pendingPayload: {
        matchAuditId: matchAudit.id,
        poId: String(po.id),
        poNumber,
        billNumber,
        vendorName,
        sku: item.sku,
        title: item.title,
        billedQty,
        billedUnitCostINR,
        tdsSection: input.tdsSection || 'None',
      },
      hops,
      startedAt,
    });

    logSagaAudit(
      tenantId,
      'saga.procure_to_pay.variance_hold',
      actorUid,
      sagaId,
      {
        poNumber,
        billNumber,
        qtyVarianceTotal,
        priceVariancePercent,
        tolerancePercent,
      },
      'pending_approval'
    );

    const responseBody = { saga: heldSaga, matchAudit, artifacts: { po, grnResult } };
    if (idemKey) {
      persistence.saveIdempotency(tenantId, 'saga_procure_to_pay', idemKey, 200, responseBody);
    }
    return { ok: true, httpStatus: 200, ...responseBody };
  }

  // Within tolerance -> auto-post Vendor Bill & Balanced AP Double-Entry GL Voucher
  const billResult = recordAndMatchVendorBill({
    tenantId,
    actorUid,
    poId: String(po.id),
    billNumber,
    tdsSection: input.tdsSection || 'None',
    approveVarianceOverride: true,
    billItems: [
      {
        sku: item.sku,
        title: item.title,
        quantity: billedQty,
        unitCostINR: billedUnitCostINR,
      },
    ],
  });

  const apJournal =
    billResult.journalEntry ||
    postBalancedApVendorBillJournal({
      tenantId,
      actorUid,
      billNumber,
      vendorName,
      subtotalINR: Number(billResult.vendorBill?.subtotalINR ?? billTotalINR),
      gstInputINR: Number(billResult.vendorBill?.gstInputINR ?? Number((billTotalINR * 0.18).toFixed(2))),
      totalBillINR: Number(billResult.vendorBill?.totalBillINR ?? Number((billTotalINR * 1.18).toFixed(2))),
    });

  const apVoucherId = String(apJournal.id);
  const apVoucherNumber = String(apJournal.entryNumber);

  const matchAudit = persistence.upsertInTenant('threeWayMatches', {
    id: makeId('3wm'),
    tenantId,
    sagaId,
    purchaseOrderId: String(po.id),
    poNumber,
    grnReference,
    vendorBillId: String(billResult.vendorBill?.id || ''),
    billNumber,
    vendorName,
    poTotalINR,
    grnAcceptedTotalINR,
    billTotalINR,
    qtyVarianceTotal,
    priceVariancePercent,
    tolerancePercent,
    matchDecision: 'matched_auto_post',
    apVoucherId: apVoucherId || undefined,
    apVoucherNumber: apVoucherNumber || undefined,
    vendorScorecardImpact: {
      onTimeDelivery: grnAcceptedQty >= orderedQty,
      invoiceAccuracyScore: accuracyScore,
    },
  }) as unknown as ThreeWayMatchAudit;

  hops.push({
    hopIndex: 3,
    moduleId: 'accounting',
    action: 'finance.three_way_match.ap_gl_posted',
    status: 'completed',
    entityType: 'vendor_bill',
    entityId: String(billResult.vendorBill?.id || matchAudit.id),
    documentNumber: billNumber,
    voucherId: apVoucherId || undefined,
    voucherNumber: apVoucherNumber || undefined,
    summary: `3-Way Match passed (price variance ${priceVariancePercent}% ≤ ${tolerancePercent}%). Posted balanced AP GL voucher ${apVoucherNumber}.`,
    latencyMs: Math.max(1, Date.now() - hop3Start),
    completedAt: nowIso(),
  });

  const completedSaga = persistSaga({
    id: sagaId,
    tenantId,
    chainId: 'procure_to_pay',
    flowName: `Procure-to-Pay · ${vendorName} (${poNumber})`,
    correlationId,
    idempotencyKey: idemKey || undefined,
    status: 'completed',
    actorUid,
    triggerEntity: {
      moduleId: 'inventory',
      entityType: 'purchase_order',
      entityId: String(po.id),
      label: `${poNumber} · ${vendorName}`,
    },
    monetaryAmountINR: Number(
      (billResult.vendorBill as Record<string, unknown> | undefined)?.billedTotalINR ?? billTotalINR
    ),
    postedVoucherIds: apVoucherId ? [apVoucherId] : [],
    postedVoucherNumbers: apVoucherNumber ? [apVoucherNumber] : [],
    hops,
    startedAt,
    completedAt: nowIso(),
  });

  await emitBestEffortBusEvent({
    tenantId,
    sourceModule: 'inventory',
    targetModule: 'accounting',
    eventType: 'procurement.three_way_match.posted',
    correlationId,
    actorUid,
    entityType: 'vendor_bill',
    entityId: String(billResult.vendorBill?.id || matchAudit.id),
    payload: { sagaId, poNumber, billNumber, apVoucherNumber },
  });

  logSagaAudit(tenantId, 'saga.procure_to_pay.completed', actorUid, sagaId, {
    poNumber,
    grnReference,
    billNumber,
    apVoucherNumber,
  });

  const responseBody = {
    saga: completedSaga,
    matchAudit,
    artifacts: { po, grnResult, vendorBill: billResult.vendorBill, journalEntry: billResult.journalEntry },
  };
  if (idemKey) {
    persistence.saveIdempotency(tenantId, 'saga_procure_to_pay', idemKey, 200, responseBody);
  }
  return { ok: true, httpStatus: 200, ...responseBody };
}

// =============================================================================
// CHAIN 3: HIRE-TO-PAY (Onboarding -> HR/HCM -> Attendance/Leave/Expense -> Payroll -> GL)
// =============================================================================

export interface HireToPayInput {
  tenantId: string;
  actorUid: string;
  idempotencyKey?: string;
  candidateName: string;
  candidateEmail: string;
  department?: string;
  designation?: string;
  monthlyBasicINR: number;
  monthlyHraINR?: number;
  monthlySpecialAllowanceINR?: number;
  payrollPeriod?: string;
  verifiedPresentDays?: number;
  approvedLeaveDays?: number;
  lossOfPayDays?: number;
  approvedExpenseReimbursementINR?: number;
  assignQrAssetTag?: boolean;
}

export async function executeHireToPaySaga(input: HireToPayInput): Promise<{
  ok: boolean;
  httpStatus: number;
  duplicateReplay?: boolean;
  error?: string;
  saga?: CrossFunctionalSagaRun;
  payrollGl?: PayrollGlPosting;
  artifacts?: Record<string, unknown>;
}> {
  const tenantId = sanitizeTrimmedString(input.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(input.actorUid, 120, 'operator');
  const cleanName = sanitizeTrimmedString(input.candidateName, 120);
  const cleanEmail = sanitizeTrimmedString(input.candidateEmail, 150).toLowerCase();

  if (!cleanName || !cleanEmail || !isValidEmail(cleanEmail)) {
    return { ok: false, httpStatus: 400, error: 'Valid candidateName and candidateEmail are required.' };
  }

  const ent = assertModulesEntitled(tenantId, ['onboarding', 'hr-hcm', 'accounting']);
  if (!ent.ok) {
    return { ok: false, httpStatus: 403, error: ent.reason };
  }

  const idemKey = sanitizeTrimmedString(input.idempotencyKey, 120);
  if (idemKey) {
    const cached = persistence.checkIdempotency(tenantId, 'saga_hire_to_pay', idemKey);
    if (cached) {
      return {
        ok: true,
        httpStatus: 200,
        duplicateReplay: true,
        ...(cached.body as Record<string, unknown>),
      };
    }
  }

  const startedAt = nowIso();
  const sagaId = makeId('saga-h2p');
  const correlationId = makeId('corr-h2p');
  const hops: SagaHopTrace[] = [];

  const department = sanitizeTrimmedString(input.department, 80, 'Engineering & Operations');
  const designation = sanitizeTrimmedString(input.designation, 80, 'Senior Specialist');
  const basic = clampFiniteNumber(input.monthlyBasicINR ?? 45000, 5000, 5_000_000, 45000);
  const hra = clampFiniteNumber(input.monthlyHraINR ?? Math.round(basic * 0.4), 0, 2_500_000, Math.round(basic * 0.4));
  const special = clampFiniteNumber(
    input.monthlySpecialAllowanceINR ?? Math.round(basic * 0.2),
    0,
    2_500_000,
    Math.round(basic * 0.2)
  );
  const payrollPeriod =
    sanitizeTrimmedString(input.payrollPeriod, 20) ||
    `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

  // Hop 1: Complete Onboarding & Auto-Provision Active HR/HCM Employee + Asset Custody
  const hop1Start = Date.now();
  const employeeCode = `EMP-${Date.now().toString(36).toUpperCase().slice(-5)}`;
  const existingEmp = persistence
    .listByTenant('employees', tenantId)
    .find((e) => String(e.email || '').toLowerCase() === cleanEmail);
  const employeeId = existingEmp ? String(existingEmp.id) : makeId('emp');

  const employee = persistence.upsertInTenant('employees', {
    ...(existingEmp || {}),
    id: employeeId,
    tenantId,
    employeeCode: String(existingEmp?.employeeCode || employeeCode),
    name: cleanName,
    email: cleanEmail,
    department,
    designation,
    status: 'active',
    onboardingStatus: 'completed',
    basicPayINR: basic,
    hraINR: hra,
    specialAllowanceINR: special,
    leaveBalanceDays: { casual: 12, sick: 10, earned: 15 },
    joinedAt: String(existingEmp?.joinedAt || nowIso().slice(0, 10)),
  });

  let qrAssetTag: Record<string, unknown> | null = null;
  if (input.assignQrAssetTag !== false) {
    qrAssetTag = persistence.upsertInTenant('assetQrTags', {
      id: makeId('qr-emp'),
      tenantId,
      tagCode: `IT-${employeeCode}`,
      assetName: `Workstation Kit — ${cleanName}`,
      category: 'it_hardware',
      custodianEmployeeId: employeeId,
      custodianName: cleanName,
      status: 'issued',
    });
  }

  hops.push({
    hopIndex: 1,
    moduleId: 'onboarding',
    action: 'onboarding.completed_hr_provisioned',
    status: 'completed',
    entityType: 'employee',
    entityId: employeeId,
    documentNumber: String(employee.employeeCode),
    summary: `Completed onboarding for ${cleanName} (${employee.employeeCode}), provisioned HR salary structure & ${qrAssetTag ? `issued IT asset ${qrAssetTag.tagCode}` : 'leave balances'}.`,
    latencyMs: Math.max(1, Date.now() - hop1Start),
    completedAt: nowIso(),
  });

  // Hop 2: Attendance, Leave & Field Expense Pre-Payroll Sync
  const hop2Start = Date.now();
  const workingDaysInMonth = 26;
  const lopDays = clampFiniteNumber(input.lossOfPayDays ?? 0, 0, 26, 0);
  const approvedLeaves = clampFiniteNumber(input.approvedLeaveDays ?? 1, 0, 15, 1);
  const verifiedPunches = clampFiniteNumber(
    input.verifiedPresentDays ?? Math.max(1, workingDaysInMonth - lopDays - approvedLeaves),
    1,
    31,
    Math.max(1, workingDaysInMonth - lopDays - approvedLeaves)
  );

  // Also include any real tenant approved field expenses if not explicitly passed
  const approvedClaims = persistence
    .listByTenant('fieldExpenseClaims', tenantId)
    .filter((c) => String(c.status) === 'approved' && String(c.employeeId || '') === employeeId);
  const persistedExpenseINR = approvedClaims.reduce((s, c) => s + Number(c.amountINR || 0), 0);
  const expenseReimbursementINR = Number(
    (input.approvedExpenseReimbursementINR ?? persistedExpenseINR ?? 0).toFixed(2)
  );

  const payableRatio = Math.max(0, (workingDaysInMonth - lopDays) / workingDaysInMonth);
  const grossEarningsINR = Number(((basic + hra + special) * payableRatio).toFixed(2));
  const employeeEpfINR = Number((Math.min(basic * payableRatio, 15000) * 0.12).toFixed(2));
  const employerEpfINR = employeeEpfINR;
  const employeeEsiINR = grossEarningsINR <= 21000 ? Number((grossEarningsINR * 0.0075).toFixed(2)) : 0;
  const annualProjected = grossEarningsINR * 12;
  const tdsWithheldINR =
    annualProjected > 700_000 ? Number((((annualProjected - 700_000) * 0.1) / 12).toFixed(2)) : 0;
  const netPayableINR = Number(
    (grossEarningsINR + expenseReimbursementINR - employeeEpfINR - employeeEsiINR - tdsWithheldINR).toFixed(2)
  );

  const payrun = persistence.upsertInTenant('payruns', {
    id: makeId('payrun'),
    tenantId,
    payrollPeriod,
    employeeId,
    employeeCode: employee.employeeCode,
    employeeName: cleanName,
    verifiedPresentDays: verifiedPunches,
    approvedLeaveDays: approvedLeaves,
    lossOfPayDays: lopDays,
    grossEarningsINR,
    expenseReimbursementINR,
    employeeEpfINR,
    employerEpfINR,
    employeeEsiINR,
    tdsWithheldINR,
    netPayableINR,
    status: 'finalized',
    correlationId,
  });

  hops.push({
    hopIndex: 2,
    moduleId: 'hr-hcm',
    action: 'payroll.attendance_leave_expense.synced',
    status: 'completed',
    entityType: 'payrun',
    entityId: String(payrun.id),
    documentNumber: `${payrollPeriod}/${employee.employeeCode}`,
    summary: `Synced ${verifiedPunches} present days, ${approvedLeaves} leave(s), ${lopDays} LOP & ₹${expenseReimbursementINR.toLocaleString('en-IN')} expenses → Net Pay ₹${netPayableINR.toLocaleString('en-IN')}.`,
    latencyMs: Math.max(1, Date.now() - hop2Start),
    completedAt: nowIso(),
  });

  // Hop 3: Balanced Payroll -> Accounting General Ledger Double-Entry Posting
  const hop3Start = Date.now();
  const voucherNumber = `JE-PAY-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const journalLines: JournalLine[] = [
    {
      id: makeId('jl-sal'),
      accountId: 'acc-5100',
      accountCode: '5100',
      accountName: 'Salaries & Wages Expense',
      accountType: 'expense',
      debit: grossEarningsINR,
      credit: 0,
      memo: `Payroll gross salary ${payrollPeriod} — ${cleanName}`,
    },
    {
      id: makeId('jl-epf-er'),
      accountId: 'acc-5110',
      accountCode: '5110',
      accountName: 'Employer Statutory Contributions (EPF)',
      accountType: 'expense',
      debit: employerEpfINR,
      credit: 0,
      memo: `Employer EPF match ${payrollPeriod}`,
    },
  ];

  if (expenseReimbursementINR > 0) {
    journalLines.push({
      id: makeId('jl-exp-reimb'),
      accountId: 'acc-5200',
      accountCode: '5200',
      accountName: 'Employee Field Expense Reimbursements',
      accountType: 'expense',
      debit: expenseReimbursementINR,
      credit: 0,
      memo: `Approved field expenses settled in ${payrollPeriod}`,
    });
  }

  journalLines.push({
    id: makeId('jl-net-pay'),
    accountId: 'acc-2150',
    accountCode: '2150',
    accountName: 'Net Salary Payable / Bank Clearing',
    accountType: 'liability',
    debit: 0,
    credit: netPayableINR,
    memo: `Net take-home disbursement ${payrollPeriod}`,
  });

  const totalEpfPayable = Number((employeeEpfINR + employerEpfINR).toFixed(2));
  if (totalEpfPayable > 0) {
    journalLines.push({
      id: makeId('jl-epf-pay'),
      accountId: 'acc-2210',
      accountCode: '2210',
      accountName: 'EPF Statutory Payable',
      accountType: 'liability',
      debit: 0,
      credit: totalEpfPayable,
      memo: `Employee + Employer EPF payable ${payrollPeriod}`,
    });
  }
  if (employeeEsiINR > 0) {
    journalLines.push({
      id: makeId('jl-esi-pay'),
      accountId: 'acc-2215',
      accountCode: '2215',
      accountName: 'ESI Statutory Payable',
      accountType: 'liability',
      debit: 0,
      credit: employeeEsiINR,
      memo: `ESI payable ${payrollPeriod}`,
    });
  }
  if (tdsWithheldINR > 0) {
    journalLines.push({
      id: makeId('jl-tds-pay'),
      accountId: 'acc-2220',
      accountCode: '2220',
      accountName: 'TDS Salary Tax Payable (Sec 192)',
      accountType: 'liability',
      debit: 0,
      credit: tdsWithheldINR,
      memo: `TDS deducted at source ${payrollPeriod}`,
    });
  }

  const check = validateDoubleEntryLines(journalLines);
  if (!check.valid) {
    return {
      ok: false,
      httpStatus: 422,
      error: check.error || 'Payroll GL journal entry failed double-entry balance validation.',
    };
  }

  const journalEntry = persistence.upsertInTenant('journals', {
    id: makeId('je-pay'),
    tenantId,
    entryNumber: voucherNumber,
    entryDate: nowIso().slice(0, 10),
    description: `Payroll GL Posting (${payrollPeriod}) — ${cleanName} (${employee.employeeCode})`,
    referenceType: 'payroll',
    referenceId: String(payrun.id),
    referenceNumber: `${payrollPeriod}/${employee.employeeCode}`,
    status: 'posted',
    lines: journalLines,
    totalDebit: check.totalDebit,
    totalCredit: check.totalCredit,
    createdBy: actorUid,
  });

  const payrollGl = persistence.upsertInTenant('payrollGlPostings', {
    id: makeId('pgl'),
    tenantId,
    sagaId,
    payrollPeriod,
    employeeCount: 1,
    syncedAttendancePunches: verifiedPunches,
    syncedApprovedLeaves: approvedLeaves,
    syncedExpenseClaimsINR: expenseReimbursementINR,
    grossEarningsINR,
    employerEpfINR,
    employeeEpfINR,
    employeeEsiINR,
    tdsWithheldINR,
    netPayableINR,
    journalId: String(journalEntry.id),
    voucherNumber,
    status: 'posted',
    lines: journalLines,
    postedBy: actorUid,
    postedAt: nowIso(),
  }) as unknown as PayrollGlPosting;

  hops.push({
    hopIndex: 3,
    moduleId: 'accounting',
    action: 'accounting.payroll_gl.posted',
    status: 'completed',
    entityType: 'journal',
    entityId: String(journalEntry.id),
    documentNumber: voucherNumber,
    voucherId: String(journalEntry.id),
    voucherNumber,
    summary: `Posted balanced Payroll GL voucher ${voucherNumber} (Dr/Cr ₹${check.totalDebit.toLocaleString('en-IN')}; Net Payable ₹${netPayableINR.toLocaleString('en-IN')}).`,
    latencyMs: Math.max(1, Date.now() - hop3Start),
    completedAt: nowIso(),
  });

  const completedSaga = persistSaga({
    id: sagaId,
    tenantId,
    chainId: 'hire_to_pay',
    flowName: `Hire-to-Pay · ${cleanName} (${payrollPeriod})`,
    correlationId,
    idempotencyKey: idemKey || undefined,
    status: 'completed',
    actorUid,
    triggerEntity: {
      moduleId: 'onboarding',
      entityType: 'employee',
      entityId: employeeId,
      label: `${cleanName} (${employee.employeeCode})`,
    },
    monetaryAmountINR: check.totalDebit,
    postedVoucherIds: [String(journalEntry.id)],
    postedVoucherNumbers: [voucherNumber],
    hops,
    startedAt,
    completedAt: nowIso(),
  });

  await emitBestEffortBusEvent({
    tenantId,
    sourceModule: 'hr-hcm',
    targetModule: 'accounting',
    eventType: 'payroll.gl.posted',
    correlationId,
    actorUid,
    entityType: 'journal',
    entityId: String(journalEntry.id),
    payload: { sagaId, payrollPeriod, voucherNumber, totalDebit: check.totalDebit, netPayableINR },
  });

  logSagaAudit(tenantId, 'saga.hire_to_pay.completed', actorUid, sagaId, {
    employeeId,
    payrollPeriod,
    voucherNumber,
    totalDebit: check.totalDebit,
  });

  const responseBody = {
    saga: completedSaga,
    payrollGl,
    artifacts: { employee, qrAssetTag, payrun, journalEntry },
  };
  if (idemKey) {
    persistence.saveIdempotency(tenantId, 'saga_hire_to_pay', idemKey, 200, responseBody);
  }
  return { ok: true, httpStatus: 200, ...responseBody };
}

export function executeOffboardingClearance(params: {
  tenantId: string;
  actorUid: string;
  employeeId: string;
  unusedLeaveEncashmentDays?: number;
  exitReason?: string;
}): {
  ok: boolean;
  httpStatus: number;
  error?: string;
  employee?: Record<string, unknown>;
  reclaimedAssets?: Array<Record<string, unknown>>;
  finalSettlementINR?: number;
} {
  const tenantId = sanitizeTrimmedString(params.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(params.actorUid, 120, 'operator');
  const employee = persistence.getInTenant('employees', tenantId, params.employeeId);
  if (!employee) {
    return { ok: false, httpStatus: 404, error: 'Employee not found in active tenant.' };
  }

  const assets = persistence
    .listByTenant('assetQrTags', tenantId)
    .filter((a) => String(a.custodianEmployeeId || '') === params.employeeId && String(a.status) !== 'returned_warehouse');

  const reclaimedAssets = assets.map((asset) =>
    persistence.upsertInTenant('assetQrTags', {
      ...asset,
      id: String(asset.id),
      tenantId,
      status: 'returned_warehouse',
      custodianEmployeeId: null,
      returnedAt: nowIso(),
      returnedBy: actorUid,
    })
  );

  const basic = Number(employee.basicPayINR || 35000);
  const encashDays = clampFiniteNumber(params.unusedLeaveEncashmentDays ?? 5, 0, 60, 5);
  const finalSettlementINR = Number(((basic / 26) * encashDays).toFixed(2));

  const updatedEmployee = persistence.upsertInTenant('employees', {
    ...employee,
    id: String(employee.id),
    tenantId,
    status: 'offboarded',
    offboardedAt: nowIso(),
    exitReason: sanitizeTrimmedString(params.exitReason, 200, 'Standard separation'),
    finalSettlementINR,
    assetsCleared: true,
  });

  logSagaAudit(tenantId, 'hr.offboarding.cleared', actorUid, String(employee.id), {
    reclaimedAssetCount: reclaimedAssets.length,
    finalSettlementINR,
  });

  crossFunctionalFlowStream.publish({
    tenantId,
    chainId: 'hire_to_pay',
    stageId: 'h2p_hr',
    topologyNodeId: 'h2p_hr',
    status: 'nominal',
    statusLabel: 'Offboarding Cleared',
    entityRef: String(employee.employeeCode || employee.id),
    summary: `Cleared offboarding for ${String(employee.name || employee.id)}: reclaimed ${reclaimedAssets.length} QR asset(s), settlement ₹${finalSettlementINR.toLocaleString('en-IN')}.`,
  });

  return {
    ok: true,
    httpStatus: 200,
    employee: updatedEmployee,
    reclaimedAssets,
    finalSettlementINR,
  };
}

// =============================================================================
// CHAIN 4: COMMERCE, BOOKING, SUPPORT & OMNICHANNEL + UNIFIED CUSTOMER 360
// =============================================================================

export interface CommerceOmnichannelExceptionInput {
  tenantId: string;
  actorUid: string;
  idempotencyKey?: string;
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
}

export async function executeCommerceOmnichannelSaga(input: CommerceOmnichannelExceptionInput): Promise<{
  ok: boolean;
  httpStatus: number;
  duplicateReplay?: boolean;
  error?: string;
  saga?: CrossFunctionalSagaRun;
  artifacts?: Record<string, unknown>;
}> {
  const tenantId = sanitizeTrimmedString(input.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(input.actorUid, 120, 'operator');
  const cleanName = sanitizeTrimmedString(input.customerName, 120);
  const cleanEmail = sanitizeTrimmedString(input.customerEmail, 150).toLowerCase();
  const cleanReason = sanitizeTrimmedString(input.reason, 240, 'Customer requested return & refund');

  if (!cleanName || !cleanEmail || !isValidEmail(cleanEmail)) {
    return { ok: false, httpStatus: 400, error: 'Valid customerName and customerEmail are required.' };
  }

  const ent = assertModulesEntitled(tenantId, ['commerce', 'accounting']);
  if (!ent.ok) {
    return { ok: false, httpStatus: 403, error: ent.reason };
  }

  const idemKey = sanitizeTrimmedString(input.idempotencyKey, 120);
  if (idemKey) {
    const cached = persistence.checkIdempotency(tenantId, 'saga_commerce_omnichannel', idemKey);
    if (cached) {
      return {
        ok: true,
        httpStatus: 200,
        duplicateReplay: true,
        ...(cached.body as Record<string, unknown>),
      };
    }
  }

  const startedAt = nowIso();
  const sagaId = makeId('saga-omni');
  const correlationId = makeId('corr-omni');
  const hops: SagaHopTrace[] = [];

  const refundAmountINR = clampFiniteNumber(input.refundAmountINR ?? 4500, 1, 10_000_000, 4500);
  const refNumber =
    sanitizeTrimmedString(input.referenceNumber, 60) ||
    (input.sourceType === 'booking_appointment'
      ? `BK-${Date.now().toString(36).toUpperCase().slice(-6)}`
      : `ORD-${Date.now().toString(36).toUpperCase().slice(-6)}`);

  // Hop 1: Source Commerce Order or Booking Exception record
  const hop1Start = Date.now();
  let sourceEntityId = '';
  if (input.sourceType === 'booking_appointment') {
    const booking = persistence.upsertInTenant('appointments', {
      id: makeId('apt'),
      tenantId,
      title: `Cancelled Booking ${refNumber}`,
      clientName: cleanName,
      clientEmail: cleanEmail,
      date: nowIso().slice(0, 10),
      feeINR: refundAmountINR,
      status: 'cancelled_refund_initiated',
      cancellationReason: cleanReason,
      correlationId,
    });
    sourceEntityId = String(booking.id);
  } else {
    const order = persistence.upsertInTenant('orders', {
      id: makeId('ord'),
      tenantId,
      orderNumber: refNumber,
      clientName: cleanName,
      clientEmail: cleanEmail,
      recomputedTotal: refundAmountINR,
      currency: 'INR',
      status: 'return_initiated',
      returnReason: cleanReason,
      correlationId,
    });
    sourceEntityId = String(order.id);
  }

  hops.push({
    hopIndex: 1,
    moduleId: input.sourceType === 'booking_appointment' ? 'booking' : 'commerce',
    action:
      input.sourceType === 'booking_appointment'
        ? 'booking.cancellation.triggered'
        : 'commerce.return_rma.triggered',
    status: 'completed',
    entityType: input.sourceType,
    entityId: sourceEntityId,
    documentNumber: refNumber,
    summary: `Flagged ${input.sourceType === 'booking_appointment' ? 'Booking' : 'Order'} ${refNumber} for ₹${refundAmountINR.toLocaleString('en-IN')} exception: ${cleanReason}.`,
    latencyMs: Math.max(1, Date.now() - hop1Start),
    completedAt: nowIso(),
  });

  // Hop 2: SLA-Governed Support Case creation
  const hop2Start = Date.now();
  const ticketNumber = `TKT-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const slaDeadline = new Date(Date.now() + 4 * 3600_000).toISOString();
  const ticket = persistence.upsertInTenant('tickets', {
    id: makeId('tkt'),
    tenantId,
    ticketNumber,
    customerName: cleanName,
    customerEmail: cleanEmail,
    subject: `[Auto-Case] ${refNumber} — ${cleanReason.slice(0, 80)}`,
    topic: input.sourceType === 'booking_appointment' ? 'Booking & Cancellation' : 'Orders & Returns',
    priority: refundAmountINR >= 10000 ? 'High' : 'Medium',
    status: 'resolved',
    slaDeadline,
    linkedReference: refNumber,
    correlationId,
    messages: [
      {
        sender: 'system',
        text: `Automated cross-functional support case opened from ${refNumber} and resolved with credit note & customer notification.`,
        timestamp: nowIso(),
      },
    ],
  });

  hops.push({
    hopIndex: 2,
    moduleId: 'support',
    action: 'support.sla_case.opened_and_resolved',
    status: 'completed',
    entityType: 'ticket',
    entityId: String(ticket.id),
    documentNumber: ticketNumber,
    summary: `Opened SLA-tracked Support Case ${ticketNumber} (4h SLA) linked to ${refNumber}.`,
    latencyMs: Math.max(1, Date.now() - hop2Start),
    completedAt: nowIso(),
  });

  // Hop 3: Inventory Restock (when resellable commerce return)
  const hop3Start = Date.now();
  let restockMovement: Record<string, unknown> | null = null;
  if (input.sourceType === 'commerce_order' && input.resellableRestock !== false) {
    const catalogItem =
      (input.skuOrProductId ? persistence.resolveCatalogItem(input.skuOrProductId, tenantId) : null) ||
      persistence.listCatalogItems(tenantId)[0];
    const qty = Math.max(1, Math.min(500, Math.round(Number(input.quantity) || 1)));
    if (catalogItem) {
      const stockRes = persistence.adjustCatalogStock({
        tenantId,
        itemIdOrSku: catalogItem.id,
        deltaQuantity: qty,
        movementType: 'credit_return',
        sourceRefId: refNumber,
        actorUid,
        notes: `Resellable RMA restock from ${refNumber} (${ticketNumber})`,
      });
      restockMovement = (stockRes.movement as Record<string, unknown>) || null;
      hops.push({
        hopIndex: 3,
        moduleId: 'inventory',
        action: 'inventory.rma.restocked',
        status: 'completed',
        entityType: 'stock_movement',
        entityId: String(restockMovement?.id || catalogItem.id),
        documentNumber: catalogItem.sku,
        summary: `Restocked +${qty} resellable unit(s) of ${catalogItem.sku} back into central warehouse inventory.`,
        latencyMs: Math.max(1, Date.now() - hop3Start),
        completedAt: nowIso(),
      });
    }
  } else {
    hops.push({
      hopIndex: 3,
      moduleId: 'inventory',
      action: 'inventory.restock.skipped',
      status: 'skipped',
      summary: 'Non-physical booking or non-resellable item — stock ledger unchanged.',
      latencyMs: 1,
      completedAt: nowIso(),
    });
  }

  // Hop 4: Accounting Balanced Credit Note / Refund GL Reversal
  const hop4Start = Date.now();
  const creditNoteNumber = `CN-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const netReturnINR = Number((refundAmountINR / 1.18).toFixed(2));
  const gstReversalINR = Number((refundAmountINR - netReturnINR).toFixed(2));

  const cnLines: JournalLine[] = [
    {
      id: makeId('jl-cn-ret'),
      accountId: 'acc-4050',
      accountCode: '4050',
      accountName: 'Sales Returns & Allowances',
      accountType: 'income',
      debit: netReturnINR,
      credit: 0,
      memo: `Credit Note ${creditNoteNumber} for ${refNumber}`,
    },
    {
      id: makeId('jl-cn-gst'),
      accountId: 'acc-2200',
      accountCode: '2200',
      accountName: 'GST Output Tax Payable',
      accountType: 'liability',
      debit: gstReversalINR,
      credit: 0,
      memo: `GST Output reversal on ${creditNoteNumber}`,
    },
    {
      id: makeId('jl-cn-ref'),
      accountId: 'acc-1010',
      accountCode: '1010',
      accountName: 'Customer Refund / Bank Clearing',
      accountType: 'asset',
      debit: 0,
      credit: refundAmountINR,
      memo: `Refund settlement for ${cleanName} (${refNumber})`,
    },
  ];

  const check = validateDoubleEntryLines(cnLines);
  if (!check.valid) {
    return { ok: false, httpStatus: 422, error: check.error || 'Credit note journal failed balance validation.' };
  }

  const cnVoucherNumber = `JE-CN-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const journalEntry = persistence.upsertInTenant('journals', {
    id: makeId('je-cn'),
    tenantId,
    entryNumber: cnVoucherNumber,
    entryDate: nowIso().slice(0, 10),
    description: `Credit Note ${creditNoteNumber} (${refNumber}) — ${cleanName}`,
    referenceType: 'credit_note',
    referenceId: creditNoteNumber,
    referenceNumber: refNumber,
    status: 'posted',
    lines: cnLines,
    totalDebit: check.totalDebit,
    totalCredit: check.totalCredit,
    gstAmountINR: gstReversalINR,
    createdBy: actorUid,
  });

  hops.push({
    hopIndex: 4,
    moduleId: 'accounting',
    action: 'accounting.credit_note.posted',
    status: 'completed',
    entityType: 'credit_note',
    entityId: String(journalEntry.id),
    documentNumber: creditNoteNumber,
    voucherId: String(journalEntry.id),
    voucherNumber: cnVoucherNumber,
    summary: `Issued Credit Note ${creditNoteNumber} & posted balanced refund GL voucher ${cnVoucherNumber} (₹${refundAmountINR.toLocaleString('en-IN')}).`,
    latencyMs: Math.max(1, Date.now() - hop4Start),
    completedAt: nowIso(),
  });

  // Hop 5: Omnichannel Customer Reply & CRM Customer 360 Timeline update
  const hop5Start = Date.now();
  const channel = input.replyChannel || 'whatsapp';
  const omniMsg = persistence.upsertInTenant('communicationHubData', {
    id: makeId('msg-omni'),
    tenantId,
    customerEmail: cleanEmail,
    customerName: cleanName,
    channel,
    direction: 'outbound',
    subject: `Refund & Case Update (${ticketNumber})`,
    body: `Hi ${cleanName}, your case ${ticketNumber} for ${refNumber} has been resolved. Credit Note ${creditNoteNumber} (₹${refundAmountINR.toLocaleString('en-IN')}) has been processed.`,
    status: 'dispatched',
    linkedTicketId: String(ticket.id),
    correlationId,
  });

  persistence.upsertInTenant('timeline', {
    id: makeId('tl-omni'),
    tenantId,
    customerEmail: cleanEmail,
    type: 'support',
    title: `Omnichannel Refund Resolved · ${creditNoteNumber}`,
    detail: `Case ${ticketNumber} (${refNumber}) refunded ₹${refundAmountINR.toLocaleString('en-IN')} via GL ${cnVoucherNumber} and notified on ${channel}.`,
    actor: actorUid,
    correlationId,
  });

  hops.push({
    hopIndex: 5,
    moduleId: 'communication-hub',
    action: 'omnichannel.customer_notified',
    status: 'completed',
    entityType: 'message',
    entityId: String(omniMsg.id),
    documentNumber: ticketNumber,
    summary: `Sent ${channel.toUpperCase()} resolution update to ${cleanEmail} and updated Customer 360 timeline.`,
    latencyMs: Math.max(1, Date.now() - hop5Start),
    completedAt: nowIso(),
  });

  const completedSaga = persistSaga({
    id: sagaId,
    tenantId,
    chainId: 'commerce_omnichannel',
    flowName: `Commerce & Omnichannel · ${refNumber} (${creditNoteNumber})`,
    correlationId,
    idempotencyKey: idemKey || undefined,
    status: 'completed',
    actorUid,
    triggerEntity: {
      moduleId: input.sourceType === 'booking_appointment' ? 'booking' : 'commerce',
      entityType: input.sourceType,
      entityId: sourceEntityId,
      label: `${cleanName} — ${refNumber}`,
    },
    monetaryAmountINR: refundAmountINR,
    postedVoucherIds: [String(journalEntry.id)],
    postedVoucherNumbers: [cnVoucherNumber],
    hops,
    startedAt,
    completedAt: nowIso(),
  });

  logSagaAudit(tenantId, 'saga.commerce_omnichannel.completed', actorUid, sagaId, {
    refNumber,
    ticketNumber,
    creditNoteNumber,
    cnVoucherNumber,
  });

  const responseBody = {
    saga: completedSaga,
    artifacts: { ticket, restockMovement, journalEntry, creditNoteNumber, omniMsg },
  };
  if (idemKey) {
    persistence.saveIdempotency(tenantId, 'saga_commerce_omnichannel', idemKey, 200, responseBody);
  }
  return { ok: true, httpStatus: 200, ...responseBody };
}

export async function completeBookingToInvoiceSaga(params: {
  tenantId: string;
  actorUid: string;
  bookingId?: string;
  clientName: string;
  clientEmail: string;
  serviceTitle: string;
  feeINR: number;
  gstRatePercent?: number;
}): Promise<{
  ok: boolean;
  httpStatus: number;
  error?: string;
  saga?: CrossFunctionalSagaRun;
  artifacts?: Record<string, unknown>;
}> {
  const tenantId = sanitizeTrimmedString(params.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(params.actorUid, 120, 'operator');
  const cleanName = sanitizeTrimmedString(params.clientName, 120);
  const cleanEmail = sanitizeTrimmedString(params.clientEmail, 150).toLowerCase();
  const serviceTitle = sanitizeTrimmedString(params.serviceTitle, 140, 'Scheduled Consultation Service');

  if (!cleanName || !cleanEmail || !isValidEmail(cleanEmail)) {
    return { ok: false, httpStatus: 400, error: 'Valid clientName and clientEmail are required.' };
  }

  const ent = assertModulesEntitled(tenantId, ['booking', 'accounting']);
  if (!ent.ok) {
    return { ok: false, httpStatus: 403, error: ent.reason };
  }

  const startedAt = nowIso();
  const sagaId = makeId('saga-bk');
  const correlationId = makeId('corr-bk');
  const feeINR = clampFiniteNumber(params.feeINR ?? 2500, 1, 1_000_000, 2500);
  const gstRatePercent = clampFiniteNumber(params.gstRatePercent ?? 18, 0, 28, 18);

  const bookingId = params.bookingId || makeId('apt');
  const booking = persistence.upsertInTenant('appointments', {
    id: bookingId,
    tenantId,
    title: serviceTitle,
    clientName: cleanName,
    clientEmail: cleanEmail,
    date: nowIso().slice(0, 10),
    feeINR,
    status: 'completed',
    correlationId,
  });

  const issued = issuePersistentInvoice({
    tenantId,
    actorUid,
    clientName: cleanName,
    clientEmail: cleanEmail,
    notes: `Auto-invoiced on Booking completion (${bookingId})`,
    items: [
      {
        description: serviceTitle,
        quantity: 1,
        unitPriceINR: feeINR,
        taxRatePercent: gstRatePercent,
      },
    ],
  });

  const reviewInvite = persistence.upsertInTenant('communicationHubData', {
    id: makeId('msg-rev'),
    tenantId,
    customerEmail: cleanEmail,
    customerName: cleanName,
    channel: 'whatsapp',
    direction: 'outbound',
    subject: `Thank you for visiting — ${serviceTitle}`,
    body: `Your appointment "${serviceTitle}" is complete. Invoice ${issued.invoice.invoiceNumber} (₹${Number(issued.invoice.totalINR).toLocaleString('en-IN')}) is ready. Share your quick feedback!`,
    status: 'dispatched',
    correlationId,
  });

  const hops: SagaHopTrace[] = [
    {
      hopIndex: 1,
      moduleId: 'booking',
      action: 'booking.service.completed',
      status: 'completed',
      entityType: 'appointment',
      entityId: bookingId,
      documentNumber: bookingId,
      summary: `Marked booking "${serviceTitle}" for ${cleanName} as completed.`,
      latencyMs: 2,
      completedAt: nowIso(),
    },
    {
      hopIndex: 2,
      moduleId: 'accounting',
      action: 'accounting.booking_invoice.posted',
      status: 'completed',
      entityType: 'invoice',
      entityId: String(issued.invoice.id),
      documentNumber: String(issued.invoice.invoiceNumber),
      voucherId: String(issued.journalEntry.id),
      voucherNumber: String(issued.journalEntry.entryNumber),
      summary: `Auto-generated GST Invoice ${issued.invoice.invoiceNumber} & GL voucher ${issued.journalEntry.entryNumber}.`,
      latencyMs: 3,
      completedAt: nowIso(),
    },
    {
      hopIndex: 3,
      moduleId: 'reviews',
      action: 'omnichannel.post_visit_review.queued',
      status: 'completed',
      entityType: 'message',
      entityId: String(reviewInvite.id),
      documentNumber: String(issued.invoice.invoiceNumber),
      summary: `Queued post-visit Review/NPS invitation and invoice link to ${cleanEmail}.`,
      latencyMs: 2,
      completedAt: nowIso(),
    },
  ];

  const saga = persistSaga({
    id: sagaId,
    tenantId,
    chainId: 'commerce_omnichannel',
    flowName: `Booking Completion → Invoice · ${serviceTitle}`,
    correlationId,
    status: 'completed',
    actorUid,
    triggerEntity: {
      moduleId: 'booking',
      entityType: 'appointment',
      entityId: bookingId,
      label: `${cleanName} — ${serviceTitle}`,
    },
    monetaryAmountINR: Number(issued.invoice.totalINR || feeINR),
    postedVoucherIds: [String(issued.journalEntry.id)],
    postedVoucherNumbers: [String(issued.journalEntry.entryNumber)],
    hops,
    startedAt,
    completedAt: nowIso(),
  });

  return {
    ok: true,
    httpStatus: 200,
    saga,
    artifacts: { booking, invoice: issued.invoice, journalEntry: issued.journalEntry, reviewInvite },
  };
}

// =============================================================================
// FINANCE APPROVAL OVERRIDE, SAFE VOUCHER REVERSAL & DLQ REPLAY
// =============================================================================

export async function approveHeldSaga(params: {
  tenantId: string;
  actorUid: string;
  sagaId: string;
  approvalNote?: string;
}): Promise<{ ok: boolean; httpStatus: number; error?: string; saga?: CrossFunctionalSagaRun }> {
  const tenantId = sanitizeTrimmedString(params.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(params.actorUid, 120, 'finance-admin');
  const saga = persistence.getInTenant('crossFunctionalSagas', tenantId, params.sagaId) as unknown as CrossFunctionalSagaRun | null;
  if (!saga) {
    return { ok: false, httpStatus: 404, error: 'Cross-functional saga not found in active tenant.' };
  }
  if (saga.status !== 'awaiting_approval') {
    return { ok: false, httpStatus: 409, error: `Saga ${saga.id} is not awaiting approval (status: ${saga.status}).` };
  }

  const payload = (saga.pendingPayload || {}) as Record<string, any>;
  const nextHops = [...(saga.hops || [])];
  const postedVoucherIds = [...(saga.postedVoucherIds || [])];
  const postedVoucherNumbers = [...(saga.postedVoucherNumbers || [])];

  if (saga.chainId === 'procure_to_pay' && payload.poId) {
    const billResult = recordAndMatchVendorBill({
      tenantId,
      actorUid,
      poId: String(payload.poId),
      billNumber: String(payload.billNumber || `VB-OVR-${Date.now().toString(36).toUpperCase()}`),
      tdsSection: payload.tdsSection || 'None',
      approveVarianceOverride: true,
      billItems: [
        {
          sku: String(payload.sku || 'SKU-01'),
          title: String(payload.title || 'Procured Item'),
          quantity: Number(payload.billedQty || 1),
          unitCostINR: Number(payload.billedUnitCostINR || 1000),
        },
      ],
    });
    const apJournal =
      billResult.journalEntry ||
      postBalancedApVendorBillJournal({
        tenantId,
        actorUid,
        billNumber: String(payload.billNumber || billResult.vendorBill?.billNumber || 'VB-OVR'),
        vendorName: String(payload.vendorName || 'Vendor'),
        subtotalINR: Number(billResult.vendorBill?.subtotalINR ?? saga.monetaryAmountINR),
        gstInputINR: Number(
          billResult.vendorBill?.gstInputINR ?? Number((saga.monetaryAmountINR * 0.18).toFixed(2))
        ),
        totalBillINR: Number(
          billResult.vendorBill?.totalBillINR ?? Number((saga.monetaryAmountINR * 1.18).toFixed(2))
        ),
      });
    const voucherId = String(apJournal.id);
    const voucherNumber = String(apJournal.entryNumber);
    if (voucherId) postedVoucherIds.push(voucherId);
    if (voucherNumber) postedVoucherNumbers.push(voucherNumber);

    if (payload.matchAuditId) {
      const existingAudit = persistence.getInTenant('threeWayMatches', tenantId, String(payload.matchAuditId));
      if (existingAudit) {
        persistence.upsertInTenant('threeWayMatches', {
          ...existingAudit,
          id: String(existingAudit.id),
          tenantId,
          matchDecision: 'approved_override',
          vendorBillId: String(billResult.vendorBill?.id || ''),
          apVoucherId: voucherId,
          apVoucherNumber: voucherNumber,
          approvedBy: actorUid,
          approvedAt: nowIso(),
        });
      }
    }

    nextHops.push({
      hopIndex: nextHops.length + 1,
      moduleId: 'accounting',
      action: 'finance.variance_override.ap_gl_posted',
      status: 'completed',
      entityType: 'vendor_bill',
      entityId: String(billResult.vendorBill?.id || ''),
      documentNumber: String(payload.billNumber || ''),
      voucherId,
      voucherNumber,
      summary: `Finance override approved by ${actorUid}. Posted balanced AP GL voucher ${voucherNumber}.${params.approvalNote ? ` Note: ${params.approvalNote}` : ''}`,
      latencyMs: 3,
      completedAt: nowIso(),
    });
  } else if (saga.chainId === 'lead_to_cash' && payload.customerName) {
    const issued = issuePersistentInvoice({
      tenantId,
      actorUid,
      clientName: String(payload.customerName),
      clientEmail: String(payload.customerEmail || ''),
      notes: `Discount override approved by ${actorUid} (${payload.quoteNumber || saga.id})`,
      items: Array.isArray(payload.normalizedItems)
        ? payload.normalizedItems.map((it: any) => ({
            description: String(it.title || 'Deal Item'),
            quantity: Number(it.quantity || 1),
            unitPriceINR: Number(it.unitPriceINR || 1000),
            taxRatePercent: Number(it.gstRatePercent ?? 18),
          }))
        : [{ description: String(payload.dealTitle || 'Approved Deal'), quantity: 1, unitPriceINR: saga.monetaryAmountINR, taxRatePercent: 18 }],
    });
    postedVoucherIds.push(String(issued.journalEntry.id));
    postedVoucherNumbers.push(String(issued.journalEntry.entryNumber));

    nextHops.push({
      hopIndex: nextHops.length + 1,
      moduleId: 'accounting',
      action: 'accounting.discount_override_invoice.posted',
      status: 'completed',
      entityType: 'invoice',
      entityId: String(issued.invoice.id),
      documentNumber: String(issued.invoice.invoiceNumber),
      voucherId: String(issued.journalEntry.id),
      voucherNumber: String(issued.journalEntry.entryNumber),
      summary: `Discount override approved by ${actorUid}. Issued GST Invoice ${issued.invoice.invoiceNumber} & GL voucher ${issued.journalEntry.entryNumber}.`,
      latencyMs: 3,
      completedAt: nowIso(),
    });
  }

  const updated = persistSaga({
    ...saga,
    status: 'completed',
    postedVoucherIds,
    postedVoucherNumbers,
    approvalResolvedBy: actorUid,
    approvalResolvedAt: nowIso(),
    pendingPayload: undefined,
    hops: nextHops,
    completedAt: nowIso(),
  });

  logSagaAudit(tenantId, 'saga.approval_override.completed', actorUid, saga.id, {
    chainId: saga.chainId,
    postedVoucherNumbers,
  });

  return { ok: true, httpStatus: 200, saga: updated };
}

export function reverseSagaJournalVoucher(params: {
  tenantId: string;
  actorUid: string;
  sagaId: string;
  voucherId?: string;
  reason?: string;
}): {
  ok: boolean;
  httpStatus: number;
  error?: string;
  reversalJournal?: Record<string, unknown>;
} {
  const tenantId = sanitizeTrimmedString(params.tenantId, 80, 'default-workspace');
  const actorUid = sanitizeTrimmedString(params.actorUid, 120, 'finance-admin');
  const saga = persistence.getInTenant('crossFunctionalSagas', tenantId, params.sagaId) as unknown as CrossFunctionalSagaRun | null;
  if (!saga) {
    return { ok: false, httpStatus: 404, error: 'Saga not found in active tenant.' };
  }
  const targetVoucherId = params.voucherId || saga.postedVoucherIds?.[0];
  if (!targetVoucherId) {
    return { ok: false, httpStatus: 400, error: 'No posted GL voucher is linked to this saga.' };
  }

  const original = persistence.getInTenant('journals', tenantId, targetVoucherId);
  if (!original || !Array.isArray(original.lines)) {
    return { ok: false, httpStatus: 404, error: 'Linked journal voucher not found.' };
  }
  if (original.status === 'reversed') {
    return { ok: false, httpStatus: 409, error: `Journal ${original.entryNumber} has already been reversed.` };
  }

  const reversedLines: JournalLine[] = (original.lines as JournalLine[]).map((line) => ({
    ...line,
    id: makeId('jl-rev'),
    debit: Number(line.credit || 0),
    credit: Number(line.debit || 0),
    memo: `Reversal of ${original.entryNumber}: ${sanitizeTrimmedString(params.reason, 120, 'Audit reversal')}`,
  }));

  const check = validateDoubleEntryLines(reversedLines);
  if (!check.valid) {
    return { ok: false, httpStatus: 422, error: check.error || 'Reversal journal failed balance check.' };
  }

  const reversalNumber = `REV-${String(original.entryNumber || Date.now().toString(36))}`;
  const reversalJournal = persistence.upsertInTenant('journals', {
    id: makeId('je-rev'),
    tenantId,
    entryNumber: reversalNumber,
    entryDate: nowIso().slice(0, 10),
    description: `Safe Reversal of ${original.entryNumber} (${saga.flowName})`,
    referenceType: 'reversal',
    referenceId: String(original.id),
    referenceNumber: String(original.entryNumber),
    status: 'posted',
    lines: reversedLines,
    totalDebit: check.totalDebit,
    totalCredit: check.totalCredit,
    createdBy: actorUid,
  });

  persistence.upsertInTenant('journals', {
    ...original,
    id: String(original.id),
    tenantId,
    status: 'reversed',
    reversedBy: actorUid,
    reversalJournalId: String(reversalJournal.id),
  });

  // Also sync payrollGlPostings status if linked
  const pgl = persistence
    .listByTenant('payrollGlPostings', tenantId)
    .find((p) => String(p.journalId) === String(original.id));
  if (pgl) {
    persistence.upsertInTenant('payrollGlPostings', {
      ...pgl,
      id: String(pgl.id),
      tenantId,
      status: 'reversed',
      reversalJournalId: String(reversalJournal.id),
      reversalVoucherNumber: reversalNumber,
    });
  }

  logSagaAudit(tenantId, 'saga.voucher.reversed', actorUid, saga.id, {
    originalVoucherId: original.id,
    reversalVoucherNumber: reversalNumber,
  });

  crossFunctionalFlowStream.publish({
    tenantId,
    chainId: saga.chainId,
    stageId:
      saga.chainId === 'hire_to_pay'
        ? 'h2p_payroll_gl'
        : saga.chainId === 'procure_to_pay'
        ? 'p2p_ap_gl'
        : 'shared_gl',
    topologyNodeId: 'shared_gl',
    status: 'reversed',
    statusLabel: 'GL Reversed',
    sagaId: saga.id,
    entityRef: reversalNumber,
    summary: `Posted balanced double-entry reversal ${reversalNumber} against ${String(original.entryNumber)}.`,
  });

  return { ok: true, httpStatus: 200, reversalJournal };
}

// =============================================================================
// UNIFIED CUSTOMER 360 AGGREGATION
// =============================================================================

export function getUnifiedCustomer360(params: {
  tenantId: string;
  query?: string;
}): {
  ok: boolean;
  tenantId: string;
  profiles: UnifiedCustomer360Profile[];
  indexStats?: {
    indexedLookup: boolean;
    elapsedMs: number;
    strategy: string[];
  };
} {
  const t0 = performance.now();
  const tenantId = sanitizeTrimmedString(params.tenantId, 80, 'default-workspace');
  const needle = sanitizeTrimmedString(params.query, 120).toLowerCase();

  // Single-pass O(M) bucket indexing eliminates O(K * 7M) nested filters across modules
  const crossBuckets = crmProfileIndex.buildTenantCrossModuleBuckets(tenantId);

  const strategy: string[] = ['single_pass_cross_module_buckets'];
  let customers = persistence.listByTenant('customers', tenantId);
  let crmAccounts = persistence.listByTenant('crmAccounts', tenantId);

  if (needle) {
    const indexed = crmProfileIndex.queryProfiles(tenantId, { q: needle, limit: 50 });
    strategy.push(...indexed.indexStrategy);
    if (indexed.customers.length > 0 || indexed.accounts.length > 0) {
      customers = indexed.customers;
      crmAccounts = indexed.accounts as unknown as typeof crmAccounts;
    }
  }

  const keyMap = new Map<
    string,
    { name: string; email: string; phone: string; company: string; stage: string; customerId?: string; baseLtv: number }
  >();

  const registerKey = (
    emailRaw: unknown,
    nameRaw: unknown,
    extra?: { phone?: unknown; company?: unknown; stage?: unknown; id?: unknown; ltv?: unknown }
  ) => {
    const email = normalizeEmailIndexKey(emailRaw);
    const name = String(nameRaw || '').trim();
    const key = email || name.toLowerCase();
    if (!key) return;
    const prev = keyMap.get(key);
    keyMap.set(key, {
      name: name || prev?.name || 'Customer',
      email: email || prev?.email || '',
      phone: String(extra?.phone || prev?.phone || ''),
      company: String(extra?.company || prev?.company || ''),
      stage: String(extra?.stage || prev?.stage || 'active'),
      customerId: String(extra?.id || prev?.customerId || '') || undefined,
      baseLtv: Math.max(Number(extra?.ltv || 0), prev?.baseLtv || 0),
    });
  };

  for (const c of customers) {
    registerKey(c.email, c.name, { phone: c.phone, company: c.company, stage: c.stage, id: c.id, ltv: c.lifetimeValue });
  }
  for (const acc of crmAccounts) {
    registerKey(acc.primaryContactEmail, acc.primaryContactName, {
      phone: acc.primaryContactPhone,
      company: acc.companyName,
      stage: acc.lifecycleTier,
      id: acc.id,
      ltv: acc.annualValueINR,
    });
  }
  if (!needle) {
    crossBuckets.ordersByEmail.forEach((list, email) => registerKey(email, list[0]?.clientName || list[0]?.customerName));
    crossBuckets.bookingsByEmail.forEach((list, email) => registerKey(email, list[0]?.clientName));
    crossBuckets.invoicesByEmail.forEach((list, email) => registerKey(email, list[0]?.clientName));
    crossBuckets.ticketsByEmail.forEach((list, email) => registerKey(email, list[0]?.customerName));
  }

  const profiles: UnifiedCustomer360Profile[] = [];

  for (const [customerKey, meta] of keyMap.entries()) {
    if (
      needle &&
      !meta.email.includes(needle) &&
      !meta.name.toLowerCase().includes(needle) &&
      !meta.company.toLowerCase().includes(needle) &&
      !meta.phone.toLowerCase().includes(needle)
    ) {
      continue;
    }

    const emailKey = meta.email;
    const custOrders = emailKey ? crossBuckets.ordersByEmail.get(emailKey) || [] : [];
    const custBookings = emailKey ? crossBuckets.bookingsByEmail.get(emailKey) || [] : [];
    const custInvoices = emailKey ? crossBuckets.invoicesByEmail.get(emailKey) || [] : [];
    const custTickets = emailKey ? crossBuckets.ticketsByEmail.get(emailKey) || [] : [];
    const custDunning = emailKey ? crossBuckets.dunningByEmail.get(emailKey) || [] : [];
    const custComms = emailKey ? crossBuckets.commsByEmail.get(emailKey) || [] : [];

    const tlSeen = new Map<string, Record<string, unknown>>();
    if (meta.customerId) {
      for (const tl of crossBuckets.timelineByCustomerId.get(meta.customerId) || []) {
        tlSeen.set(String(tl.id), tl);
      }
    }
    if (emailKey) {
      for (const tl of crossBuckets.timelineByEmail.get(emailKey) || []) {
        tlSeen.set(String(tl.id), tl);
      }
    }
    const custTimelines = Array.from(tlSeen.values());

    const invoicedTotal = custInvoices.reduce((s, i) => s + Number(i.totalINR || 0), 0);
    const openReceivablesINR = Number(
      custInvoices.reduce((s, i) => s + Number(i.balanceDueINR || 0), 0).toFixed(2)
    );
    const lifetimeValueINR = Number(Math.max(meta.baseLtv, invoicedTotal).toFixed(2));

    const unifiedTimeline: UnifiedCustomer360Profile['timeline'] = [
      ...custTimelines.map((tl) => ({
        id: String(tl.id),
        sourceModule: 'crm',
        category: 'crm' as const,
        title: String(tl.title || 'CRM Activity'),
        detail: String(tl.detail || ''),
        timestamp: String(tl.updatedAt || tl.createdAt || nowIso()),
      })),
      ...custOrders.map((o) => ({
        id: String(o.id),
        sourceModule: 'commerce',
        category: 'order' as const,
        title: `Order ${String(o.orderNumber || o.id)} (${String(o.status || 'pending')})`,
        detail: `Total ₹${Number(o.recomputedTotal || o.totalINR || 0).toLocaleString('en-IN')}`,
        timestamp: String(o.updatedAt || o.createdAt || nowIso()),
      })),
      ...custBookings.map((b) => ({
        id: String(b.id),
        sourceModule: 'booking',
        category: 'booking' as const,
        title: `Booking · ${String(b.title || 'Appointment')} (${String(b.status || 'scheduled')})`,
        detail: `Date ${String(b.date || '')} · Fee ₹${Number(b.feeINR || 0).toLocaleString('en-IN')}`,
        timestamp: String(b.updatedAt || b.createdAt || nowIso()),
      })),
      ...custInvoices.map((i) => ({
        id: String(i.id),
        sourceModule: 'accounting',
        category: 'invoice' as const,
        title: `Invoice ${String(i.invoiceNumber || i.id)} (${String(i.status || 'issued')})`,
        detail: `Total ₹${Number(i.totalINR || 0).toLocaleString('en-IN')} · Due ₹${Number(i.balanceDueINR || 0).toLocaleString('en-IN')}`,
        timestamp: String(i.updatedAt || i.createdAt || nowIso()),
      })),
      ...custTickets.map((t) => ({
        id: String(t.id),
        sourceModule: 'support',
        category: 'support' as const,
        title: `Support ${String(t.ticketNumber || t.id)} · ${String(t.subject || '')}`,
        detail: `Priority ${String(t.priority || 'Medium')} · Status ${String(t.status || 'open')}`,
        timestamp: String(t.updatedAt || t.createdAt || nowIso()),
      })),
      ...custComms.map((m) => ({
        id: String(m.id),
        sourceModule: 'communication-hub',
        category: 'omnichannel' as const,
        title: `[${String(m.channel || 'email').toUpperCase()}] ${String(m.subject || 'Message')}`,
        detail: String(m.body || ''),
        timestamp: String(m.updatedAt || m.createdAt || nowIso()),
      })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    profiles.push({
      tenantId,
      customerKey,
      customerId: meta.customerId,
      name: meta.name,
      email: meta.email,
      phone: meta.phone,
      company: meta.company,
      stage: meta.stage,
      lifetimeValueINR,
      openReceivablesINR,
      counts: {
        orders: custOrders.length,
        bookings: custBookings.length,
        invoices: custInvoices.length,
        openTickets: custTickets.filter((t) => !['resolved', 'closed'].includes(String(t.status))).length,
        dunningAlerts: custDunning.length,
        omnichannelMessages: custComms.length,
      },
      orders: custOrders.slice(0, 10).map((o) => ({
        id: String(o.id),
        orderNumber: String(o.orderNumber || o.id),
        totalINR: Number(o.recomputedTotal || o.totalINR || 0),
        status: String(o.status || 'pending'),
        createdAt: String(o.createdAt || nowIso()),
      })),
      bookings: custBookings.slice(0, 10).map((b) => ({
        id: String(b.id),
        title: String(b.title || 'Service Booking'),
        date: String(b.date || ''),
        status: String(b.status || 'scheduled'),
        feeINR: Number(b.feeINR || 0),
      })),
      invoices: custInvoices.slice(0, 10).map((i) => ({
        id: String(i.id),
        invoiceNumber: String(i.invoiceNumber || i.id),
        totalINR: Number(i.totalINR || 0),
        balanceDueINR: Number(i.balanceDueINR || 0),
        status: String(i.status || 'issued'),
        dueDate: String(i.dueDate || ''),
      })),
      tickets: custTickets.slice(0, 10).map((t) => ({
        id: String(t.id),
        ticketNumber: String(t.ticketNumber || t.id),
        subject: String(t.subject || ''),
        priority: String(t.priority || 'Medium'),
        status: String(t.status || 'open'),
        slaDeadline: String(t.slaDeadline || ''),
      })),
      timeline: unifiedTimeline.slice(0, 30),
    });
  }

  profiles.sort((a, b) => b.lifetimeValueINR - a.lifetimeValueINR);

  return {
    ok: true,
    tenantId,
    profiles: profiles.slice(0, 25),
    indexStats: {
      indexedLookup: true,
      elapsedMs: Number((performance.now() - t0).toFixed(3)),
      strategy: Array.from(new Set(strategy)),
    },
  };
}

// =============================================================================
// LIVE CROSS-FUNCTIONAL FLOW HUB OVERVIEW & INDUSTRY-LEADER PARITY MATRIX
// =============================================================================

export function getCrossFunctionalFlowOverview(tenantIdRaw: string) {
  const tenantId = sanitizeTrimmedString(tenantIdRaw, 80, 'default-workspace');
  const sagas = (persistence.listByTenant('crossFunctionalSagas', tenantId) as unknown as CrossFunctionalSagaRun[])
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  const stockTransfers = (persistence.listByTenant('stockTransferOrders', tenantId) as unknown as StockTransferOrder[])
    .sort((a, b) => new Date(b.dispatchedAt).getTime() - new Date(a.dispatchedAt).getTime());
  const threeWayMatches = (persistence.listByTenant('threeWayMatches', tenantId) as unknown as ThreeWayMatchAudit[])
    .sort((a, b) => new Date(String(b.createdAt || '')).getTime() - new Date(String(a.createdAt || '')).getTime());
  const payrollGlPostings = (persistence.listByTenant('payrollGlPostings', tenantId) as unknown as PayrollGlPosting[])
    .sort((a, b) => new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime());
  const dunningRecords = (persistence.listByTenant('arDunningRecords', tenantId) as unknown as ArDunningRecord[])
    .sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime());
  const customer360 = getUnifiedCustomer360({ tenantId }).profiles;

  const entitlements = resolveEffectiveEntitlementsForTenant(tenantId);
  const isEntitled = (mods: ModuleServiceId[]) =>
    mods.every((m) => checkModuleEntitlement(entitlements, m).allowed);

  const countByChain = (chainId: CrossFunctionalChainId) => sagas.filter((s) => s.chainId === chainId);

  const buildParityRow = (cfg: {
    id: string;
    chainId: CrossFunctionalChainId;
    capability: string;
    odooRef: string;
    zohoOneRef: string;
    salesforceRef: string;
    requiredModules: ModuleServiceId[];
    executedRuns: Array<{ timestamp?: string }>;
  }): LeaderParityCapability => {
    const allowed = isEntitled(cfg.requiredModules);
    const count = cfg.executedRuns.length;
    const status: LeaderParityCapability['status'] = !allowed
      ? 'entitlement_restricted'
      : count > 0
      ? 'active_verified'
      : 'ready_entitled';
    return {
      id: cfg.id,
      chainId: cfg.chainId,
      capability: cfg.capability,
      odooRef: cfg.odooRef,
      zohoOneRef: cfg.zohoOneRef,
      salesforceRef: cfg.salesforceRef,
      status,
      executedRunsCount: count,
      lastExecutedAt: cfg.executedRuns[0]?.timestamp,
      requiredModules: cfg.requiredModules,
    };
  };

  const l2cRuns = countByChain('lead_to_cash');
  const p2pRuns = countByChain('procure_to_pay');
  const h2pRuns = countByChain('hire_to_pay');
  const omniRuns = countByChain('commerce_omnichannel');

  const parityMatrix: LeaderParityCapability[] = [
    buildParityRow({
      id: 'l2c-cpq-invoice-gl',
      chainId: 'lead_to_cash',
      capability: 'CRM Deal → CPQ Discount Policy → Sales Order → GST Invoice & Balanced AR GL',
      odooRef: 'Odoo CRM + Sales + Accounting',
      zohoOneRef: 'Zoho CRM + Books Auto-Invoice',
      salesforceRef: 'Salesforce Revenue Cloud CPQ',
      requiredModules: ['crm', 'sales', 'accounting'],
      executedRuns: l2cRuns.map((s) => ({ timestamp: s.startedAt })),
    }),
    buildParityRow({
      id: 'l2c-ar-dunning',
      chainId: 'lead_to_cash',
      capability: 'Automated Overdue AR Dunning Cadence (T+3 / T+15 / T+30) + CRM Follow-Up Task',
      odooRef: 'Odoo Accounting Follow-Ups',
      zohoOneRef: 'Zoho Books Payment Reminders',
      salesforceRef: 'Salesforce Billing Collections',
      requiredModules: ['accounting', 'crm'],
      executedRuns: dunningRecords.map((d) => ({ timestamp: d.sentAt })),
    }),
    buildParityRow({
      id: 'p2p-3way-match',
      chainId: 'procure_to_pay',
      capability: '3-Way Match Engine (PO ↔ GRN ↔ Vendor Bill) with Variance Hold & AP GL Posting',
      odooRef: 'Odoo Purchase 3-Way Match',
      zohoOneRef: 'Zoho Inventory + Books AP Match',
      salesforceRef: 'ERP Procurement AP Governance',
      requiredModules: ['inventory', 'accounting'],
      executedRuns: threeWayMatches.map((m) => ({ timestamp: m.createdAt })),
    }),
    buildParityRow({
      id: 'p2p-inter-warehouse-sto',
      chainId: 'procure_to_pay',
      capability: 'Inter-Warehouse Stock Transfer Orders (In-Transit Ledger & Discrepancy Audit) + Auto-PO',
      odooRef: 'Odoo Inventory Multi-Warehouse Routes',
      zohoOneRef: 'Zoho Inventory Transfer Orders',
      salesforceRef: 'Order Management Fulfillment Routing',
      requiredModules: ['inventory'],
      executedRuns: stockTransfers.map((t) => ({ timestamp: t.dispatchedAt })),
    }),
    buildParityRow({
      id: 'h2p-onboarding-payroll-gl',
      chainId: 'hire_to_pay',
      capability: 'Onboarding → HR Provisioning → Attendance/Leave/Expense Sync → Balanced Payroll GL',
      odooRef: 'Odoo HR + Payroll Accounting',
      zohoOneRef: 'Zoho People + Payroll + Books GL',
      salesforceRef: 'Workforce ERP GL Integration',
      requiredModules: ['onboarding', 'hr-hcm', 'accounting'],
      executedRuns: payrollGlPostings.map((p) => ({ timestamp: p.postedAt })),
    }),
    buildParityRow({
      id: 'omni-customer360-refund',
      chainId: 'commerce_omnichannel',
      capability: 'Unified Customer 360 + Order/Booking Exception → SLA Case → Restock → Credit Note GL',
      odooRef: 'Odoo Helpdesk + RMA + Credit Notes',
      zohoOneRef: 'Zoho Desk + Commerce + Books',
      salesforceRef: 'Salesforce Service Cloud Customer 360',
      requiredModules: ['commerce', 'accounting'],
      executedRuns: omniRuns.map((s) => ({ timestamp: s.startedAt })),
    }),
  ];

  const postedVouchersCount = sagas.reduce((acc, s) => acc + (s.postedVoucherIds?.length || 0), 0);
  const awaitingApprovalCount = sagas.filter((s) => s.status === 'awaiting_approval').length;
  const completedCount = sagas.filter((s) => s.status === 'completed').length;
  const failedDlqCount = sagas.filter((s) => s.status === 'failed_dlq').length;
  const totalOrchestratedVolumeINR = Number(
    sagas.reduce((sum, s) => sum + Number(s.monetaryAmountINR || 0), 0).toFixed(2)
  );

  let microserviceTelemetry = getMicroservicesTelemetrySnapshot(tenantId);
  if (microserviceTelemetry.services.every((s) => s.traffic.totalRequests === 0)) {
    microserviceTelemetry = runMicroserviceHealthProbe(tenantId);
  }

  return {
    ok: true,
    tenantId,
    generatedAt: nowIso(),
    summary: {
      totalSagas: sagas.length,
      completedCount,
      awaitingApprovalCount,
      failedDlqCount,
      postedVouchersCount,
      totalOrchestratedVolumeINR,
      inTransitTransfersCount: stockTransfers.filter((t) => t.status === 'in_transit').length,
      threeWayHoldsCount: threeWayMatches.filter((m) => m.matchDecision === 'variance_hold').length,
      payrollGlBatchesCount: payrollGlPostings.length,
      dunningDispatchedCount: dunningRecords.length,
      customer360ProfilesCount: customer360.length,
      verifiedParityCount: parityMatrix.filter((p) => p.status === 'active_verified').length,
      totalParityCapabilities: parityMatrix.length,
    },
    chainCounts: {
      lead_to_cash: l2cRuns.length,
      procure_to_pay: p2pRuns.length,
      hire_to_pay: h2pRuns.length,
      commerce_omnichannel: omniRuns.length,
    },
    sagas: sagas.slice(0, 50),
    stockTransfers: stockTransfers.slice(0, 25),
    threeWayMatches: threeWayMatches.slice(0, 25),
    payrollGlPostings: payrollGlPostings.slice(0, 25),
    dunningRecords: dunningRecords.slice(0, 25),
    customer360: customer360.slice(0, 15),
    parityMatrix,
    liveState: computeCrossFunctionalStateSnapshot(tenantId),
    crmIndexTelemetry: crmProfileIndex.getTelemetry(tenantId),
    microserviceTelemetry,
  };
}
