import type {
  CrossFunctionalFlowOverview,
  CrossFunctionalLiveStateSnapshot,
  CrossFunctionalSagaRun,
} from './crossFunctionalFlowClient';

export type StagnationSeverity = 'healthy' | 'idle' | 'stagnant' | 'critical';

export interface StagnantWorkflowItem {
  id: string;
  kind: 'saga_hold' | 'saga_failed' | 'sto_in_transit' | 'sto_discrepancy' | 'ar_dunning' | 'payroll_reversed';
  chainId: 'lead_to_cash' | 'procure_to_pay' | 'hire_to_pay';
  nodeId: string;
  label: string;
  detail: string;
  severity: 'stagnant' | 'critical';
  ageMinutes: number;
  ageLabel: string;
  sagaId?: string;
  transferId?: string;
}

export interface NodeStagnationAssessment {
  nodeId: string;
  isStagnant: boolean;
  severity: StagnationSeverity;
  stagnantCount: number;
  maxAgeMinutes: number;
  maxAgeLabel: string;
  badgeText: string;
  reasons: string[];
  items: StagnantWorkflowItem[];
}

export interface EdgeStagnationAssessment {
  edgeId: string;
  isBlocked: boolean;
  severity: 'normal' | 'stagnant' | 'critical';
}

export interface WorkflowStagnationReport {
  thresholdMinutes: number;
  evaluatedAtMs: number;
  nodeStagnation: Record<string, NodeStagnationAssessment>;
  edgeStagnation: Record<string, EdgeStagnationAssessment>;
  allItems: StagnantWorkflowItem[];
  summary: {
    totalStagnantNodes: number;
    totalStagnantItems: number;
    criticalCount: number;
    byChain: {
      lead_to_cash: number;
      procure_to_pay: number;
      hire_to_pay: number;
    };
  };
}

export interface StagnationEdgeRef {
  id: string;
  from: string;
  to: string;
}

export function formatDwellDuration(ageMinutes: number): string {
  const safe = Math.max(0, Math.round(ageMinutes));
  if (safe < 1) return '<1m';
  if (safe < 60) return `${safe}m`;
  const hours = Math.floor(safe / 60);
  const remMins = safe % 60;
  if (hours < 24) {
    return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

function computeAgeMinutes(iso: string | undefined, nowMs: number): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, (nowMs - parsed) / 60_000);
}

function resolveSagaBottleneckNode(saga: CrossFunctionalSagaRun): {
  nodeId: string;
  chainId: 'lead_to_cash' | 'procure_to_pay' | 'hire_to_pay';
} | null {
  if (saga.chainId === 'lead_to_cash') {
    const lastHop = saga.hops?.[saga.hops.length - 1];
    if (
      saga.approvalHoldReason?.toLowerCase().includes('discount') ||
      lastHop?.action?.includes('cpq') ||
      lastHop?.action?.includes('quote')
    ) {
      return { nodeId: 'l2c_cpq', chainId: 'lead_to_cash' };
    }
    if (lastHop?.moduleId === 'crm') {
      return { nodeId: 'l2c_crm', chainId: 'lead_to_cash' };
    }
    return { nodeId: 'l2c_order', chainId: 'lead_to_cash' };
  }

  if (saga.chainId === 'procure_to_pay') {
    const lastHop = saga.hops?.[saga.hops.length - 1];
    if (lastHop?.action?.includes('three_way') || saga.approvalHoldReason?.toLowerCase().includes('match')) {
      return { nodeId: 'p2p_3wm', chainId: 'procure_to_pay' };
    }
    if (lastHop?.action?.includes('grn') || lastHop?.action?.includes('sto')) {
      return { nodeId: 'p2p_grn', chainId: 'procure_to_pay' };
    }
    return { nodeId: 'p2p_reorder', chainId: 'procure_to_pay' };
  }

  if (saga.chainId === 'hire_to_pay') {
    const lastHop = saga.hops?.[saga.hops.length - 1];
    if (lastHop?.moduleId === 'onboarding') {
      return { nodeId: 'h2p_onboard', chainId: 'hire_to_pay' };
    }
    if (lastHop?.moduleId === 'hr-hcm') {
      return { nodeId: 'h2p_hr', chainId: 'hire_to_pay' };
    }
    return { nodeId: 'h2p_payroll', chainId: 'hire_to_pay' };
  }

  return null;
}

/**
 * Evaluates Lead-to-Cash, Procure-to-Pay, and Hire-to-Pay operational state to identify
 * stagnant, held, overdue, or blocked lifecycle workflows for the D3 dependency graph.
 *
 * `thresholdMinutes`:
 *  - `0` ("All Holds"): flags every active approval hold, in-transit STO, overdue dunning,
 *    discrepancy, DLQ failure, or reversed payroll batch immediately regardless of age.
 *  - `> 0` (e.g. `15`, `60`, `1440`): flags items whose dwell age meets or exceeds the
 *    SLA threshold, while always flagging critical failures (`failed_dlq`, `discrepancy`,
 *    `T+30` escalations, and reversed payroll GL batches).
 */
export function analyzeWorkflowStagnation(options: {
  overview: CrossFunctionalFlowOverview | null;
  liveState?: CrossFunctionalLiveStateSnapshot | null;
  nodeIds: string[];
  edges: StagnationEdgeRef[];
  thresholdMinutes?: number;
  nowMs?: number;
}): WorkflowStagnationReport {
  const {
    overview,
    liveState,
    nodeIds,
    edges,
    thresholdMinutes = 0,
    nowMs = Date.now(),
  } = options;

  const itemsByNode = new Map<string, StagnantWorkflowItem[]>();
  const addItem = (item: StagnantWorkflowItem) => {
    const list = itemsByNode.get(item.nodeId) || [];
    list.push(item);
    itemsByNode.set(item.nodeId, list);
  };

  // 1. Inspect Sagas (approval holds, stuck running sagas, failed DLQ)
  const sagas = overview?.sagas || [];
  for (const saga of sagas) {
    if (saga.status !== 'awaiting_approval' && saga.status !== 'failed_dlq' && saga.status !== 'running') {
      continue;
    }
    const target = resolveSagaBottleneckNode(saga);
    if (!target) continue;

    const lastTimestamp = saga.hops?.[saga.hops.length - 1]?.completedAt || saga.startedAt;
    const ageMinutes = computeAgeMinutes(lastTimestamp, nowMs);
    const isCritical =
      saga.status === 'failed_dlq' ||
      (thresholdMinutes > 0 && ageMinutes >= thresholdMinutes * 2);

    if (!isCritical && thresholdMinutes > 0 && ageMinutes < thresholdMinutes) {
      continue;
    }

    addItem({
      id: `stagnant-saga-${saga.id}`,
      kind: saga.status === 'failed_dlq' ? 'saga_failed' : 'saga_hold',
      chainId: target.chainId,
      nodeId: target.nodeId,
      label: saga.flowName,
      detail:
        saga.status === 'failed_dlq'
          ? saga.errorMessage || 'Saga failed to DLQ and requires operator recovery.'
          : saga.approvalHoldReason || 'Awaiting finance / governance approval.',
      severity: isCritical ? 'critical' : 'stagnant',
      ageMinutes,
      ageLabel: formatDwellDuration(ageMinutes),
      sagaId: saga.id,
    });
  }

  // 2. Inspect Inter-Warehouse Stock Transfer Orders (in-transit dwell or discrepancy)
  const stockTransfers = overview?.stockTransfers || [];
  for (const sto of stockTransfers) {
    if (sto.status !== 'in_transit' && sto.status !== 'discrepancy') continue;
    const ageMinutes = computeAgeMinutes(sto.dispatchedAt, nowMs);
    const isDiscrepancy = sto.status === 'discrepancy';
    const isCritical =
      isDiscrepancy || (thresholdMinutes > 0 && ageMinutes >= thresholdMinutes * 2);

    if (!isDiscrepancy && thresholdMinutes > 0 && ageMinutes < thresholdMinutes) {
      continue;
    }

    addItem({
      id: `stagnant-sto-${sto.id}`,
      kind: isDiscrepancy ? 'sto_discrepancy' : 'sto_in_transit',
      chainId: 'procure_to_pay',
      nodeId: 'p2p_grn',
      label: `${sto.transferNumber} (${sto.sourceWarehouse} → ${sto.destinationWarehouse})`,
      detail: isDiscrepancy
        ? 'Warehouse receipt recorded shortage discrepancy requiring reconciliation.'
        : 'Stock transfer remains in transit awaiting destination GRN confirmation.',
      severity: isCritical ? 'critical' : 'stagnant',
      ageMinutes,
      ageLabel: formatDwellDuration(ageMinutes),
      transferId: sto.id,
    });
  }

  // 3. Inspect Overdue AR Dunning Records (Lead-to-Cash receivables stagnation)
  const dunningRecords = overview?.dunningRecords || [];
  for (const d of dunningRecords) {
    if (d.status === 'settled') continue;
    const ageMinutes = Math.max(
      computeAgeMinutes(d.sentAt, nowMs),
      Math.max(0, Number(d.daysOverdue || 0)) * 24 * 60
    );
    const isCritical = d.stage === 'T+30' || d.status === 'escalated';
    if (!isCritical && thresholdMinutes > 0 && ageMinutes < thresholdMinutes) {
      continue;
    }

    addItem({
      id: `stagnant-dunning-${d.id}`,
      kind: 'ar_dunning',
      chainId: 'lead_to_cash',
      nodeId: 'l2c_order',
      label: `${d.invoiceNumber} · ${d.clientName}`,
      detail: `Overdue ${d.daysOverdue}d (${d.stage}) — ₹${Number(d.balanceDueINR || 0).toLocaleString('en-IN')} uncollected.`,
      severity: isCritical ? 'critical' : 'stagnant',
      ageMinutes,
      ageLabel: d.daysOverdue > 0 ? `${d.daysOverdue}d overdue` : formatDwellDuration(ageMinutes),
    });
  }

  // 4. Inspect Reversed Hire-to-Pay Payroll GL Batches awaiting re-post
  const payrollGls = overview?.payrollGlPostings || [];
  for (const batch of payrollGls) {
    if (batch.status !== 'reversed') continue;
    const ageMinutes = computeAgeMinutes(batch.postedAt, nowMs);
    addItem({
      id: `stagnant-payroll-${batch.id}`,
      kind: 'payroll_reversed',
      chainId: 'hire_to_pay',
      nodeId: 'h2p_payroll',
      label: `Reversed Payroll ${batch.payrollPeriod} (${batch.voucherNumber})`,
      detail: `Reversed via ${batch.reversalVoucherNumber || 'contra voucher'} — requires corrected payrun re-post to General Ledger.`,
      severity: 'critical',
      ageMinutes,
      ageLabel: formatDwellDuration(ageMinutes),
      sagaId: batch.sagaId,
    });
  }

  // 5. Fold live SSE stage alerts if any node is flagged attention/awaiting_approval without overview lag
  const liveStages = [
    ...(liveState?.procureToPay?.stages || []),
    ...(liveState?.hireToPay?.stages || []),
  ];
  for (const st of liveStages) {
    if (st.status !== 'attention' && st.status !== 'awaiting_approval') continue;
    const existing = itemsByNode.get(st.topologyNodeId) || [];
    if (existing.length > 0) continue;
    const ageMinutes = computeAgeMinutes(st.updatedAt, nowMs);
    if (st.status !== 'attention' && thresholdMinutes > 0 && ageMinutes < thresholdMinutes) {
      continue;
    }
    const chainId =
      st.chainId === 'lead_to_cash' || st.chainId === 'procure_to_pay' || st.chainId === 'hire_to_pay'
        ? st.chainId
        : 'procure_to_pay';
    addItem({
      id: `stagnant-live-${st.stageId}`,
      kind: st.status === 'attention' ? 'sto_discrepancy' : 'saga_hold',
      chainId,
      nodeId: st.topologyNodeId,
      label: `${st.label} · ${st.statusLabel}`,
      detail: st.lastSummary,
      severity: st.status === 'attention' ? 'critical' : 'stagnant',
      ageMinutes,
      ageLabel: formatDwellDuration(ageMinutes),
    });
  }

  // Build per-node assessments
  const nodeStagnation: Record<string, NodeStagnationAssessment> = {};
  const allItems: StagnantWorkflowItem[] = [];

  const chainRunCounts: Record<string, number> = {
    l2c_crm: overview?.chainCounts?.lead_to_cash ?? 0,
    l2c_cpq: overview?.chainCounts?.lead_to_cash ?? 0,
    l2c_order: overview?.chainCounts?.lead_to_cash ?? 0,
    p2p_reorder: overview?.chainCounts?.procure_to_pay ?? 0,
    p2p_grn: (overview?.chainCounts?.procure_to_pay ?? 0) + (overview?.stockTransfers?.length ?? 0),
    p2p_3wm: overview?.chainCounts?.procure_to_pay ?? 0,
    h2p_onboard: overview?.chainCounts?.hire_to_pay ?? 0,
    h2p_hr: overview?.chainCounts?.hire_to_pay ?? 0,
    h2p_payroll: overview?.chainCounts?.hire_to_pay ?? 0,
    shared_gl: overview?.summary?.postedVouchersCount ?? 0,
  };

  for (const nodeId of nodeIds) {
    const items = (itemsByNode.get(nodeId) || []).sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
      return b.ageMinutes - a.ageMinutes;
    });

    if (items.length > 0) {
      allItems.push(...items);
      const hasCritical = items.some((i) => i.severity === 'critical');
      const maxAgeMinutes = items.reduce((max, i) => Math.max(max, i.ageMinutes), 0);
      const maxAgeLabel = items[0].ageLabel;
      nodeStagnation[nodeId] = {
        nodeId,
        isStagnant: true,
        severity: hasCritical ? 'critical' : 'stagnant',
        stagnantCount: items.length,
        maxAgeMinutes,
        maxAgeLabel,
        badgeText: hasCritical
          ? `STALLED · ${items.length} CRIT`
          : `STAGNANT · ${items.length} (${maxAgeLabel})`,
        reasons: items.map((i) => i.detail),
        items,
      };
    } else {
      const hasActivity = (chainRunCounts[nodeId] || 0) > 0;
      nodeStagnation[nodeId] = {
        nodeId,
        isStagnant: false,
        severity: hasActivity ? 'healthy' : 'idle',
        stagnantCount: 0,
        maxAgeMinutes: 0,
        maxAgeLabel: '—',
        badgeText: hasActivity ? 'FLOWING' : 'IDLE',
        reasons: [],
        items: [],
      };
    }
  }

  // Propagate blockage signal onto edges touching a stagnant/critical node
  const edgeStagnation: Record<string, EdgeStagnationAssessment> = {};
  for (const edge of edges) {
    const fromAssess = nodeStagnation[edge.from];
    const toAssess = nodeStagnation[edge.to];
    const severities = [fromAssess?.severity, toAssess?.severity];
    if (severities.includes('critical')) {
      edgeStagnation[edge.id] = { edgeId: edge.id, isBlocked: true, severity: 'critical' };
    } else if (severities.includes('stagnant')) {
      edgeStagnation[edge.id] = { edgeId: edge.id, isBlocked: true, severity: 'stagnant' };
    } else {
      edgeStagnation[edge.id] = { edgeId: edge.id, isBlocked: false, severity: 'normal' };
    }
  }

  const byChain = {
    lead_to_cash: allItems.filter((i) => i.chainId === 'lead_to_cash').length,
    procure_to_pay: allItems.filter((i) => i.chainId === 'procure_to_pay').length,
    hire_to_pay: allItems.filter((i) => i.chainId === 'hire_to_pay').length,
  };

  return {
    thresholdMinutes,
    evaluatedAtMs: nowMs,
    nodeStagnation,
    edgeStagnation,
    allItems,
    summary: {
      totalStagnantNodes: Object.values(nodeStagnation).filter((n) => n.isStagnant).length,
      totalStagnantItems: allItems.length,
      criticalCount: allItems.filter((i) => i.severity === 'critical').length,
      byChain,
    },
  };
}
