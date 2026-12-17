import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  Layers,
  Maximize2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Truck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ModuleServiceId } from '../modules/moduleRegistry';
import type {
  CrossFunctionalChainId,
  CrossFunctionalFlowOverview,
  CrossFunctionalLiveStateSnapshot,
  FlowStageLiveStatus,
  FlowStageStateSnapshot,
} from '../utils/crossFunctionalFlowClient';
import {
  analyzeWorkflowStagnation,
  type NodeStagnationAssessment,
} from '../utils/workflowStagnationEngine';

export type DependencyChainScope = 'all' | 'lead_to_cash' | 'procure_to_pay' | 'hire_to_pay';
export type DependencyLayoutMode = 'dag' | 'force';

export interface DependencyNodeDef {
  id: string;
  label: string;
  sublabel: string;
  chain: Exclude<DependencyChainScope, 'all'> | 'shared_gl';
  moduleId: ModuleServiceId;
  x: number;
  y: number;
  width: number;
  height: number;
  upstreamIds: string[];
  downstreamIds: string[];
  guardrail: string;
}

export interface DependencyEdgeDef {
  id: string;
  from: string;
  to: string;
  chain: Exclude<DependencyChainScope, 'all'> | 'cross_chain';
  contract: string;
  policy: string;
  dashed?: boolean;
}

export const DEPENDENCY_NODES: DependencyNodeDef[] = [
  // Row 1: Lead-to-Cash
  {
    id: 'l2c_crm',
    label: 'CRM Deal',
    sublabel: 'Customer 360 & LTV',
    chain: 'lead_to_cash',
    moduleId: 'crm',
    x: 24,
    y: 42,
    width: 162,
    height: 70,
    upstreamIds: [],
    downstreamIds: ['l2c_cpq'],
    guardrail: 'Resolves tenant customer profile & deal value',
  },
  {
    id: 'l2c_cpq',
    label: 'CPQ Quote & Policy',
    sublabel: 'Discount Cap ≤ 15%',
    chain: 'lead_to_cash',
    moduleId: 'sales',
    x: 228,
    y: 42,
    width: 168,
    height: 70,
    upstreamIds: ['l2c_crm'],
    downstreamIds: ['l2c_order'],
    guardrail: 'Discounts >15% route to Finance Approval Hold',
  },
  {
    id: 'l2c_order',
    label: 'Sales Order & Billing',
    sublabel: 'GST Invoice & AR',
    chain: 'lead_to_cash',
    moduleId: 'sales',
    x: 438,
    y: 42,
    width: 172,
    height: 70,
    upstreamIds: ['l2c_cpq'],
    downstreamIds: ['shared_gl', 'p2p_reorder'],
    guardrail: 'Idempotent invoice issuance & AR dunning schedule',
  },

  // Row 2: Procure-to-Pay
  {
    id: 'p2p_reorder',
    label: 'Inventory Auto-PO',
    sublabel: 'Reorder Threshold',
    chain: 'procure_to_pay',
    moduleId: 'inventory',
    x: 24,
    y: 166,
    width: 162,
    height: 70,
    upstreamIds: ['l2c_order'],
    downstreamIds: ['p2p_grn'],
    guardrail: 'Low-stock scan drafts preferred-vendor PO',
  },
  {
    id: 'p2p_grn',
    label: 'Warehouse STO & GRN',
    sublabel: 'In-Transit Ledger',
    chain: 'procure_to_pay',
    moduleId: 'inventory',
    x: 228,
    y: 166,
    width: 168,
    height: 70,
    upstreamIds: ['p2p_reorder', 'h2p_hr'],
    downstreamIds: ['p2p_3wm'],
    guardrail: 'Tracks dispatched vs received qty & discrepancies',
  },
  {
    id: 'p2p_3wm',
    label: '3-Way Match Gate',
    sublabel: 'PO ↔ GRN ↔ Bill',
    chain: 'procure_to_pay',
    moduleId: 'accounting',
    x: 438,
    y: 166,
    width: 172,
    height: 70,
    upstreamIds: ['p2p_grn'],
    downstreamIds: ['shared_gl'],
    guardrail: 'Variance >2% or qty overrun blocks AP posting',
  },

  // Row 3: Hire-to-Pay
  {
    id: 'h2p_onboard',
    label: 'Onboarding Engine',
    sublabel: 'KYC & Checklist',
    chain: 'hire_to_pay',
    moduleId: 'onboarding',
    x: 24,
    y: 290,
    width: 162,
    height: 70,
    upstreamIds: [],
    downstreamIds: ['h2p_hr'],
    guardrail: 'Completing checklist provisions live HR record',
  },
  {
    id: 'h2p_hr',
    label: 'HR Core & QR Assets',
    sublabel: 'Salary & IT Custody',
    chain: 'hire_to_pay',
    moduleId: 'hr-hcm',
    x: 228,
    y: 290,
    width: 168,
    height: 70,
    upstreamIds: ['h2p_onboard'],
    downstreamIds: ['h2p_payroll', 'p2p_grn'],
    guardrail: 'Links IT asset custody & exit reclamation to warehouse',
  },
  {
    id: 'h2p_payroll',
    label: 'Attendance & Payroll',
    sublabel: 'Leave + Expense Sync',
    chain: 'hire_to_pay',
    moduleId: 'payroll',
    x: 438,
    y: 290,
    width: 172,
    height: 70,
    upstreamIds: ['h2p_hr'],
    downstreamIds: ['shared_gl'],
    guardrail: 'Syncs punches, LOP, EPF/ESI/TDS & approved expenses',
  },

  // Right Convergence Backbone: Shared General Ledger & Governance
  {
    id: 'shared_gl',
    label: 'Accounting GL & Audit',
    sublabel: 'Balanced Dr = Cr · Reversals',
    chain: 'shared_gl',
    moduleId: 'accounting',
    x: 672,
    y: 130,
    width: 196,
    height: 142,
    upstreamIds: ['l2c_order', 'p2p_3wm', 'h2p_payroll'],
    downstreamIds: [],
    guardrail: 'Enforces double-entry parity, tenant isolation & immutable WAL audit',
  },
];

export const DEPENDENCY_EDGES: DependencyEdgeDef[] = [
  {
    id: 'e-l2c-1',
    from: 'l2c_crm',
    to: 'l2c_cpq',
    chain: 'lead_to_cash',
    contract: 'crm.deal.qualified → salesQuotes',
    policy: 'Discount >15% triggers Finance Approval Hold',
  },
  {
    id: 'e-l2c-2',
    from: 'l2c_cpq',
    to: 'l2c_order',
    chain: 'lead_to_cash',
    contract: 'sales.quote_to_order → GST Invoice',
    policy: 'Per-tenant idempotency key deduplication',
  },
  {
    id: 'e-l2c-3',
    from: 'l2c_order',
    to: 'shared_gl',
    chain: 'lead_to_cash',
    contract: 'AR & Revenue Double-Entry Voucher',
    policy: 'Posts Dr. AR/Bank, Cr. Sales & GST Output + CRM LTV sync',
  },
  {
    id: 'e-p2p-1',
    from: 'p2p_reorder',
    to: 'p2p_grn',
    chain: 'procure_to_pay',
    contract: 'procurement.po.issued → GRN / STO',
    policy: 'Tracks in-transit stock and warehouse discrepancies',
  },
  {
    id: 'e-p2p-2',
    from: 'p2p_grn',
    to: 'p2p_3wm',
    chain: 'procure_to_pay',
    contract: 'warehouse.grn.received → 3-Way Match',
    policy: 'Qty overrun or price variance >2% blocks AP GL',
  },
  {
    id: 'e-p2p-3',
    from: 'p2p_3wm',
    to: 'shared_gl',
    chain: 'procure_to_pay',
    contract: 'Vendor AP Liability Double-Entry Voucher',
    policy: 'Posts Dr. Purchases & Input GST, Cr. AP Vendors (or Override)',
  },
  {
    id: 'e-h2p-1',
    from: 'h2p_onboard',
    to: 'h2p_hr',
    chain: 'hire_to_pay',
    contract: 'onboarding.completed → HR Employee',
    policy: 'Auto-initializes salary bands, leave quotas & IT QR tag',
  },
  {
    id: 'e-h2p-2',
    from: 'h2p_hr',
    to: 'h2p_payroll',
    chain: 'hire_to_pay',
    contract: 'Attendance + Leave + Field Expenses → Payrun',
    policy: 'Computes LOP, EPF, ESI, TDS & net take-home',
  },
  {
    id: 'e-h2p-3',
    from: 'h2p_payroll',
    to: 'shared_gl',
    chain: 'hire_to_pay',
    contract: 'Payroll Accrual Double-Entry Voucher',
    policy: 'Balanced Dr. Salary/EPF/Expenses, Cr. Net Pay & Statutory Payables',
  },
  {
    id: 'e-cross-l2c-p2p',
    from: 'l2c_order',
    to: 'p2p_reorder',
    chain: 'cross_chain',
    contract: 'Order Fulfillment → Low-Stock Auto-PO',
    policy: 'Inventory depletion below threshold drafts replenishment PO',
    dashed: true,
  },
  {
    id: 'e-cross-h2p-p2p',
    from: 'h2p_hr',
    to: 'p2p_grn',
    chain: 'cross_chain',
    contract: 'Onboarding / Offboarding → QR Asset Custody',
    policy: 'Issues workstation QR asset on hire & reclaims on offboard',
    dashed: true,
  },
];

interface CrossFunctionalDependencyMapProps {
  overview: CrossFunctionalFlowOverview | null;
  liveState?: CrossFunctionalLiveStateSnapshot | null;
  activeChain: CrossFunctionalChainId;
  onSelectChain: (chain: CrossFunctionalChainId) => void;
  selectedNodeId?: string;
  onSelectNodeId?: (nodeId: string) => void;
  highlightedNodeId?: string | null;
  onApproveSaga?: (sagaId: string) => void;
  onReceiveSto?: (transferId: string) => void;
  onNavigateModule?: (moduleId: ModuleServiceId) => void;
  revalidating?: boolean;
}

interface SimNode extends d3.SimulationNodeDatum {
  def: DependencyNodeDef;
  x: number;
  y: number;
}

interface SimLink extends d3.SimulationLinkDatum<SimNode> {
  def: DependencyEdgeDef;
  source: SimNode;
  target: SimNode;
}

const CHAIN_DOT_CLASSES: Record<DependencyNodeDef['chain'], string> = {
  lead_to_cash: 'bg-blue-600 dark:bg-sky-400',
  procure_to_pay: 'bg-amber-600 dark:bg-amber-400',
  hire_to_pay: 'bg-emerald-600 dark:bg-emerald-400',
  shared_gl: 'bg-neutral-900 dark:bg-white',
};

const CHAIN_HEX_LIGHT: Record<DependencyEdgeDef['chain'], string> = {
  lead_to_cash: '#2563eb',
  procure_to_pay: '#d97706',
  hire_to_pay: '#16a34a',
  cross_chain: '#737373',
};

const CHAIN_HEX_DARK: Record<DependencyEdgeDef['chain'], string> = {
  lead_to_cash: '#38bdf8',
  procure_to_pay: '#fbbf24',
  hire_to_pay: '#4ade80',
  cross_chain: '#a3a3a3',
};

const GRAPH_WIDTH = 896;
const GRAPH_HEIGHT = 394;

const linkHorizontalGen = d3
  .linkHorizontal<{ source: [number, number]; target: [number, number] }, [number, number]>()
  .x((d) => d[0])
  .y((d) => d[1]);

function computeD3EdgePath(
  fromNode: { def: DependencyNodeDef; x: number; y: number },
  toNode: { def: DependencyNodeDef; x: number; y: number },
  edge: DependencyEdgeDef,
  layoutMode: DependencyLayoutMode
): string {
  const fromDef = fromNode.def;
  const toDef = toNode.def;

  if (layoutMode === 'force') {
    const sx = fromNode.x + fromDef.width / 2;
    const sy = fromNode.y + fromDef.height / 2;
    const tx = toNode.x + toDef.width / 2;
    const ty = toNode.y + toDef.height / 2;
    const dx = tx - sx;
    const dy = ty - sy;
    const dr = Math.max(140, Math.hypot(dx, dy) * 1.45);
    return edge.dashed
      ? `M ${sx} ${sy} A ${dr} ${dr} 0 0 1 ${tx} ${ty}`
      : `M ${sx} ${sy} L ${tx} ${ty}`;
  }

  // Structured Swimlane DAG mode using D3 linkHorizontal & cross-chain cubic curves
  if (edge.dashed && fromDef.id === 'l2c_order' && toDef.id === 'p2p_reorder') {
    const startX = fromNode.x + fromDef.width / 2;
    const startY = fromNode.y + fromDef.height;
    const endX = toNode.x + toDef.width / 2;
    const endY = toNode.y;
    const midY = (startY + endY) / 2;
    return `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`;
  }
  if (edge.dashed && fromDef.id === 'h2p_hr' && toDef.id === 'p2p_grn') {
    const startX = fromNode.x + fromDef.width / 2;
    const startY = fromNode.y;
    const endX = toNode.x + toDef.width / 2;
    const endY = toNode.y + toDef.height;
    return `M ${startX} ${startY} L ${endX} ${endY}`;
  }

  const startX = fromNode.x + fromDef.width;
  const startY = fromNode.y + fromDef.height / 2;
  const endX = toNode.x;
  let endY = toNode.y + toDef.height / 2;

  if (toDef.id === 'shared_gl') {
    if (fromDef.chain === 'lead_to_cash') endY = toNode.y + 32;
    else if (fromDef.chain === 'procure_to_pay') endY = toNode.y + toDef.height / 2;
    else if (fromDef.chain === 'hire_to_pay') endY = toNode.y + toDef.height - 32;
  }

  return (
    linkHorizontalGen({
      source: [startX, startY],
      target: [endX, endY],
    }) || `M ${startX} ${startY} L ${endX} ${endY}`
  );
}

export const CrossFunctionalDependencyMap: React.FC<CrossFunctionalDependencyMapProps> = ({
  overview,
  liveState,
  activeChain,
  onSelectChain,
  selectedNodeId: controlledSelectedNodeId,
  onSelectNodeId,
  highlightedNodeId,
  onApproveSaga,
  onReceiveSto,
  onNavigateModule,
  revalidating = false,
}) => {
  const [chainScope, setChainScope] = useState<DependencyChainScope>('all');
  const [layoutMode, setLayoutMode] = useState<DependencyLayoutMode>('dag');
  const [stagnantOnly, setStagnantOnly] = useState(false);
  const [stagnationThresholdMin, setStagnationThresholdMin] = useState<number>(0);
  const [internalSelectedNodeId, setInternalSelectedNodeId] = useState<string>('shared_gl');
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const selectedNodeId = controlledSelectedNodeId ?? internalSelectedNodeId;

  // Keep D3 canvas synced with theme toggles
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const sync = () => setIsDark(document.documentElement.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  const handleSelectNode = (nodeId: string) => {
    setInternalSelectedNodeId(nodeId);
    onSelectNodeId?.(nodeId);
  };

  const nodeById = useMemo(
    () => Object.fromEntries(DEPENDENCY_NODES.map((n) => [n.id, n])),
    []
  );

  const liveStageByTopologyNode = useMemo(() => {
    const map: Record<string, FlowStageStateSnapshot> = {};
    const priority: Record<FlowStageLiveStatus, number> = {
      attention: 6,
      awaiting_approval: 5,
      in_transit: 4,
      reversed: 3,
      completed: 2,
      nominal: 1,
      idle: 0,
    };
    const allStages = [
      ...(liveState?.procureToPay?.stages || []),
      ...(liveState?.hireToPay?.stages || []),
    ];
    for (const st of allStages) {
      const existing = map[st.topologyNodeId];
      if (!existing || priority[st.status] >= priority[existing.status]) {
        map[st.topologyNodeId] = st;
      }
    }
    return map;
  }, [liveState]);

  const stagnationReport = useMemo(
    () =>
      analyzeWorkflowStagnation({
        overview,
        liveState,
        nodeIds: DEPENDENCY_NODES.map((n) => n.id),
        edges: DEPENDENCY_EDGES.map((e) => ({ id: e.id, from: e.from, to: e.to })),
        thresholdMinutes: stagnationThresholdMin,
      }),
    [overview, liveState, stagnationThresholdMin]
  );

  const chainHealth = useMemo(() => {
    const sagas = overview?.sagas || [];
    const byChain = (chainId: CrossFunctionalChainId) => {
      const list = sagas.filter((s) => s.chainId === chainId);
      const holds = list.filter((s) => s.status === 'awaiting_approval').length;
      const failed = list.filter((s) => s.status === 'failed_dlq').length;
      const vouchers = list.reduce((sum, s) => sum + (s.postedVoucherIds?.length || 0), 0);
      return { total: list.length, holds, failed, vouchers };
    };
    return {
      lead_to_cash: byChain('lead_to_cash'),
      procure_to_pay: byChain('procure_to_pay'),
      hire_to_pay: byChain('hire_to_pay'),
    };
  }, [overview?.sagas]);

  const selectedNode = nodeById[selectedNodeId] || nodeById.shared_gl;
  const selectedLiveStage = liveStageByTopologyNode[selectedNode.id] || null;
  const selectedStagnation: NodeStagnationAssessment | null =
    stagnationReport.nodeStagnation[selectedNode.id] || null;

  const getNodeMetric = (
    node: DependencyNodeDef
  ): {
    metric: string;
    tone: 'ok' | 'warn' | 'err' | 'muted';
  } => {
    const stag = stagnationReport.nodeStagnation[node.id];
    if (stag?.isStagnant) {
      return {
        metric: stag.badgeText,
        tone: stag.severity === 'critical' ? 'err' : 'warn',
      };
    }

    const liveStage = liveStageByTopologyNode[node.id];
    if (liveStage && (node.chain === 'procure_to_pay' || node.chain === 'hire_to_pay')) {
      const tone: 'ok' | 'warn' | 'err' | 'muted' =
        liveStage.status === 'attention' || liveStage.status === 'reversed'
          ? 'err'
          : liveStage.status === 'awaiting_approval' || liveStage.status === 'in_transit'
          ? 'warn'
          : liveStage.status === 'completed' || liveStage.status === 'nominal'
          ? 'ok'
          : 'muted';
      const shortTag =
        liveStage.status === 'completed' || liveStage.status === 'nominal'
          ? 'FLOWING'
          : liveStage.status === 'awaiting_approval'
          ? 'HOLD'
          : liveStage.status === 'in_transit'
          ? 'IN TRANSIT'
          : 'READY';
      return { metric: `${liveStage.activeCount} · ${shortTag}`, tone };
    }

    if (node.chain === 'lead_to_cash') {
      const c = chainHealth.lead_to_cash;
      return {
        metric: c.total > 0 ? `${c.total} run${c.total === 1 ? '' : 's'} · FLOWING` : 'READY',
        tone: c.total > 0 ? 'ok' : 'muted',
      };
    }
    if (node.chain === 'procure_to_pay') {
      const c = chainHealth.procure_to_pay;
      return {
        metric: c.total > 0 ? `${c.total} run${c.total === 1 ? '' : 's'} · FLOWING` : 'READY',
        tone: c.total > 0 ? 'ok' : 'muted',
      };
    }
    if (node.chain === 'hire_to_pay') {
      const c = chainHealth.hire_to_pay;
      return {
        metric: c.total > 0 ? `${c.total} run${c.total === 1 ? '' : 's'} · FLOWING` : 'READY',
        tone: c.total > 0 ? 'ok' : 'muted',
      };
    }
    const vouchers = overview?.summary?.postedVouchersCount ?? 0;
    return {
      metric: vouchers > 0 ? `${vouchers} GL POSTED` : 'GL READY',
      tone: vouchers > 0 ? 'ok' : 'muted',
    };
  };

  // D3-managed interactive lifecycle graph rendering (Swimlane DAG + Force-Directed + Zoom/Pan + Stagnation Halos)
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const palette = {
      surface: isDark ? '#0a0a0a' : '#ffffff',
      surfaceConnected: isDark ? '#171717' : '#fafafa',
      selectedFill: isDark ? '#ffffff' : '#0a0a0a',
      selectedText: isDark ? '#0a0a0a' : '#ffffff',
      selectedSubText: isDark ? '#525252' : '#d4d4d4',
      text: isDark ? '#fafafa' : '#0a0a0a',
      subtext: isDark ? '#a3a3a3' : '#525252',
      border: isDark ? '#404040' : '#d4d4d4',
      borderConnected: isDark ? '#737373' : '#737373',
      laneText: isDark ? '#a3a3a3' : '#525252',
      laneGuide: isDark ? '#262626' : '#e5e5e5',
      chainHex: isDark ? CHAIN_HEX_DARK : CHAIN_HEX_LIGHT,
      ok: isDark ? '#4ade80' : '#15803d',
      warn: isDark ? '#fbbf24' : '#d97706',
      err: isDark ? '#f87171' : '#dc2626',
    };

    const defs = svg.append('defs');
    const createMarker = (id: string, color: string) => {
      defs
        .append('marker')
        .attr('id', id)
        .attr('viewBox', '0 0 8 8')
        .attr('markerWidth', 7)
        .attr('markerHeight', 7)
        .attr('refX', 7)
        .attr('refY', 4)
        .attr('orient', 'auto')
        .append('path')
        .attr('d', 'M 0 1 L 7 4 L 0 7 z')
        .attr('fill', color);
    };

    createMarker('d3-arrow-l2c', palette.chainHex.lead_to_cash);
    createMarker('d3-arrow-p2p', palette.chainHex.procure_to_pay);
    createMarker('d3-arrow-h2p', palette.chainHex.hire_to_pay);
    createMarker('d3-arrow-cross', palette.chainHex.cross_chain);
    createMarker('d3-arrow-stagnant', palette.warn);
    createMarker('d3-arrow-critical', palette.err);

    const rootG = svg.append('g').attr('class', 'd3-graph-viewport');

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.65, 2.2])
      .on('zoom', (event) => {
        rootG.attr('transform', event.transform.toString());
        setZoomPercent(Math.round(event.transform.k * 100));
      });

    zoomBehaviorRef.current = zoom;
    svg.call(zoom);
    svg.call(zoom.transform, d3.zoomIdentity);

    // Swimlane horizontal lane guides in DAG mode
    if (layoutMode === 'dag') {
      const lanes = [
        { y: 24, label: '01 · Lead-to-Cash (CRM → CPQ → Sales Order & AR → GL)', lineY: 132 },
        { y: 148, label: '02 · Procure-to-Pay (Auto-PO → Warehouse STO/GRN → 3-Way Match → GL)', lineY: 256 },
        { y: 272, label: '03 · Hire-to-Pay (Onboarding → HR & Assets → Attendance/Payroll → GL)', lineY: null },
      ];
      const laneG = rootG.append('g').attr('class', 'd3-lanes');
      lanes.forEach((lane) => {
        laneG
          .append('text')
          .attr('x', 24)
          .attr('y', lane.y)
          .attr('fill', palette.laneText)
          .attr('font-size', 10.5)
          .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
          .text(lane.label);
        if (lane.lineY !== null) {
          laneG
            .append('line')
            .attr('x1', 20)
            .attr('x2', 640)
            .attr('y1', lane.lineY)
            .attr('y2', lane.lineY)
            .attr('stroke', palette.laneGuide)
            .attr('stroke-width', 1)
            .attr('stroke-dasharray', '3 5');
        }
      });
    }

    const simNodes: SimNode[] = DEPENDENCY_NODES.map((def) => ({
      def,
      x: def.x,
      y: def.y,
    }));
    const simNodeById = new Map(simNodes.map((n) => [n.def.id, n]));

    const simLinks: SimLink[] = DEPENDENCY_EDGES.map((def) => ({
      def,
      source: simNodeById.get(def.from)!,
      target: simNodeById.get(def.to)!,
    })).filter((l) => Boolean(l.source && l.target));

    const isNodeInScope = (def: DependencyNodeDef): boolean => {
      const scopeOk = chainScope === 'all' || def.chain === chainScope || def.chain === 'shared_gl';
      if (!scopeOk) return false;
      if (!stagnantOnly) return true;
      const stag = stagnationReport.nodeStagnation[def.id];
      return Boolean(stag?.isStagnant);
    };

    const isEdgeInScope = (edge: DependencyEdgeDef): boolean => {
      const edgeStag = stagnationReport.edgeStagnation[edge.id];
      if (stagnantOnly && !edgeStag?.isBlocked) return false;
      if (chainScope === 'all') return true;
      if (edge.chain === chainScope) return true;
      if (edge.chain === 'cross_chain') {
        const fromDef = nodeById[edge.from];
        const toDef = nodeById[edge.to];
        return fromDef?.chain === chainScope || toDef?.chain === chainScope;
      }
      return false;
    };

    const edgeGroup = rootG.append('g').attr('class', 'd3-edges');
    const edgePaths = edgeGroup
      .selectAll<SVGPathElement, SimLink>('path')
      .data(simLinks, (d) => d.def.id)
      .join('path')
      .attr('data-edge-id', (d) => d.def.id)
      .attr('fill', 'none')
      .attr('stroke', (d) => {
        const eStag = stagnationReport.edgeStagnation[d.def.id];
        if (eStag?.severity === 'critical') return palette.err;
        if (eStag?.severity === 'stagnant') return palette.warn;
        return palette.chainHex[d.def.chain];
      })
      .attr('stroke-width', (d) => {
        const eStag = stagnationReport.edgeStagnation[d.def.id];
        const touchesSelected =
          d.def.from === selectedNode.id || d.def.to === selectedNode.id;
        if (eStag?.isBlocked) return 2.5;
        return touchesSelected ? 2.25 : 1.5;
      })
      .attr('stroke-dasharray', (d) => {
        const eStag = stagnationReport.edgeStagnation[d.def.id];
        if (eStag?.isBlocked) return '7 4';
        return d.def.dashed ? '5 4' : null;
      })
      .attr('marker-end', (d) => {
        const eStag = stagnationReport.edgeStagnation[d.def.id];
        if (eStag?.severity === 'critical') return 'url(#d3-arrow-critical)';
        if (eStag?.severity === 'stagnant') return 'url(#d3-arrow-stagnant)';
        if (d.def.chain === 'lead_to_cash') return 'url(#d3-arrow-l2c)';
        if (d.def.chain === 'procure_to_pay') return 'url(#d3-arrow-p2p)';
        if (d.def.chain === 'hire_to_pay') return 'url(#d3-arrow-h2p)';
        return 'url(#d3-arrow-cross)';
      })
      .attr('opacity', (d) => {
        if (!isEdgeInScope(d.def)) return 0.16;
        const eStag = stagnationReport.edgeStagnation[d.def.id];
        const touchesSelected =
          d.def.from === selectedNode.id || d.def.to === selectedNode.id;
        return eStag?.isBlocked || touchesSelected ? 1 : 0.78;
      });

    edgePaths
      .append('title')
      .text((d) => `${d.def.contract} — ${d.def.policy}`);

    const nodeGroup = rootG.append('g').attr('class', 'd3-nodes');
    const nodeEnter = nodeGroup
      .selectAll<SVGGElement, SimNode>('g.d3-node')
      .data(simNodes, (d) => d.def.id)
      .join('g')
      .attr('class', 'd3-node')
      .attr('data-testid', (d) => `dep-node-${d.def.id}`)
      .attr('data-stagnant', (d) =>
        stagnationReport.nodeStagnation[d.def.id]?.isStagnant ? 'true' : 'false'
      )
      .style('cursor', layoutMode === 'force' ? 'grab' : 'pointer')
      .attr('opacity', (d) => (isNodeInScope(d.def) ? 1 : 0.25))
      .on('click', (_event, d) => {
        handleSelectNode(d.def.id);
        if (d.def.chain !== 'shared_gl') {
          onSelectChain(d.def.chain);
        }
      });

    nodeEnter.each(function (d) {
      const g = d3.select(this);
      const def = d.def;
      const isSelected = def.id === selectedNode.id;
      const isFresh = highlightedNodeId === def.id;
      const isConnected =
        selectedNode.upstreamIds.includes(def.id) ||
        selectedNode.downstreamIds.includes(def.id);
      const stag = stagnationReport.nodeStagnation[def.id];
      const metricInfo = getNodeMetric(def);

      // Outer dashed SLA stagnation halo for stagnant / critical workflows
      if (stag?.isStagnant) {
        g.append('rect')
          .attr('x', -5)
          .attr('y', -5)
          .attr('width', def.width + 10)
          .attr('height', def.height + 10)
          .attr('rx', 11)
          .attr('fill', stag.severity === 'critical' ? palette.err : palette.warn)
          .attr('fill-opacity', isDark ? 0.14 : 0.08)
          .attr('stroke', stag.severity === 'critical' ? palette.err : palette.warn)
          .attr('stroke-width', 1.75)
          .attr('stroke-dasharray', '5 3');
      }

      const strokeColor = isSelected
        ? palette.selectedFill
        : stag?.severity === 'critical'
        ? palette.err
        : stag?.severity === 'stagnant'
        ? palette.warn
        : isFresh
        ? palette.ok
        : isConnected
        ? palette.borderConnected
        : palette.border;

      g.append('rect')
        .attr('x', 0)
        .attr('y', 0)
        .attr('width', def.width)
        .attr('height', def.height)
        .attr('rx', 8)
        .attr('fill', isSelected ? palette.selectedFill : isConnected ? palette.surfaceConnected : palette.surface)
        .attr('stroke', strokeColor)
        .attr('stroke-width', isSelected || stag?.isStagnant || isFresh ? 2 : 1.25);

      // Chain / Stagnation semantic indicator circle
      const dotColor =
        stag?.severity === 'critical'
          ? palette.err
          : stag?.severity === 'stagnant'
          ? palette.warn
          : isSelected
          ? palette.ok
          : def.chain === 'shared_gl'
          ? palette.text
          : palette.chainHex[def.chain];

      g.append('circle')
        .attr('cx', 14)
        .attr('cy', 18)
        .attr('r', 3.5)
        .attr('fill', dotColor);

      // Node Label
      g.append('text')
        .attr('x', 24)
        .attr('y', 22)
        .attr('fill', isSelected ? palette.selectedText : palette.text)
        .attr('font-size', 11.5)
        .attr('font-weight', 600)
        .text(def.label);

      // Sublabel
      g.append('text')
        .attr('x', 12)
        .attr('y', 39)
        .attr('fill', isSelected ? palette.selectedSubText : palette.subtext)
        .attr('font-size', 10)
        .text(def.sublabel);

      // Live / Stagnation status telemetry text
      const metricFill =
        metricInfo.tone === 'err'
          ? isSelected
            ? isDark
              ? '#b91c1c'
              : '#fca5a5'
            : palette.err
          : metricInfo.tone === 'warn'
          ? isSelected
            ? isDark
              ? '#b45309'
              : '#fcd34d'
            : palette.warn
          : metricInfo.tone === 'ok'
          ? isSelected
            ? isDark
              ? '#15803d'
              : '#86efac'
            : palette.ok
          : isSelected
          ? palette.selectedSubText
          : palette.subtext;

      g.append('text')
        .attr('x', 12)
        .attr('y', def.height - 11)
        .attr('fill', metricFill)
        .attr('font-size', 10)
        .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .attr('font-weight', stag?.isStagnant ? 700 : 500)
        .text(metricInfo.metric);
    });

    const renderPositions = () => {
      nodeEnter.attr('transform', (d) => `translate(${d.x}, ${d.y})`);
      edgePaths.attr('d', (d) => computeD3EdgePath(d.source, d.target, d.def, layoutMode));
    };

    renderPositions();

    let simulation: d3.Simulation<SimNode, SimLink> | null = null;
    if (layoutMode === 'force') {
      simulation = d3
        .forceSimulation<SimNode>(simNodes)
        .force(
          'link',
          d3
            .forceLink<SimNode, SimLink>(simLinks)
            .id((d) => d.def.id)
            .distance((l) => (l.def.dashed ? 175 : 210))
            .strength((l) => (l.def.dashed ? 0.25 : 0.7))
        )
        .force('charge', d3.forceManyBody().strength(-520))
        .force(
          'collide',
          d3.forceCollide<SimNode>().radius((d) => Math.max(d.def.width, d.def.height) * 0.58)
        )
        .force('x', d3.forceX<SimNode>((d) => d.def.x).strength(0.32))
        .force('y', d3.forceY<SimNode>((d) => d.def.y).strength(0.32))
        .on('tick', () => {
          simNodes.forEach((n) => {
            n.x = Math.max(12, Math.min(GRAPH_WIDTH - n.def.width - 12, n.x));
            n.y = Math.max(12, Math.min(GRAPH_HEIGHT - n.def.height - 12, n.y));
          });
          renderPositions();
        });

      const drag = d3
        .drag<SVGGElement, SimNode>()
        .on('start', (event, d) => {
          if (!event.active && simulation) simulation.alphaTarget(0.25).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on('drag', (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d) => {
          if (!event.active && simulation) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        });

      nodeEnter.call(drag);
    }

    return () => {
      if (simulation) simulation.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    chainScope,
    layoutMode,
    stagnantOnly,
    selectedNode.id,
    highlightedNodeId,
    stagnationReport,
    liveStageByTopologyNode,
    chainHealth,
    isDark,
  ]);

  const handleZoomBy = (factor: number) => {
    const svgEl = svgRef.current;
    const zoom = zoomBehaviorRef.current;
    if (!svgEl || !zoom) return;
    d3.select(svgEl).transition().duration(180).call(zoom.scaleBy, factor);
  };

  const handleResetZoom = () => {
    const svgEl = svgRef.current;
    const zoom = zoomBehaviorRef.current;
    if (!svgEl || !zoom) return;
    d3.select(svgEl).transition().duration(180).call(zoom.transform, d3.zoomIdentity);
  };

  const visibleEdges = useMemo(
    () =>
      DEPENDENCY_EDGES.filter((e) => {
        if (stagnantOnly && !stagnationReport.edgeStagnation[e.id]?.isBlocked) return false;
        if (chainScope === 'all') return true;
        if (e.chain === chainScope) return true;
        if (e.chain === 'cross_chain') {
          const fromNode = nodeById[e.from];
          const toNode = nodeById[e.to];
          return fromNode?.chain === chainScope || toNode?.chain === chainScope;
        }
        return false;
      }),
    [chainScope, stagnantOnly, stagnationReport.edgeStagnation, nodeById]
  );

  return (
    <section
      data-testid="cross-functional-dependency-map"
      className={`rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden ${
        revalidating ? 'workspace-shimmer-surface' : ''
      }`}
    >
      {/* Header & Interactive D3 Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-neutral-500 shrink-0" />
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              D3 Lifecycle Dependency Graph &amp; Stagnant Workflow Monitor
            </h2>
          </div>
          <div
            data-testid="dep-stagnant-summary"
            className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400"
          >
            <span>Lead-to-Cash, Procure-to-Pay &amp; Hire-to-Pay lifecycle topology</span>
            <span aria-hidden="true">·</span>
            {stagnationReport.summary.totalStagnantItems > 0 ? (
              <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {stagnationReport.summary.totalStagnantItems} stagnant workflow
                {stagnationReport.summary.totalStagnantItems === 1 ? '' : 's'} across{' '}
                {stagnationReport.summary.totalStagnantNodes} stage
                {stagnationReport.summary.totalStagnantNodes === 1 ? '' : 's'}
                {stagnationReport.summary.criticalCount > 0
                  ? ` (${stagnationReport.summary.criticalCount} critical)`
                  : ''}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Zero stagnant workflows
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Chain Scope Segmented Filter */}
          <div
            className="flex flex-wrap items-center gap-1 p-0.5 rounded-md bg-neutral-200/60 dark:bg-neutral-800/70"
            role="group"
            aria-label="Filter dependency topology by value chain"
          >
            {(
              [
                { id: 'all', label: 'All Chains' },
                { id: 'lead_to_cash', label: 'Lead-to-Cash' },
                { id: 'procure_to_pay', label: 'Procure-to-Pay' },
                { id: 'hire_to_pay', label: 'Hire-to-Pay' },
              ] as const
            ).map((scope) => {
              const active = chainScope === scope.id;
              return (
                <button
                  key={scope.id}
                  type="button"
                  data-testid={`dep-scope-${scope.id}`}
                  onClick={() => {
                    setChainScope(scope.id);
                    if (scope.id !== 'all') {
                      onSelectChain(scope.id);
                    }
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {scope.label}
                </button>
              );
            })}
          </div>

          {/* D3 Layout Mode Switcher */}
          <div
            className="flex items-center gap-1 p-0.5 rounded-md bg-neutral-200/60 dark:bg-neutral-800/70"
            role="group"
            aria-label="D3 graph layout mode"
          >
            <button
              type="button"
              data-testid="dep-layout-dag"
              onClick={() => setLayoutMode('dag')}
              className={`px-2 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                layoutMode === 'dag'
                  ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Lifecycle DAG
            </button>
            <button
              type="button"
              data-testid="dep-layout-force"
              onClick={() => setLayoutMode('force')}
              className={`px-2 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                layoutMode === 'force'
                  ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              Force Graph
            </button>
          </div>
        </div>
      </div>

      {/* Secondary Toolbar: Stagnation Threshold, Spotlight Toggle & D3 Zoom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-testid="dep-stagnant-only-toggle"
            onClick={() => setStagnantOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              stagnantOnly
                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-900'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {stagnantOnly ? 'Showing Stagnant Only' : 'Spotlight Stagnant'}
            </span>
            <span className="font-mono tabular-nums">
              ({stagnationReport.summary.totalStagnantItems})
            </span>
          </button>

          <label className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">SLA Threshold:</span>
            <select
              aria-label="Stagnation SLA threshold"
              value={stagnationThresholdMin}
              onChange={(e) => setStagnationThresholdMin(Number(e.target.value))}
              className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-neutral-100"
            >
              <option value={0}>All Active Holds</option>
              <option value={15}>&gt; 15 min dwell</option>
              <option value={60}>&gt; 1 hour dwell</option>
              <option value={1440}>&gt; 24 hours dwell</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
          <span className="tabular-nums mr-1">{zoomPercent}%</span>
          <button
            type="button"
            onClick={() => handleZoomBy(0.85)}
            aria-label="Zoom out dependency graph"
            className="p-1.5 rounded border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoomBy(1.18)}
            aria-label="Zoom in dependency graph"
            className="p-1.5 rounded border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetZoom}
            aria-label="Reset dependency graph zoom"
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            Fit
          </button>
        </div>
      </div>

      {/* Main Split: D3 Interactive Dependency Canvas + Node & Stagnation Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-neutral-200 dark:divide-neutral-800">
        {/* Left: D3 Graph Canvas */}
        <div className="xl:col-span-8 p-4 overflow-x-auto">
          <div className="min-w-[820px]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mb-2">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-600 dark:bg-sky-400" />
                  Lead-to-Cash
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-400" />
                  Procure-to-Pay
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                  Hire-to-Pay
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                  <span className="w-3.5 h-2 rounded-xs border border-dashed border-amber-600 dark:border-amber-400" />
                  Stagnant / Held
                </span>
                <span className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-400">
                  <span className="w-3.5 h-2 rounded-xs border border-dashed border-red-600 dark:border-red-400" />
                  Critical / Stalled
                </span>
              </div>
              <span>
                {layoutMode === 'force'
                  ? 'Drag nodes or scroll to zoom'
                  : 'Scroll to zoom · Click any stage to inspect'}
              </span>
            </div>

            <div className="relative rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 overflow-hidden">
              <svg
                ref={svgRef}
                data-testid="d3-dependency-svg"
                viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
                className="w-full h-auto block select-none"
                role="img"
                aria-label="D3 interactive lifecycle dependency graph for Lead-to-Cash, Procure-to-Pay, and Hire-to-Pay with stagnant workflow highlighting"
              />
            </div>
          </div>
        </div>

        {/* Right: Selected Stage & Stagnation Remediation Inspector */}
        <div className="xl:col-span-4 p-4 space-y-4">
          <div className="pb-3 border-b border-neutral-200 dark:border-neutral-800 space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              <span className={`w-2 h-2 rounded-full ${CHAIN_DOT_CLASSES[selectedNode.chain]}`} />
              <span>{selectedNode.chain.replace(/_/g, '-')}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedNode.moduleId}</span>
            </div>
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              {selectedNode.label}
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              {selectedNode.guardrail}
            </p>
            {selectedLiveStage && (
              <div className="pt-1 text-[11px] font-mono text-neutral-700 dark:text-neutral-300">
                Live State: <span className="font-semibold">{selectedLiveStage.statusLabel}</span> ·{' '}
                {selectedLiveStage.lastSummary}
              </div>
            )}
          </div>

          {/* Stagnant Workflow Diagnostics & Remediation */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              <span>STAGNATION DIAGNOSTICS</span>
              <span
                className={
                  selectedStagnation?.severity === 'critical'
                    ? 'text-red-700 dark:text-red-400 font-semibold'
                    : selectedStagnation?.severity === 'stagnant'
                    ? 'text-amber-700 dark:text-amber-400 font-semibold'
                    : 'text-emerald-700 dark:text-emerald-400'
                }
              >
                {selectedStagnation?.badgeText || 'NOMINAL'}
              </span>
            </div>

            {selectedStagnation && selectedStagnation.items.length > 0 ? (
              <div className="space-y-2">
                {selectedStagnation.items.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-neutral-950 dark:text-white leading-snug">
                        {item.label}
                      </span>
                      <span
                        className={`font-mono text-[11px] tabular-nums shrink-0 ${
                          item.severity === 'critical'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {item.ageLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      {item.detail}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {item.kind === 'saga_hold' && item.sagaId && onApproveSaga && (
                        <button
                          type="button"
                          onClick={() => onApproveSaga(item.sagaId!)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-medium cursor-pointer"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          Approve &amp; Release
                        </button>
                      )}
                      {item.kind === 'sto_in_transit' && item.transferId && onReceiveSto && (
                        <button
                          type="button"
                          onClick={() => onReceiveSto(item.transferId!)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-medium cursor-pointer"
                        >
                          <Truck className="w-3 h-3" />
                          Confirm Receipt
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                No stagnant workflows detected at this stage under the active SLA threshold.
              </div>
            )}
          </div>

          <div className="space-y-3 text-xs pt-2 border-t border-neutral-200 dark:border-neutral-800">
            <div>
              <div className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 mb-1.5">
                UPSTREAM PREREQUISITES ({selectedNode.upstreamIds.length})
              </div>
              {selectedNode.upstreamIds.length === 0 ? (
                <div className="text-neutral-500 dark:text-neutral-400">
                  Entry trigger node — initiates cross-functional workflow.
                </div>
              ) : (
                <div className="space-y-1">
                  {selectedNode.upstreamIds.map((uid) => {
                    const up = nodeById[uid];
                    if (!up) return null;
                    const upStag = stagnationReport.nodeStagnation[uid];
                    return (
                      <button
                        key={uid}
                        type="button"
                        onClick={() => handleSelectNode(uid)}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900 text-left cursor-pointer"
                      >
                        <span className="font-medium">{up.label}</span>
                        <span
                          className={`font-mono text-[11px] ${
                            upStag?.isStagnant
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-neutral-500'
                          }`}
                        >
                          {upStag?.isStagnant ? `${upStag.stagnantCount} stagnant` : up.moduleId}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <div className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 mb-1.5">
                DOWNSTREAM CONSUMERS ({selectedNode.downstreamIds.length})
              </div>
              {selectedNode.downstreamIds.length === 0 ? (
                <div className="text-neutral-500 dark:text-neutral-400">
                  Terminal double-entry authority — posts immutable GL vouchers &amp; WAL audit records.
                </div>
              ) : (
                <div className="space-y-1">
                  {selectedNode.downstreamIds.map((did) => {
                    const dn = nodeById[did];
                    if (!dn) return null;
                    const dnStag = stagnationReport.nodeStagnation[did];
                    return (
                      <button
                        key={did}
                        type="button"
                        onClick={() => handleSelectNode(did)}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900 text-left cursor-pointer"
                      >
                        <span className="font-medium">{dn.label}</span>
                        <span
                          className={`font-mono text-[11px] ${
                            dnStag?.isStagnant
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-neutral-500'
                          }`}
                        >
                          {dnStag?.isStagnant ? `${dnStag.stagnantCount} stagnant` : dn.moduleId}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center gap-2">
            {onNavigateModule && (
              <button
                type="button"
                onClick={() => onNavigateModule(selectedNode.moduleId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium cursor-pointer"
              >
                Open {selectedNode.moduleId}
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
            {selectedNode.chain !== 'shared_gl' && activeChain !== selectedNode.chain && (
              <button
                type="button"
                onClick={() => onSelectChain(selectedNode.chain as CrossFunctionalChainId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-medium cursor-pointer"
              >
                <Play className="w-3 h-3" />
                Focus Launcher
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Compact Dependency Contract & Stagnation Table */}
      <div className="border-t border-neutral-200 dark:border-neutral-800 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 bg-neutral-50/70 dark:bg-neutral-900/40">
              <th className="py-2 px-3 font-medium">Dependency Handoff</th>
              <th className="py-2 px-3 font-medium">Event / Data Contract</th>
              <th className="py-2 px-3 font-medium">Guardrail &amp; Hold Policy</th>
              <th className="py-2 px-3 font-medium text-right">Flow State</th>
            </tr>
          </thead>
          <tbody>
            {visibleEdges.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="py-4 px-3 text-center text-neutral-500 dark:text-neutral-400"
                >
                  No blocked dependency handoffs match the current stagnation filter.
                </td>
              </tr>
            ) : (
              visibleEdges.map((edge) => {
                const fromNode = nodeById[edge.from];
                const toNode = nodeById[edge.to];
                const edgeStag = stagnationReport.edgeStagnation[edge.id];
                const chainKey =
                  edge.chain === 'cross_chain'
                    ? (fromNode?.chain as Exclude<DependencyChainScope, 'all'>)
                    : edge.chain;
                const stats = chainHealth[chainKey] || { total: 0, holds: 0, failed: 0, vouchers: 0 };

                return (
                  <tr
                    key={edge.id}
                    onClick={() => handleSelectNode(edge.from)}
                    className="border-b border-neutral-100 dark:border-neutral-900 last:border-0 hover:bg-neutral-50 dark:hover:bg-neutral-900/40 cursor-pointer"
                  >
                    <td className="py-2 px-3 whitespace-nowrap font-medium text-neutral-900 dark:text-neutral-100">
                      <span className="inline-flex items-center gap-1.5">
                        <span>{fromNode?.label}</span>
                        <ArrowRight className="w-3 h-3 text-neutral-400 shrink-0" />
                        <span>{toNode?.label}</span>
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] text-neutral-700 dark:text-neutral-300">
                      {edge.contract}
                    </td>
                    <td className="py-2 px-3 text-neutral-600 dark:text-neutral-400">
                      {edge.policy}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap font-mono text-[11px] tabular-nums">
                      {edgeStag?.severity === 'critical' ? (
                        <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-semibold">
                          <ShieldAlert className="w-3 h-3" />
                          stalled · critical
                        </span>
                      ) : edgeStag?.severity === 'stagnant' ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                          <AlertTriangle className="w-3 h-3" />
                          stagnant · held
                        </span>
                      ) : stats.total > 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <ShieldCheck className="w-3 h-3" />
                          {stats.total} flowing
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-neutral-500 dark:text-neutral-400">
                          <Layers className="w-3 h-3" />
                          ready
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
