/**
 * Sales Execution & Revenue Intelligence Engine
 *
 * Pure, deterministic, explainable engines for:
 *  - Stage-Exit Validation (qualification & governance requirements per stage)
 *  - Pipeline Hygiene Assistant (stalled-deal detection, missing next steps, stale close dates)
 *  - Multi-Dimensional Sales Forecasting (employee, team, territory, product, time period)
 *  - Forecast Scenario Analysis (downside slippage-adjusted, commit, most likely, best case)
 *  - Deal Slippage Analysis (close-date push velocity & slipped revenue)
 *  - Multi-Gate Proposal Approvals (discount, non-standard terms, margin/finance, legal)
 *  - Commission Calculation (quota attainment accelerators & discount clawback)
 */

export type SalesStageExitRequirement =
  | 'budget_verified'
  | 'authority_mapped'
  | 'need_documented'
  | 'timeline_confirmed'
  | 'next_step_defined'
  | 'proposal_attached'
  | 'approvals_cleared'
  | 'competitor_assessed';

export interface SalesPipelineStage {
  id: string;
  key: 'qualification' | 'discovery' | 'proposal' | 'negotiation' | 'closed_won' | 'closed_lost';
  name: string;
  order: number;
  defaultProbability: number; // 0-100
  maxDaysInStage: number; // threshold for stalled-deal detection
  forecastCategory: 'pipeline' | 'best_case' | 'commit' | 'closed' | 'omitted';
  exitRequirements: SalesStageExitRequirement[];
}

export interface SalesPipelineConfig {
  id: string;
  tenantId: string;
  name: string;
  isDefault: boolean;
  stages: SalesPipelineStage[];
  createdAt: string;
  updatedAt: string;
}

export interface SalesDealQualification {
  budgetVerified: boolean;
  authorityMapped: boolean;
  needDocumented: boolean;
  timelineConfirmed: boolean;
  decisionCriteria?: string;
  championName?: string;
  lossReason?: string;
  lossCategory?: 'price' | 'competitor' | 'no_decision' | 'timing' | 'product_gap' | 'other';
}

export interface SalesCloseDateSlipEvent {
  previousDate: string;
  newDate: string;
  slipDays: number;
  reason: string;
  changedBy: string;
  changedAt: string;
}

export interface SalesOpportunityRecord {
  id: string;
  tenantId: string;
  dealCode: string;
  pipelineId: string;
  title: string;
  accountName: string;
  crmAccountId?: string;
  crmLeadId?: string;
  dealType: 'new_business' | 'renewal' | 'expansion';
  productLine: string;
  valueINR: number;
  currentArrINR?: number; // for renewal/expansion tracking
  expansionDeltaINR?: number;
  stageKey: SalesPipelineStage['key'];
  probability: number; // 0-100
  expectedCloseDate: string; // YYYY-MM-DD
  originalCloseDate: string; // YYYY-MM-DD
  owner: string;
  team: string;
  territory: string;
  nextStep: string;
  nextStepDueAt?: string;
  competitorIds: string[];
  qualification: SalesDealQualification;
  stageEnteredAt: string;
  lastActivityAt: string;
  closeDateHistory: SalesCloseDateSlipEvent[];
  accountingHandoffCorrelationId?: string;
  hygiene?: SalesOpportunityHygiene;
  createdAt: string;
  updatedAt: string;
}

export interface SalesProposalLineItem {
  sku: string;
  productName: string;
  quantity: number;
  unitListPriceINR: number;
  unitCostINR: number;
  discountPercent: number;
  lineTotalINR: number;
}

export type SalesApprovalGateType =
  | 'discount'
  | 'non_standard_terms'
  | 'margin_finance'
  | 'legal';

export interface SalesProposalApprovalGate {
  gateType: SalesApprovalGateType;
  label: string;
  required: boolean;
  status: 'not_required' | 'pending' | 'approved' | 'rejected';
  triggerReason: string;
  approverRole: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface SalesProposalRecord {
  id: string;
  tenantId: string;
  proposalNumber: string;
  opportunityId: string;
  opportunityTitle: string;
  accountName: string;
  version: number;
  parentProposalId?: string;
  status: 'draft' | 'pending_approval' | 'sent' | 'accepted' | 'rejected' | 'superseded';
  lineItems: SalesProposalLineItem[];
  listSubtotalINR: number;
  discountPercent: number;
  netTotalINR: number;
  estimatedCostINR: number;
  grossMarginPercent: number;
  paymentTerms: string;
  nonStandardTerms: string[];
  legalClausesFlagged: boolean;
  approvalGates: SalesProposalApprovalGate[];
  validUntil: string;
  createdBy: string;
  customerDecisionAt?: string;
  customerNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SalesTargetRecord {
  id: string;
  tenantId: string;
  period: string; // e.g. '2026-Q4' or '2026-11'
  scopeType: 'employee' | 'team' | 'territory';
  scopeName: string;
  targetINR: number;
  createdAt: string;
  updatedAt: string;
}

export interface SalesTerritoryRecord {
  id: string;
  tenantId: string;
  name: string;
  region: string;
  segment: string;
  owner: string;
  team: string;
  quotaAllocationINR: number;
  createdAt: string;
}

export interface SalesCompetitorRecord {
  id: string;
  tenantId: string;
  name: string;
  tier: 'primary' | 'niche' | 'legacy';
  strengths: string[];
  weaknesses: string[];
  winStrategy: string;
  pricingPosture: string;
  updatedAt: string;
}

export interface SalesPlaybookRecord {
  id: string;
  tenantId: string;
  stageKey: SalesPipelineStage['key'];
  title: string;
  objective: string;
  checklist: string[];
  talkTrack: string;
  objectionHandlers: Array<{ objection: string; response: string }>;
  updatedAt: string;
}

export interface SalesCommissionRecord {
  id: string;
  tenantId: string;
  opportunityId: string;
  dealCode: string;
  dealTitle: string;
  owner: string;
  team: string;
  dealType: SalesOpportunityRecord['dealType'];
  dealValueINR: number;
  quotaAttainmentPercent: number;
  appliedRatePercent: number;
  discountClawbackINR: number;
  commissionAmountINR: number;
  status: 'calculated' | 'approved' | 'disputed' | 'adjusted' | 'paid';
  dispute?: {
    raisedBy: string;
    raisedAt: string;
    reason: string;
    expectedAmountINR?: number;
    reviewStatus: 'open' | 'under_review' | 'adjusted' | 'upheld';
    reviewedBy?: string;
    reviewedAt?: string;
    resolutionNote?: string;
    adjustedAmountINR?: number;
  };
  calculatedAt: string;
  updatedAt: string;
}

export interface SalesOpportunityHygiene {
  hygieneScore: number; // 0-100
  daysInStage: number;
  daysSinceActivity: number;
  isStalled: boolean;
  missingNextStep: boolean;
  overdueNextStep: boolean;
  staleCloseDate: boolean;
  closeDateSlipCount: number;
  totalSlippageDays: number;
  issues: Array<{
    code: 'STALLED_DEAL' | 'MISSING_NEXT_STEP' | 'OVERDUE_NEXT_STEP' | 'STALE_CLOSE_DATE' | 'REPEAT_SLIPPAGE' | 'UNQUALIFIED';
    severity: 'high' | 'medium' | 'low';
    label: string;
    actionHint: string;
  }>;
}

export interface StageExitValidationResult {
  allowed: boolean;
  fromStage: SalesPipelineStage['key'];
  toStage: SalesPipelineStage['key'];
  missingCriteria: Array<{
    requirement: SalesStageExitRequirement;
    label: string;
    guidance: string;
  }>;
}

export function getDefaultSalesPipeline(tenantId: string): SalesPipelineConfig {
  const now = new Date().toISOString();
  return {
    id: `sales-pipe-${tenantId}-default`,
    tenantId,
    name: 'Enterprise Revenue Pipeline',
    isDefault: true,
    stages: [
      {
        id: 'stg-qual',
        key: 'qualification',
        name: 'Qualification',
        order: 1,
        defaultProbability: 20,
        maxDaysInStage: 10,
        forecastCategory: 'pipeline',
        exitRequirements: ['need_documented', 'next_step_defined'],
      },
      {
        id: 'stg-disc',
        key: 'discovery',
        name: 'Discovery & Solution Fit',
        order: 2,
        defaultProbability: 40,
        maxDaysInStage: 14,
        forecastCategory: 'pipeline',
        exitRequirements: ['budget_verified', 'authority_mapped', 'need_documented', 'next_step_defined'],
      },
      {
        id: 'stg-prop',
        key: 'proposal',
        name: 'Proposal & Commercials',
        order: 3,
        defaultProbability: 65,
        maxDaysInStage: 14,
        forecastCategory: 'best_case',
        exitRequirements: ['timeline_confirmed', 'proposal_attached', 'next_step_defined'],
      },
      {
        id: 'stg-neg',
        key: 'negotiation',
        name: 'Negotiation & Approvals',
        order: 4,
        defaultProbability: 85,
        maxDaysInStage: 10,
        forecastCategory: 'commit',
        exitRequirements: ['proposal_attached', 'approvals_cleared', 'competitor_assessed'],
      },
      {
        id: 'stg-won',
        key: 'closed_won',
        name: 'Closed Won',
        order: 5,
        defaultProbability: 100,
        maxDaysInStage: 999,
        forecastCategory: 'closed',
        exitRequirements: [],
      },
      {
        id: 'stg-lost',
        key: 'closed_lost',
        name: 'Closed Lost',
        order: 6,
        defaultProbability: 0,
        maxDaysInStage: 999,
        forecastCategory: 'omitted',
        exitRequirements: [],
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

const REQUIREMENT_META: Record<SalesStageExitRequirement, { label: string; guidance: string }> = {
  budget_verified: {
    label: 'Budget Verified',
    guidance: 'Confirm allocated buyer budget before advancing past Discovery.',
  },
  authority_mapped: {
    label: 'Decision Authority Mapped',
    guidance: 'Identify economic buyer / decision-maker in Deal Qualification.',
  },
  need_documented: {
    label: 'Business Need Documented',
    guidance: 'Document core business pain and success criteria.',
  },
  timeline_confirmed: {
    label: 'Target Timeline Confirmed',
    guidance: 'Validate mutual close timeline with buyer.',
  },
  next_step_defined: {
    label: 'Concrete Next Step Defined',
    guidance: 'Record a dated next action to prevent pipeline stall.',
  },
  proposal_attached: {
    label: 'Active Proposal Attached',
    guidance: 'Generate at least one active catalog proposal for this opportunity.',
  },
  approvals_cleared: {
    label: 'Commercial Approvals Cleared',
    guidance: 'Obtain required Discount, Non-Standard Term, Margin/Finance, or Legal approvals.',
  },
  competitor_assessed: {
    label: 'Competitor Landscape Assessed',
    guidance: 'Log competing vendors or confirm sole-source status before closing.',
  },
};

export function validateStageExitCriteria(params: {
  opportunity: SalesOpportunityRecord;
  pipeline: SalesPipelineConfig;
  toStage: SalesPipelineStage['key'];
  proposals: SalesProposalRecord[];
}): StageExitValidationResult {
  const { opportunity, pipeline, toStage, proposals } = params;
  const fromStageDef = pipeline.stages.find((s) => s.key === opportunity.stageKey);
  const toStageDef = pipeline.stages.find((s) => s.key === toStage);

  // Moving backward or closing lost does not require forward exit criteria
  if (
    !fromStageDef ||
    !toStageDef ||
    toStage === 'closed_lost' ||
    toStageDef.order <= fromStageDef.order
  ) {
    return {
      allowed: true,
      fromStage: opportunity.stageKey,
      toStage,
      missingCriteria: [],
    };
  }

  const activeProposals = proposals.filter(
    (p) => p.opportunityId === opportunity.id && p.status !== 'superseded' && p.status !== 'rejected'
  );
  const hasPendingApprovals = activeProposals.some((p) =>
    p.approvalGates.some((g) => g.required && g.status !== 'approved')
  );

  const missingCriteria: StageExitValidationResult['missingCriteria'] = [];
  for (const req of fromStageDef.exitRequirements) {
    let met = true;
    if (req === 'budget_verified') met = Boolean(opportunity.qualification.budgetVerified);
    if (req === 'authority_mapped') met = Boolean(opportunity.qualification.authorityMapped);
    if (req === 'need_documented') met = Boolean(opportunity.qualification.needDocumented);
    if (req === 'timeline_confirmed') met = Boolean(opportunity.qualification.timelineConfirmed);
    if (req === 'next_step_defined') met = Boolean(opportunity.nextStep && opportunity.nextStep.trim().length >= 3);
    if (req === 'proposal_attached') met = activeProposals.length > 0;
    if (req === 'approvals_cleared') met = activeProposals.length > 0 && !hasPendingApprovals;
    if (req === 'competitor_assessed') {
      met = opportunity.competitorIds.length > 0 || Boolean(opportunity.qualification.decisionCriteria?.trim());
    }

    if (!met) {
      missingCriteria.push({
        requirement: req,
        label: REQUIREMENT_META[req].label,
        guidance: REQUIREMENT_META[req].guidance,
      });
    }
  }

  return {
    allowed: missingCriteria.length === 0,
    fromStage: opportunity.stageKey,
    toStage,
    missingCriteria,
  };
}

export function evaluateOpportunityHygiene(
  opp: SalesOpportunityRecord,
  pipeline: SalesPipelineConfig,
  nowMs: number = Date.now()
): SalesOpportunityHygiene {
  const isClosed = opp.stageKey === 'closed_won' || opp.stageKey === 'closed_lost';
  const stageDef = pipeline.stages.find((s) => s.key === opp.stageKey);
  const maxDays = stageDef?.maxDaysInStage ?? 14;

  const daysInStage = Math.max(
    0,
    Math.floor((nowMs - (Date.parse(opp.stageEnteredAt) || nowMs)) / 86400000)
  );
  const daysSinceActivity = Math.max(
    0,
    Math.floor((nowMs - (Date.parse(opp.lastActivityAt) || nowMs)) / 86400000)
  );

  const isStalled = !isClosed && (daysInStage > maxDays || daysSinceActivity > 14);
  const missingNextStep = !isClosed && (!opp.nextStep || opp.nextStep.trim().length < 3);
  const overdueNextStep =
    !isClosed &&
    !missingNextStep &&
    Boolean(opp.nextStepDueAt && Date.parse(opp.nextStepDueAt) < nowMs);
  const staleCloseDate =
    !isClosed &&
    Boolean(opp.expectedCloseDate && Date.parse(`${opp.expectedCloseDate}T23:59:59Z`) < nowMs);

  const closeDateSlipCount = (opp.closeDateHistory || []).filter((e) => e.slipDays > 0).length;
  const totalSlippageDays = (opp.closeDateHistory || []).reduce(
    (sum, e) => sum + Math.max(0, e.slipDays),
    0
  );

  const issues: SalesOpportunityHygiene['issues'] = [];
  let score = 100;

  if (isStalled) {
    score -= 28;
    issues.push({
      code: 'STALLED_DEAL',
      severity: 'high',
      label: `Stalled (${daysInStage}d in ${stageDef?.name || opp.stageKey}, ${daysSinceActivity}d idle)`,
      actionHint: 'Schedule executive touchpoint or re-validate buyer timeline.',
    });
  }
  if (staleCloseDate) {
    score -= 25;
    issues.push({
      code: 'STALE_CLOSE_DATE',
      severity: 'high',
      label: `Stale close date (${opp.expectedCloseDate} is in the past)`,
      actionHint: 'Update expected close date with buyer-verified target.',
    });
  }
  if (missingNextStep) {
    score -= 22;
    issues.push({
      code: 'MISSING_NEXT_STEP',
      severity: 'high',
      label: 'Missing concrete next step',
      actionHint: 'Define a dated next action and owner commitment.',
    });
  } else if (overdueNextStep) {
    score -= 12;
    issues.push({
      code: 'OVERDUE_NEXT_STEP',
      severity: 'medium',
      label: 'Next-step due date has elapsed',
      actionHint: 'Complete action and log next milestone.',
    });
  }
  if (closeDateSlipCount >= 2) {
    score -= 15;
    issues.push({
      code: 'REPEAT_SLIPPAGE',
      severity: 'medium',
      label: `Slipped ${closeDateSlipCount}x (+${totalSlippageDays} days total)`,
      actionHint: 'Review deal risk in forecast call; consider moving out of Commit.',
    });
  }

  const qualCount =
    (opp.qualification.budgetVerified ? 1 : 0) +
    (opp.qualification.authorityMapped ? 1 : 0) +
    (opp.qualification.needDocumented ? 1 : 0) +
    (opp.qualification.timelineConfirmed ? 1 : 0);
  if (!isClosed && (opp.stageKey === 'proposal' || opp.stageKey === 'negotiation') && qualCount < 3) {
    score -= 12;
    issues.push({
      code: 'UNQUALIFIED',
      severity: 'medium',
      label: `Late-stage deal only ${qualCount}/4 BANT criteria verified`,
      actionHint: 'Complete missing Budget/Authority/Need/Timeline checks.',
    });
  }

  return {
    hygieneScore: Math.max(0, Math.min(100, score)),
    daysInStage,
    daysSinceActivity,
    isStalled,
    missingNextStep,
    overdueNextStep,
    staleCloseDate,
    closeDateSlipCount,
    totalSlippageDays,
    issues,
  };
}

export function evaluateProposalApprovals(params: {
  lineItems: SalesProposalLineItem[];
  nonStandardTerms: string[];
  legalClausesFlagged: boolean;
  existingGates?: SalesProposalApprovalGate[];
}): {
  listSubtotalINR: number;
  netTotalINR: number;
  discountPercent: number;
  estimatedCostINR: number;
  grossMarginPercent: number;
  approvalGates: SalesProposalApprovalGate[];
  requiresApproval: boolean;
} {
  const listSubtotalINR = Math.round(
    params.lineItems.reduce((sum, li) => sum + li.unitListPriceINR * li.quantity, 0)
  );
  const netTotalINR = Math.round(
    params.lineItems.reduce((sum, li) => sum + li.lineTotalINR, 0)
  );
  const estimatedCostINR = Math.round(
    params.lineItems.reduce((sum, li) => sum + li.unitCostINR * li.quantity, 0)
  );
  const discountPercent =
    listSubtotalINR > 0
      ? Math.round(((listSubtotalINR - netTotalINR) / listSubtotalINR) * 1000) / 10
      : 0;
  const grossMarginPercent =
    netTotalINR > 0
      ? Math.round(((netTotalINR - estimatedCostINR) / netTotalINR) * 1000) / 10
      : 0;

  const existingByType = new Map(
    (params.existingGates || []).map((g) => [g.gateType, g])
  );

  const buildGate = (
    gateType: SalesApprovalGateType,
    label: string,
    required: boolean,
    triggerReason: string,
    approverRole: string
  ): SalesProposalApprovalGate => {
    const prev = existingByType.get(gateType);
    if (!required) {
      return {
        gateType,
        label,
        required: false,
        status: 'not_required',
        triggerReason: 'Within standard commercial guardrails',
        approverRole,
      };
    }
    if (prev && (prev.status === 'approved' || prev.status === 'rejected')) {
      return {
        ...prev,
        label,
        required: true,
        triggerReason,
        approverRole,
      };
    }
    return {
      gateType,
      label,
      required: true,
      status: 'pending',
      triggerReason,
      approverRole,
    };
  };

  const approvalGates: SalesProposalApprovalGate[] = [
    buildGate(
      'discount',
      'Discount Approval',
      discountPercent > 15,
      `Proposal discount (${discountPercent}%) exceeds 15% standard delegation threshold.`,
      'VP Sales / Deal Desk'
    ),
    buildGate(
      'non_standard_terms',
      'Non-Standard Commercial Terms',
      params.nonStandardTerms.length > 0,
      `Custom commercial term(s): ${params.nonStandardTerms.join('; ') || 'None'}`,
      'Commercial Operations Lead'
    ),
    buildGate(
      'margin_finance',
      'Margin & Finance Review',
      grossMarginPercent < 35,
      `Estimated gross margin (${grossMarginPercent}%) is below 35% floor.`,
      'Finance Controller'
    ),
    buildGate(
      'legal',
      'Legal Counsel Review',
      params.legalClausesFlagged,
      'Custom indemnity, SLA penalty, or IP liability modification flagged.',
      'Legal Counsel'
    ),
  ];

  const requiresApproval = approvalGates.some((g) => g.required && g.status !== 'approved');
  return {
    listSubtotalINR,
    netTotalINR,
    discountPercent,
    estimatedCostINR,
    grossMarginPercent,
    approvalGates,
    requiresApproval,
  };
}

export function computeSalesForecastsAndSlippage(params: {
  opportunities: SalesOpportunityRecord[];
  targets: SalesTargetRecord[];
  pipeline: SalesPipelineConfig;
}) {
  const { opportunities, targets, pipeline } = params;
  const openDeals = opportunities.filter(
    (o) => o.stageKey !== 'closed_won' && o.stageKey !== 'closed_lost'
  );
  const wonDeals = opportunities.filter((o) => o.stageKey === 'closed_won');

  const closedWonINR = wonDeals.reduce((s, d) => s + d.valueINR, 0);
  const openPipelineINR = openDeals.reduce((s, d) => s + d.valueINR, 0);
  const weightedOpenINR = Math.round(
    openDeals.reduce((s, d) => s + d.valueINR * (d.probability / 100), 0)
  );

  // Scenario Analysis
  const commitDealsINR = openDeals
    .filter((d) => {
      const cat = pipeline.stages.find((s) => s.key === d.stageKey)?.forecastCategory;
      return cat === 'commit' || d.probability >= 80;
    })
    .reduce((s, d) => s + d.valueINR, 0);

  const bestCaseDealsINR = openDeals
    .filter((d) => {
      const cat = pipeline.stages.find((s) => s.key === d.stageKey)?.forecastCategory;
      return cat === 'commit' || cat === 'best_case' || d.probability >= 60;
    })
    .reduce((s, d) => s + d.valueINR, 0);

  const slippageRiskDiscountINR = Math.round(
    openDeals.reduce((sum, d) => {
      const stalledPenalty = d.hygiene?.isStalled ? 0.35 : 0;
      const slipPenalty = (d.hygiene?.closeDateSlipCount || 0) >= 1 ? 0.25 : 0;
      const factor = Math.min(0.65, stalledPenalty + slipPenalty);
      return sum + d.valueINR * (d.probability / 100) * factor;
    }, 0)
  );

  const scenarios = [
    {
      id: 'downside',
      label: 'Downside (Slippage-Adjusted)',
      projectedRevenueINR: Math.max(closedWonINR, closedWonINR + weightedOpenINR - slippageRiskDiscountINR),
      assumptions: 'Applies stall & close-date slippage haircuts to weighted open pipeline.',
    },
    {
      id: 'commit',
      label: 'Commit Forecast',
      projectedRevenueINR: closedWonINR + Math.round(commitDealsINR * 0.9),
      assumptions: 'Closed Won + 90% of Negotiation / Commit stage opportunities.',
    },
    {
      id: 'most_likely',
      label: 'Most Likely (Weighted)',
      projectedRevenueINR: closedWonINR + weightedOpenINR,
      assumptions: 'Closed Won + probability-weighted open pipeline.',
    },
    {
      id: 'best_case',
      label: 'Best Case Upside',
      projectedRevenueINR: closedWonINR + bestCaseDealsINR,
      assumptions: 'Closed Won + 100% of Commit & Best-Case Proposal opportunities.',
    },
  ];

  // Multi-Dimensional Breakdown helper
  const aggregateBy = (extractor: (o: SalesOpportunityRecord) => string) => {
    const map = new Map<
      string,
      {
        dimension: string;
        dealCount: number;
        closedWonINR: number;
        openPipelineINR: number;
        weightedForecastINR: number;
      }
    >();
    for (const o of opportunities) {
      if (o.stageKey === 'closed_lost') continue;
      const key = extractor(o) || 'Unassigned';
      const entry = map.get(key) || {
        dimension: key,
        dealCount: 0,
        closedWonINR: 0,
        openPipelineINR: 0,
        weightedForecastINR: 0,
      };
      entry.dealCount += 1;
      if (o.stageKey === 'closed_won') {
        entry.closedWonINR += o.valueINR;
        entry.weightedForecastINR += o.valueINR;
      } else {
        entry.openPipelineINR += o.valueINR;
        entry.weightedForecastINR += Math.round(o.valueINR * (o.probability / 100));
      }
      map.set(key, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.weightedForecastINR - a.weightedForecastINR);
  };

  const byEmployee = aggregateBy((o) => o.owner);
  const byTeam = aggregateBy((o) => o.team);
  const byTerritory = aggregateBy((o) => o.territory);
  const byProduct = aggregateBy((o) => o.productLine);
  const byPeriod = aggregateBy((o) => (o.expectedCloseDate || '').slice(0, 7) || 'Unscheduled');

  // Target & Quota Attainment
  const quotaAttainment = targets.map((t) => {
    const matched = opportunities.filter((o) => {
      if (t.scopeType === 'employee') return o.owner.toLowerCase() === t.scopeName.toLowerCase();
      if (t.scopeType === 'team') return o.team.toLowerCase() === t.scopeName.toLowerCase();
      return o.territory.toLowerCase().includes(t.scopeName.toLowerCase());
    });
    const won = matched.filter((m) => m.stageKey === 'closed_won').reduce((s, m) => s + m.valueINR, 0);
    const weighted = matched
      .filter((m) => m.stageKey !== 'closed_won' && m.stageKey !== 'closed_lost')
      .reduce((s, m) => s + Math.round(m.valueINR * (m.probability / 100)), 0);
    const attainmentPercent = t.targetINR > 0 ? Math.round((won / t.targetINR) * 1000) / 10 : 0;
    const projectedAttainmentPercent =
      t.targetINR > 0 ? Math.round(((won + weighted) / t.targetINR) * 1000) / 10 : 0;

    return {
      ...t,
      closedWonINR: won,
      weightedPipelineINR: weighted,
      attainmentPercent,
      projectedAttainmentPercent,
      gapToTargetINR: Math.max(0, t.targetINR - won),
    };
  });

  // Deal Slippage Analysis
  const slippedDeals = opportunities
    .filter((o) => (o.closeDateHistory || []).some((h) => h.slipDays > 0))
    .map((o) => ({
      opportunityId: o.id,
      dealCode: o.dealCode,
      title: o.title,
      owner: o.owner,
      territory: o.territory,
      valueINR: o.valueINR,
      stageKey: o.stageKey,
      originalCloseDate: o.originalCloseDate,
      expectedCloseDate: o.expectedCloseDate,
      slipCount: (o.closeDateHistory || []).filter((h) => h.slipDays > 0).length,
      totalSlipDays: (o.closeDateHistory || []).reduce((s, h) => s + Math.max(0, h.slipDays), 0),
      latestReason: o.closeDateHistory?.[0]?.reason || 'Close date rescheduled',
    }))
    .sort((a, b) => b.totalSlipDays - a.totalSlipDays);

  const totalSlippedValueINR = slippedDeals.reduce((s, d) => s + d.valueINR, 0);
  const avgSlipDays =
    slippedDeals.length > 0
      ? Math.round(
          slippedDeals.reduce((s, d) => s + d.totalSlipDays, 0) / slippedDeals.length
        )
      : 0;

  return {
    summary: {
      closedWonINR,
      openPipelineINR,
      weightedOpenINR,
      mostLikelyTotalINR: closedWonINR + weightedOpenINR,
      slippageRiskDiscountINR,
    },
    scenarios,
    dimensions: {
      byEmployee,
      byTeam,
      byTerritory,
      byProduct,
      byPeriod,
    },
    quotaAttainment,
    slippageAnalysis: {
      slippedDealCount: slippedDeals.length,
      repeatSlipCount: slippedDeals.filter((d) => d.slipCount >= 2).length,
      totalSlippedValueINR,
      avgSlipDays,
      deals: slippedDeals,
    },
  };
}

export function calculateDealCommission(params: {
  opportunity: SalesOpportunityRecord;
  quotaAttainmentPercent: number;
  acceptedProposalDiscountPercent: number;
}): {
  appliedRatePercent: number;
  discountClawbackINR: number;
  commissionAmountINR: number;
} {
  const { opportunity, quotaAttainmentPercent, acceptedProposalDiscountPercent } = params;
  let baseRate =
    opportunity.dealType === 'renewal'
      ? 4
      : opportunity.dealType === 'expansion'
        ? 8
        : 6;
  // Quota attainment accelerator
  if (quotaAttainmentPercent >= 100) {
    baseRate += 3;
  } else if (quotaAttainmentPercent >= 80) {
    baseRate += 1;
  }

  const grossCommission = Math.round(opportunity.valueINR * (baseRate / 100));
  // Excessive discount clawback (>20% reduces commission by 15%)
  const discountClawbackINR =
    acceptedProposalDiscountPercent > 20 ? Math.round(grossCommission * 0.15) : 0;
  const commissionAmountINR = Math.max(0, grossCommission - discountClawbackINR);

  return {
    appliedRatePercent: baseRate,
    discountClawbackINR,
    commissionAmountINR,
  };
}
