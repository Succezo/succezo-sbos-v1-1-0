import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Award,
  Check,
  CheckCircle2,
  Compass,
  Crown,
  Lock,
  Package,
  Plus,
  Sparkles,
  Target,
} from 'lucide-react';
import { OrderItem } from '../types';
import { LoyaltyTier, LoyaltyTierInfo, TIER_PERKS } from '../utils/loyaltyRewards';

interface TierMilestonePackChartProps {
  orders: OrderItem[];
  loyalty: LoyaltyTierInfo;
  isBiometricVerified: boolean;
  formatPrice: (amount: number) => string;
  onRequestUnlockBiometrics?: () => void;
  onRequestConsultation?: (interest?: string) => void;
}

type PackViewMode = 'next_tier' | 'full_ladder';

type PackNodeKind =
  | 'root'
  | 'cluster_orders'
  | 'cluster_credits'
  | 'cluster_gap'
  | 'tier_band'
  | 'order'
  | 'credit'
  | 'gap';

interface PackDatum {
  id: string;
  name: string;
  shortLabel: string;
  kind: PackNodeKind;
  value?: number;
  actualPoints?: number;
  amount?: number;
  status?: string;
  date?: string;
  tierName?: LoyaltyTier;
  tierThreshold?: number;
  unlocked?: boolean;
  subtitle?: string;
  children?: PackDatum[];
}

const TIER_LADDER: { tier: LoyaltyTier; threshold: number; color: string }[] = [
  { tier: 'Bronze', threshold: 0, color: '#D97706' },
  { tier: 'Silver', threshold: 1000, color: '#64748B' },
  { tier: 'Gold', threshold: 5000, color: '#D97706' },
  { tier: 'Platinum', threshold: 15000, color: '#6366F1' },
];

const SVG_WIDTH = 620;
const SVG_HEIGHT = 380;

export const TierMilestonePackChart: React.FC<TierMilestonePackChartProps> = ({
  orders,
  loyalty,
  isBiometricVerified,
  formatPrice,
  onRequestUnlockBiometrics,
  onRequestConsultation,
}) => {
  const [viewMode, setViewMode] = useState<PackViewMode>('next_tier');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredTierOverride, setHoveredTierOverride] = useState<LoyaltyTier | null>(null);
  const [hoverPointer, setHoverPointer] = useState<{ leftPct: number; topPct: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const nextTargetLabel = loyalty.nextTier
    ? `${loyalty.nextTier} (${loyalty.nextTierPoints?.toLocaleString()} pts)`
    : 'Platinum Apex';
  const targetPointCap = loyalty.nextTierPoints || Math.max(15000, loyalty.totalPoints);

  const hierarchyData = useMemo<PackDatum>(() => {
    const orderLeaves: PackDatum[] = orders.map((ord, idx) => {
      const amount = Number(ord.total) || 0;
      const pts = Math.max(1, Math.round(amount / 100));
      return {
        id: `ord-${ord.id || idx}`,
        name: ord.orderNumber || `Order ${idx + 1}`,
        shortLabel: (ord.orderNumber || `ORD-${idx + 1}`).replace(/^#/, ''),
        kind: 'order',
        value: Math.max(80, pts),
        actualPoints: pts,
        amount,
        status: ord.status || 'processing',
        date: ord.createdAt || 'Recent',
        subtitle:
          ord.items && ord.items.length > 0
            ? `${ord.items[0].title}${ord.items.length > 1 ? ` +${ord.items.length - 1}` : ''}`
            : 'Verified Acquisition',
      };
    });

    const interactionEntries = loyalty.pointsHistory.filter((item) => item.type !== 'purchase');
    const creditLeaves: PackDatum[] = interactionEntries.map((entry, idx) => ({
      id: `cred-${entry.id || idx}`,
      name: entry.description,
      shortLabel: entry.description.split(' ').slice(0, 2).join(' '),
      kind: 'credit',
      value: Math.max(55, entry.points),
      actualPoints: entry.points,
      date: entry.date,
      subtitle: 'Atelier & Salon Patronage Credit',
    }));

    if (viewMode === 'next_tier') {
      const children: PackDatum[] = [];

      if (orderLeaves.length > 0) {
        children.push({
          id: 'cluster-orders',
          name: 'Order History',
          shortLabel: 'Orders',
          kind: 'cluster_orders',
          subtitle: `${orderLeaves.length} verified acquisition${orderLeaves.length === 1 ? '' : 's'}`,
          children: orderLeaves,
        });
      }

      if (creditLeaves.length > 0) {
        children.push({
          id: 'cluster-credits',
          name: 'Patronage Credits',
          shortLabel: 'Credits',
          kind: 'cluster_credits',
          subtitle: `${loyalty.interactionPoints.toLocaleString()} interaction pts`,
          children: creditLeaves,
        });
      }

      if (loyalty.nextTier && loyalty.pointsToNextTier > 0) {
        children.push({
          id: 'gap-next-tier',
          name: `Remaining to ${loyalty.nextTier}`,
          shortLabel: `-${loyalty.pointsToNextTier.toLocaleString()} pts`,
          kind: 'gap',
          value: Math.max(120, loyalty.pointsToNextTier),
          actualPoints: loyalty.pointsToNextTier,
          tierName: loyalty.nextTier,
          tierThreshold: loyalty.nextTierPoints || undefined,
          subtitle: `${loyalty.pointsToNextTier.toLocaleString()} pts needed to unlock ${loyalty.nextTier}`,
        });
      }

      if (children.length === 0) {
        children.push({
          id: 'gap-initial',
          name: 'Progress to Silver',
          shortLabel: '1,000 pts',
          kind: 'gap',
          value: 1000,
          actualPoints: 1000,
          tierName: 'Silver',
          tierThreshold: 1000,
          subtitle: 'Initiate an acquisition to begin filling your tier orbit.',
        });
      }

      return {
        id: 'root-next-tier',
        name: loyalty.nextTier ? `Path to ${loyalty.nextTier}` : 'Platinum Imperial Orbit',
        shortLabel: loyalty.tier,
        kind: 'root',
        subtitle: `${loyalty.totalPoints.toLocaleString()} / ${targetPointCap.toLocaleString()} pts`,
        children,
      };
    }

    // Full Tier Ladder mode: group order history + milestones across Bronze -> Silver -> Gold -> Platinum
    let runningPoints = loyalty.interactionPoints;
    const tierBuckets: Record<LoyaltyTier, PackDatum[]> = {
      Bronze: [...creditLeaves],
      Silver: [],
      Gold: [],
      Platinum: [],
    };

    orderLeaves.forEach((leaf) => {
      runningPoints += leaf.actualPoints || 0;
      if (runningPoints >= 15000) tierBuckets.Platinum.push(leaf);
      else if (runningPoints >= 5000) tierBuckets.Gold.push(leaf);
      else if (runningPoints >= 1000) tierBuckets.Silver.push(leaf);
      else tierBuckets.Bronze.push(leaf);
    });

    const ladderClusters: PackDatum[] = TIER_LADDER.map((t) => {
      const unlocked = loyalty.totalPoints >= t.threshold;
      const bucketChildren = [...tierBuckets[t.tier]];
      if (!unlocked) {
        const deficit = Math.max(150, t.threshold - loyalty.totalPoints);
        bucketChildren.push({
          id: `gap-${t.tier.toLowerCase()}`,
          name: `${t.tier} Milestone Target`,
          shortLabel: `${t.threshold.toLocaleString()} pts`,
          kind: 'gap',
          value: deficit,
          actualPoints: deficit,
          tierName: t.tier,
          tierThreshold: t.threshold,
          subtitle: `${deficit.toLocaleString()} pts remaining from current balance`,
        });
      } else if (bucketChildren.length === 0) {
        bucketChildren.push({
          id: `unlocked-${t.tier.toLowerCase()}`,
          name: `${t.tier} Threshold Cleared`,
          shortLabel: `${t.tier} Unlocked`,
          kind: 'credit',
          value: Math.max(120, t.threshold || 250),
          actualPoints: t.threshold,
          subtitle: `Milestone achieved at ${t.threshold.toLocaleString()} pts`,
        });
      }

      return {
        id: `band-${t.tier.toLowerCase()}`,
        name: `${t.tier} Tier`,
        shortLabel: t.tier,
        kind: 'tier_band',
        tierName: t.tier,
        tierThreshold: t.threshold,
        unlocked,
        subtitle: unlocked
          ? `Achieved · ${t.threshold.toLocaleString()}+ pts`
          : `Unlocks at ${t.threshold.toLocaleString()} pts`,
        children: bucketChildren,
      };
    });

    return {
      id: 'root-full-ladder',
      name: 'Complete Tier Milestone Architecture',
      shortLabel: 'All Tiers',
      kind: 'root',
      subtitle: `${loyalty.totalPoints.toLocaleString()} cumulative pts across 4 tiers`,
      children: ladderClusters,
    };
  }, [orders, loyalty, viewMode, targetPointCap]);

  const packedNodes = useMemo(() => {
    const root = d3
      .hierarchy<PackDatum>(hierarchyData)
      .sum((d) => (d.children && d.children.length > 0 ? 0 : d.value || 0))
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    const pack = d3
      .pack<PackDatum>()
      .size([SVG_WIDTH - 16, SVG_HEIGHT - 16])
      .padding((node) => (node.depth === 0 ? 14 : node.depth === 1 ? 8 : 5));

    const laidOut = pack(root);
    return laidOut.descendants();
  }, [hierarchyData]);

  // Smooth D3 enter/update transitions when switching views or receiving updated orders
  useEffect(() => {
    if (!svgRef.current) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const svg = d3.select(svgRef.current);
    const groups = svg.selectAll<SVGGElement, unknown>('g[data-pack-node="true"]');

    if (prefersReducedMotion) {
      groups.attr('opacity', 1);
      return;
    }

    groups
      .attr('opacity', 0.45)
      .transition()
      .duration(260)
      .ease(d3.easeCubicOut)
      .attr('opacity', 1);
  }, [viewMode, orders.length, loyalty.totalPoints]);

  const leafAndClusterNodes = useMemo(
    () => packedNodes.filter((n) => n.depth > 0),
    [packedNodes]
  );

  const activeNode = useMemo(() => {
    const targetId = hoveredNodeId || selectedNodeId;
    if (targetId) {
      const found = packedNodes.find((n) => n.data.id === targetId);
      if (found) return found;
    }
    // Default selection: first order leaf, or remaining gap, or root
    return (
      packedNodes.find((n) => n.data.kind === 'order') ||
      packedNodes.find((n) => n.data.kind === 'gap') ||
      packedNodes[0]
    );
  }, [hoveredNodeId, selectedNodeId, packedNodes]);

  const hoveredNode = useMemo(() => {
    if (!hoveredNodeId) return null;
    return packedNodes.find((n) => n.data.id === hoveredNodeId) || null;
  }, [hoveredNodeId, packedNodes]);

  const resolvedInspectedTier: LoyaltyTier = useMemo(() => {
    if (hoveredTierOverride) return hoveredTierOverride;
    const node = hoveredNode || activeNode;
    if (node?.data.tierName) return node.data.tierName;
    return loyalty.tier;
  }, [hoveredTierOverride, hoveredNode, activeNode, loyalty.tier]);

  const inspectedTierUnlocked = useMemo(() => {
    const entry = TIER_LADDER.find((t) => t.tier === resolvedInspectedTier);
    return loyalty.totalPoints >= (entry?.threshold ?? 0);
  }, [resolvedInspectedTier, loyalty.totalPoints]);

  const inspectedTierPerks = useMemo(
    () => TIER_PERKS[resolvedInspectedTier] || loyalty.perks,
    [resolvedInspectedTier, loyalty.perks]
  );

  const totalOrderPoints = useMemo(
    () =>
      orders.reduce(
        (sum, ord) => sum + Math.max(0, Math.round((Number(ord.total) || 0) / 100)),
        0
      ),
    [orders]
  );

  const getCircleAppearance = (kind: PackNodeKind, unlocked?: boolean, status?: string) => {
    switch (kind) {
      case 'cluster_orders':
        return 'fill-amber-500/8 dark:fill-amber-400/10 stroke-amber-500/45 dark:stroke-amber-400/40';
      case 'cluster_credits':
        return 'fill-emerald-500/8 dark:fill-emerald-400/10 stroke-emerald-500/40 dark:stroke-emerald-400/35';
      case 'tier_band':
        return unlocked
          ? 'fill-amber-500/10 dark:fill-amber-400/10 stroke-amber-500/50 dark:stroke-amber-400/45'
          : 'fill-neutral-200/40 dark:fill-neutral-800/40 stroke-neutral-300 dark:stroke-neutral-700';
      case 'order':
        if (status === 'fulfilled') {
          return 'fill-amber-500/20 dark:fill-amber-400/25 stroke-amber-600 dark:stroke-amber-400';
        }
        return 'fill-amber-500/12 dark:fill-amber-400/15 stroke-amber-500/80 dark:stroke-amber-400/75';
      case 'credit':
        return 'fill-emerald-500/15 dark:fill-emerald-400/20 stroke-emerald-600 dark:stroke-emerald-400';
      case 'gap':
        return 'fill-neutral-200/50 dark:fill-neutral-900/70 stroke-neutral-400 dark:stroke-neutral-600';
      default:
        return 'fill-transparent stroke-neutral-300 dark:stroke-neutral-800';
    }
  };

  return (
    <section
      aria-label="Tier Milestone Visual Progression Tracker"
      className="border border-neutral-200 dark:border-neutral-800 rounded-lg bg-neutral-50 dark:bg-neutral-900/40 overflow-hidden"
    >
      {/* Tracker Header */}
      <div className="px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h4 className="text-xs sm:text-sm font-semibold text-neutral-950 dark:text-neutral-100">
              Tier Milestone Visual Progression Tracker
            </h4>
          </div>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
            Circle-packed point density from {orders.length} order{orders.length === 1 ? '' : 's'} toward{' '}
            <span className="font-mono font-semibold text-neutral-900 dark:text-neutral-200">
              {nextTargetLabel}
            </span>
          </p>
        </div>

        {/* Segmented Mode Control */}
        <div
          role="tablist"
          aria-label="Tier Milestone Visualization Mode"
          className="inline-flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md text-[11px] font-mono shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'next_tier'}
            onClick={() => {
              setViewMode('next_tier');
              setSelectedNodeId(null);
            }}
            className={`px-3 py-1 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'next_tier'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            Next Tier Orbit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'full_ladder'}
            onClick={() => {
              setViewMode('full_ladder');
              setSelectedNodeId(null);
            }}
            className={`px-3 py-1 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'full_ladder'
                ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
            }`}
          >
            Full Tier Ladder
          </button>
        </div>
      </div>

      {/* Main Split: D3 Circle-Pack Canvas + Milestone Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: D3 Circle-Pack SVG Viewport */}
        <div className="lg:col-span-7 p-4 flex flex-col items-center justify-center bg-white/70 dark:bg-neutral-950/60 border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-neutral-800">
          <div className="relative w-full max-w-[620px]">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              className="w-full h-auto select-none overflow-visible"
              role="img"
              aria-label={`D3 circle-pack chart showing ${loyalty.progressPercent}% progress from ${loyalty.tier} toward ${loyalty.nextTier || 'Platinum'}`}
            >
              {/* Outer Orbit Boundary (Current Tier Orbit Hover Target) */}
              {packedNodes[0] && (
                <g
                  transform="translate(8,8)"
                  onMouseEnter={() => {
                    setHoveredNodeId(packedNodes[0].data.id);
                    setHoveredTierOverride(loyalty.tier);
                    setHoverPointer({
                      leftPct: Math.min(72, Math.max(12, ((packedNodes[0].x + 8) / SVG_WIDTH) * 100)),
                      topPct: 16,
                    });
                  }}
                  onMouseLeave={() => {
                    setHoveredNodeId(null);
                    setHoveredTierOverride(null);
                    setHoverPointer(null);
                  }}
                  className="cursor-pointer"
                >
                  <circle
                    cx={packedNodes[0].x}
                    cy={packedNodes[0].y}
                    r={packedNodes[0].r}
                    className="fill-neutral-100/50 dark:fill-neutral-900/40 stroke-neutral-300 dark:stroke-neutral-800 hover:stroke-amber-500/60 transition-colors"
                    strokeWidth={1.25}
                    strokeDasharray="4 4"
                  />
                </g>
              )}

              {/* Packed Cluster & Leaf Nodes */}
              <g transform="translate(8,8)">
                {leafAndClusterNodes.map((node) => {
                  const { data, x, y, r } = node;
                  const isSelected = activeNode?.data.id === data.id;
                  const isGap = data.kind === 'gap';
                  const isParentCluster = Boolean(node.children && node.children.length > 0);
                  const showLeafTitle = !isParentCluster && r >= 23;
                  const showLeafPoints = !isParentCluster && r >= 34;

                  const handleNodeHover = () => {
                    setHoveredNodeId(data.id);
                    setHoveredTierOverride(data.tierName || loyalty.tier);
                    const rawLeft = ((x + 8) / SVG_WIDTH) * 100;
                    const rawTop = ((y + 8) / SVG_HEIGHT) * 100;
                    setHoverPointer({
                      leftPct: rawLeft > 56 ? Math.max(4, rawLeft - 42) : Math.min(58, rawLeft + 4),
                      topPct: rawTop > 58 ? Math.max(8, rawTop - 34) : Math.max(6, rawTop - 8),
                    });
                  };

                  return (
                    <g
                      key={data.id}
                      data-pack-node="true"
                      transform={`translate(${x}, ${y})`}
                      tabIndex={0}
                      role="button"
                      aria-label={`${data.name}: ${data.actualPoints ? `${data.actualPoints.toLocaleString()} points` : data.subtitle || ''}`}
                      onMouseEnter={handleNodeHover}
                      onFocus={handleNodeHover}
                      onMouseLeave={() => {
                        setHoveredNodeId(null);
                        setHoveredTierOverride(null);
                        setHoverPointer(null);
                      }}
                      onBlur={() => {
                        setHoveredNodeId(null);
                        setHoveredTierOverride(null);
                        setHoverPointer(null);
                      }}
                      onClick={() => setSelectedNodeId(data.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedNodeId(data.id);
                        }
                      }}
                      className="cursor-pointer focus:outline-none group"
                    >
                      <circle
                        r={Math.max(4, r)}
                        strokeWidth={isSelected ? 2.2 : isParentCluster ? 1.25 : 1.5}
                        strokeDasharray={isGap ? '5 4' : undefined}
                        className={`transition-opacity duration-150 ${getCircleAppearance(
                          data.kind,
                          data.unlocked,
                          data.status
                        )} ${isSelected ? 'opacity-100' : 'opacity-90 hover:opacity-100'}`}
                      />

                      {/* Cluster Top Label */}
                      {isParentCluster && r >= 36 && (
                        <text
                          y={-r + 14}
                          textAnchor="middle"
                          className="fill-neutral-600 dark:fill-neutral-400 text-[10px] font-mono uppercase tracking-wider pointer-events-none"
                        >
                          {data.shortLabel}
                        </text>
                      )}

                      {/* Leaf Bubble Labels */}
                      {showLeafTitle && (
                        <text
                          y={showLeafPoints ? -4 : 3}
                          textAnchor="middle"
                          className={`text-[10px] font-mono font-semibold pointer-events-none ${
                            isGap
                              ? 'fill-neutral-600 dark:fill-neutral-400'
                              : 'fill-neutral-900 dark:fill-neutral-100'
                          }`}
                        >
                          {data.shortLabel.length > Math.floor(r / 3.4)
                            ? `${data.shortLabel.slice(0, Math.max(4, Math.floor(r / 3.8)))}…`
                            : data.shortLabel}
                        </text>
                      )}

                      {showLeafPoints && data.actualPoints !== undefined && (
                        <text
                          y={11}
                          textAnchor="middle"
                          className={`text-[9px] font-mono tabular-nums pointer-events-none ${
                            isGap
                              ? 'fill-neutral-500 dark:fill-neutral-500'
                              : 'fill-amber-700 dark:fill-amber-300'
                          }`}
                        >
                          {isGap
                            ? `${data.actualPoints.toLocaleString()} pts left`
                            : `+${data.actualPoints.toLocaleString()} pts`}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Floating 'Tier Perks' Hover Overlay */}
            {hoveredNode && hoverPointer && (
              <div
                role="tooltip"
                aria-label={`Tier Perks for ${resolvedInspectedTier}`}
                style={{
                  left: `${hoverPointer.leftPct}%`,
                  top: `${hoverPointer.topPct}%`,
                }}
                className="pointer-events-none absolute z-20 w-64 p-3 rounded-lg bg-white/95 dark:bg-neutral-950/95 border border-amber-400/70 shadow-xl text-left transition-all duration-150"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-neutral-200 dark:border-neutral-800">
                  <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-amber-700 dark:text-amber-400">
                    Tier Perks · {resolvedInspectedTier}
                  </span>
                  <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                    {inspectedTierUnlocked ? 'Active' : 'Next Milestone'}
                  </span>
                </div>
                <div className="mt-1.5 text-[11px] font-semibold text-neutral-950 dark:text-neutral-100 truncate">
                  {hoveredNode.data.name}
                </div>
                <ul className="mt-2 space-y-1 text-[11px] text-neutral-700 dark:text-neutral-300">
                  {inspectedTierPerks.slice(0, 3).map((perk, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 leading-snug">
                      {inspectedTierUnlocked ? (
                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Lock className="w-3 h-3 text-neutral-400 shrink-0 mt-0.5" />
                      )}
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Minimal Legend Row (Zero-Pill Discipline) */}
          <div className="w-full pt-3 mt-2 border-t border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500/35 border border-amber-600 dark:border-amber-400" />
                <span>Order Acquisitions</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/30 border border-emerald-600 dark:border-emerald-400" />
                <span>Salon Credits</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-neutral-300/60 dark:bg-neutral-800 border border-dashed border-neutral-500" />
                <span>Next Tier Gap</span>
              </span>
            </div>
            <span className="tabular-nums">Hover any circle to reveal Tier Perks</span>
          </div>
        </div>

        {/* Right: Milestone Telemetry & Selected Node Inspector */}
        <div className="lg:col-span-5 p-4 flex flex-col justify-between gap-4">
          {/* Selected Node Detail */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              <span>Milestone Node Inspector</span>
              <span className="tabular-nums text-neutral-700 dark:text-neutral-300">
                {loyalty.progressPercent}% to {loyalty.nextTier || 'Apex'}
              </span>
            </div>

            {activeNode && (
              <div className="p-3.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-md space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-100">
                      {activeNode.data.name}
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                      {activeNode.data.subtitle || 'Loyalty milestone progression node'}
                    </div>
                  </div>
                  {activeNode.data.kind === 'order' ? (
                    <Package className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : activeNode.data.kind === 'gap' ? (
                    <Lock className="w-4 h-4 text-neutral-400 shrink-0" />
                  ) : activeNode.data.kind === 'tier_band' ? (
                    <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800/80 text-xs font-mono">
                  <div>
                    <span className="text-[10px] uppercase text-neutral-500 dark:text-neutral-400 block">
                      {activeNode.data.kind === 'gap' ? 'Points Needed' : 'Points Weight'}
                    </span>
                    <span className="font-bold tabular-nums text-neutral-950 dark:text-neutral-100">
                      {(activeNode.data.actualPoints ?? Math.round(activeNode.value || 0)).toLocaleString()} pts
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase text-neutral-500 dark:text-neutral-400 block">
                      {activeNode.data.amount !== undefined ? 'Settlement Value' : 'Share of Target'}
                    </span>
                    {activeNode.data.amount !== undefined ? (
                      isBiometricVerified ? (
                        <span className="font-bold tabular-nums text-amber-700 dark:text-amber-400">
                          {formatPrice(activeNode.data.amount)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={onRequestUnlockBiometrics}
                          className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          <Lock className="w-3 h-3" />
                          <span>Verify to View</span>
                        </button>
                      )
                    ) : (
                      <span className="font-bold tabular-nums text-neutral-950 dark:text-neutral-100">
                        {Math.min(
                          100,
                          Math.round(
                            ((activeNode.data.actualPoints ?? Math.round(activeNode.value || 0)) /
                              Math.max(1, targetPointCap)) *
                              100
                          )
                        )}
                        %
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Contextual Tier Perks Strip */}
            <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-md space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider">
                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                  Tier Perks · {resolvedInspectedTier}
                </span>
                <span className={inspectedTierUnlocked ? 'text-emerald-700 dark:text-emerald-400' : 'text-neutral-500'}>
                  {inspectedTierUnlocked ? 'Unlocked Benefits' : 'Unlocks Next Tier'}
                </span>
              </div>
              <ul className="space-y-1 text-[11px] text-neutral-700 dark:text-neutral-300">
                {inspectedTierPerks.map((perk, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    {inspectedTierUnlocked ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Lock className="w-3 h-3 text-neutral-400 shrink-0 mt-0.5" />
                    )}
                    <span>{perk}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Tier Ladder Breakdown Table */}
            <div className="border border-neutral-200 dark:border-neutral-800 rounded-md overflow-hidden bg-white dark:bg-neutral-950 text-xs font-mono">
              <div className="grid grid-cols-12 px-3 py-2 bg-neutral-100 dark:bg-neutral-900/80 text-[10px] uppercase text-neutral-600 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                <span className="col-span-4">Tier</span>
                <span className="col-span-4 text-right">Threshold</span>
                <span className="col-span-4 text-right">Status</span>
              </div>
              {TIER_LADDER.map((item) => {
                const isUnlocked = loyalty.totalPoints >= item.threshold;
                const isCurrent = loyalty.tier === item.tier;
                return (
                  <div
                    key={item.tier}
                    onMouseEnter={() => setHoveredTierOverride(item.tier)}
                    onMouseLeave={() => setHoveredTierOverride(null)}
                    className={`grid grid-cols-12 px-3 py-2 border-b last:border-b-0 border-neutral-200 dark:border-neutral-800/60 items-center transition-colors cursor-default hover:bg-neutral-50 dark:hover:bg-neutral-900/60 ${
                      isCurrent ? 'bg-amber-50/70 dark:bg-amber-950/20' : ''
                    }`}
                  >
                    <span className="col-span-4 font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 shrink-0" style={{ color: item.color }} />
                      <span>{item.tier}</span>
                    </span>
                    <span className="col-span-4 text-right tabular-nums text-neutral-600 dark:text-neutral-400">
                      {item.threshold.toLocaleString()} pts
                    </span>
                    <span className="col-span-4 text-right">
                      {isCurrent ? (
                        <span className="text-amber-700 dark:text-amber-400 font-semibold">Current</span>
                      ) : isUnlocked ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          Cleared
                        </span>
                      ) : (
                        <span className="tabular-nums text-neutral-500">
                          -{(item.threshold - loyalty.totalPoints).toLocaleString()} pts
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Empty-Order State Guidance or Next-Tier Summary */}
          {orders.length === 0 ? (
            <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-md flex items-center justify-between gap-3">
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                No settled orders recorded yet. Initiate an acquisition to populate order bubbles.
              </div>
              {onRequestConsultation && (
                <button
                  type="button"
                  onClick={() => onRequestConsultation('Private Boutique Allocation')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 text-neutral-950 font-semibold text-[11px] rounded cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>Acquire</span>
                </button>
              )}
            </div>
          ) : (
            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
              <span className="inline-flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Order Points Contribution</span>
              </span>
              <span className="font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
                {totalOrderPoints.toLocaleString()} pts ({orders.length} order{orders.length === 1 ? '' : 's'})
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
