export type SalesStageKey =
  | 'qualification'
  | 'discovery'
  | 'proposal'
  | 'negotiation'
  | 'closed_won'
  | 'closed_lost';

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
  key: SalesStageKey;
  name: string;
  order: number;
  defaultProbability: number;
  maxDaysInStage: number;
  forecastCategory: 'pipeline' | 'best_case' | 'commit' | 'closed' | 'omitted';
  exitRequirements: SalesStageExitRequirement[];
}

export interface SalesPipelineConfig {
  id: string;
  name: string;
  isDefault: boolean;
  stages: SalesPipelineStage[];
}

export interface SalesOpportunityHygiene {
  hygieneScore: number;
  daysInStage: number;
  daysSinceActivity: number;
  isStalled: boolean;
  missingNextStep: boolean;
  overdueNextStep: boolean;
  staleCloseDate: boolean;
  closeDateSlipCount: number;
  totalSlippageDays: number;
  issues: Array<{
    code: string;
    severity: 'high' | 'medium' | 'low';
    label: string;
    actionHint: string;
  }>;
}

export interface SalesOpportunity {
  id: string;
  dealCode: string;
  pipelineId: string;
  title: string;
  accountName: string;
  dealType: 'new_business' | 'renewal' | 'expansion';
  productLine: string;
  valueINR: number;
  currentArrINR?: number;
  expansionDeltaINR?: number;
  stageKey: SalesStageKey;
  probability: number;
  expectedCloseDate: string;
  originalCloseDate: string;
  owner: string;
  team: string;
  territory: string;
  nextStep: string;
  nextStepDueAt?: string;
  competitorIds: string[];
  qualification: {
    budgetVerified: boolean;
    authorityMapped: boolean;
    needDocumented: boolean;
    timelineConfirmed: boolean;
    decisionCriteria?: string;
    championName?: string;
    lossReason?: string;
    lossCategory?: string;
  };
  closeDateHistory: Array<{
    previousDate: string;
    newDate: string;
    slipDays: number;
    reason: string;
    changedBy: string;
    changedAt: string;
  }>;
  accountingHandoffCorrelationId?: string;
  hygiene?: SalesOpportunityHygiene;
  updatedAt: string;
}

export interface SalesProposalApprovalGate {
  gateType: 'discount' | 'non_standard_terms' | 'margin_finance' | 'legal';
  label: string;
  required: boolean;
  status: 'not_required' | 'pending' | 'approved' | 'rejected';
  triggerReason: string;
  approverRole: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface SalesProposal {
  id: string;
  proposalNumber: string;
  opportunityId: string;
  opportunityTitle: string;
  accountName: string;
  version: number;
  parentProposalId?: string;
  status: 'draft' | 'pending_approval' | 'sent' | 'accepted' | 'rejected' | 'superseded';
  lineItems: Array<{
    sku: string;
    productName: string;
    quantity: number;
    unitListPriceINR: number;
    unitCostINR: number;
    discountPercent: number;
    lineTotalINR: number;
  }>;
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
  updatedAt: string;
}

export interface SalesTarget {
  id: string;
  period: string;
  scopeType: 'employee' | 'team' | 'territory';
  scopeName: string;
  targetINR: number;
  closedWonINR?: number;
  weightedPipelineINR?: number;
  attainmentPercent?: number;
  projectedAttainmentPercent?: number;
  gapToTargetINR?: number;
}

export interface SalesTerritory {
  id: string;
  name: string;
  region: string;
  segment: string;
  owner: string;
  team: string;
  quotaAllocationINR: number;
}

export interface SalesCompetitor {
  id: string;
  name: string;
  tier: 'primary' | 'niche' | 'legacy';
  strengths: string[];
  weaknesses: string[];
  winStrategy: string;
  pricingPosture: string;
}

export interface SalesPlaybook {
  id: string;
  stageKey: SalesStageKey;
  title: string;
  objective: string;
  checklist: string[];
  talkTrack: string;
  objectionHandlers: Array<{ objection: string; response: string }>;
}

export interface SalesCommission {
  id: string;
  opportunityId: string;
  dealCode: string;
  dealTitle: string;
  owner: string;
  team: string;
  dealType: 'new_business' | 'renewal' | 'expansion';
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
}

export interface ApprovedCatalogProduct {
  sku: string;
  title: string;
  productLine: string;
  unitListPriceINR: number;
  unitCostINR: number;
}

export interface ForecastDimensionRow {
  dimension: string;
  dealCount: number;
  closedWonINR: number;
  openPipelineINR: number;
  weightedForecastINR: number;
}

export interface SalesOverviewPayload {
  isolationContract: {
    serviceId: 'sales';
    blueprintNumber: string;
    owns: string[];
    isolatedFrom: Array<{
      domain: string;
      label: string;
      boundaryRule: string;
      eventHandoff: string;
    }>;
  };
  kpis: {
    openPipelineINR: number;
    weightedForecastINR: number;
    closedWonINR: number;
    activeOpportunities: number;
    stalledDeals: number;
    hygieneAlerts: number;
    pendingApprovals: number;
    renewalExpansionCount: number;
    slippedDeals: number;
    openCommissionDisputes: number;
  };
  pipelines: SalesPipelineConfig[];
  activePipeline: SalesPipelineConfig;
  opportunities: SalesOpportunity[];
  proposals: SalesProposal[];
  forecastReport: {
    summary: {
      closedWonINR: number;
      openPipelineINR: number;
      weightedOpenINR: number;
      mostLikelyTotalINR: number;
      slippageRiskDiscountINR: number;
    };
    scenarios: Array<{
      id: string;
      label: string;
      projectedRevenueINR: number;
      assumptions: string;
    }>;
    dimensions: {
      byEmployee: ForecastDimensionRow[];
      byTeam: ForecastDimensionRow[];
      byTerritory: ForecastDimensionRow[];
      byProduct: ForecastDimensionRow[];
      byPeriod: ForecastDimensionRow[];
    };
    quotaAttainment: SalesTarget[];
    slippageAnalysis: {
      slippedDealCount: number;
      repeatSlipCount: number;
      totalSlippedValueINR: number;
      avgSlipDays: number;
      deals: Array<{
        opportunityId: string;
        dealCode: string;
        title: string;
        owner: string;
        territory: string;
        valueINR: number;
        stageKey: SalesStageKey;
        originalCloseDate: string;
        expectedCloseDate: string;
        slipCount: number;
        totalSlipDays: number;
        latestReason: string;
      }>;
    };
  };
  targets: SalesTarget[];
  territories: SalesTerritory[];
  competitors: SalesCompetitor[];
  playbooks: SalesPlaybook[];
  renewalsAndExpansions: SalesOpportunity[];
  hygieneAssistant: {
    avgHygieneScore: number;
    stalledCount: number;
    missingNextStepCount: number;
    staleCloseDateCount: number;
    items: Array<{
      opportunityId: string;
      dealCode: string;
      title: string;
      owner: string;
      stageKey: SalesStageKey;
      valueINR: number;
      hygieneScore: number;
      issues: SalesOpportunityHygiene['issues'];
    }>;
  };
  commissions: SalesCommission[];
  approvedCatalog: ApprovedCatalogProduct[];
}
