import crypto from 'crypto';
import { Router } from 'express';
import { persistence, type TenantScopedRecord } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  calculateDealCommission,
  computeSalesForecastsAndSlippage,
  evaluateOpportunityHygiene,
  evaluateProposalApprovals,
  getDefaultSalesPipeline,
  validateStageExitCriteria,
  type SalesApprovalGateType,
  type SalesCommissionRecord,
  type SalesCompetitorRecord,
  type SalesOpportunityRecord,
  type SalesPipelineConfig,
  type SalesPipelineStage,
  type SalesPlaybookRecord,
  type SalesProposalLineItem,
  type SalesProposalRecord,
  type SalesStageExitRequirement,
  type SalesTargetRecord,
  type SalesTerritoryRecord,
} from './salesIntelligenceEngine';

export type {
  SalesApprovalGateType,
  SalesCommissionRecord,
  SalesCompetitorRecord,
  SalesOpportunityRecord,
  SalesPipelineConfig,
  SalesPipelineStage,
  SalesPlaybookRecord,
  SalesProposalLineItem,
  SalesProposalRecord,
  SalesStageExitRequirement,
  SalesTargetRecord,
  SalesTerritoryRecord,
};

/**
 * Isolated Sales Microservice (`#03` — `/api/services/sales/*`)
 *
 * Strict Domain Ownership & Isolation Guarantee:
 * - OWNS: Sales Pipelines & Stage-Exit Rules, Opportunities, Deal Qualification & Loss Reasons,
 *         Approved-Catalog Versioned Proposals, Multi-Gate Commercial Approvals (Discount,
 *         Non-Standard Terms, Margin/Finance, Legal), Multi-Dimensional Forecasting & Scenario
 *         Analysis, Deal Slippage Analysis, Targets/Quotas, Territories, Competitors, Playbooks,
 *         Renewals/Expansions, Pipeline Hygiene Assistant, and Commissions + Dispute Review.
 * - ISOLATED FROM CRM (#02): Never writes directly to CRM accounts, contacts, leads, or consent
 *         tables. Consumes qualified leads strictly via `crossModuleEventBus` (`crm.lead.qualified`).
 * - ISOLATED FROM ACCOUNTING (#08): Never writes directly to accounting ledgers or AR invoices.
 *         Hands off Closed-Won revenue strictly via `crossModuleEventBus.publish('sales' -> 'accounting', 'sales.deal.won')`.
 */

export const SALES_ISOLATION_CONTRACT = {
  serviceId: 'sales' as const,
  blueprintNumber: '03',
  owns: [
    'Sales Pipelines, Stage-Exit Validation & Opportunity Progression',
    'Deal Qualification, Loss Reasons, Renewals & Expansion Deals',
    'Approved-Catalog Versioned Proposals & Multi-Gate Commercial Approvals',
    'Multi-Dimensional Forecasting, Scenario & Deal Slippage Analysis',
    'Targets/Quotas, Territories, Competitor Battlecards, Playbooks & Commissions',
  ],
  isolatedFrom: [
    {
      domain: 'crm',
      label: 'CRM Customer Relationship Management (#02)',
      boundaryRule: 'Sales never mutates CRM contacts, consent registries, or account health; consumes qualified leads via Event Bus.',
      eventHandoff: 'crm.lead.qualified',
    },
    {
      domain: 'accounting',
      label: 'Accounting & General Ledger (#08)',
      boundaryRule: 'Sales never posts journal entries or AR invoices directly; emits closed-won revenue via Event Bus.',
      eventHandoff: 'sales.deal.won',
    },
  ],
};

interface SalesGovernanceEnvelope extends TenantScopedRecord {
  kind: 'target' | 'territory' | 'competitor' | 'playbook' | 'commission';
  payload: unknown;
}

export interface ApprovedCatalogProduct {
  sku: string;
  title: string;
  productLine: string;
  unitListPriceINR: number;
  unitCostINR: number;
}

export function getApprovedSalesCatalog(): ApprovedCatalogProduct[] {
  const corePackages: ApprovedCatalogProduct[] = [
    {
      sku: 'ENT-OS-CORE',
      title: 'Enterprise Business OS Annual License',
      productLine: 'Enterprise Suite',
      unitListPriceINR: 450000,
      unitCostINR: 135000,
    },
    {
      sku: 'ENT-AI-PACK',
      title: 'AI Operations & Automation Pack',
      productLine: 'AI & Analytics',
      unitListPriceINR: 240000,
      unitCostINR: 96000,
    },
    {
      sku: 'IMP-ONBOARD',
      title: 'Dedicated Implementation & Migration',
      productLine: 'Professional Services',
      unitListPriceINR: 180000,
      unitCostINR: 108000,
    },
    {
      sku: 'SLA-PLATINUM',
      title: '24x7 Platinum Support & SLA Add-On',
      productLine: 'Support & Success',
      unitListPriceINR: 120000,
      unitCostINR: 42000,
    },
  ];
  const seen = new Set(corePackages.map((c) => c.sku));
  const fromCatalog = persistence.listCatalogItems();
  const catalogMapped: ApprovedCatalogProduct[] = [];
  for (const p of fromCatalog.slice(0, 12)) {
    const sku = p.sku || p.id;
    if (seen.has(sku) || !Number.isFinite(p.unitPriceINR) || p.unitPriceINR <= 0) continue;
    seen.add(sku);
    catalogMapped.push({
      sku,
      title: p.title,
      productLine: 'Core Platform & Catalog',
      unitListPriceINR: p.unitPriceINR,
      unitCostINR: Math.round(p.unitPriceINR * 0.45),
    });
  }
  return [...corePackages, ...catalogMapped];
}

// ---------------------------------------------------------------------------
// Governance Bucket Helpers
// ---------------------------------------------------------------------------

function listGovernanceByKind<T>(tenantId: string, kind: SalesGovernanceEnvelope['kind']): T[] {
  return persistence
    .listByTenant<SalesGovernanceEnvelope>('salesGovernance', tenantId)
    .filter((rec) => rec.kind === kind)
    .map((rec) => rec.payload as T);
}

function upsertGovernance<T extends { id: string }>(
  tenantId: string,
  kind: SalesGovernanceEnvelope['kind'],
  item: T
): T {
  persistence.upsertInTenant('salesGovernance', {
    id: item.id,
    tenantId,
    kind,
    payload: item,
    updatedAt: new Date().toISOString(),
  });
  return item;
}

function deleteGovernance(tenantId: string, id: string): boolean {
  return persistence.deleteInTenant('salesGovernance', tenantId, id);
}

// ---------------------------------------------------------------------------
// Seed Data (Deterministic, Rich, Covers All Core + Advanced Scenarios)
// ---------------------------------------------------------------------------

export function ensureSeededSalesData(tenantId: string): void {
  const existingPipelines = persistence.listByTenant<SalesPipelineConfig>('salesPipelines', tenantId);
  if (existingPipelines.length > 0) return;

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const isoDay = (offsetDays: number) =>
    new Date(nowMs + offsetDays * 86400000).toISOString().slice(0, 10);
  const isoTs = (offsetDays: number) =>
    new Date(nowMs + offsetDays * 86400000).toISOString();

  const defaultPipe = getDefaultSalesPipeline(tenantId);
  persistence.upsertInTenant('salesPipelines', defaultPipe);

  // Territories
  const seedTerritories: SalesTerritoryRecord[] = [
    {
      id: `sales-terr-${tenantId}-01`,
      tenantId,
      name: 'West India · Enterprise',
      region: 'West India',
      segment: 'Enterprise',
      owner: 'ananya.deshmukh@succezo.in',
      team: 'West Enterprise Pod',
      quotaAllocationINR: 4500000,
      createdAt: now,
    },
    {
      id: `sales-terr-${tenantId}-02`,
      tenantId,
      name: 'South India · Strategic',
      region: 'South India',
      segment: 'Strategic',
      owner: 'karthik.iyer@succezo.in',
      team: 'South Strategic Pod',
      quotaAllocationINR: 4000000,
      createdAt: now,
    },
    {
      id: `sales-terr-${tenantId}-03`,
      tenantId,
      name: 'North India · Mid-Market',
      region: 'North India',
      segment: 'Mid-Market',
      owner: 'rohit.mehta@succezo.in',
      team: 'North Velocity Pod',
      quotaAllocationINR: 2500000,
      createdAt: now,
    },
  ];
  seedTerritories.forEach((t) => upsertGovernance(tenantId, 'territory', t));

  // Targets & Quotas
  const currentPeriod = now.slice(0, 7);
  const seedTargets: SalesTargetRecord[] = [
    {
      id: `sales-tgt-${tenantId}-01`,
      tenantId,
      period: currentPeriod,
      scopeType: 'employee',
      scopeName: 'ananya.deshmukh@succezo.in',
      targetINR: 2200000,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `sales-tgt-${tenantId}-02`,
      tenantId,
      period: currentPeriod,
      scopeType: 'employee',
      scopeName: 'karthik.iyer@succezo.in',
      targetINR: 2000000,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `sales-tgt-${tenantId}-03`,
      tenantId,
      period: currentPeriod,
      scopeType: 'team',
      scopeName: 'West Enterprise Pod',
      targetINR: 3500000,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `sales-tgt-${tenantId}-04`,
      tenantId,
      period: currentPeriod,
      scopeType: 'territory',
      scopeName: 'South India',
      targetINR: 3000000,
      createdAt: now,
      updatedAt: now,
    },
  ];
  seedTargets.forEach((t) => upsertGovernance(tenantId, 'target', t));

  // Competitor Battlecards
  const comp1Id = `sales-comp-${tenantId}-01`;
  const comp2Id = `sales-comp-${tenantId}-02`;
  const seedCompetitors: SalesCompetitorRecord[] = [
    {
      id: comp1Id,
      tenantId,
      name: 'LegacyERP Global',
      tier: 'legacy',
      strengths: ['Long incumbent footprint', 'Broad on-prem compliance templates'],
      weaknesses: ['9-month implementation cycle', 'No native India GST/UPI automation', 'Rigid per-module fees'],
      winStrategy: 'Lead with 14-day deployment velocity, unified 32-module microservices, and total cost of ownership.',
      pricingPosture: 'High upfront license + 22% annual maintenance',
      updatedAt: now,
    },
    {
      id: comp2Id,
      tenantId,
      name: 'VelocityCRM Cloud',
      tier: 'primary',
      strengths: ['Fast SMB onboarding', 'Aggressive introductory discounting'],
      weaknesses: ['Lacks ERP/Finance/Inventory isolation', 'Weak commercial approval governance'],
      winStrategy: 'Highlight strict enterprise maker-checker approvals, margin controls, and end-to-end quote-to-ledger event handoffs.',
      pricingPosture: 'Low entry seat price, steep add-on escalators at renewal',
      updatedAt: now,
    },
  ];
  seedCompetitors.forEach((c) => upsertGovernance(tenantId, 'competitor', c));

  // Sales Playbooks
  const seedPlaybooks: SalesPlaybookRecord[] = [
    {
      id: `sales-pb-${tenantId}-01`,
      tenantId,
      stageKey: 'qualification',
      title: 'BANT & Executive Pain Discovery Playbook',
      objective: 'Verify genuine operational pain, executive sponsor access, and timeline before investing solution engineering hours.',
      checklist: [
        'Confirm top 2 measurable KPIs the buyer wants improved in 90 days',
        'Identify economic buyer and procurement approver',
        'Schedule technical discovery with dated calendar invite',
      ],
      talkTrack: 'Walk me through where manual handoffs between CRM, proposals, and billing currently leak revenue or slow down collections.',
      objectionHandlers: [
        {
          objection: 'We already have spreadsheets and a basic CRM.',
          response: 'Spreadsheets break down on multi-gate approvals, forecast slippage visibility, and automated GST/ledger sync.',
        },
      ],
      updatedAt: now,
    },
    {
      id: `sales-pb-${tenantId}-02`,
      tenantId,
      stageKey: 'proposal',
      title: 'Commercial Structuring & Value-Based Proposal Playbook',
      objective: 'Anchor pricing to approved catalog tiers and protect gross margin above 35%.',
      checklist: [
        'Build proposal strictly from approved SKU catalog',
        'Keep discounts <= 15% unless multi-year prepayment is secured',
        'Route non-standard payment terms to Deal Desk early',
      ],
      talkTrack: 'Instead of an unconditioned discount, let us structure milestone-based expansion tiers tied to your Q3 rollout.',
      objectionHandlers: [
        {
          objection: 'Competitor offered 25% off list price.',
          response: 'Compare 3-year TCO including implementation services and hidden integration connectors — our margin-backed quote includes onboarding.',
        },
      ],
      updatedAt: now,
    },
    {
      id: `sales-pb-${tenantId}-03`,
      tenantId,
      stageKey: 'negotiation',
      title: 'Mutual Close Plan & Approval Clearance Playbook',
      objective: 'Eliminate late-stage slippage by clearing Discount, Margin/Finance, and Legal gates in parallel.',
      checklist: [
        'Confirm zero pending internal approval gates',
        'Document competitor counter-positioning in deal record',
        'Lock redline turnaround SLA with buyer legal counsel',
      ],
      talkTrack: 'To hit your target go-live date, let us sign off commercial terms by Thursday so Finance & Legal finalize in parallel.',
      objectionHandlers: [
        {
          objection: 'We need Net-90 payment terms.',
          response: 'Standard is Net-30; Net-60 can be submitted through Finance approval if paired with annual upfront invoicing.',
        },
      ],
      updatedAt: now,
    },
  ];
  seedPlaybooks.forEach((p) => upsertGovernance(tenantId, 'playbook', p));

  // Opportunities (covering new_business, renewal, expansion, closed_won, stalled + slippage, missing next step)
  const opp1Id = `sales-opp-${tenantId}-01`;
  const opp2Id = `sales-opp-${tenantId}-02`;
  const opp3Id = `sales-opp-${tenantId}-03`;
  const opp4Id = `sales-opp-${tenantId}-04`;
  const opp5Id = `sales-opp-${tenantId}-05`;

  const seedOpps: SalesOpportunityRecord[] = [
    {
      id: opp1Id,
      tenantId,
      dealCode: 'OPP-3001',
      pipelineId: defaultPipe.id,
      title: 'Coromandel Multi-Plant OS Rollout',
      accountName: 'Coromandel Industrial Supplies Pvt Ltd',
      dealType: 'expansion',
      productLine: 'Enterprise Suite',
      valueINR: 1650000,
      currentArrINR: 1200000,
      expansionDeltaINR: 450000,
      stageKey: 'negotiation',
      probability: 85,
      expectedCloseDate: isoDay(12),
      originalCloseDate: isoDay(12),
      owner: 'karthik.iyer@succezo.in',
      team: 'South Strategic Pod',
      territory: 'South India · Strategic',
      nextStep: 'Finalize redlines with Procurement & Finance Controller',
      nextStepDueAt: isoTs(3),
      competitorIds: [comp1Id],
      qualification: {
        budgetVerified: true,
        authorityMapped: true,
        needDocumented: true,
        timelineConfirmed: true,
        decisionCriteria: 'Zero-downtime plant migration & native GST compliance',
        championName: 'Dr. Kavitha Subramanian',
      },
      stageEnteredAt: isoTs(-5),
      lastActivityAt: isoTs(-1),
      closeDateHistory: [],
      createdAt: isoTs(-32),
      updatedAt: isoTs(-1),
    },
    {
      id: opp2Id,
      tenantId,
      dealCode: 'OPP-3002',
      pipelineId: defaultPipe.id,
      title: 'Deccan Clinics Annual Renewal + AI Pack',
      accountName: 'Deccan Precision Healthcare Clinics',
      dealType: 'renewal',
      productLine: 'AI & Analytics',
      valueINR: 1180000,
      currentArrINR: 940000,
      expansionDeltaINR: 240000,
      stageKey: 'proposal',
      probability: 65,
      expectedCloseDate: isoDay(-4), // Stale close date + slipped twice -> surfaces in Hygiene & Slippage!
      originalCloseDate: isoDay(-34),
      owner: 'ananya.deshmukh@succezo.in',
      team: 'West Enterprise Pod',
      territory: 'West India · Enterprise',
      nextStep: 'Review v2 commercial terms & discount approval with CFO',
      nextStepDueAt: isoTs(-2),
      competitorIds: [comp2Id],
      qualification: {
        budgetVerified: true,
        authorityMapped: true,
        needDocumented: true,
        timelineConfirmed: false,
        championName: 'Rohan Deshmukh',
      },
      stageEnteredAt: isoTs(-19), // > 14d threshold -> stalled deal!
      lastActivityAt: isoTs(-16),
      closeDateHistory: [
        {
          previousDate: isoDay(-18),
          newDate: isoDay(-4),
          slipDays: 14,
          reason: 'Clinic board deferred commercial sign-off pending DPDP clause',
          changedBy: 'ananya.deshmukh@succezo.in',
          changedAt: isoTs(-18),
        },
        {
          previousDate: isoDay(-34),
          newDate: isoDay(-18),
          slipDays: 16,
          reason: 'Requested additional AI analytics seat bundle',
          changedBy: 'ananya.deshmukh@succezo.in',
          changedAt: isoTs(-32),
        },
      ],
      createdAt: isoTs(-55),
      updatedAt: isoTs(-16),
    },
    {
      id: opp3Id,
      tenantId,
      dealCode: 'OPP-3003',
      pipelineId: defaultPipe.id,
      title: 'Malabar Cold-Chain Fleet & CRM Suite',
      accountName: 'Malabar Cold-Chain Logistics',
      dealType: 'new_business',
      productLine: 'Enterprise Suite',
      valueINR: 920000,
      stageKey: 'discovery',
      probability: 40,
      expectedCloseDate: isoDay(28),
      originalCloseDate: isoDay(28),
      owner: 'karthik.iyer@succezo.in',
      team: 'South Strategic Pod',
      territory: 'South India · Strategic',
      nextStep: '', // Intentionally missing next step -> surfaces in Pipeline Hygiene Assistant!
      competitorIds: [],
      qualification: {
        budgetVerified: false,
        authorityMapped: true,
        needDocumented: true,
        timelineConfirmed: false,
        championName: 'Siddharth Menon',
      },
      stageEnteredAt: isoTs(-6),
      lastActivityAt: isoTs(-4),
      closeDateHistory: [],
      createdAt: isoTs(-12),
      updatedAt: isoTs(-4),
    },
    {
      id: opp4Id,
      tenantId,
      dealCode: 'OPP-3004',
      pipelineId: defaultPipe.id,
      title: 'Sahyadri Logistics National Rollout',
      accountName: 'Sahyadri Express Logistics',
      dealType: 'new_business',
      productLine: 'Enterprise Suite',
      valueINR: 1850000,
      stageKey: 'closed_won',
      probability: 100,
      expectedCloseDate: isoDay(-7),
      originalCloseDate: isoDay(-7),
      owner: 'ananya.deshmukh@succezo.in',
      team: 'West Enterprise Pod',
      territory: 'West India · Enterprise',
      nextStep: 'Handed off to Accounting & Onboarding',
      competitorIds: [comp1Id],
      qualification: {
        budgetVerified: true,
        authorityMapped: true,
        needDocumented: true,
        timelineConfirmed: true,
        decisionCriteria: 'Rapid branch onboarding & automated GST billing',
      },
      stageEnteredAt: isoTs(-7),
      lastActivityAt: isoTs(-7),
      closeDateHistory: [],
      createdAt: isoTs(-45),
      updatedAt: isoTs(-7),
    },
    {
      id: opp5Id,
      tenantId,
      dealCode: 'OPP-3005',
      pipelineId: defaultPipe.id,
      title: 'Vindhya Retail POS + Expansion',
      accountName: 'Vindhya Retail Ventures LLP',
      dealType: 'expansion',
      productLine: 'Support & Success',
      valueINR: 680000,
      currentArrINR: 620000,
      expansionDeltaINR: 60000,
      stageKey: 'qualification',
      probability: 20,
      expectedCloseDate: isoDay(40),
      originalCloseDate: isoDay(40),
      owner: 'rohit.mehta@succezo.in',
      team: 'North Velocity Pod',
      territory: 'North India · Mid-Market',
      nextStep: 'Align with Customer Success on outlet stability before pitching add-ons',
      nextStepDueAt: isoTs(5),
      competitorIds: [comp2Id],
      qualification: {
        budgetVerified: false,
        authorityMapped: false,
        needDocumented: true,
        timelineConfirmed: false,
      },
      stageEnteredAt: isoTs(-3),
      lastActivityAt: isoTs(-2),
      closeDateHistory: [],
      createdAt: isoTs(-5),
      updatedAt: isoTs(-2),
    },
  ];
  seedOpps.forEach((o) => persistence.upsertInTenant('salesOpportunities', o));

  // Proposals (1 clean approved proposal on OPP-3001, 1 pending multi-gate approval proposal on OPP-3002)
  const prop1Items: SalesProposalLineItem[] = [
    {
      sku: 'ENT-OS-CORE',
      productName: 'Enterprise Business OS Annual License',
      quantity: 3,
      unitListPriceINR: 450000,
      unitCostINR: 135000,
      discountPercent: 8,
      lineTotalINR: Math.round(3 * 450000 * 0.92),
    },
    {
      sku: 'IMP-ONBOARD',
      productName: 'Dedicated Implementation & Migration',
      quantity: 2,
      unitListPriceINR: 180000,
      unitCostINR: 108000,
      discountPercent: 0,
      lineTotalINR: 360000,
    },
  ];
  const prop1Eval = evaluateProposalApprovals({
    lineItems: prop1Items,
    nonStandardTerms: [],
    legalClausesFlagged: false,
  });
  const prop1: SalesProposalRecord = {
    id: `sales-prop-${tenantId}-01`,
    tenantId,
    proposalNumber: 'PROP-5001',
    opportunityId: opp1Id,
    opportunityTitle: seedOpps[0].title,
    accountName: seedOpps[0].accountName,
    version: 1,
    status: 'sent',
    lineItems: prop1Items,
    ...prop1Eval,
    paymentTerms: 'Net 30',
    nonStandardTerms: [],
    legalClausesFlagged: false,
    validUntil: isoDay(20),
    createdBy: 'karthik.iyer@succezo.in',
    createdAt: isoTs(-8),
    updatedAt: isoTs(-6),
  };

  const prop2Items: SalesProposalLineItem[] = [
    {
      sku: 'ENT-OS-CORE',
      productName: 'Enterprise Business OS Annual License',
      quantity: 2,
      unitListPriceINR: 450000,
      unitCostINR: 180000,
      discountPercent: 22, // >15% triggers Discount Approval!
      lineTotalINR: Math.round(2 * 450000 * 0.78),
    },
    {
      sku: 'ENT-AI-PACK',
      productName: 'AI Operations & Automation Pack',
      quantity: 2,
      unitListPriceINR: 240000,
      unitCostINR: 165000, // high cost + discount pushes margin under 35% -> triggers Margin/Finance Review!
      discountPercent: 20,
      lineTotalINR: Math.round(2 * 240000 * 0.8),
    },
  ];
  const prop2Eval = evaluateProposalApprovals({
    lineItems: prop2Items,
    nonStandardTerms: ['Net 60 extended payment terms', 'Custom 99.95% SLA penalty credit'],
    legalClausesFlagged: true,
  });
  const prop2: SalesProposalRecord = {
    id: `sales-prop-${tenantId}-02`,
    tenantId,
    proposalNumber: 'PROP-5002',
    opportunityId: opp2Id,
    opportunityTitle: seedOpps[1].title,
    accountName: seedOpps[1].accountName,
    version: 1,
    status: 'pending_approval',
    lineItems: prop2Items,
    ...prop2Eval,
    paymentTerms: 'Net 60 (Non-Standard)',
    nonStandardTerms: ['Net 60 extended payment terms', 'Custom 99.95% SLA penalty credit'],
    legalClausesFlagged: true,
    validUntil: isoDay(14),
    createdBy: 'ananya.deshmukh@succezo.in',
    createdAt: isoTs(-10),
    updatedAt: isoTs(-10),
  };

  persistence.upsertInTenant('salesProposals', prop1);
  persistence.upsertInTenant('salesProposals', prop2);

  // Initial Commission entry for Closed-Won OPP-3004
  const commCalc = calculateDealCommission({
    opportunity: seedOpps[3],
    quotaAttainmentPercent: 84.1,
    acceptedProposalDiscountPercent: 5,
  });
  const seedComm: SalesCommissionRecord = {
    id: `sales-comm-${tenantId}-01`,
    tenantId,
    opportunityId: opp4Id,
    dealCode: seedOpps[3].dealCode,
    dealTitle: seedOpps[3].title,
    owner: seedOpps[3].owner,
    team: seedOpps[3].team,
    dealType: seedOpps[3].dealType,
    dealValueINR: seedOpps[3].valueINR,
    quotaAttainmentPercent: 84.1,
    ...commCalc,
    status: 'calculated',
    calculatedAt: isoTs(-6),
    updatedAt: isoTs(-6),
  };
  upsertGovernance(tenantId, 'commission', seedComm);
}

// ---------------------------------------------------------------------------
// Overview & Snapshot Assembly
// ---------------------------------------------------------------------------

export function getSalesOverviewSnapshot(tenantId: string) {
  ensureSeededSalesData(tenantId);
  const pipelines = persistence.listByTenant<SalesPipelineConfig>('salesPipelines', tenantId);
  const activePipeline = pipelines.find((p) => p.isDefault) || pipelines[0] || getDefaultSalesPipeline(tenantId);

  const rawOpps = persistence.listByTenant<SalesOpportunityRecord>('salesOpportunities', tenantId);
  const opportunities = rawOpps.map((o) => ({
    ...o,
    hygiene: evaluateOpportunityHygiene(o, activePipeline),
  }));

  const proposals = persistence
    .listByTenant<SalesProposalRecord>('salesProposals', tenantId)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const targets = listGovernanceByKind<SalesTargetRecord>(tenantId, 'target');
  const territories = listGovernanceByKind<SalesTerritoryRecord>(tenantId, 'territory');
  const competitors = listGovernanceByKind<SalesCompetitorRecord>(tenantId, 'competitor');
  const playbooks = listGovernanceByKind<SalesPlaybookRecord>(tenantId, 'playbook');
  const commissions = listGovernanceByKind<SalesCommissionRecord>(tenantId, 'commission');

  const forecastReport = computeSalesForecastsAndSlippage({
    opportunities,
    targets,
    pipeline: activePipeline,
  });

  const openOpps = opportunities.filter(
    (o) => o.stageKey !== 'closed_won' && o.stageKey !== 'closed_lost'
  );
  const stalledDeals = openOpps.filter((o) => o.hygiene?.isStalled);
  const missingNextStepDeals = openOpps.filter((o) => o.hygiene?.missingNextStep);
  const staleCloseDateDeals = openOpps.filter((o) => o.hygiene?.staleCloseDate);
  const pendingApprovalProposals = proposals.filter((p) =>
    p.status !== 'superseded' && p.approvalGates.some((g) => g.required && g.status === 'pending')
  );
  const renewalExpansionOpps = opportunities.filter(
    (o) => o.dealType === 'renewal' || o.dealType === 'expansion'
  );

  const hygieneAssistant = {
    avgHygieneScore:
      openOpps.length > 0
        ? Math.round(
            openOpps.reduce((s, o) => s + (o.hygiene?.hygieneScore ?? 100), 0) / openOpps.length
          )
        : 100,
    stalledCount: stalledDeals.length,
    missingNextStepCount: missingNextStepDeals.length,
    staleCloseDateCount: staleCloseDateDeals.length,
    items: openOpps
      .filter((o) => (o.hygiene?.issues.length || 0) > 0)
      .map((o) => ({
        opportunityId: o.id,
        dealCode: o.dealCode,
        title: o.title,
        owner: o.owner,
        stageKey: o.stageKey,
        valueINR: o.valueINR,
        hygieneScore: o.hygiene?.hygieneScore ?? 100,
        issues: o.hygiene?.issues || [],
      }))
      .sort((a, b) => a.hygieneScore - b.hygieneScore),
  };

  return {
    isolationContract: SALES_ISOLATION_CONTRACT,
    kpis: {
      openPipelineINR: forecastReport.summary.openPipelineINR,
      weightedForecastINR: forecastReport.summary.weightedOpenINR,
      closedWonINR: forecastReport.summary.closedWonINR,
      activeOpportunities: openOpps.length,
      stalledDeals: stalledDeals.length,
      hygieneAlerts: hygieneAssistant.items.length,
      pendingApprovals: pendingApprovalProposals.length,
      renewalExpansionCount: renewalExpansionOpps.length,
      slippedDeals: forecastReport.slippageAnalysis.slippedDealCount,
      openCommissionDisputes: commissions.filter(
        (c) => c.dispute && (c.dispute.reviewStatus === 'open' || c.dispute.reviewStatus === 'under_review')
      ).length,
    },
    pipelines,
    activePipeline,
    opportunities,
    proposals,
    forecastReport,
    targets,
    territories,
    competitors,
    playbooks,
    renewalsAndExpansions: renewalExpansionOpps,
    hygieneAssistant,
    commissions,
    approvedCatalog: getApprovedSalesCatalog(),
  };
}

// ---------------------------------------------------------------------------
// Express Sub-Router (`/api/services/sales/*`)
// ---------------------------------------------------------------------------

export function attachSalesMicroserviceRoutes(router: Router): void {
  // Overview & isolation boundary contract
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    return res.json({
      ok: true,
      tenantId,
      ...getSalesOverviewSnapshot(tenantId),
    });
  });

  // -------------------------------------------------------------------------
  // Submodule 1: Pipeline, Stages, Opportunities & Hygiene (`sales.pipeline`)
  // -------------------------------------------------------------------------
  router.get('/pipeline', requireModuleEntitlement('sales', 'sales.pipeline'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const snap = getSalesOverviewSnapshot(tenantId);
    return res.json({
      ok: true,
      tenantId,
      pipelines: snap.pipelines,
      activePipeline: snap.activePipeline,
      opportunities: snap.opportunities,
      hygieneAssistant: snap.hygieneAssistant,
    });
  });

  router.put('/pipeline/:pipelineId', requireModuleEntitlement('sales', 'sales.pipeline'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSalesData(tenantId);
    const existing = persistence.getInTenant<SalesPipelineConfig>(
      'salesPipelines',
      tenantId,
      String(req.params.pipelineId || '')
    );
    if (!existing) {
      return res.status(404).json({ error: 'Sales pipeline not found.' });
    }
    const body = req.body || {};
    const nextStages: SalesPipelineStage[] = Array.isArray(body.stages)
      ? body.stages.map((s: any, idx: number) => ({
          id: String(s.id || `stg-${idx + 1}`),
          key: s.key,
          name: String(s.name || s.key).trim(),
          order: Number(s.order ?? idx + 1),
          defaultProbability: Math.max(0, Math.min(100, Number(s.defaultProbability ?? 50))),
          maxDaysInStage: Math.max(1, Math.min(365, Number(s.maxDaysInStage ?? 14))),
          forecastCategory: s.forecastCategory || 'pipeline',
          exitRequirements: Array.isArray(s.exitRequirements) ? s.exitRequirements : [],
        }))
      : existing.stages;

    const updated: SalesPipelineConfig = {
      ...existing,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
      stages: nextStages,
      updatedAt: new Date().toISOString(),
    };
    persistence.upsertInTenant('salesPipelines', updated);
    return res.json({ ok: true, pipeline: updated });
  });

  router.post('/pipeline/opportunities', requireModuleEntitlement('sales', 'sales.pipeline'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSalesData(tenantId);
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const accountName = String(body.accountName || '').trim();
    if (!title || !accountName) {
      return res.status(400).json({ error: 'Opportunity title and accountName are required.' });
    }
    const valueINR = Math.max(0, Number(body.valueINR) || 0);
    const pipelines = persistence.listByTenant<SalesPipelineConfig>('salesPipelines', tenantId);
    const activePipe = pipelines.find((p) => p.isDefault) || pipelines[0] || getDefaultSalesPipeline(tenantId);
    const stageKey: SalesPipelineStage['key'] = body.stageKey || 'qualification';
    const stageDef = activePipe.stages.find((s) => s.key === stageKey) || activePipe.stages[0];

    const now = new Date().toISOString();
    const expectedCloseDate =
      typeof body.expectedCloseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expectedCloseDate)
        ? body.expectedCloseDate
        : new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    const territories = listGovernanceByKind<SalesTerritoryRecord>(tenantId, 'territory');
    const matchedTerr = territories.find((t) =>
      String(body.territory || '').toLowerCase().includes(t.region.toLowerCase())
    );

    const count = persistence.listByTenant<SalesOpportunityRecord>('salesOpportunities', tenantId).length;
    const dealType: SalesOpportunityRecord['dealType'] =
      body.dealType === 'renewal' || body.dealType === 'expansion' ? body.dealType : 'new_business';

    const opp: SalesOpportunityRecord = {
      id: `sales-opp-${crypto.randomBytes(5).toString('hex')}`,
      tenantId,
      dealCode: `OPP-${3001 + count}`,
      pipelineId: activePipe.id,
      title,
      accountName,
      crmAccountId: typeof body.crmAccountId === 'string' ? body.crmAccountId : undefined,
      dealType,
      productLine: String(body.productLine || 'Enterprise Suite').trim(),
      valueINR,
      currentArrINR: typeof body.currentArrINR === 'number' ? body.currentArrINR : undefined,
      expansionDeltaINR: typeof body.expansionDeltaINR === 'number' ? body.expansionDeltaINR : undefined,
      stageKey: stageDef.key,
      probability:
        typeof body.probability === 'number'
          ? Math.max(0, Math.min(100, Math.round(body.probability)))
          : stageDef.defaultProbability,
      expectedCloseDate,
      originalCloseDate: expectedCloseDate,
      owner: String(body.owner || matchedTerr?.owner || req.auth?.email || 'sales.rep@succezo.in').trim(),
      team: String(body.team || matchedTerr?.team || 'Enterprise Sales').trim(),
      territory: String(body.territory || matchedTerr?.name || 'India · National').trim(),
      nextStep: String(body.nextStep || '').trim(),
      nextStepDueAt: typeof body.nextStepDueAt === 'string' && body.nextStepDueAt ? body.nextStepDueAt : undefined,
      competitorIds: Array.isArray(body.competitorIds) ? body.competitorIds.map(String) : [],
      qualification: {
        budgetVerified: Boolean(body.qualification?.budgetVerified),
        authorityMapped: Boolean(body.qualification?.authorityMapped),
        needDocumented: Boolean(body.qualification?.needDocumented),
        timelineConfirmed: Boolean(body.qualification?.timelineConfirmed),
        decisionCriteria: typeof body.qualification?.decisionCriteria === 'string' ? body.qualification.decisionCriteria : undefined,
        championName: typeof body.qualification?.championName === 'string' ? body.qualification.championName : undefined,
      },
      stageEnteredAt: now,
      lastActivityAt: now,
      closeDateHistory: [],
      createdAt: now,
      updatedAt: now,
    };

    persistence.upsertInTenant('salesOpportunities', opp);
    return res.status(201).json({
      ok: true,
      opportunity: { ...opp, hygiene: evaluateOpportunityHygiene(opp, activePipe) },
    });
  });

  router.patch('/pipeline/opportunities/:oppId', requireModuleEntitlement('sales', 'sales.pipeline'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSalesData(tenantId);
    const existing = persistence.getInTenant<SalesOpportunityRecord>(
      'salesOpportunities',
      tenantId,
      String(req.params.oppId || '')
    );
    if (!existing) {
      return res.status(404).json({ error: 'Sales opportunity not found.' });
    }
    const body = req.body || {};
    const now = new Date().toISOString();
    const actor = req.auth?.email || req.auth?.uid || 'operator';

    // Track close-date slippage automatically whenever expectedCloseDate moves
    const nextCloseDate =
      typeof body.expectedCloseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expectedCloseDate)
        ? body.expectedCloseDate
        : existing.expectedCloseDate;
    const nextHistory = [...(existing.closeDateHistory || [])];
    if (nextCloseDate !== existing.expectedCloseDate) {
      const prevMs = Date.parse(`${existing.expectedCloseDate}T00:00:00Z`);
      const nextMs = Date.parse(`${nextCloseDate}T00:00:00Z`);
      const slipDays = Math.round((nextMs - prevMs) / 86400000);
      nextHistory.unshift({
        previousDate: existing.expectedCloseDate,
        newDate: nextCloseDate,
        slipDays,
        reason: String(body.closeDateChangeReason || 'Expected close date revised').trim(),
        changedBy: actor,
        changedAt: now,
      });
    }

    const updated: SalesOpportunityRecord = {
      ...existing,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title,
      valueINR: typeof body.valueINR === 'number' && Number.isFinite(body.valueINR) ? Math.max(0, body.valueINR) : existing.valueINR,
      probability:
        typeof body.probability === 'number' && Number.isFinite(body.probability)
          ? Math.max(0, Math.min(100, Math.round(body.probability)))
          : existing.probability,
      expectedCloseDate: nextCloseDate,
      closeDateHistory: nextHistory,
      owner: typeof body.owner === 'string' && body.owner.trim() ? body.owner.trim() : existing.owner,
      team: typeof body.team === 'string' && body.team.trim() ? body.team.trim() : existing.team,
      territory: typeof body.territory === 'string' && body.territory.trim() ? body.territory.trim() : existing.territory,
      nextStep: typeof body.nextStep === 'string' ? body.nextStep.trim() : existing.nextStep,
      nextStepDueAt: typeof body.nextStepDueAt === 'string' ? body.nextStepDueAt || undefined : existing.nextStepDueAt,
      competitorIds: Array.isArray(body.competitorIds) ? body.competitorIds.map(String) : existing.competitorIds,
      qualification: body.qualification
        ? {
            ...existing.qualification,
            ...body.qualification,
          }
        : existing.qualification,
      lastActivityAt: now,
      updatedAt: now,
    };

    persistence.upsertInTenant('salesOpportunities', updated);
    const pipelines = persistence.listByTenant<SalesPipelineConfig>('salesPipelines', tenantId);
    const activePipe = pipelines.find((p) => p.id === updated.pipelineId) || pipelines[0] || getDefaultSalesPipeline(tenantId);
    return res.json({
      ok: true,
      opportunity: { ...updated, hygiene: evaluateOpportunityHygiene(updated, activePipe) },
    });
  });

  // Stage Progression with strict Stage-Exit Validation + Accounting Closed-Won Event Bus Handoff
  router.post(
    '/pipeline/opportunities/:oppId/stage',
    requireModuleEntitlement('sales', 'sales.pipeline'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSalesData(tenantId);
      const existing = persistence.getInTenant<SalesOpportunityRecord>(
        'salesOpportunities',
        tenantId,
        String(req.params.oppId || '')
      );
      if (!existing) {
        return res.status(404).json({ error: 'Sales opportunity not found.' });
      }
      const body = req.body || {};
      const toStage = body.toStage as SalesPipelineStage['key'];
      const pipelines = persistence.listByTenant<SalesPipelineConfig>('salesPipelines', tenantId);
      const activePipe =
        pipelines.find((p) => p.id === existing.pipelineId) || pipelines[0] || getDefaultSalesPipeline(tenantId);
      const targetStageDef = activePipe.stages.find((s) => s.key === toStage);
      if (!targetStageDef) {
        return res.status(400).json({ error: 'Invalid target pipeline stage.' });
      }

      if (toStage === 'closed_lost') {
        const lossReason = String(body.lossReason || existing.qualification.lossReason || '').trim();
        if (!lossReason) {
          return res.status(422).json({
            code: 'LOSS_REASON_REQUIRED',
            error: 'Capturing a lossReason is mandatory when moving an opportunity to Closed Lost.',
          });
        }
      }

      const proposals = persistence.listByTenant<SalesProposalRecord>('salesProposals', tenantId);
      const validation = validateStageExitCriteria({
        opportunity: existing,
        pipeline: activePipe,
        toStage,
        proposals,
      });

      const allowOverride = Boolean(body.managerOverride && ['superadmin', 'admin', 'manager'].includes(String(req.auth?.role || '').toLowerCase()));
      if (!validation.allowed && !allowOverride) {
        return res.status(422).json({
          code: 'STAGE_EXIT_VALIDATION_FAILED',
          error: `Stage-exit validation failed moving from ${existing.stageKey} to ${toStage}.`,
          validation,
        });
      }

      const now = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'operator';
      let accountingCorrelationId = existing.accountingHandoffCorrelationId;
      let handoffEvent: unknown = undefined;

      // Isolated cross-domain handoff: Sales emits `sales.deal.won` -> Accounting (#08)
      if (toStage === 'closed_won' && existing.stageKey !== 'closed_won') {
        const handoff = await crossModuleEventBus.publish({
          tenantId,
          sourceModule: 'sales',
          targetModule: 'accounting',
          eventType: 'sales.deal.won',
          summary: `Sales Opportunity ${existing.dealCode} (${existing.title} · ₹${existing.valueINR.toLocaleString('en-IN')}) Closed Won`,
          payload: {
            opportunityId: existing.id,
            dealCode: existing.dealCode,
            accountName: existing.accountName,
            valueINR: existing.valueINR,
            owner: existing.owner,
            dealType: existing.dealType,
          },
          idempotencyKey: `sales-won-${tenantId}-${existing.id}`,
          actorUid: actor,
        });
        if (handoff.ok) {
          accountingCorrelationId = handoff.event.correlationId;
          handoffEvent = handoff.event;
        }
      }

      const updated: SalesOpportunityRecord = {
        ...existing,
        stageKey: toStage,
        probability: targetStageDef.defaultProbability,
        qualification:
          toStage === 'closed_lost'
            ? {
                ...existing.qualification,
                lossReason: String(body.lossReason || existing.qualification.lossReason || '').trim(),
                lossCategory: body.lossCategory || existing.qualification.lossCategory || 'other',
              }
            : existing.qualification,
        stageEnteredAt: now,
        lastActivityAt: now,
        accountingHandoffCorrelationId: accountingCorrelationId,
        updatedAt: now,
      };
      persistence.upsertInTenant('salesOpportunities', updated);

      return res.json({
        ok: true,
        validation,
        handoffEvent,
        opportunity: { ...updated, hygiene: evaluateOpportunityHygiene(updated, activePipe) },
      });
    }
  );

  // -------------------------------------------------------------------------
  // Submodule 2: Versioned Proposals & Multi-Gate Approvals (`sales.proposals`)
  // -------------------------------------------------------------------------
  router.get('/proposals', requireModuleEntitlement('sales', 'sales.proposals'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSalesData(tenantId);
    const proposals = persistence.listByTenant<SalesProposalRecord>('salesProposals', tenantId);
    return res.json({ ok: true, tenantId, proposals, approvedCatalog: getApprovedSalesCatalog() });
  });

  router.post('/proposals', requireModuleEntitlement('sales', 'sales.proposals'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSalesData(tenantId);
    const body = req.body || {};
    const opp = persistence.getInTenant<SalesOpportunityRecord>(
      'salesOpportunities',
      tenantId,
      String(body.opportunityId || '')
    );
    if (!opp) {
      return res.status(404).json({ error: 'Valid opportunityId is required to generate a proposal.' });
    }

    const catalog = getApprovedSalesCatalog();
    const rawItems = Array.isArray(body.lineItems) && body.lineItems.length > 0 ? body.lineItems : [];
    if (rawItems.length === 0) {
      return res.status(400).json({ error: 'At least one approved catalog line item is required.' });
    }

    const lineItems: SalesProposalLineItem[] = rawItems.map((ri: any) => {
      const cat = catalog.find((c) => c.sku === ri.sku) || catalog[0];
      const quantity = Math.max(1, Math.round(Number(ri.quantity) || 1));
      const discountPercent = Math.max(0, Math.min(60, Number(ri.discountPercent) || 0));
      const unitListPriceINR = cat.unitListPriceINR;
      const unitCostINR =
        typeof ri.unitCostINR === 'number' && ri.unitCostINR >= 0 ? ri.unitCostINR : cat.unitCostINR;
      const lineTotalINR = Math.round(unitListPriceINR * quantity * (1 - discountPercent / 100));
      return {
        sku: cat.sku,
        productName: cat.title,
        quantity,
        unitListPriceINR,
        unitCostINR,
        discountPercent,
        lineTotalINR,
      };
    });

    const nonStandardTerms: string[] = Array.isArray(body.nonStandardTerms)
      ? body.nonStandardTerms.map((t: unknown) => String(t).trim()).filter(Boolean)
      : [];
    const legalClausesFlagged = Boolean(body.legalClausesFlagged);
    const evalResult = evaluateProposalApprovals({
      lineItems,
      nonStandardTerms,
      legalClausesFlagged,
    });

    const existingProps = persistence.listByTenant<SalesProposalRecord>('salesProposals', tenantId);
    const now = new Date().toISOString();
    const proposal: SalesProposalRecord = {
      id: `sales-prop-${crypto.randomBytes(5).toString('hex')}`,
      tenantId,
      proposalNumber: `PROP-${5001 + existingProps.length}`,
      opportunityId: opp.id,
      opportunityTitle: opp.title,
      accountName: opp.accountName,
      version: 1,
      status: evalResult.requiresApproval ? 'pending_approval' : 'draft',
      lineItems,
      ...evalResult,
      paymentTerms: String(body.paymentTerms || (nonStandardTerms.length > 0 ? 'Custom Commercial Terms' : 'Net 30')),
      nonStandardTerms,
      legalClausesFlagged,
      validUntil:
        typeof body.validUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.validUntil)
          ? body.validUntil
          : new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
      createdBy: req.auth?.email || req.auth?.uid || 'operator',
      createdAt: now,
      updatedAt: now,
    };

    persistence.upsertInTenant('salesProposals', proposal);
    return res.status(201).json({ ok: true, proposal });
  });

  // Proposal Versioning (creates v2, v3... and marks previous revision superseded)
  router.post('/proposals/:proposalId/revise', requireModuleEntitlement('sales', 'sales.proposals'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSalesData(tenantId);
    const existing = persistence.getInTenant<SalesProposalRecord>(
      'salesProposals',
      tenantId,
      String(req.params.proposalId || '')
    );
    if (!existing) {
      return res.status(404).json({ error: 'Proposal not found.' });
    }
    const body = req.body || {};
    const discountOverride =
      typeof body.discountPercent === 'number' ? Math.max(0, Math.min(60, body.discountPercent)) : undefined;
    const nextLineItems: SalesProposalLineItem[] = existing.lineItems.map((li) => {
      const nextDisc = discountOverride !== undefined ? discountOverride : li.discountPercent;
      return {
        ...li,
        discountPercent: nextDisc,
        lineTotalINR: Math.round(li.unitListPriceINR * li.quantity * (1 - nextDisc / 100)),
      };
    });
    const nextNonStandard = Array.isArray(body.nonStandardTerms)
      ? body.nonStandardTerms.map((t: unknown) => String(t).trim()).filter(Boolean)
      : existing.nonStandardTerms;
    const nextLegal =
      typeof body.legalClausesFlagged === 'boolean'
        ? body.legalClausesFlagged
        : existing.legalClausesFlagged;

    const evalResult = evaluateProposalApprovals({
      lineItems: nextLineItems,
      nonStandardTerms: nextNonStandard,
      legalClausesFlagged: nextLegal,
    });

    const now = new Date().toISOString();
    // Mark prior version superseded
    persistence.upsertInTenant('salesProposals', {
      ...existing,
      status: 'superseded',
      updatedAt: now,
    });

    const revised: SalesProposalRecord = {
      ...existing,
      id: `sales-prop-${crypto.randomBytes(5).toString('hex')}`,
      version: existing.version + 1,
      parentProposalId: existing.id,
      status: evalResult.requiresApproval ? 'pending_approval' : 'draft',
      lineItems: nextLineItems,
      ...evalResult,
      nonStandardTerms: nextNonStandard,
      legalClausesFlagged: nextLegal,
      paymentTerms: String(body.paymentTerms || existing.paymentTerms),
      createdBy: req.auth?.email || req.auth?.uid || 'operator',
      createdAt: now,
      updatedAt: now,
    };
    persistence.upsertInTenant('salesProposals', revised);
    return res.status(201).json({ ok: true, proposal: revised, supersededProposalId: existing.id });
  });

  // Multi-Gate Commercial Approval Decision (discount | non_standard_terms | margin_finance | legal)
  router.post(
    '/proposals/:proposalId/approvals/:gateType',
    requireModuleEntitlement('sales', 'sales.proposals'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSalesData(tenantId);
      const existing = persistence.getInTenant<SalesProposalRecord>(
        'salesProposals',
        tenantId,
        String(req.params.proposalId || '')
      );
      if (!existing) {
        return res.status(404).json({ error: 'Proposal not found.' });
      }
      const gateType = String(req.params.gateType || '') as SalesApprovalGateType;
      const decision = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
      const now = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'approver';

      let matched = false;
      const nextGates = existing.approvalGates.map((g) => {
        if (g.gateType !== gateType) return g;
        matched = true;
        return {
          ...g,
          status: decision as 'approved' | 'rejected',
          decidedBy: actor,
          decidedAt: now,
          decisionNote: String(req.body?.note || `${decision} by ${actor}`).trim(),
        };
      });
      if (!matched) {
        return res.status(404).json({ error: 'Approval gate type not found on proposal.' });
      }

      const anyRejected = nextGates.some((g) => g.required && g.status === 'rejected');
      const allCleared = nextGates.every((g) => !g.required || g.status === 'approved');
      const nextStatus: SalesProposalRecord['status'] = anyRejected
        ? 'rejected'
        : allCleared && existing.status === 'pending_approval'
          ? 'draft'
          : existing.status;

      const updated: SalesProposalRecord = {
        ...existing,
        approvalGates: nextGates,
        status: nextStatus,
        updatedAt: now,
      };
      persistence.upsertInTenant('salesProposals', updated);
      return res.json({ ok: true, proposal: updated });
    }
  );

  // Proposal Customer Acceptance / Send Status (blocks if approval gates pending!)
  router.patch(
    '/proposals/:proposalId/status',
    requireModuleEntitlement('sales', 'sales.proposals'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSalesData(tenantId);
      const existing = persistence.getInTenant<SalesProposalRecord>(
        'salesProposals',
        tenantId,
        String(req.params.proposalId || '')
      );
      if (!existing) {
        return res.status(404).json({ error: 'Proposal not found.' });
      }
      const nextStatus = req.body?.status as SalesProposalRecord['status'];
      if (!['sent', 'accepted', 'rejected', 'draft'].includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid proposal status.' });
      }

      const pendingGates = existing.approvalGates.filter(
        (g) => g.required && g.status !== 'approved'
      );
      if ((nextStatus === 'sent' || nextStatus === 'accepted') && pendingGates.length > 0) {
        return res.status(409).json({
          code: 'APPROVAL_GATES_PENDING',
          error: `Cannot mark proposal ${nextStatus}: ${pendingGates.length} required commercial approval gate(s) are not yet approved.`,
          pendingGates,
        });
      }

      const now = new Date().toISOString();
      const updated: SalesProposalRecord = {
        ...existing,
        status: nextStatus,
        customerDecisionAt: nextStatus === 'accepted' || nextStatus === 'rejected' ? now : existing.customerDecisionAt,
        customerNote: typeof req.body?.customerNote === 'string' ? req.body.customerNote.trim() : existing.customerNote,
        updatedAt: now,
      };
      persistence.upsertInTenant('salesProposals', updated);
      return res.json({ ok: true, proposal: updated });
    }
  );

  // -------------------------------------------------------------------------
  // Submodule 3: Forecasting, Quotas, Territories & Commissions (`sales.forecasting`)
  // -------------------------------------------------------------------------
  router.get('/forecasts', requireModuleEntitlement('sales', 'sales.forecasting'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const snap = getSalesOverviewSnapshot(tenantId);
    return res.json({
      ok: true,
      tenantId,
      forecastReport: snap.forecastReport,
      targets: snap.targets,
      territories: snap.territories,
      commissions: snap.commissions,
    });
  });

  router.post('/forecasts/targets', requireModuleEntitlement('sales', 'sales.forecasting'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSalesData(tenantId);
    const body = req.body || {};
    const scopeName = String(body.scopeName || '').trim();
    const targetINR = Math.max(0, Number(body.targetINR) || 0);
    if (!scopeName || targetINR <= 0) {
      return res.status(400).json({ error: 'scopeName and positive targetINR are required.' });
    }
    const now = new Date().toISOString();
    const target: SalesTargetRecord = {
      id: `sales-tgt-${crypto.randomBytes(4).toString('hex')}`,
      tenantId,
      period: String(body.period || now.slice(0, 7)).trim(),
      scopeType: body.scopeType === 'team' || body.scopeType === 'territory' ? body.scopeType : 'employee',
      scopeName,
      targetINR,
      createdAt: now,
      updatedAt: now,
    };
    upsertGovernance(tenantId, 'target', target);
    return res.status(201).json({ ok: true, target });
  });

  router.delete('/forecasts/targets/:targetId', requireModuleEntitlement('sales', 'sales.forecasting'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    deleteGovernance(tenantId, String(req.params.targetId || ''));
    return res.json({ ok: true, deletedId: req.params.targetId });
  });

  router.post('/forecasts/territories', requireModuleEntitlement('sales', 'sales.forecasting'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSalesData(tenantId);
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const owner = String(body.owner || '').trim();
    if (!name || !owner) {
      return res.status(400).json({ error: 'Territory name and owner are required.' });
    }
    const terr: SalesTerritoryRecord = {
      id: `sales-terr-${crypto.randomBytes(4).toString('hex')}`,
      tenantId,
      name,
      region: String(body.region || name.split('·')[0] || 'National').trim(),
      segment: String(body.segment || 'Enterprise').trim(),
      owner,
      team: String(body.team || 'Sales Pod').trim(),
      quotaAllocationINR: Math.max(0, Number(body.quotaAllocationINR) || 1000000),
      createdAt: new Date().toISOString(),
    };
    upsertGovernance(tenantId, 'territory', terr);
    return res.status(201).json({ ok: true, territory: terr });
  });

  router.delete('/forecasts/territories/:terrId', requireModuleEntitlement('sales', 'sales.forecasting'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    deleteGovernance(tenantId, String(req.params.terrId || ''));
    return res.json({ ok: true, deletedId: req.params.terrId });
  });

  // Commission Calculation & Dispute Review
  router.post('/forecasts/commissions/calculate', requireModuleEntitlement('sales', 'sales.forecasting'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const snap = getSalesOverviewSnapshot(tenantId);
    const wonOpps = snap.opportunities.filter((o) => o.stageKey === 'closed_won');
    const existingComms = snap.commissions;
    const now = new Date().toISOString();
    const calculated: SalesCommissionRecord[] = [];

    for (const opp of wonOpps) {
      const existing = existingComms.find((c) => c.opportunityId === opp.id);
      if (existing && (existing.status === 'disputed' || existing.status === 'adjusted' || existing.status === 'paid')) {
        calculated.push(existing);
        continue;
      }
      const empQuota = snap.forecastReport.quotaAttainment.find(
        (q) => q.scopeType === 'employee' && q.scopeName.toLowerCase() === opp.owner.toLowerCase()
      );
      const attainment = empQuota?.attainmentPercent ?? 80;
      const acceptedProp = snap.proposals.find(
        (p) => p.opportunityId === opp.id && (p.status === 'accepted' || p.status === 'sent')
      );
      const calc = calculateDealCommission({
        opportunity: opp,
        quotaAttainmentPercent: attainment,
        acceptedProposalDiscountPercent: acceptedProp?.discountPercent ?? 0,
      });

      const rec: SalesCommissionRecord = {
        id: existing?.id || `sales-comm-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        opportunityId: opp.id,
        dealCode: opp.dealCode,
        dealTitle: opp.title,
        owner: opp.owner,
        team: opp.team,
        dealType: opp.dealType,
        dealValueINR: opp.valueINR,
        quotaAttainmentPercent: attainment,
        ...calc,
        status: 'calculated',
        calculatedAt: now,
        updatedAt: now,
      };
      upsertGovernance(tenantId, 'commission', rec);
      calculated.push(rec);
    }

    return res.json({ ok: true, commissions: calculated });
  });

  router.post(
    '/forecasts/commissions/:commId/dispute',
    requireModuleEntitlement('sales', 'sales.forecasting'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSalesData(tenantId);
      const comms = listGovernanceByKind<SalesCommissionRecord>(tenantId, 'commission');
      const existing = comms.find((c) => c.id === req.params.commId);
      if (!existing) {
        return res.status(404).json({ error: 'Commission record not found.' });
      }
      const reason = String(req.body?.reason || '').trim();
      if (!reason) {
        return res.status(400).json({ error: 'Dispute reason is required.' });
      }
      const now = new Date().toISOString();
      const updated: SalesCommissionRecord = {
        ...existing,
        status: 'disputed',
        dispute: {
          raisedBy: req.auth?.email || req.auth?.uid || existing.owner,
          raisedAt: now,
          reason,
          expectedAmountINR:
            typeof req.body?.expectedAmountINR === 'number' ? req.body.expectedAmountINR : undefined,
          reviewStatus: 'open',
        },
        updatedAt: now,
      };
      upsertGovernance(tenantId, 'commission', updated);
      return res.json({ ok: true, commission: updated });
    }
  );

  router.patch(
    '/forecasts/commissions/:commId/dispute',
    requireModuleEntitlement('sales', 'sales.forecasting'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSalesData(tenantId);
      const comms = listGovernanceByKind<SalesCommissionRecord>(tenantId, 'commission');
      const existing = comms.find((c) => c.id === req.params.commId);
      if (!existing || !existing.dispute) {
        return res.status(404).json({ error: 'Commission dispute not found.' });
      }
      const reviewStatus = req.body?.reviewStatus === 'adjusted' ? 'adjusted' : 'upheld';
      const adjustedAmount =
        reviewStatus === 'adjusted' && typeof req.body?.adjustedAmountINR === 'number'
          ? Math.max(0, Math.round(req.body.adjustedAmountINR))
          : existing.commissionAmountINR;
      const now = new Date().toISOString();
      const reviewer = req.auth?.email || req.auth?.uid || 'finance-reviewer';

      const updated: SalesCommissionRecord = {
        ...existing,
        commissionAmountINR: adjustedAmount,
        status: reviewStatus === 'adjusted' ? 'adjusted' : 'approved',
        dispute: {
          ...existing.dispute,
          reviewStatus,
          reviewedBy: reviewer,
          reviewedAt: now,
          resolutionNote: String(req.body?.resolutionNote || `Dispute ${reviewStatus} by ${reviewer}`).trim(),
          adjustedAmountINR: reviewStatus === 'adjusted' ? adjustedAmount : undefined,
        },
        updatedAt: now,
      };
      upsertGovernance(tenantId, 'commission', updated);
      return res.json({ ok: true, commission: updated });
    }
  );

  // -------------------------------------------------------------------------
  // Submodule 4: Playbooks, Competitors & Renewals (`sales.playbooks_renewals`)
  // -------------------------------------------------------------------------
  router.get('/renewals', requireModuleEntitlement('sales', 'sales.playbooks_renewals'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const snap = getSalesOverviewSnapshot(tenantId);
    return res.json({
      ok: true,
      tenantId,
      renewalsAndExpansions: snap.renewalsAndExpansions,
      competitors: snap.competitors,
      playbooks: snap.playbooks,
    });
  });

  router.post('/renewals/competitors', requireModuleEntitlement('sales', 'sales.playbooks_renewals'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSalesData(tenantId);
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Competitor name is required.' });
    }
    const comp: SalesCompetitorRecord = {
      id: `sales-comp-${crypto.randomBytes(4).toString('hex')}`,
      tenantId,
      name,
      tier: body.tier === 'niche' || body.tier === 'legacy' ? body.tier : 'primary',
      strengths: Array.isArray(body.strengths)
        ? body.strengths.map(String).filter(Boolean)
        : String(body.strengths || '').split(',').map((s) => s.trim()).filter(Boolean),
      weaknesses: Array.isArray(body.weaknesses)
        ? body.weaknesses.map(String).filter(Boolean)
        : String(body.weaknesses || '').split(',').map((s) => s.trim()).filter(Boolean),
      winStrategy: String(body.winStrategy || 'Differentiate on deployment speed and unified governance.').trim(),
      pricingPosture: String(body.pricingPosture || 'Mid-to-high list pricing').trim(),
      updatedAt: new Date().toISOString(),
    };
    upsertGovernance(tenantId, 'competitor', comp);
    return res.status(201).json({ ok: true, competitor: comp });
  });

  router.delete('/renewals/competitors/:compId', requireModuleEntitlement('sales', 'sales.playbooks_renewals'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    deleteGovernance(tenantId, String(req.params.compId || ''));
    return res.json({ ok: true, deletedId: req.params.compId });
  });

  router.post('/renewals/playbooks', requireModuleEntitlement('sales', 'sales.playbooks_renewals'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSalesData(tenantId);
    const body = req.body || {};
    const title = String(body.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Playbook title is required.' });
    }
    const pb: SalesPlaybookRecord = {
      id: `sales-pb-${crypto.randomBytes(4).toString('hex')}`,
      tenantId,
      stageKey: body.stageKey || 'discovery',
      title,
      objective: String(body.objective || 'Execute repeatable stage qualification & value positioning.').trim(),
      checklist: Array.isArray(body.checklist)
        ? body.checklist.map(String).filter(Boolean)
        : String(body.checklist || '').split('\n').map((s) => s.trim()).filter(Boolean),
      talkTrack: String(body.talkTrack || '').trim(),
      objectionHandlers: Array.isArray(body.objectionHandlers) ? body.objectionHandlers : [],
      updatedAt: new Date().toISOString(),
    };
    upsertGovernance(tenantId, 'playbook', pb);
    return res.status(201).json({ ok: true, playbook: pb });
  });
}
