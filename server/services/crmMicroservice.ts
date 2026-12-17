import crypto from 'crypto';
import { Router } from 'express';
import { persistence, type TenantScopedRecord } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import { crmProfileIndex, type TenantCrossModuleBuckets } from './crmProfileIndex';
import {
  buildControlledTimelineSummary,
  buildCrmRelationshipGraph,
  buildDuplicateMergePreview,
  computeAccountIntelligence,
  computeCaseSlaMetrics,
  computeLeadNextBestActions,
  detectEntityDuplicates,
  evaluateLeadScoreWithConfig,
  getDefaultCrmAssignmentRules,
  getDefaultCrmScoringConfig,
  resolveAssignmentByRules,
  type CrmAccountIntelligence,
  type CrmActivityKind,
  type CrmActivityRecord,
  type CrmAssignmentRule,
  type CrmCampaignChannel,
  type CrmCampaignMembershipRecord,
  type CrmCampaignStatus,
  type CrmContactRecord,
  type CrmContactRole,
  type CrmControlledTimelineSummary,
  type CrmEntityMatchSignal,
  type CrmMergeAuditEntry,
  type CrmMergePreview,
  type CrmNextBestAction,
  type CrmRelationshipGraph,
  type CrmRelationshipLinkRecord,
  type CrmRelationshipType,
  type CrmScoringConfig,
  type EntityResolutionCandidate,
} from './crmIntelligenceEngine';

export type {
  CrmAccountIntelligence,
  CrmActivityKind,
  CrmActivityRecord,
  CrmAssignmentRule,
  CrmCampaignChannel,
  CrmCampaignMembershipRecord,
  CrmCampaignStatus,
  CrmContactRecord,
  CrmContactRole,
  CrmControlledTimelineSummary,
  CrmEntityMatchSignal,
  CrmMergeAuditEntry,
  CrmMergePreview,
  CrmNextBestAction,
  CrmRelationshipGraph,
  CrmRelationshipLinkRecord,
  CrmRelationshipType,
  CrmScoringConfig,
  EntityResolutionCandidate,
};

/**
 * Isolated CRM Microservice (`#02` — `/api/services/crm/*`)
 *
 * Strict Domain Ownership & Isolation Guarantee:
 * - OWNS: Customer Accounts, Multi-Contact Directory, Customer 360 Health/Churn/NBA,
 *         Lead Capture, Multi-Signal Deduplication, Merge Preview & Audit History,
 *         Configurable Lead Scoring (with Decay & Suppression), Territory & Assignment Rules,
 *         Activities/Reminders, Campaign Membership Tracking, Relationship Graph,
 *         Consent Registry, Lifecycle Segments, and SLA/Escalated Service Cases.
 * - ISOLATED FROM SALES: Never imports or writes to Sales opportunity pipelines,
 *         proposals, quotas, or forecasting tables. Handoffs occur strictly via
 *         `crossModuleEventBus.publish('crm' -> 'sales', 'crm.lead.qualified')`.
 * - ISOLATED FROM MARKETING: Never imports or writes to Marketing ad campaigns,
 *         landing pages, or ad-spend tables. Consented audience snapshots are
 *         shared strictly via `crossModuleEventBus.publish('crm' -> 'communication-hub', 'crm.segment.audience_exported')`.
 */

export interface CrmConsentRecord {
  emailOptIn: boolean;
  smsOptIn: boolean;
  whatsappOptIn: boolean;
  updatedAt: string;
}

export interface CrmTimelineNote {
  id: string;
  kind: 'note' | 'call' | 'email' | 'consent_update' | 'handoff';
  summary: string;
  actor: string;
  createdAt: string;
}

export interface CrmAccountRecord {
  id: string;
  tenantId: string;
  accountCode: string;
  companyName: string;
  industry: string;
  primaryContactName: string;
  primaryContactEmail: string;
  primaryContactPhone: string;
  territory: string;
  lifecycleTier: 'prospect' | 'active' | 'strategic' | 'at_risk';
  healthScore: number; // 0-100
  churnRisk: 'low' | 'medium' | 'high';
  accountOwner?: string;
  ownerTeam?: string;
  parentAccountId?: string;
  annualValueINR?: number;
  tags?: string[];
  consent: CrmConsentRecord;
  notes: CrmTimelineNote[];
  contacts?: CrmContactRecord[];
  activities?: CrmActivityRecord[];
  campaignMemberships?: CrmCampaignMembershipRecord[];
  relationships?: CrmRelationshipLinkRecord[];
  intelligence?: CrmAccountIntelligence;
  createdAt: string;
  updatedAt: string;
}

export interface CrmLeadRecord {
  id: string;
  tenantId: string;
  leadCode: string;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  territory?: string;
  industry?: string;
  source: 'inbound_web' | 'vcard_qr' | 'partner_referral' | 'event' | 'support_inquiry';
  score: number; // 0-100 effective score after decay/suppression
  rawScore?: number;
  decayPenalty?: number;
  inactiveDays?: number;
  suppressed?: boolean;
  suppressionReasons?: string[];
  scoreFactors: {
    profileCompleteness: number;
    businessDomain: number;
    consentVerified: number;
    engagementSignal: number;
  };
  status: 'new' | 'enriched' | 'qualified_handed_off' | 'merged' | 'disqualified';
  qualificationNotes?: string;
  disqualificationReason?: string;
  assignedOwner?: string;
  assignedTeam?: string;
  assignedByRuleId?: string;
  mergedIntoLeadId?: string;
  salesHandoffCorrelationId?: string;
  consentVerified: boolean;
  lastActivityAt?: string;
  nextBestActions?: CrmNextBestAction[];
  createdAt: string;
  updatedAt: string;
}

export interface CrmDuplicatePair {
  primaryLeadId: string;
  duplicateLeadId: string;
  matchReason: string;
  confidencePercent: number;
  signals: CrmEntityMatchSignal[];
  existingAccountMatch?: {
    accountId: string;
    accountCode: string;
    companyName: string;
    matchReason: string;
  };
}

export interface CrmSegmentRecord {
  id: string;
  tenantId: string;
  name: string;
  criteriaSummary: string;
  lifecycleFilter: 'all' | 'prospect' | 'active' | 'strategic' | 'at_risk';
  requireConsentChannel: 'email' | 'whatsapp' | 'sms' | 'any';
  territoryFilter?: string;
  industryFilter?: string;
  minHealthScore?: number;
  maxHealthScore?: number;
  churnRiskFilter?: 'all' | 'low' | 'medium' | 'high';
  memberCount: number;
  memberAccountIds?: string[];
  lastExportCorrelationId?: string;
  lastExportedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmServiceCaseRecord {
  id: string;
  tenantId: string;
  caseNumber: string;
  accountId: string;
  accountName: string;
  subject: string;
  category: 'onboarding' | 'billing_inquiry' | 'account_health' | 'consent_request' | 'escalation';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'resolved';
  assignee: string;
  slaTargetHours?: number;
  slaDueAt?: string;
  slaStatus?: 'on_track' | 'at_risk' | 'breached' | 'met';
  remainingHours?: number;
  escalationLevel?: 0 | 1 | 2;
  escalatedTo?: string;
  escalatedAt?: string;
  escalationReason?: string;
  createdAt: string;
  updatedAt: string;
}

interface CrmSettingsEnvelope {
  id: string;
  tenantId: string;
  kind: 'scoring_config' | 'assignment_rules' | 'merge_history';
  scoringConfig?: CrmScoringConfig;
  assignmentRules?: CrmAssignmentRule[];
  mergeHistory?: CrmMergeAuditEntry[];
  updatedAt: string;
}

export const CRM_ISOLATION_CONTRACT = {
  serviceId: 'crm' as const,
  blueprintNumber: '02',
  owns: [
    'Accounts, Multi-Contact Directory & Customer 360 Intelligence',
    'Lead Capture, Multi-Signal Entity Resolution, Merge Preview & Audit History',
    'Configurable Lead Scoring (Decay & Suppression) & Territory Assignment Rules',
    'Activities, Follow-Up Reminders, Campaign Membership & Relationship Graph',
    'Consent Registry, Lifecycle Segments & SLA/Escalated Service Cases',
  ],
  isolatedFrom: [
    {
      domain: 'sales',
      label: 'Sales Execution & Forecasting (#03)',
      boundaryRule: 'CRM never stores or mutates deal stages, proposals, quotes, or sales quotas.',
      eventHandoff: 'crm.lead.qualified',
    },
    {
      domain: 'marketing',
      label: 'Marketing & Growth (Communication Hub #18 / Landing CMS #20)',
      boundaryRule:
        'CRM never runs ad campaigns, landing builders, or bulk blast schedules; only tracks participation & exports consented segment IDs.',
      eventHandoff: 'crm.segment.audience_exported',
    },
  ],
};

// ---------------------------------------------------------------------------
// Tenant-Scoped CRM Settings Persistence (Scoring Config, Rules, Merge Audit)
// ---------------------------------------------------------------------------

export function getCrmScoringConfig(tenantId: string): CrmScoringConfig {
  const rec = persistence.getInTenant<CrmSettingsEnvelope>('crmSettings', tenantId, 'crm-scoring-config');
  if (rec?.scoringConfig) {
    return rec.scoringConfig;
  }
  const defaults = getDefaultCrmScoringConfig(tenantId);
  persistence.upsertInTenant('crmSettings', {
    id: 'crm-scoring-config',
    tenantId,
    kind: 'scoring_config',
    scoringConfig: defaults,
    updatedAt: defaults.updatedAt,
  });
  return defaults;
}

export function updateCrmScoringConfig(params: {
  tenantId: string;
  actorUid: string;
  patch: Partial<Pick<CrmScoringConfig, 'weights' | 'decay' | 'suppression' | 'qualificationThreshold'>>;
}): { scoringConfig: CrmScoringConfig; rescoredLeadCount: number } {
  ensureSeededCrmData(params.tenantId);
  const current = getCrmScoringConfig(params.tenantId);
  const now = new Date().toISOString();

  const clamp = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
  };

  const next: CrmScoringConfig = {
    ...current,
    weights: {
      profileCompleteness: clamp(params.patch.weights?.profileCompleteness, current.weights.profileCompleteness, 0, 50),
      businessDomain: clamp(params.patch.weights?.businessDomain, current.weights.businessDomain, 0, 50),
      consentVerified: clamp(params.patch.weights?.consentVerified, current.weights.consentVerified, 0, 50),
      engagementSignal: clamp(params.patch.weights?.engagementSignal, current.weights.engagementSignal, 0, 50),
    },
    decay: {
      enabled:
        typeof params.patch.decay?.enabled === 'boolean'
          ? params.patch.decay.enabled
          : current.decay.enabled,
      graceDays: clamp(params.patch.decay?.graceDays, current.decay.graceDays, 1, 90),
      pointsPerWeek: clamp(params.patch.decay?.pointsPerWeek, current.decay.pointsPerWeek, 0, 30),
      maxDecayPoints: clamp(params.patch.decay?.maxDecayPoints, current.decay.maxDecayPoints, 0, 80),
    },
    suppression: {
      suppressNoConsent:
        typeof params.patch.suppression?.suppressNoConsent === 'boolean'
          ? params.patch.suppression.suppressNoConsent
          : current.suppression.suppressNoConsent,
      suppressDisqualified:
        typeof params.patch.suppression?.suppressDisqualified === 'boolean'
          ? params.patch.suppression.suppressDisqualified
          : current.suppression.suppressDisqualified,
      suppressedDomains: Array.isArray(params.patch.suppression?.suppressedDomains)
        ? params.patch.suppression.suppressedDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
        : current.suppression.suppressedDomains,
      competitorKeywords: Array.isArray(params.patch.suppression?.competitorKeywords)
        ? params.patch.suppression.competitorKeywords.map((k) => String(k).trim().toLowerCase()).filter(Boolean)
        : current.suppression.competitorKeywords,
    },
    qualificationThreshold: clamp(params.patch.qualificationThreshold, current.qualificationThreshold, 20, 95),
    updatedAt: now,
    updatedBy: params.actorUid,
  };

  persistence.upsertInTenant('crmSettings', {
    id: 'crm-scoring-config',
    tenantId: params.tenantId,
    kind: 'scoring_config',
    scoringConfig: next,
    updatedAt: now,
  });

  // Re-evaluate all tenant leads immediately with the new scoring configuration
  const leads = persistence.listByTenant<CrmLeadRecord>('crmLeads', params.tenantId);
  for (const lead of leads) {
    const evalResult = evaluateLeadScoreWithConfig(lead, next);
    persistence.upsertInTenant('crmLeads', {
      ...lead,
      score: evalResult.score,
      rawScore: evalResult.rawScore,
      decayPenalty: evalResult.decayPenalty,
      inactiveDays: evalResult.inactiveDays,
      suppressed: evalResult.suppressed,
      suppressionReasons: evalResult.suppressionReasons,
      scoreFactors: evalResult.factors,
      updatedAt: now,
    });
  }

  crmProfileIndex.invalidateTenant(params.tenantId);
  return { scoringConfig: next, rescoredLeadCount: leads.length };
}

export function getCrmAssignmentRules(tenantId: string): CrmAssignmentRule[] {
  const rec = persistence.getInTenant<CrmSettingsEnvelope>('crmSettings', tenantId, 'crm-assignment-rules');
  if (rec?.assignmentRules && rec.assignmentRules.length > 0) {
    return rec.assignmentRules;
  }
  const defaults = getDefaultCrmAssignmentRules();
  persistence.upsertInTenant('crmSettings', {
    id: 'crm-assignment-rules',
    tenantId,
    kind: 'assignment_rules',
    assignmentRules: defaults,
    updatedAt: new Date().toISOString(),
  });
  return defaults;
}

export function saveCrmAssignmentRules(tenantId: string, rules: CrmAssignmentRule[]): CrmAssignmentRule[] {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  persistence.upsertInTenant('crmSettings', {
    id: 'crm-assignment-rules',
    tenantId,
    kind: 'assignment_rules',
    assignmentRules: sorted,
    updatedAt: new Date().toISOString(),
  });
  return sorted;
}

export function getCrmMergeHistory(tenantId: string): CrmMergeAuditEntry[] {
  const rec = persistence.getInTenant<CrmSettingsEnvelope>('crmSettings', tenantId, 'crm-merge-history');
  return rec?.mergeHistory || [];
}

function appendCrmMergeHistory(tenantId: string, entry: CrmMergeAuditEntry): CrmMergeAuditEntry[] {
  const current = getCrmMergeHistory(tenantId);
  const next = [entry, ...current].slice(0, 100);
  persistence.upsertInTenant('crmSettings', {
    id: 'crm-merge-history',
    tenantId,
    kind: 'merge_history',
    mergeHistory: next,
    updatedAt: entry.mergedAt,
  });
  return next;
}

// ---------------------------------------------------------------------------
// Hydration & Permitted Cross-Module 360 Read-Only Collectors
// ---------------------------------------------------------------------------

function normalizeAccountRecord(raw: CrmAccountRecord): CrmAccountRecord {
  const contacts: CrmContactRecord[] =
    Array.isArray(raw.contacts) && raw.contacts.length > 0
      ? raw.contacts
      : [
          {
            id: `cnt-primary-${raw.id}`,
            fullName: raw.primaryContactName,
            title: 'Primary Stakeholder',
            role: 'decision_maker',
            email: raw.primaryContactEmail,
            phone: raw.primaryContactPhone,
            isPrimary: true,
            consentEmail: raw.consent?.emailOptIn ?? true,
            consentWhatsapp: raw.consent?.whatsappOptIn ?? false,
            linkedSince: raw.createdAt,
          },
        ];

  const activities: CrmActivityRecord[] =
    Array.isArray(raw.activities) && raw.activities.length > 0
      ? raw.activities
      : (raw.notes || []).map((n) => ({
          id: n.id,
          kind: n.kind,
          subject: `${n.kind.replace('_', ' ')} logged`,
          summary: n.summary,
          actor: n.actor,
          owner: raw.accountOwner || n.actor,
          status: 'completed',
          sentiment: 'neutral',
          createdAt: n.createdAt,
        }));

  return {
    ...raw,
    contacts,
    activities,
    campaignMemberships: Array.isArray(raw.campaignMemberships) ? raw.campaignMemberships : [],
    relationships: Array.isArray(raw.relationships) ? raw.relationships : [],
    tags: Array.isArray(raw.tags) ? raw.tags : [],
  };
}

function collectAccountCrossModuleVisibility(
  tenantId: string,
  account: CrmAccountRecord,
  buckets?: TenantCrossModuleBuckets
) {
  const effectiveBuckets = buckets || crmProfileIndex.buildTenantCrossModuleBuckets(tenantId);
  return crmProfileIndex.resolveAccountVisibilityFromBuckets(effectiveBuckets, account);
}

function hydrateCaseWithSla(raw: CrmServiceCaseRecord): CrmServiceCaseRecord {
  const sla = computeCaseSlaMetrics(raw);
  return {
    ...raw,
    slaTargetHours: sla.slaTargetHours,
    slaDueAt: sla.slaDueAt,
    slaStatus: sla.slaStatus,
    remainingHours: sla.remainingHours,
    escalationLevel: raw.escalationLevel ?? 0,
  };
}

function hydrateAccountWithIntelligence(
  tenantId: string,
  raw: CrmAccountRecord,
  allCases: CrmServiceCaseRecord[],
  buckets?: TenantCrossModuleBuckets
): CrmAccountRecord {
  const normalized = normalizeAccountRecord(raw);
  const accountCases = buckets
    ? buckets.casesByAccountId.get(normalized.id) || []
    : allCases.filter((c) => c.accountId === normalized.id);
  const visibility = collectAccountCrossModuleVisibility(tenantId, normalized, buckets);
  const intelligence = computeAccountIntelligence({
    account: {
      id: normalized.id,
      companyName: normalized.companyName,
      lifecycleTier: normalized.lifecycleTier,
      accountOwner: normalized.accountOwner,
      consent: normalized.consent,
      contacts: normalized.contacts || [],
      activities: normalized.activities || [],
      campaignMemberships: normalized.campaignMemberships || [],
      relationships: normalized.relationships || [],
      updatedAt: normalized.updatedAt,
    },
    cases: accountCases,
    crossModuleCounts: visibility.counts,
  });

  return {
    ...normalized,
    healthScore: intelligence.healthScore,
    churnRisk: intelligence.churnRisk,
    intelligence,
  };
}

function hydrateLeadWithScoreAndNba(
  lead: CrmLeadRecord,
  config: CrmScoringConfig,
  duplicates: EntityResolutionCandidate[]
): CrmLeadRecord {
  const evalResult = evaluateLeadScoreWithConfig(lead, config);
  const hydrated: CrmLeadRecord = {
    ...lead,
    score: evalResult.score,
    rawScore: evalResult.rawScore,
    decayPenalty: evalResult.decayPenalty,
    inactiveDays: evalResult.inactiveDays,
    suppressed: evalResult.suppressed,
    suppressionReasons: evalResult.suppressionReasons,
    scoreFactors: evalResult.factors,
  };
  return {
    ...hydrated,
    nextBestActions: computeLeadNextBestActions(hydrated, duplicates, config.qualificationThreshold),
  };
}

// ---------------------------------------------------------------------------
// Seed Data
// ---------------------------------------------------------------------------

export function ensureSeededCrmData(tenantId: string): void {
  const existingAccounts = persistence.listByTenant<CrmAccountRecord>('crmAccounts', tenantId);
  if (existingAccounts.length > 0) return;

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const daysAgo = (d: number) => new Date(nowMs - d * 86400 * 1000).toISOString();
  const daysAhead = (d: number) => new Date(nowMs + d * 86400 * 1000).toISOString();
  const hoursAgo = (h: number) => new Date(nowMs - h * 3600 * 1000).toISOString();

  const scoringConfig = getCrmScoringConfig(tenantId);
  getCrmAssignmentRules(tenantId);

  const acc1Id = `crm-acc-${tenantId}-01`;
  const acc2Id = `crm-acc-${tenantId}-02`;
  const acc3Id = `crm-acc-${tenantId}-03`;

  const seedAccounts: CrmAccountRecord[] = [
    {
      id: acc1Id,
      tenantId,
      accountCode: 'ACC-1001',
      companyName: 'Coromandel Industrial Supplies Pvt Ltd',
      industry: 'Manufacturing & Distribution',
      primaryContactName: 'Dr. Kavitha Subramanian',
      primaryContactEmail: 'kavitha@coromandel-supplies.in',
      primaryContactPhone: '+91 98401 22410',
      territory: 'South India · Chennai',
      lifecycleTier: 'strategic',
      healthScore: 91,
      churnRisk: 'low',
      accountOwner: 'karthik.iyer@succezo.in',
      ownerTeam: 'South Strategic Pod',
      annualValueINR: 1850000,
      tags: ['GST Verified', 'Multi-Branch', 'QBR Enrolled'],
      consent: {
        emailOptIn: true,
        smsOptIn: true,
        whatsappOptIn: true,
        updatedAt: now,
      },
      contacts: [
        {
          id: `cnt-${tenantId}-01a`,
          fullName: 'Dr. Kavitha Subramanian',
          title: 'Chief Operating Officer',
          role: 'decision_maker',
          email: 'kavitha@coromandel-supplies.in',
          phone: '+91 98401 22410',
          isPrimary: true,
          consentEmail: true,
          consentWhatsapp: true,
          linkedSince: daysAgo(120),
          notes: 'Primary executive stakeholder for multi-plant rollouts.',
        },
        {
          id: `cnt-${tenantId}-01b`,
          fullName: 'Suresh Raghavan',
          title: 'Head of Procurement & Finance',
          role: 'billing',
          email: 'suresh.billing@coromandel-supplies.in',
          phone: '+91 98401 22499',
          isPrimary: false,
          consentEmail: true,
          consentWhatsapp: false,
          linkedSince: daysAgo(90),
        },
      ],
      notes: [
        {
          id: `note-${crypto.randomBytes(3).toString('hex')}`,
          kind: 'note',
          summary: 'Verified GST master contact and multi-branch billing point of contact.',
          actor: 'karthik.iyer@succezo.in',
          createdAt: daysAgo(2),
        },
      ],
      activities: [
        {
          id: `act-${tenantId}-01a`,
          kind: 'meeting',
          subject: 'Q2 Executive QBR & Expansion Roadmap',
          summary: 'Reviewed plant-level adoption metrics with Dr. Kavitha; positive feedback on SLA velocity.',
          actor: 'karthik.iyer@succezo.in',
          owner: 'karthik.iyer@succezo.in',
          contactId: `cnt-${tenantId}-01a`,
          status: 'completed',
          completedAt: daysAgo(2),
          sentiment: 'positive',
          createdAt: daysAgo(2),
        },
        {
          id: `act-${tenantId}-01b`,
          kind: 'reminder',
          subject: 'Confirm Q3 GST billing schedule with Procurement',
          summary: 'Follow up with Suresh Raghavan on consolidated PO billing cycle.',
          actor: 'karthik.iyer@succezo.in',
          owner: 'karthik.iyer@succezo.in',
          contactId: `cnt-${tenantId}-01b`,
          dueAt: daysAhead(5),
          status: 'open',
          sentiment: 'neutral',
          createdAt: daysAgo(1),
        },
      ],
      campaignMemberships: [
        {
          id: `camp-${tenantId}-01a`,
          campaignId: 'CMP-2026-QBR',
          campaignName: 'Enterprise Manufacturing Leadership Roundtable',
          channel: 'email',
          status: 'responded',
          consentBasis: 'Explicit Email Opt-In',
          enrolledBy: 'karthik.iyer@succezo.in',
          enrolledAt: daysAgo(15),
          lastEngagedAt: daysAgo(3),
        },
      ],
      relationships: [
        {
          id: `rel-${tenantId}-01`,
          targetAccountId: acc2Id,
          targetLabel: 'Deccan Precision Healthcare Clinics',
          relationType: 'partner_of',
          strength: 'strong',
          notes: 'Supplies sterile logistics equipment across West India clinics.',
          createdAt: daysAgo(45),
        },
      ],
      createdAt: daysAgo(120),
      updatedAt: daysAgo(1),
    },
    {
      id: acc2Id,
      tenantId,
      accountCode: 'ACC-1002',
      companyName: 'Deccan Precision Healthcare Clinics',
      industry: 'Healthcare',
      primaryContactName: 'Rohan Deshmukh',
      primaryContactEmail: 'rohan@deccanclinics.in',
      primaryContactPhone: '+91 98204 51092',
      territory: 'West India · Pune',
      lifecycleTier: 'active',
      healthScore: 76,
      churnRisk: 'medium',
      accountOwner: 'ananya.deshmukh@succezo.in',
      ownerTeam: 'West Enterprise Pod',
      annualValueINR: 940000,
      tags: ['Healthcare', 'DPDP Strict'],
      consent: {
        emailOptIn: true,
        smsOptIn: false,
        whatsappOptIn: true,
        updatedAt: daysAgo(5),
      },
      contacts: [
        {
          id: `cnt-${tenantId}-02a`,
          fullName: 'Rohan Deshmukh',
          title: 'Director of Clinic Operations',
          role: 'champion',
          email: 'rohan@deccanclinics.in',
          phone: '+91 98204 51092',
          isPrimary: true,
          consentEmail: true,
          consentWhatsapp: true,
          linkedSince: daysAgo(75),
        },
        {
          id: `cnt-${tenantId}-02b`,
          fullName: 'Dr. Meenal Joshi',
          title: 'Managing Partner',
          role: 'sponsor',
          email: 'meenal.joshi@deccanclinics.in',
          phone: '+91 98204 51100',
          isPrimary: false,
          consentEmail: true,
          consentWhatsapp: false,
          linkedSince: daysAgo(60),
        },
      ],
      notes: [
        {
          id: `note-${crypto.randomBytes(3).toString('hex')}`,
          kind: 'consent_update',
          summary: 'WhatsApp & Email consent verified; SMS opted out per compliance policy.',
          actor: 'ananya.deshmukh@succezo.in',
          createdAt: daysAgo(5),
        },
      ],
      activities: [
        {
          id: `act-${tenantId}-02a`,
          kind: 'consent_update',
          subject: 'DPDP Consent Posture Verified',
          summary: 'WhatsApp & Email consent verified; SMS opted out per clinic compliance mandate.',
          actor: 'ananya.deshmukh@succezo.in',
          owner: 'ananya.deshmukh@succezo.in',
          status: 'completed',
          completedAt: daysAgo(5),
          sentiment: 'positive',
          createdAt: daysAgo(5),
        },
        {
          id: `act-${tenantId}-02b`,
          kind: 'task',
          subject: 'Share branch-wise DPDP consent register export',
          summary: 'Prepare audit PDF for Rohan Deshmukh before compliance review.',
          actor: 'ananya.deshmukh@succezo.in',
          owner: 'ananya.deshmukh@succezo.in',
          dueAt: daysAhead(2),
          status: 'open',
          restricted: true,
          sentiment: 'neutral',
          createdAt: daysAgo(2),
        },
      ],
      campaignMemberships: [
        {
          id: `camp-${tenantId}-02a`,
          campaignId: 'CMP-2026-WA-CLINIC',
          campaignName: 'Clinic Patient Retention Playbook Series',
          channel: 'whatsapp',
          status: 'active',
          consentBasis: 'Explicit WhatsApp Opt-In',
          enrolledBy: 'ananya.deshmukh@succezo.in',
          enrolledAt: daysAgo(12),
          lastEngagedAt: daysAgo(4),
        },
      ],
      relationships: [
        {
          id: `rel-${tenantId}-02`,
          targetAccountId: acc1Id,
          targetLabel: 'Coromandel Industrial Supplies Pvt Ltd',
          relationType: 'referred_by',
          strength: 'strong',
          notes: 'Referred by Dr. Kavitha during South-West supply summit.',
          createdAt: daysAgo(70),
        },
      ],
      createdAt: daysAgo(75),
      updatedAt: daysAgo(2),
    },
    {
      id: acc3Id,
      tenantId,
      accountCode: 'ACC-1003',
      companyName: 'Vindhya Retail Ventures LLP',
      industry: 'Multi-Store Retail',
      primaryContactName: 'Ananya Verma',
      primaryContactEmail: 'ananya@vindhyaretail.in',
      primaryContactPhone: '+91 99100 88431',
      territory: 'North India · Gurugram',
      lifecycleTier: 'at_risk',
      healthScore: 48,
      churnRisk: 'high',
      accountOwner: 'priya.nair@succezo.in',
      ownerTeam: 'National Relationship Desk',
      annualValueINR: 620000,
      tags: ['Retention Watch', 'Outlet Onboarding'],
      consent: {
        emailOptIn: true,
        smsOptIn: false,
        whatsappOptIn: false,
        updatedAt: daysAgo(24),
      },
      contacts: [
        {
          id: `cnt-${tenantId}-03a`,
          fullName: 'Ananya Verma',
          title: 'Retail Operations Lead',
          role: 'influencer',
          email: 'ananya@vindhyaretail.in',
          phone: '+91 99100 88431',
          isPrimary: true,
          consentEmail: true,
          consentWhatsapp: false,
          linkedSince: daysAgo(90),
        },
      ],
      notes: [
        {
          id: `note-${crypto.randomBytes(3).toString('hex')}`,
          kind: 'call',
          summary: 'Quarterly relationship check-in flagged onboarding delay across 2 outlets.',
          actor: 'priya.nair@succezo.in',
          createdAt: daysAgo(25),
        },
      ],
      activities: [
        {
          id: `act-${tenantId}-03a`,
          kind: 'call',
          subject: 'Onboarding Delay Escalation Call',
          summary: 'Ananya expressed frustration regarding delayed POS/CRM sync across 2 Gurugram outlets (billing contact ananya@vindhyaretail.in).',
          actor: 'priya.nair@succezo.in',
          owner: 'priya.nair@succezo.in',
          status: 'completed',
          completedAt: daysAgo(25),
          sentiment: 'negative',
          restricted: true,
          createdAt: daysAgo(25),
        },
        {
          id: `act-${tenantId}-03b`,
          kind: 'reminder',
          subject: 'Executive recovery check-in call',
          summary: 'Confirm store manager sign-off and share revised go-live milestones.',
          actor: 'priya.nair@succezo.in',
          owner: 'priya.nair@succezo.in',
          dueAt: daysAgo(2), // intentionally overdue to surface event-driven churn & NBA!
          status: 'open',
          sentiment: 'neutral',
          createdAt: daysAgo(10),
        },
      ],
      campaignMemberships: [
        {
          id: `camp-${tenantId}-03a`,
          campaignId: 'CMP-2026-RETAIL',
          campaignName: 'Multi-Store Loyalty Benchmark Digest',
          channel: 'email',
          status: 'opted_out',
          consentBasis: 'Explicit Email Opt-In (later opted out of campaign)',
          enrolledBy: 'priya.nair@succezo.in',
          enrolledAt: daysAgo(40),
          lastEngagedAt: daysAgo(18),
        },
      ],
      relationships: [],
      createdAt: daysAgo(90),
      updatedAt: daysAgo(10),
    },
  ];

  for (const acc of seedAccounts) {
    persistence.upsertInTenant('crmAccounts', acc);
  }

  const rawSeedLeads: Array<Omit<CrmLeadRecord, 'score' | 'scoreFactors'>> = [
    {
      id: `crm-lead-${tenantId}-01`,
      tenantId,
      leadCode: 'LD-401',
      fullName: 'Siddharth Menon',
      email: 'siddharth@malabarlogistics.in',
      phone: '+91 98470 33118',
      company: 'Malabar Cold-Chain Logistics',
      territory: 'South India · Kochi',
      industry: 'Logistics & Cold Chain',
      source: 'partner_referral',
      status: 'enriched',
      assignedOwner: 'karthik.iyer@succezo.in',
      assignedTeam: 'South Strategic Pod',
      assignedByRuleId: 'crm-rule-south-tech',
      consentVerified: true,
      lastActivityAt: daysAgo(2),
      createdAt: daysAgo(5),
      updatedAt: daysAgo(2),
    },
    {
      id: `crm-lead-${tenantId}-02`,
      tenantId,
      leadCode: 'LD-402',
      fullName: 'Siddharth K. Menon',
      email: 'siddharth@malabarlogistics.in',
      phone: '9847033118',
      company: 'Malabar Logistics Pvt Ltd',
      territory: 'South India · Kochi',
      industry: 'Logistics & Cold Chain',
      source: 'vcard_qr',
      status: 'new',
      consentVerified: true,
      lastActivityAt: daysAgo(1),
      createdAt: daysAgo(3),
      updatedAt: daysAgo(1),
    },
    {
      id: `crm-lead-${tenantId}-03`,
      tenantId,
      leadCode: 'LD-403',
      fullName: 'Meera Krishnan',
      email: 'meera@kaveriacademy.edu.in',
      phone: '+91 97901 66420',
      company: 'Kaveri Technical Academy',
      territory: 'South India · Bengaluru',
      industry: 'Education',
      source: 'inbound_web',
      status: 'new',
      consentVerified: true,
      lastActivityAt: daysAgo(22), // demonstrates scoring decay (>14d grace period)
      createdAt: daysAgo(26),
      updatedAt: daysAgo(22),
    },
  ];

  for (const item of rawSeedLeads) {
    const evalScore = evaluateLeadScoreWithConfig(item, scoringConfig, nowMs);
    const fullLead: CrmLeadRecord = {
      ...item,
      score: evalScore.score,
      rawScore: evalScore.rawScore,
      decayPenalty: evalScore.decayPenalty,
      inactiveDays: evalScore.inactiveDays,
      suppressed: evalScore.suppressed,
      suppressionReasons: evalScore.suppressionReasons,
      scoreFactors: evalScore.factors,
    };
    persistence.upsertInTenant('crmLeads', fullLead);
  }

  const seedSegments: CrmSegmentRecord[] = [
    {
      id: `crm-seg-${tenantId}-01`,
      tenantId,
      name: 'Strategic & Active WhatsApp-Consented Accounts',
      criteriaSummary: 'Lifecycle in [strategic, active] AND WhatsApp opt-in = true',
      lifecycleFilter: 'active',
      requireConsentChannel: 'whatsapp',
      memberCount: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `crm-seg-${tenantId}-02`,
      tenantId,
      name: 'At-Risk Accounts · Executive Retention Watch',
      criteriaSummary: 'Health Score < 60 OR Churn Risk = high',
      lifecycleFilter: 'at_risk',
      requireConsentChannel: 'email',
      churnRiskFilter: 'high',
      memberCount: 1,
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const seg of seedSegments) {
    persistence.upsertInTenant('crmSegments', seg);
  }

  const seedCases: CrmServiceCaseRecord[] = [
    {
      id: `crm-case-${tenantId}-01`,
      tenantId,
      caseNumber: 'CASE-2041',
      accountId: acc3Id,
      accountName: seedAccounts[2].companyName,
      subject: 'Executive retention review & outlet onboarding sync',
      category: 'account_health',
      priority: 'high',
      status: 'in_progress',
      assignee: 'Relationship Desk · Priya',
      slaTargetHours: 12,
      slaDueAt: hoursAgo(3), // breached SLA to showcase live SLA & escalation engine
      escalationLevel: 1,
      escalatedTo: 'VP Customer Success',
      escalatedAt: hoursAgo(2),
      escalationReason: 'SLA target exceeded on At-Risk retail account.',
      createdAt: hoursAgo(15),
      updatedAt: hoursAgo(2),
    },
    {
      id: `crm-case-${tenantId}-02`,
      tenantId,
      caseNumber: 'CASE-2042',
      accountId: acc2Id,
      accountName: seedAccounts[1].companyName,
      subject: 'DPDP consent audit export for clinic branches',
      category: 'consent_request',
      priority: 'medium',
      status: 'open',
      assignee: 'Privacy Officer · Arjun',
      slaTargetHours: 24,
      slaDueAt: new Date(nowMs + 16 * 3600 * 1000).toISOString(),
      escalationLevel: 0,
      createdAt: hoursAgo(8),
      updatedAt: hoursAgo(8),
    },
  ];

  for (const item of seedCases) {
    persistence.upsertInTenant('crmCases', hydrateCaseWithSla(item));
  }
  crmProfileIndex.invalidateTenant(tenantId);
}

// ---------------------------------------------------------------------------
// Deduplication, Segmentation & Overview Snapshots
// ---------------------------------------------------------------------------

export function detectDuplicateLeads(
  leads: CrmLeadRecord[],
  accounts: CrmAccountRecord[] = []
): CrmDuplicatePair[] {
  return detectEntityDuplicates(leads, accounts);
}

function getMatchingSegmentAccounts(
  accounts: CrmAccountRecord[],
  seg: Pick<
    CrmSegmentRecord,
    'lifecycleFilter' | 'requireConsentChannel' | 'territoryFilter' | 'industryFilter' | 'minHealthScore' | 'maxHealthScore' | 'churnRiskFilter'
  >
): CrmAccountRecord[] {
  return accounts.filter((acc) => {
    const matchesLifecycle =
      seg.lifecycleFilter === 'all'
        ? true
        : seg.lifecycleFilter === 'active'
          ? acc.lifecycleTier === 'active' || acc.lifecycleTier === 'strategic'
          : acc.lifecycleTier === seg.lifecycleFilter;
    if (!matchesLifecycle) return false;

    if (seg.territoryFilter && seg.territoryFilter.trim()) {
      if (!acc.territory.toLowerCase().includes(seg.territoryFilter.trim().toLowerCase())) return false;
    }
    if (seg.industryFilter && seg.industryFilter.trim()) {
      if (!acc.industry.toLowerCase().includes(seg.industryFilter.trim().toLowerCase())) return false;
    }
    if (typeof seg.minHealthScore === 'number' && acc.healthScore < seg.minHealthScore) {
      return false;
    }
    if (typeof seg.maxHealthScore === 'number' && acc.healthScore > seg.maxHealthScore) {
      return false;
    }
    if (seg.churnRiskFilter && seg.churnRiskFilter !== 'all' && acc.churnRisk !== seg.churnRiskFilter) {
      return false;
    }

    if (seg.requireConsentChannel === 'email') return acc.consent.emailOptIn;
    if (seg.requireConsentChannel === 'whatsapp') return acc.consent.whatsappOptIn;
    if (seg.requireConsentChannel === 'sms') return acc.consent.smsOptIn;
    return acc.consent.emailOptIn || acc.consent.whatsappOptIn || acc.consent.smsOptIn;
  });
}

export function getCrmOverviewSnapshot(tenantId: string) {
  ensureSeededCrmData(tenantId);
  const scoringConfig = getCrmScoringConfig(tenantId);
  const assignmentRules = getCrmAssignmentRules(tenantId);
  const mergeHistory = getCrmMergeHistory(tenantId);

  const rawCases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId);
  const cases = rawCases.map(hydrateCaseWithSla);

  // Single-pass O(N + M) cross-module bucket build eliminates O(N * 4M) nested full-table scans
  const crossBuckets = crmProfileIndex.buildTenantCrossModuleBuckets(tenantId, cases);
  const rawAccounts = persistence.listByTenant<CrmAccountRecord>('crmAccounts', tenantId);
  const accounts = rawAccounts.map((acc) =>
    hydrateAccountWithIntelligence(tenantId, acc, cases, crossBuckets)
  );

  const rawLeads = persistence.listByTenant<CrmLeadRecord>('crmLeads', tenantId);
  const duplicates = detectDuplicateLeads(rawLeads, accounts);
  const leads = rawLeads.map((l) => hydrateLeadWithScoreAndNba(l, scoringConfig, duplicates));

  const segments = persistence.listByTenant<CrmSegmentRecord>('crmSegments', tenantId).map((seg) => {
    const matched = getMatchingSegmentAccounts(accounts, seg);
    return {
      ...seg,
      memberCount: matched.length,
      memberAccountIds: matched.map((m) => m.id),
    };
  });

  const avgHealthScore =
    accounts.length > 0
      ? Math.round(accounts.reduce((sum, a) => sum + (a.healthScore || 0), 0) / accounts.length)
      : 0;
  const emailConsentCount = accounts.filter((a) => a.consent?.emailOptIn).length;
  const consentRatePercent =
    accounts.length > 0 ? Math.round((emailConsentCount / accounts.length) * 100) : 0;

  const relationshipGraph: CrmRelationshipGraph = buildCrmRelationshipGraph(
    accounts.map((a) => ({
      id: a.id,
      accountCode: a.accountCode,
      companyName: a.companyName,
      territory: a.territory,
      lifecycleTier: a.lifecycleTier,
      healthScore: a.healthScore,
      accountOwner: a.accountOwner,
      ownerTeam: a.ownerTeam,
      contacts: a.contacts || [],
      relationships: a.relationships || [],
    }))
  );

  const openCases = cases.filter((c) => c.status !== 'resolved');
  const breachedSlaCases = openCases.filter((c) => c.slaStatus === 'breached').length;
  const totalContacts = accounts.reduce((sum, a) => sum + (a.contacts?.length || 0), 0);
  const openTasks = accounts.reduce(
    (sum, a) => sum + (a.activities || []).filter((act) => act.status === 'open').length,
    0
  );
  const highChurnAccounts = accounts.filter((a) => a.churnRisk === 'high').length;
  const activeCampaignMemberships = accounts.reduce(
    (sum, a) => sum + (a.campaignMemberships || []).filter((m) => m.status !== 'opted_out').length,
    0
  );

  return {
    isolationContract: CRM_ISOLATION_CONTRACT,
    kpis: {
      totalAccounts: accounts.length,
      totalContacts,
      activeLeads: leads.filter((l) => l.status !== 'merged' && l.status !== 'disqualified').length,
      qualifiedHandedOffToSales: leads.filter((l) => l.status === 'qualified_handed_off').length,
      duplicateCandidates: duplicates.length,
      avgHealthScore,
      consentRatePercent,
      openCases: openCases.length,
      breachedSlaCases,
      openTasks,
      highChurnAccounts,
      activeCampaignMemberships,
      totalSegments: segments.length,
    },
    accounts,
    leads,
    duplicates,
    segments,
    cases,
    scoringConfig,
    assignmentRules,
    mergeHistory,
    relationshipGraph,
  };
}

// ---------------------------------------------------------------------------
// Core & Advanced Service Functions
// ---------------------------------------------------------------------------

export function createCrmAccount(params: {
  tenantId: string;
  companyName: string;
  industry?: string;
  primaryContactName: string;
  primaryContactEmail: string;
  primaryContactPhone?: string;
  territory?: string;
  lifecycleTier?: CrmAccountRecord['lifecycleTier'];
  accountOwner?: string;
  ownerTeam?: string;
  annualValueINR?: number;
  emailOptIn?: boolean;
  smsOptIn?: boolean;
  whatsappOptIn?: boolean;
  actorUid: string;
}): CrmAccountRecord {
  ensureSeededCrmData(params.tenantId);
  const companyName = params.companyName.trim();
  const primaryContactName = params.primaryContactName.trim();
  const primaryContactEmail = params.primaryContactEmail.trim().toLowerCase();
  if (!companyName || !primaryContactName || !primaryContactEmail) {
    throw new Error('companyName, primaryContactName, and primaryContactEmail are required.');
  }

  const now = new Date().toISOString();
  const count = persistence.listByTenant<CrmAccountRecord>('crmAccounts', params.tenantId).length;
  const tier = params.lifecycleTier || 'prospect';
  const territory = (params.territory || 'India · National').trim();
  const industry = (params.industry || 'General Enterprise').trim();

  // Auto-apply territory assignment rule if owner wasn't explicitly specified
  const rules = getCrmAssignmentRules(params.tenantId);
  const matchedRule = !params.accountOwner
    ? resolveAssignmentByRules(
        { entityType: 'account', territory, industry, lifecycleTier: tier },
        rules
      )
    : null;

  const accountOwner = params.accountOwner?.trim() || matchedRule?.owner || params.actorUid;
  const ownerTeam = params.ownerTeam?.trim() || matchedRule?.team || 'Relationship Desk';

  const healthScore = tier === 'strategic' ? 92 : tier === 'active' ? 82 : tier === 'at_risk' ? 45 : 72;
  const churnRisk: CrmAccountRecord['churnRisk'] =
    healthScore < 55 ? 'high' : healthScore < 75 ? 'medium' : 'low';

  const accountId = `crm-acc-${crypto.randomBytes(5).toString('hex')}`;
  const primaryContactId = `cnt-${crypto.randomBytes(4).toString('hex')}`;

  const record: CrmAccountRecord = {
    id: accountId,
    tenantId: params.tenantId,
    accountCode: `ACC-${1001 + count}`,
    companyName,
    industry,
    primaryContactName,
    primaryContactEmail,
    primaryContactPhone: (params.primaryContactPhone || '').trim(),
    territory,
    lifecycleTier: tier,
    healthScore,
    churnRisk,
    accountOwner,
    ownerTeam,
    annualValueINR: typeof params.annualValueINR === 'number' ? params.annualValueINR : undefined,
    tags: [],
    consent: {
      emailOptIn: params.emailOptIn !== false,
      smsOptIn: Boolean(params.smsOptIn),
      whatsappOptIn: params.whatsappOptIn !== false,
      updatedAt: now,
    },
    contacts: [
      {
        id: primaryContactId,
        fullName: primaryContactName,
        title: 'Primary Contact',
        role: 'decision_maker',
        email: primaryContactEmail,
        phone: (params.primaryContactPhone || '').trim(),
        isPrimary: true,
        consentEmail: params.emailOptIn !== false,
        consentWhatsapp: params.whatsappOptIn !== false,
        linkedSince: now,
      },
    ],
    notes: [
      {
        id: `note-${crypto.randomBytes(3).toString('hex')}`,
        kind: 'note',
        summary: `Account created in isolated CRM Customer 360 by ${params.actorUid}${
          matchedRule ? ` (auto-routed via "${matchedRule.ruleName}")` : ''
        }.`,
        actor: params.actorUid,
        createdAt: now,
      },
    ],
    activities: [
      {
        id: `act-${crypto.randomBytes(4).toString('hex')}`,
        kind: 'note',
        subject: 'Account Created & Routed',
        summary: `Account created by ${params.actorUid}. Owner: ${accountOwner} (${ownerTeam}).`,
        actor: params.actorUid,
        owner: accountOwner,
        contactId: primaryContactId,
        status: 'completed',
        completedAt: now,
        sentiment: 'positive',
        createdAt: now,
      },
    ],
    campaignMemberships: [],
    relationships: [],
    createdAt: now,
    updatedAt: now,
  };

  persistence.upsertInTenant('crmAccounts', record);
  crmProfileIndex.invalidateTenant(params.tenantId);
  return hydrateAccountWithIntelligence(
    params.tenantId,
    record,
    persistence.listByTenant<CrmServiceCaseRecord>('crmCases', params.tenantId).map(hydrateCaseWithSla)
  );
}

export function createCrmLead(params: {
  tenantId: string;
  fullName: string;
  email: string;
  phone?: string;
  company?: string;
  territory?: string;
  industry?: string;
  source?: CrmLeadRecord['source'];
  consentVerified?: boolean;
  assignedOwner?: string;
  assignedTeam?: string;
  autoAssign?: boolean;
}): { lead: CrmLeadRecord; duplicates: CrmDuplicatePair[] } {
  ensureSeededCrmData(params.tenantId);
  const fullName = params.fullName.trim();
  const email = params.email.trim().toLowerCase();
  if (!fullName || !email) {
    throw new Error('fullName and email are required to create a CRM lead.');
  }
  const phone = (params.phone || '').trim();
  const company = (params.company || 'Independent Organization').trim();
  const territory = (params.territory || 'India · National').trim();
  const industry = (params.industry || '').trim();
  const source = params.source || 'inbound_web';
  const consentVerified = params.consentVerified !== false;

  const scoringConfig = getCrmScoringConfig(params.tenantId);
  const now = new Date().toISOString();
  const evalResult = evaluateLeadScoreWithConfig(
    {
      fullName,
      email,
      phone,
      company,
      consentVerified,
      source,
      status: 'new',
      lastActivityAt: now,
      createdAt: now,
    },
    scoringConfig
  );

  // Rule-based territory/source lead assignment
  const rules = getCrmAssignmentRules(params.tenantId);
  const matchedRule =
    !params.assignedOwner && params.autoAssign !== false
      ? resolveAssignmentByRules(
          {
            entityType: 'lead',
            territory,
            industry,
            score: evalResult.score,
            source,
          },
          rules
        )
      : null;

  const count = persistence.listByTenant<CrmLeadRecord>('crmLeads', params.tenantId).length;
  const lead: CrmLeadRecord = {
    id: `crm-lead-${crypto.randomBytes(5).toString('hex')}`,
    tenantId: params.tenantId,
    leadCode: `LD-${401 + count}`,
    fullName,
    email,
    phone,
    company,
    territory,
    industry: industry || undefined,
    source,
    score: evalResult.score,
    rawScore: evalResult.rawScore,
    decayPenalty: evalResult.decayPenalty,
    inactiveDays: evalResult.inactiveDays,
    suppressed: evalResult.suppressed,
    suppressionReasons: evalResult.suppressionReasons,
    scoreFactors: evalResult.factors,
    status: 'new',
    assignedOwner: params.assignedOwner?.trim() || matchedRule?.owner,
    assignedTeam: params.assignedTeam?.trim() || matchedRule?.team,
    assignedByRuleId: matchedRule?.ruleId,
    consentVerified,
    lastActivityAt: now,
    createdAt: now,
    updatedAt: now,
  };

  persistence.upsertInTenant('crmLeads', lead);
  crmProfileIndex.invalidateTenant(params.tenantId);
  const allLeads = persistence.listByTenant<CrmLeadRecord>('crmLeads', params.tenantId);
  const allAccounts = persistence.listByTenant<CrmAccountRecord>('crmAccounts', params.tenantId);
  const duplicates = detectDuplicateLeads(allLeads, allAccounts);
  return {
    lead: hydrateLeadWithScoreAndNba(lead, scoringConfig, duplicates),
    duplicates,
  };
}

export function previewCrmDuplicateMerge(params: {
  tenantId: string;
  primaryLeadId: string;
  duplicateLeadId: string;
}): CrmMergePreview {
  ensureSeededCrmData(params.tenantId);
  const primary = persistence.getInTenant<CrmLeadRecord>('crmLeads', params.tenantId, params.primaryLeadId);
  const duplicate = persistence.getInTenant<CrmLeadRecord>('crmLeads', params.tenantId, params.duplicateLeadId);
  if (!primary || !duplicate || primary.id === duplicate.id) {
    throw new Error('Valid distinct primaryLeadId and duplicateLeadId are required.');
  }
  const allLeads = persistence.listByTenant<CrmLeadRecord>('crmLeads', params.tenantId);
  const allAccounts = persistence.listByTenant<CrmAccountRecord>('crmAccounts', params.tenantId);
  const duplicates = detectEntityDuplicates(allLeads, allAccounts);
  const matched = duplicates.find(
    (d) =>
      (d.primaryLeadId === primary.id && d.duplicateLeadId === duplicate.id) ||
      (d.primaryLeadId === duplicate.id && d.duplicateLeadId === primary.id)
  );
  return buildDuplicateMergePreview(primary, duplicate, matched);
}

export function mergeCrmDuplicateLeads(params: {
  tenantId: string;
  primaryLeadId: string;
  duplicateLeadId: string;
  actorUid?: string;
  reason?: string;
}): {
  primary: CrmLeadRecord;
  mergedDuplicate: CrmLeadRecord;
  remainingDuplicates: CrmDuplicatePair[];
  auditEntry: CrmMergeAuditEntry;
} {
  ensureSeededCrmData(params.tenantId);
  const primary = persistence.getInTenant<CrmLeadRecord>(
    'crmLeads',
    params.tenantId,
    params.primaryLeadId
  );
  const duplicate = persistence.getInTenant<CrmLeadRecord>(
    'crmLeads',
    params.tenantId,
    params.duplicateLeadId
  );
  if (!primary || !duplicate || primary.id === duplicate.id) {
    throw new Error('Valid distinct primaryLeadId and duplicateLeadId are required.');
  }

  const preview = previewCrmDuplicateMerge({
    tenantId: params.tenantId,
    primaryLeadId: primary.id,
    duplicateLeadId: duplicate.id,
  });

  const now = new Date().toISOString();
  const resolvedPhone = primary.phone || duplicate.phone;
  const resolvedCompany =
    duplicate.company &&
    duplicate.company.length > primary.company.length &&
    duplicate.company.toLowerCase() !== 'independent organization'
      ? duplicate.company
      : primary.company || duplicate.company;
  const resolvedTerritory = primary.territory || duplicate.territory;
  const resolvedOwner = primary.assignedOwner || duplicate.assignedOwner;
  const resolvedTeam = primary.assignedTeam || duplicate.assignedTeam;

  const enrichedPrimary: CrmLeadRecord = {
    ...primary,
    phone: resolvedPhone,
    company: resolvedCompany,
    territory: resolvedTerritory,
    assignedOwner: resolvedOwner,
    assignedTeam: resolvedTeam,
    consentVerified: primary.consentVerified || duplicate.consentVerified,
    score: Math.min(100, Math.max(primary.score, duplicate.score) + 4),
    status: primary.status === 'new' ? 'enriched' : primary.status,
    lastActivityAt: now,
    updatedAt: now,
  };

  const mergedDuplicate: CrmLeadRecord = {
    ...duplicate,
    status: 'merged',
    mergedIntoLeadId: primary.id,
    updatedAt: now,
  };

  persistence.upsertInTenant('crmLeads', enrichedPrimary);
  persistence.upsertInTenant('crmLeads', mergedDuplicate);
  crmProfileIndex.invalidateTenant(params.tenantId);

  const auditEntry: CrmMergeAuditEntry = {
    id: `crm-mrg-${crypto.randomBytes(5).toString('hex')}`,
    tenantId: params.tenantId,
    primaryLeadId: primary.id,
    primaryLeadCode: primary.leadCode,
    duplicateLeadId: duplicate.id,
    duplicateLeadCode: duplicate.leadCode,
    mergedBy: params.actorUid || 'operator',
    mergedAt: now,
    confidencePercent: preview.confidencePercent,
    matchReason: preview.matchReason,
    reason: params.reason?.trim() || 'Resolved duplicate entity pair via CRM Entity Resolution',
    fieldResolutionSummary: preview.fieldDiffs
      .filter((d) => d.resolutionSource !== 'unchanged')
      .map((d) => `${d.label}: "${d.resolvedValue}" (${d.resolutionSource})`),
  };
  appendCrmMergeHistory(params.tenantId, auditEntry);

  const allLeads = persistence.listByTenant<CrmLeadRecord>('crmLeads', params.tenantId);
  const allAccounts = persistence.listByTenant<CrmAccountRecord>('crmAccounts', params.tenantId);
  return {
    primary: enrichedPrimary,
    mergedDuplicate,
    remainingDuplicates: detectDuplicateLeads(allLeads, allAccounts),
    auditEntry,
  };
}

export async function qualifyCrmLeadForSalesHandoff(params: {
  tenantId: string;
  leadId: string;
  actorUid: string;
  qualificationNotes?: string;
}) {
  ensureSeededCrmData(params.tenantId);
  const lead = persistence.getInTenant<CrmLeadRecord>('crmLeads', params.tenantId, params.leadId);
  if (!lead) {
    return { ok: false as const, httpStatus: 404, code: 'LEAD_NOT_FOUND', error: 'CRM lead not found.' };
  }
  if (lead.status === 'merged') {
    return {
      ok: false as const,
      httpStatus: 409,
      code: 'LEAD_MERGED',
      error: 'Merged duplicate lead cannot be qualified independently.',
    };
  }
  if (lead.status === 'disqualified') {
    return {
      ok: false as const,
      httpStatus: 409,
      code: 'LEAD_DISQUALIFIED',
      error: 'Disqualified lead must be re-opened before Sales qualification handoff.',
    };
  }

  // Strictly isolated cross-domain handoff: CRM emits `crm.lead.qualified` onto CrossModuleEventBus
  // without directly writing to Sales tables. If Sales is disabled for this client, the bus blocks with 403!
  const handoff = await crossModuleEventBus.publish({
    tenantId: params.tenantId,
    sourceModule: 'crm',
    targetModule: 'sales',
    eventType: 'crm.lead.qualified',
    summary: `CRM Lead ${lead.leadCode} (${lead.fullName} · ${lead.company}, score ${lead.score}) qualified for Sales Pipeline`,
    payload: {
      leadId: lead.id,
      leadCode: lead.leadCode,
      fullName: lead.fullName,
      company: lead.company,
      email: lead.email,
      score: lead.score,
      assignedOwner: lead.assignedOwner,
      territory: lead.territory,
    },
    idempotencyKey: `crm-qualify-${params.tenantId}-${lead.id}`,
    actorUid: params.actorUid,
  });

  if (!handoff.ok) {
    return {
      ok: false as const,
      httpStatus: handoff.httpStatus,
      code: handoff.code,
      error: handoff.error,
      lead,
      handoffEvent: handoff.event,
    };
  }

  const now = new Date().toISOString();
  const updatedLead: CrmLeadRecord = {
    ...lead,
    status: 'qualified_handed_off',
    qualificationNotes: params.qualificationNotes?.trim() || lead.qualificationNotes,
    salesHandoffCorrelationId: handoff.event.correlationId,
    lastActivityAt: now,
    updatedAt: now,
  };
  persistence.upsertInTenant('crmLeads', updatedLead);
  crmProfileIndex.invalidateTenant(params.tenantId);

  return {
    ok: true as const,
    httpStatus: 201,
    lead: updatedLead,
    handoffEvent: handoff.event,
    targetRecord: handoff.targetRecord,
  };
}

export async function exportCrmSegmentAudienceToMarketing(params: {
  tenantId: string;
  segmentId: string;
  actorUid: string;
}) {
  ensureSeededCrmData(params.tenantId);
  const seg = persistence.getInTenant<CrmSegmentRecord>(
    'crmSegments',
    params.tenantId,
    params.segmentId
  );
  if (!seg) {
    return { ok: false as const, httpStatus: 404, code: 'SEGMENT_NOT_FOUND', error: 'CRM segment not found.' };
  }

  const rawCases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', params.tenantId).map(hydrateCaseWithSla);
  const crossBuckets = crmProfileIndex.buildTenantCrossModuleBuckets(params.tenantId, rawCases);
  const accounts = persistence
    .listByTenant<CrmAccountRecord>('crmAccounts', params.tenantId)
    .map((a) => hydrateAccountWithIntelligence(params.tenantId, a, rawCases, crossBuckets));
  const matchedAccounts = getMatchingSegmentAccounts(accounts, seg);
  const memberCount = matchedAccounts.length;

  // Strictly isolated cross-domain handoff to Engagement/Marketing (`communication-hub`) via Event Bus
  const handoff = await crossModuleEventBus.publish({
    tenantId: params.tenantId,
    sourceModule: 'crm',
    targetModule: 'communication-hub',
    eventType: 'crm.segment.audience_exported',
    summary: `Consented CRM Segment "${seg.name}" (${memberCount} opted-in accounts · ${seg.requireConsentChannel}) exported to Engagement Hub`,
    payload: {
      segmentId: seg.id,
      segmentName: seg.name,
      memberCount,
      memberAccountIds: matchedAccounts.map((a) => a.id),
      requireConsentChannel: seg.requireConsentChannel,
    },
    actorUid: params.actorUid,
  });

  if (!handoff.ok) {
    return {
      ok: false as const,
      httpStatus: handoff.httpStatus,
      code: handoff.code,
      error: handoff.error,
      segment: seg,
      handoffEvent: handoff.event,
    };
  }

  const updatedSeg: CrmSegmentRecord = {
    ...seg,
    memberCount,
    memberAccountIds: matchedAccounts.map((a) => a.id),
    lastExportCorrelationId: handoff.event.correlationId,
    lastExportedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  persistence.upsertInTenant('crmSegments', updatedSeg);

  return {
    ok: true as const,
    httpStatus: 201,
    segment: updatedSeg,
    handoffEvent: handoff.event,
  };
}

export function getCrmAccount360Dossier(params: {
  tenantId: string;
  accountId: string;
  windowDays?: number;
  includeRestricted?: boolean;
}) {
  ensureSeededCrmData(params.tenantId);
  const raw = persistence.getInTenant<CrmAccountRecord>('crmAccounts', params.tenantId, params.accountId);
  if (!raw) return null;

  const allCases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', params.tenantId).map(hydrateCaseWithSla);
  const crossBuckets = crmProfileIndex.buildTenantCrossModuleBuckets(params.tenantId, allCases);
  const account = hydrateAccountWithIntelligence(params.tenantId, raw, allCases, crossBuckets);
  const accountCases = crossBuckets.casesByAccountId.get(account.id) || [];
  const visibility = collectAccountCrossModuleVisibility(params.tenantId, account, crossBuckets);

  // O(1) indexed lookup of qualified CRM leads instead of linear scan across all tenant leads
  const relatedSalesHandoffs = crmProfileIndex
    .findQualifiedLeadsForAccount(params.tenantId, account)
    .map((l) => ({
      leadId: l.id,
      leadCode: l.leadCode,
      fullName: l.fullName,
      score: l.score,
      correlationId: l.salesHandoffCorrelationId,
      updatedAt: l.updatedAt,
    }));

  const timelineSummary = buildControlledTimelineSummary({
    accountId: account.id,
    accountName: account.companyName,
    windowDays: params.windowDays ?? 30,
    includeRestricted: Boolean(params.includeRestricted),
    activities: account.activities || [],
    cases: accountCases,
    campaigns: account.campaignMemberships || [],
    orders: visibility.orders,
    bookings: visibility.bookings,
    invoices: visibility.invoices,
    reviews: visibility.reviews,
  });

  // Lightweight graph projection for peer accounts avoids redundant cross-module hydration of N-1 accounts
  const rawAccounts = persistence.listByTenant<CrmAccountRecord>('crmAccounts', params.tenantId);
  const relationshipGraph = buildCrmRelationshipGraph(
    rawAccounts.map((a) => {
      const norm = a.id === account.id ? account : normalizeAccountRecord(a);
      return {
        id: norm.id,
        accountCode: norm.accountCode,
        companyName: norm.companyName,
        territory: norm.territory,
        lifecycleTier: norm.lifecycleTier,
        healthScore: norm.healthScore,
        accountOwner: norm.accountOwner,
        ownerTeam: norm.ownerTeam,
        contacts: norm.contacts || [],
        relationships: norm.relationships || [],
      };
    }),
    account.id
  );

  return {
    account,
    cases: accountCases,
    permittedVisibility: {
      salesHandoffs: relatedSalesHandoffs,
      orders: visibility.orders,
      bookings: visibility.bookings,
      invoices: visibility.invoices,
      reviews: visibility.reviews,
      consent: account.consent,
      isolationNote:
        'Read-only permitted Customer 360 projection across Sales Handoffs, Commerce Orders, Bookings, Finance Invoices, and Reputation Reviews.',
    },
    timelineSummary,
    relationshipGraph,
  };
}

// ---------------------------------------------------------------------------
// Express Router (`/api/services/crm/*`)
// ---------------------------------------------------------------------------

/**
 * Attaches isolated CRM microservice routes onto the `/api/services/crm` sub-router.
 * Every route automatically inherits the parent router's `requireAuth` + `requireModuleEntitlement('crm')`
 * HTTP 403 gate AND adds fine-grained submodule-level 403 guards.
 */
export function attachCrmMicroserviceRoutes(router: Router): void {
  // Overview & isolation boundary contract
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    return res.json({
      ok: true,
      tenantId,
      ...getCrmOverviewSnapshot(tenantId),
      profileIndexTelemetry: crmProfileIndex.getTelemetry(tenantId),
    });
  });

  // Indexed Customer Profile Lookup (accelerates Lead-to-Cash & Customer 360 retrieval)
  router.get('/profiles/lookup', requireModuleEntitlement('crm', 'crm.customer_360'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const str = (val: unknown) => (typeof val === 'string' && val.trim() ? val.trim() : undefined);
    const result = crmProfileIndex.queryProfiles(tenantId, {
      email: str(req.query.email),
      phone: str(req.query.phone),
      company: str(req.query.company),
      accountCode: str(req.query.accountCode),
      territory: str(req.query.territory),
      lifecycleTier: str(req.query.lifecycleTier),
      owner: str(req.query.owner),
      stage: str(req.query.stage),
      q: str(req.query.q),
      limit: req.query.limit !== undefined ? Number(req.query.limit) : 25,
    });
    return res.json({
      ok: true,
      ...result,
    });
  });

  // Real-time CRM Profile Index Telemetry & Query Performance Diagnostics
  router.get('/index-stats', requireModuleEntitlement('crm', 'crm.customer_360'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    return res.json({
      ok: true,
      telemetry: crmProfileIndex.getTelemetry(tenantId),
    });
  });

  // -------------------------------------------------------------------------
  // Submodule: Accounts, Contacts, Activities, Campaign Membership,
  //            Relationship Mapping & Customer 360 (`crm.customer_360`)
  // -------------------------------------------------------------------------
  router.get('/accounts', requireModuleEntitlement('crm', 'crm.customer_360'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
    const crossBuckets = crmProfileIndex.buildTenantCrossModuleBuckets(tenantId, cases);
    const accounts = persistence
      .listByTenant<CrmAccountRecord>('crmAccounts', tenantId)
      .map((a) => hydrateAccountWithIntelligence(tenantId, a, cases, crossBuckets));
    return res.json({ ok: true, tenantId, accounts });
  });

  router.post('/accounts', requireModuleEntitlement('crm', 'crm.customer_360'), (req, res) => {
    try {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const actorUid = req.auth?.email || req.auth?.uid || 'operator';
      const body = req.body || {};
      const account = createCrmAccount({
        tenantId,
        companyName: String(body.companyName || ''),
        industry: typeof body.industry === 'string' ? body.industry : undefined,
        primaryContactName: String(body.primaryContactName || ''),
        primaryContactEmail: String(body.primaryContactEmail || ''),
        primaryContactPhone: typeof body.primaryContactPhone === 'string' ? body.primaryContactPhone : undefined,
        territory: typeof body.territory === 'string' ? body.territory : undefined,
        lifecycleTier: body.lifecycleTier,
        accountOwner: typeof body.accountOwner === 'string' ? body.accountOwner : undefined,
        ownerTeam: typeof body.ownerTeam === 'string' ? body.ownerTeam : undefined,
        annualValueINR: typeof body.annualValueINR === 'number' ? body.annualValueINR : undefined,
        emailOptIn: body.emailOptIn,
        smsOptIn: body.smsOptIn,
        whatsappOptIn: body.whatsappOptIn,
        actorUid,
      });
      return res.status(201).json({ ok: true, account });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to create CRM account.' });
    }
  });

  router.patch(
    '/accounts/:accountId',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const rawExisting = persistence.getInTenant<CrmAccountRecord>(
        'crmAccounts',
        tenantId,
        String(req.params.accountId || '')
      );
      if (!rawExisting) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      const existing = normalizeAccountRecord(rawExisting);
      const body = req.body || {};
      const now = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'operator';

      const nextConsent: CrmConsentRecord = {
        emailOptIn:
          typeof body.consent?.emailOptIn === 'boolean'
            ? body.consent.emailOptIn
            : existing.consent.emailOptIn,
        smsOptIn:
          typeof body.consent?.smsOptIn === 'boolean'
            ? body.consent.smsOptIn
            : existing.consent.smsOptIn,
        whatsappOptIn:
          typeof body.consent?.whatsappOptIn === 'boolean'
            ? body.consent.whatsappOptIn
            : existing.consent.whatsappOptIn,
        updatedAt: now,
      };

      const nextNotes = [...existing.notes];
      const nextActivities = [...(existing.activities || [])];
      if (typeof body.noteSummary === 'string' && body.noteSummary.trim()) {
        const noteId = `note-${crypto.randomBytes(3).toString('hex')}`;
        const kind = body.noteKind || 'note';
        nextNotes.unshift({
          id: noteId,
          kind,
          summary: body.noteSummary.trim(),
          actor,
          createdAt: now,
        });
        nextActivities.unshift({
          id: noteId,
          kind,
          subject: `${String(kind).replace('_', ' ')} logged`,
          summary: body.noteSummary.trim(),
          actor,
          owner: existing.accountOwner || actor,
          status: 'completed',
          completedAt: now,
          sentiment: 'neutral',
          createdAt: now,
        });
      }

      const updatedRaw: CrmAccountRecord = {
        ...existing,
        companyName: typeof body.companyName === 'string' && body.companyName.trim() ? body.companyName.trim() : existing.companyName,
        industry: typeof body.industry === 'string' && body.industry.trim() ? body.industry.trim() : existing.industry,
        territory: typeof body.territory === 'string' && body.territory.trim() ? body.territory.trim() : existing.territory,
        accountOwner: typeof body.accountOwner === 'string' ? body.accountOwner.trim() || undefined : existing.accountOwner,
        ownerTeam: typeof body.ownerTeam === 'string' ? body.ownerTeam.trim() || undefined : existing.ownerTeam,
        lifecycleTier: body.lifecycleTier || existing.lifecycleTier,
        consent: nextConsent,
        notes: nextNotes.slice(0, 40),
        activities: nextActivities.slice(0, 80),
        updatedAt: now,
      };
      persistence.upsertInTenant('crmAccounts', updatedRaw);
      crmProfileIndex.invalidateTenant(tenantId);

      const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
      const hydrated = hydrateAccountWithIntelligence(tenantId, updatedRaw, cases);
      return res.json({ ok: true, account: hydrated });
    }
  );

  // Full Customer 360 Dossier (Permitted Visibility + Intelligence + Timeline + Graph)
  router.get(
    '/accounts/:accountId/360',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const windowDays = Math.max(0, Math.min(3650, Number(req.query.windowDays ?? 30) || 30));
      const requestedRestricted = String(req.query.includeRestricted || 'false') === 'true';
      const role = String(req.auth?.role || 'staff').toLowerCase();
      const canViewRestricted = ['superadmin', 'admin', 'manager', 'owner'].includes(role);
      const includeRestricted = requestedRestricted && canViewRestricted;

      const dossier = getCrmAccount360Dossier({
        tenantId,
        accountId: String(req.params.accountId || ''),
        windowDays,
        includeRestricted,
      });
      if (!dossier) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      return res.json({
        ok: true,
        tenantId,
        canViewRestricted,
        ...dossier,
      });
    }
  );

  // Controlled Customer Timeline Summarization with time-window & redaction toggle
  router.get(
    '/accounts/:accountId/timeline-summary',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const rawWindow = req.query.windowDays;
      const windowDays = rawWindow === 'all' || rawWindow === '0' ? 0 : Math.max(1, Math.min(3650, Number(rawWindow ?? 30) || 30));
      const requestedRestricted = String(req.query.includeRestricted || 'false') === 'true';
      const role = String(req.auth?.role || 'staff').toLowerCase();
      const canViewRestricted = ['superadmin', 'admin', 'manager', 'owner'].includes(role);
      const includeRestricted = requestedRestricted && canViewRestricted;

      const dossier = getCrmAccount360Dossier({
        tenantId,
        accountId: String(req.params.accountId || ''),
        windowDays,
        includeRestricted,
      });
      if (!dossier) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      return res.json({
        ok: true,
        canViewRestricted,
        timelineSummary: dossier.timelineSummary,
      });
    }
  );

  // Account Assignment (manual or rule-based auto-assign)
  router.post(
    '/accounts/:accountId/assign',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const rawExisting = persistence.getInTenant<CrmAccountRecord>(
        'crmAccounts',
        tenantId,
        String(req.params.accountId || '')
      );
      if (!rawExisting) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      const existing = normalizeAccountRecord(rawExisting);
      const body = req.body || {};
      let owner = typeof body.accountOwner === 'string' ? body.accountOwner.trim() : '';
      let team = typeof body.ownerTeam === 'string' ? body.ownerTeam.trim() : '';
      let matchedRuleName: string | undefined;

      if (body.autoAssign || !owner) {
        const rules = getCrmAssignmentRules(tenantId);
        const match = resolveAssignmentByRules(
          {
            entityType: 'account',
            territory: existing.territory,
            industry: existing.industry,
            lifecycleTier: existing.lifecycleTier,
          },
          rules
        );
        if (!match && !owner) {
          return res.status(400).json({ error: 'No matching territory rule found; specify accountOwner explicitly.' });
        }
        if (match) {
          owner = match.owner;
          team = match.team;
          matchedRuleName = match.ruleName;
        }
      }

      const now = new Date().toISOString();
      const updated: CrmAccountRecord = {
        ...existing,
        accountOwner: owner,
        ownerTeam: team || existing.ownerTeam || 'Relationship Desk',
        updatedAt: now,
      };
      persistence.upsertInTenant('crmAccounts', updated);
      crmProfileIndex.invalidateTenant(tenantId);
      const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
      return res.json({
        ok: true,
        matchedRuleName,
        account: hydrateAccountWithIntelligence(tenantId, updated, cases),
      });
    }
  );

  // Contact Management (Multi-Contact Directory per Account)
  router.post(
    '/accounts/:accountId/contacts',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const rawExisting = persistence.getInTenant<CrmAccountRecord>(
        'crmAccounts',
        tenantId,
        String(req.params.accountId || '')
      );
      if (!rawExisting) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      const existing = normalizeAccountRecord(rawExisting);
      const body = req.body || {};
      const fullName = String(body.fullName || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      if (!fullName || !email) {
        return res.status(400).json({ error: 'Contact fullName and email are required.' });
      }

      const validRoles: CrmContactRole[] = [
        'decision_maker',
        'champion',
        'sponsor',
        'billing',
        'technical',
        'influencer',
      ];
      const role: CrmContactRole = validRoles.includes(body.role) ? body.role : 'influencer';
      const now = new Date().toISOString();
      const isPrimary = Boolean(body.isPrimary);

      const newContact: CrmContactRecord = {
        id: `cnt-${crypto.randomBytes(4).toString('hex')}`,
        fullName,
        title: String(body.title || role.replace('_', ' ')).trim(),
        role,
        email,
        phone: String(body.phone || '').trim(),
        isPrimary,
        consentEmail: body.consentEmail !== false,
        consentWhatsapp: Boolean(body.consentWhatsapp),
        linkedSince: now,
        notes: typeof body.notes === 'string' ? body.notes.trim() || undefined : undefined,
      };

      const existingContacts = (existing.contacts || []).map((c) =>
        isPrimary ? { ...c, isPrimary: false } : c
      );
      const nextContacts = [...existingContacts, newContact];

      const updated: CrmAccountRecord = {
        ...existing,
        primaryContactName: isPrimary ? fullName : existing.primaryContactName,
        primaryContactEmail: isPrimary ? email : existing.primaryContactEmail,
        primaryContactPhone: isPrimary ? newContact.phone || existing.primaryContactPhone : existing.primaryContactPhone,
        contacts: nextContacts,
        updatedAt: now,
      };
      persistence.upsertInTenant('crmAccounts', updated);
      crmProfileIndex.invalidateTenant(tenantId);
      const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
      return res.status(201).json({
        ok: true,
        contact: newContact,
        account: hydrateAccountWithIntelligence(tenantId, updated, cases),
      });
    }
  );

  router.delete(
    '/accounts/:accountId/contacts/:contactId',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const rawExisting = persistence.getInTenant<CrmAccountRecord>(
        'crmAccounts',
        tenantId,
        String(req.params.accountId || '')
      );
      if (!rawExisting) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      const existing = normalizeAccountRecord(rawExisting);
      const remaining = (existing.contacts || []).filter((c) => c.id !== req.params.contactId);
      if (remaining.length === (existing.contacts || []).length) {
        return res.status(404).json({ error: 'Contact not found on account.' });
      }
      const updated: CrmAccountRecord = {
        ...existing,
        contacts: remaining,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('crmAccounts', updated);
      crmProfileIndex.invalidateTenant(tenantId);
      const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
      return res.json({
        ok: true,
        deletedContactId: req.params.contactId,
        account: hydrateAccountWithIntelligence(tenantId, updated, cases),
      });
    }
  );

  // Activity Management (Calls, Meetings, Notes, Tasks, Follow-Up Reminders)
  router.post(
    '/accounts/:accountId/activities',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const rawExisting = persistence.getInTenant<CrmAccountRecord>(
        'crmAccounts',
        tenantId,
        String(req.params.accountId || '')
      );
      if (!rawExisting) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      const existing = normalizeAccountRecord(rawExisting);
      const body = req.body || {};
      const subject = String(body.subject || '').trim();
      const summary = String(body.summary || subject).trim();
      if (!subject && !summary) {
        return res.status(400).json({ error: 'Activity subject or summary is required.' });
      }

      const validKinds: CrmActivityKind[] = [
        'call',
        'meeting',
        'note',
        'task',
        'reminder',
        'email',
        'consent_update',
        'handoff',
      ];
      const kind: CrmActivityKind = validKinds.includes(body.kind) ? body.kind : 'note';
      const now = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'operator';
      const isActionable = kind === 'task' || kind === 'reminder';
      const status: 'open' | 'completed' =
        body.status === 'open' || body.status === 'completed'
          ? body.status
          : isActionable
            ? 'open'
            : 'completed';

      const activity: CrmActivityRecord = {
        id: `act-${crypto.randomBytes(4).toString('hex')}`,
        kind,
        subject: subject || `${kind.replace('_', ' ')} logged`,
        summary,
        actor,
        owner: String(body.owner || existing.accountOwner || actor).trim(),
        contactId: typeof body.contactId === 'string' && body.contactId.trim() ? body.contactId.trim() : undefined,
        dueAt: typeof body.dueAt === 'string' && body.dueAt.trim() ? body.dueAt.trim() : undefined,
        status,
        completedAt: status === 'completed' ? now : undefined,
        sentiment:
          body.sentiment === 'positive' || body.sentiment === 'negative' || body.sentiment === 'neutral'
            ? body.sentiment
            : 'neutral',
        restricted: Boolean(body.restricted),
        createdAt: now,
      };

      const nextNotes = [...existing.notes];
      if (kind === 'note' || kind === 'call' || kind === 'email' || kind === 'consent_update' || kind === 'handoff') {
        nextNotes.unshift({
          id: activity.id,
          kind,
          summary: `${activity.subject}: ${activity.summary}`,
          actor,
          createdAt: now,
        });
      }

      const updated: CrmAccountRecord = {
        ...existing,
        activities: [activity, ...(existing.activities || [])].slice(0, 100),
        notes: nextNotes.slice(0, 40),
        updatedAt: now,
      };
      persistence.upsertInTenant('crmAccounts', updated);
      const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
      return res.status(201).json({
        ok: true,
        activity,
        account: hydrateAccountWithIntelligence(tenantId, updated, cases),
      });
    }
  );

  router.patch(
    '/accounts/:accountId/activities/:activityId',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const rawExisting = persistence.getInTenant<CrmAccountRecord>(
        'crmAccounts',
        tenantId,
        String(req.params.accountId || '')
      );
      if (!rawExisting) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      const existing = normalizeAccountRecord(rawExisting);
      const now = new Date().toISOString();
      let found = false;
      const nextActivities = (existing.activities || []).map((act) => {
        if (act.id !== req.params.activityId) return act;
        found = true;
        const nextStatus: 'open' | 'completed' =
          req.body?.status === 'open' || req.body?.status === 'completed'
            ? req.body.status
            : act.status === 'open'
              ? 'completed'
              : 'open';
        return {
          ...act,
          status: nextStatus,
          completedAt: nextStatus === 'completed' ? now : undefined,
        };
      });
      if (!found) {
        return res.status(404).json({ error: 'Activity not found.' });
      }
      const updated: CrmAccountRecord = {
        ...existing,
        activities: nextActivities,
        updatedAt: now,
      };
      persistence.upsertInTenant('crmAccounts', updated);
      const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
      return res.json({
        ok: true,
        account: hydrateAccountWithIntelligence(tenantId, updated, cases),
      });
    }
  );

  // Campaign Membership Tracking (Consent-Gated, Strictly Isolated from Marketing Execution)
  router.post(
    '/accounts/:accountId/campaigns',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const rawExisting = persistence.getInTenant<CrmAccountRecord>(
        'crmAccounts',
        tenantId,
        String(req.params.accountId || '')
      );
      if (!rawExisting) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      const existing = normalizeAccountRecord(rawExisting);
      const body = req.body || {};
      const campaignName = String(body.campaignName || '').trim();
      if (!campaignName) {
        return res.status(400).json({ error: 'campaignName is required.' });
      }
      const validChannels: CrmCampaignChannel[] = ['email', 'whatsapp', 'sms', 'event', 'webinar'];
      const channel: CrmCampaignChannel = validChannels.includes(body.channel) ? body.channel : 'email';

      // Enforce consent gate before recording outreach channel membership
      if (channel === 'email' && !existing.consent.emailOptIn) {
        return res.status(409).json({
          code: 'CONSENT_REQUIRED',
          error: 'Account has not opted into Email consent; cannot enroll into Email campaign membership.',
        });
      }
      if (channel === 'whatsapp' && !existing.consent.whatsappOptIn) {
        return res.status(409).json({
          code: 'CONSENT_REQUIRED',
          error: 'Account has not opted into WhatsApp consent; cannot enroll into WhatsApp campaign membership.',
        });
      }
      if (channel === 'sms' && !existing.consent.smsOptIn) {
        return res.status(409).json({
          code: 'CONSENT_REQUIRED',
          error: 'Account has not opted into SMS consent; cannot enroll into SMS campaign membership.',
        });
      }

      const validStatuses: CrmCampaignStatus[] = ['invited', 'active', 'responded', 'converted', 'opted_out'];
      const status: CrmCampaignStatus = validStatuses.includes(body.status) ? body.status : 'active';
      const now = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'operator';

      const membership: CrmCampaignMembershipRecord = {
        id: `camp-${crypto.randomBytes(4).toString('hex')}`,
        campaignId: String(body.campaignId || `CMP-${Date.now().toString(36).toUpperCase().slice(-5)}`).trim(),
        campaignName,
        channel,
        status,
        consentBasis:
          channel === 'email'
            ? 'Explicit Email Opt-In'
            : channel === 'whatsapp'
              ? 'Explicit WhatsApp Opt-In'
              : channel === 'sms'
                ? 'Explicit SMS Opt-In'
                : 'Event / Webinar Registration',
        enrolledBy: actor,
        enrolledAt: now,
        lastEngagedAt: now,
      };

      const updated: CrmAccountRecord = {
        ...existing,
        campaignMemberships: [membership, ...(existing.campaignMemberships || [])],
        updatedAt: now,
      };
      persistence.upsertInTenant('crmAccounts', updated);
      const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
      return res.status(201).json({
        ok: true,
        membership,
        account: hydrateAccountWithIntelligence(tenantId, updated, cases),
      });
    }
  );

  router.patch(
    '/accounts/:accountId/campaigns/:membershipId',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const rawExisting = persistence.getInTenant<CrmAccountRecord>(
        'crmAccounts',
        tenantId,
        String(req.params.accountId || '')
      );
      if (!rawExisting) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      const existing = normalizeAccountRecord(rawExisting);
      const validStatuses: CrmCampaignStatus[] = ['invited', 'active', 'responded', 'converted', 'opted_out'];
      const nextStatus: CrmCampaignStatus = validStatuses.includes(req.body?.status)
        ? req.body.status
        : 'responded';
      const now = new Date().toISOString();
      let found = false;
      const nextMemberships = (existing.campaignMemberships || []).map((m) => {
        if (m.id !== req.params.membershipId) return m;
        found = true;
        return { ...m, status: nextStatus, lastEngagedAt: now };
      });
      if (!found) {
        return res.status(404).json({ error: 'Campaign membership not found.' });
      }
      const updated: CrmAccountRecord = {
        ...existing,
        campaignMemberships: nextMemberships,
        updatedAt: now,
      };
      persistence.upsertInTenant('crmAccounts', updated);
      const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
      return res.json({
        ok: true,
        account: hydrateAccountWithIntelligence(tenantId, updated, cases),
      });
    }
  );

  // Relationship Mapping & Relationship Graph
  router.post(
    '/accounts/:accountId/relationships',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const rawExisting = persistence.getInTenant<CrmAccountRecord>(
        'crmAccounts',
        tenantId,
        String(req.params.accountId || '')
      );
      if (!rawExisting) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      const existing = normalizeAccountRecord(rawExisting);
      const body = req.body || {};
      const validTypes: CrmRelationshipType[] = [
        'parent_of',
        'subsidiary_of',
        'partner_of',
        'referred_by',
        'executive_sponsor',
        'account_owner',
        'reports_to',
      ];
      const relationType: CrmRelationshipType = validTypes.includes(body.relationType)
        ? body.relationType
        : 'partner_of';

      let targetLabel = String(body.targetLabel || '').trim();
      let targetAccountId: string | undefined;
      if (typeof body.targetAccountId === 'string' && body.targetAccountId.trim()) {
        const targetAcc = persistence.getInTenant<CrmAccountRecord>(
          'crmAccounts',
          tenantId,
          body.targetAccountId.trim()
        );
        if (targetAcc) {
          targetAccountId = targetAcc.id;
          targetLabel = targetLabel || targetAcc.companyName;
        }
      }
      if (!targetLabel) {
        return res.status(400).json({ error: 'targetAccountId or targetLabel is required.' });
      }

      const rel: CrmRelationshipLinkRecord = {
        id: `rel-${crypto.randomBytes(4).toString('hex')}`,
        targetAccountId,
        targetLabel,
        relationType,
        strength:
          body.strength === 'strong' || body.strength === 'moderate' || body.strength === 'emerging'
            ? body.strength
            : 'moderate',
        notes: typeof body.notes === 'string' ? body.notes.trim() || undefined : undefined,
        createdAt: new Date().toISOString(),
      };

      const updated: CrmAccountRecord = {
        ...existing,
        relationships: [...(existing.relationships || []), rel],
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('crmAccounts', updated);
      const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
      return res.status(201).json({
        ok: true,
        relationship: rel,
        account: hydrateAccountWithIntelligence(tenantId, updated, cases),
      });
    }
  );

  router.delete(
    '/accounts/:accountId/relationships/:relId',
    requireModuleEntitlement('crm', 'crm.customer_360'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const rawExisting = persistence.getInTenant<CrmAccountRecord>(
        'crmAccounts',
        tenantId,
        String(req.params.accountId || '')
      );
      if (!rawExisting) {
        return res.status(404).json({ error: 'CRM account not found.' });
      }
      const existing = normalizeAccountRecord(rawExisting);
      const nextRels = (existing.relationships || []).filter((r) => r.id !== req.params.relId);
      const updated: CrmAccountRecord = {
        ...existing,
        relationships: nextRels,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('crmAccounts', updated);
      return res.json({ ok: true, deletedRelationshipId: req.params.relId });
    }
  );

  router.get('/relationship-graph', requireModuleEntitlement('crm', 'crm.customer_360'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const focusAccountId = typeof req.query.accountId === 'string' && req.query.accountId.trim()
      ? req.query.accountId.trim()
      : undefined;
    const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
    const accounts = persistence
      .listByTenant<CrmAccountRecord>('crmAccounts', tenantId)
      .map((a) => hydrateAccountWithIntelligence(tenantId, a, cases));

    const graph = buildCrmRelationshipGraph(
      accounts.map((a) => ({
        id: a.id,
        accountCode: a.accountCode,
        companyName: a.companyName,
        territory: a.territory,
        lifecycleTier: a.lifecycleTier,
        healthScore: a.healthScore,
        accountOwner: a.accountOwner,
        ownerTeam: a.ownerTeam,
        contacts: a.contacts || [],
        relationships: a.relationships || [],
      })),
      focusAccountId
    );
    return res.json({ ok: true, tenantId, focusAccountId: focusAccountId || null, graph });
  });

  // -------------------------------------------------------------------------
  // Submodule: Lead Capture, Entity Resolution, Configurable Scoring & Rules
  //            (`crm.leads_scoring`)
  // -------------------------------------------------------------------------
  router.get('/leads', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const scoringConfig = getCrmScoringConfig(tenantId);
    const rawLeads = persistence.listByTenant<CrmLeadRecord>('crmLeads', tenantId);
    const accounts = persistence.listByTenant<CrmAccountRecord>('crmAccounts', tenantId);
    const duplicates = detectDuplicateLeads(rawLeads, accounts);
    const leads = rawLeads.map((l) => hydrateLeadWithScoreAndNba(l, scoringConfig, duplicates));
    return res.json({
      ok: true,
      tenantId,
      leads,
      duplicates,
      scoringConfig,
      mergeHistory: getCrmMergeHistory(tenantId),
    });
  });

  router.post('/leads', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    try {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const body = req.body || {};
      const out = createCrmLead({
        tenantId,
        fullName: String(body.fullName || ''),
        email: String(body.email || ''),
        phone: typeof body.phone === 'string' ? body.phone : undefined,
        company: typeof body.company === 'string' ? body.company : undefined,
        territory: typeof body.territory === 'string' ? body.territory : undefined,
        industry: typeof body.industry === 'string' ? body.industry : undefined,
        source: body.source,
        consentVerified: body.consentVerified,
        assignedOwner: typeof body.assignedOwner === 'string' ? body.assignedOwner : undefined,
        assignedTeam: typeof body.assignedTeam === 'string' ? body.assignedTeam : undefined,
        autoAssign: body.autoAssign !== false,
      });
      return res.status(201).json({ ok: true, ...out });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to create CRM lead.' });
    }
  });

  // Duplicate Merge Preview (side-by-side field diff before committing)
  router.post('/leads/merge-preview', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    try {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const { primaryLeadId, duplicateLeadId } = req.body || {};
      const preview = previewCrmDuplicateMerge({
        tenantId,
        primaryLeadId: String(primaryLeadId || ''),
        duplicateLeadId: String(duplicateLeadId || ''),
      });
      return res.json({ ok: true, preview });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to build merge preview.' });
    }
  });

  router.get('/leads/merge-history', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    return res.json({ ok: true, tenantId, mergeHistory: getCrmMergeHistory(tenantId) });
  });

  router.post('/leads/merge', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    try {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const actorUid = req.auth?.email || req.auth?.uid || 'operator';
      const { primaryLeadId, duplicateLeadId, reason } = req.body || {};
      const merged = mergeCrmDuplicateLeads({
        tenantId,
        primaryLeadId: String(primaryLeadId || ''),
        duplicateLeadId: String(duplicateLeadId || ''),
        actorUid,
        reason: typeof reason === 'string' ? reason : undefined,
      });
      return res.json({ ok: true, ...merged });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to merge duplicate leads.' });
    }
  });

  // Lead Assignment (Manual or Automated Territory Rule Routing)
  router.post('/leads/:leadId/assign', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const lead = persistence.getInTenant<CrmLeadRecord>('crmLeads', tenantId, String(req.params.leadId || ''));
    if (!lead) {
      return res.status(404).json({ error: 'CRM lead not found.' });
    }
    const body = req.body || {};
    let owner = typeof body.assignedOwner === 'string' ? body.assignedOwner.trim() : '';
    let team = typeof body.assignedTeam === 'string' ? body.assignedTeam.trim() : '';
    let matchedRuleId: string | undefined;
    let matchedRuleName: string | undefined;

    if (body.autoAssign || !owner) {
      const rules = getCrmAssignmentRules(tenantId);
      const match = resolveAssignmentByRules(
        {
          entityType: 'lead',
          territory: lead.territory,
          industry: lead.industry,
          score: lead.score,
          source: lead.source,
        },
        rules
      );
      if (!match && !owner) {
        return res.status(400).json({ error: 'No matching assignment rule found; provide assignedOwner.' });
      }
      if (match) {
        owner = match.owner;
        team = match.team;
        matchedRuleId = match.ruleId;
        matchedRuleName = match.ruleName;
      }
    }

    const now = new Date().toISOString();
    const updated: CrmLeadRecord = {
      ...lead,
      assignedOwner: owner,
      assignedTeam: team || lead.assignedTeam || 'Relationship Desk',
      assignedByRuleId: matchedRuleId,
      lastActivityAt: now,
      updatedAt: now,
    };
    persistence.upsertInTenant('crmLeads', updated);
    crmProfileIndex.invalidateTenant(tenantId);
    return res.json({ ok: true, matchedRuleName, lead: updated });
  });

  // Lead Disqualification / Re-open (Lead Qualification lifecycle)
  router.post('/leads/:leadId/disqualify', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const lead = persistence.getInTenant<CrmLeadRecord>('crmLeads', tenantId, String(req.params.leadId || ''));
    if (!lead) {
      return res.status(404).json({ error: 'CRM lead not found.' });
    }
    const now = new Date().toISOString();
    const reopen = Boolean(req.body?.reopen);
    const scoringConfig = getCrmScoringConfig(tenantId);

    const nextBase: CrmLeadRecord = {
      ...lead,
      status: reopen ? 'new' : 'disqualified',
      disqualificationReason: reopen ? undefined : String(req.body?.reason || 'Did not meet qualification criteria').trim(),
      lastActivityAt: now,
      updatedAt: now,
    };
    const evalScore = evaluateLeadScoreWithConfig(nextBase, scoringConfig);
    const updated: CrmLeadRecord = {
      ...nextBase,
      score: evalScore.score,
      rawScore: evalScore.rawScore,
      decayPenalty: evalScore.decayPenalty,
      suppressed: evalScore.suppressed,
      suppressionReasons: evalScore.suppressionReasons,
      scoreFactors: evalScore.factors,
    };
    persistence.upsertInTenant('crmLeads', updated);
    crmProfileIndex.invalidateTenant(tenantId);
    return res.json({ ok: true, lead: updated });
  });

  router.post(
    '/leads/:leadId/qualify',
    requireModuleEntitlement('crm', 'crm.leads_scoring'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const actorUid = req.auth?.email || req.auth?.uid || 'operator';
      const result = await qualifyCrmLeadForSalesHandoff({
        tenantId,
        leadId: String(req.params.leadId || ''),
        actorUid,
        qualificationNotes: typeof req.body?.qualificationNotes === 'string' ? req.body.qualificationNotes : undefined,
      });
      if (!result.ok) {
        return res.status(result.httpStatus).json({
          error: result.error,
          code: result.code,
          handoffEvent: (result as any).handoffEvent,
        });
      }
      return res.status(result.httpStatus).json(result);
    }
  );

  // Configurable Lead Scoring Weights, Decay & Suppression Rules
  router.get('/scoring-config', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    return res.json({ ok: true, tenantId, scoringConfig: getCrmScoringConfig(tenantId) });
  });

  router.put('/scoring-config', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const out = updateCrmScoringConfig({
      tenantId,
      actorUid,
      patch: req.body || {},
    });
    return res.json({ ok: true, ...out });
  });

  // Territory & Account/Lead Assignment Rules
  router.get('/assignment-rules', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    return res.json({ ok: true, tenantId, assignmentRules: getCrmAssignmentRules(tenantId) });
  });

  router.post('/assignment-rules', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const assignToOwner = String(body.assignToOwner || '').trim();
    const assignToTeam = String(body.assignToTeam || 'Relationship Desk').trim();
    if (!name || !assignToOwner) {
      return res.status(400).json({ error: 'Rule name and assignToOwner are required.' });
    }
    const existing = getCrmAssignmentRules(tenantId);
    const rule: CrmAssignmentRule = {
      id: `crm-rule-${crypto.randomBytes(4).toString('hex')}`,
      name,
      priority: Number.isFinite(Number(body.priority)) ? Math.max(1, Math.min(999, Number(body.priority))) : 50,
      active: body.active !== false,
      targetEntity: body.targetEntity === 'lead' || body.targetEntity === 'account' ? body.targetEntity : 'both',
      territoryContains: typeof body.territoryContains === 'string' && body.territoryContains.trim() ? body.territoryContains.trim() : undefined,
      industryContains: typeof body.industryContains === 'string' && body.industryContains.trim() ? body.industryContains.trim() : undefined,
      lifecycleTier: body.lifecycleTier || undefined,
      minLeadScore: Number.isFinite(Number(body.minLeadScore)) && Number(body.minLeadScore) > 0 ? Number(body.minLeadScore) : undefined,
      source: body.source || undefined,
      assignToOwner,
      assignToTeam,
      createdAt: new Date().toISOString(),
    };
    const next = saveCrmAssignmentRules(tenantId, [...existing, rule]);
    return res.status(201).json({ ok: true, rule, assignmentRules: next });
  });

  router.delete('/assignment-rules/:ruleId', requireModuleEntitlement('crm', 'crm.leads_scoring'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const existing = getCrmAssignmentRules(tenantId);
    const next = existing.filter((r) => r.id !== req.params.ruleId);
    if (next.length === existing.length) {
      return res.status(404).json({ error: 'Assignment rule not found.' });
    }
    saveCrmAssignmentRules(tenantId, next);
    return res.json({ ok: true, deletedRuleId: req.params.ruleId, assignmentRules: next });
  });

  // -------------------------------------------------------------------------
  // Submodule: Segmentation, Consent & SLA/Escalated Service Cases
  //            (`crm.segmentation_cases`)
  // -------------------------------------------------------------------------
  router.get('/segments', requireModuleEntitlement('crm', 'crm.segmentation_cases'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
    const crossBuckets = crmProfileIndex.buildTenantCrossModuleBuckets(tenantId, cases);
    const accounts = persistence
      .listByTenant<CrmAccountRecord>('crmAccounts', tenantId)
      .map((a) => hydrateAccountWithIntelligence(tenantId, a, cases, crossBuckets));
    const segments = persistence
      .listByTenant<CrmSegmentRecord>('crmSegments', tenantId)
      .map((seg) => {
        const matched = getMatchingSegmentAccounts(accounts, seg);
        return {
          ...seg,
          memberCount: matched.length,
          memberAccountIds: matched.map((m) => m.id),
        };
      });
    return res.json({ ok: true, tenantId, segments });
  });

  router.post('/segments', requireModuleEntitlement('crm', 'crm.segmentation_cases'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Segment name is required.' });
    }
    const lifecycleFilter: CrmSegmentRecord['lifecycleFilter'] = body.lifecycleFilter || 'all';
    const requireConsentChannel: CrmSegmentRecord['requireConsentChannel'] = body.requireConsentChannel || 'email';
    const territoryFilter = typeof body.territoryFilter === 'string' && body.territoryFilter.trim() ? body.territoryFilter.trim() : undefined;
    const industryFilter = typeof body.industryFilter === 'string' && body.industryFilter.trim() ? body.industryFilter.trim() : undefined;
    const churnRiskFilter: CrmSegmentRecord['churnRiskFilter'] =
      body.churnRiskFilter === 'low' || body.churnRiskFilter === 'medium' || body.churnRiskFilter === 'high'
        ? body.churnRiskFilter
        : 'all';

    const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
    const crossBuckets = crmProfileIndex.buildTenantCrossModuleBuckets(tenantId, cases);
    const accounts = persistence
      .listByTenant<CrmAccountRecord>('crmAccounts', tenantId)
      .map((a) => hydrateAccountWithIntelligence(tenantId, a, cases, crossBuckets));

    const segDraft: Omit<CrmSegmentRecord, 'id' | 'tenantId' | 'memberCount' | 'createdAt' | 'updatedAt'> = {
      name,
      criteriaSummary:
        String(body.criteriaSummary || '').trim() ||
        [
          `Lifecycle = ${lifecycleFilter}`,
          `consent(${requireConsentChannel}) = true`,
          territoryFilter ? `territory ~ "${territoryFilter}"` : '',
          industryFilter ? `industry ~ "${industryFilter}"` : '',
          churnRiskFilter !== 'all' ? `churnRisk = ${churnRiskFilter}` : '',
        ]
          .filter(Boolean)
          .join(' AND '),
      lifecycleFilter,
      requireConsentChannel,
      territoryFilter,
      industryFilter,
      churnRiskFilter,
    };

    const matched = getMatchingSegmentAccounts(accounts, segDraft);
    const now = new Date().toISOString();
    const segment: CrmSegmentRecord = {
      id: `crm-seg-${crypto.randomBytes(5).toString('hex')}`,
      tenantId,
      ...segDraft,
      memberCount: matched.length,
      memberAccountIds: matched.map((m) => m.id),
      createdAt: now,
      updatedAt: now,
    };
    persistence.upsertInTenant('crmSegments', segment);
    return res.status(201).json({ ok: true, segment });
  });

  router.post(
    '/segments/:segmentId/publish-audience',
    requireModuleEntitlement('crm', 'crm.segmentation_cases'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const actorUid = req.auth?.email || req.auth?.uid || 'operator';
      const result = await exportCrmSegmentAudienceToMarketing({
        tenantId,
        segmentId: String(req.params.segmentId || ''),
        actorUid,
      });
      if (!result.ok) {
        return res.status(result.httpStatus).json({
          error: result.error,
          code: result.code,
          handoffEvent: (result as any).handoffEvent,
        });
      }
      return res.status(result.httpStatus).json(result);
    }
  );

  router.get('/cases', requireModuleEntitlement('crm', 'crm.segmentation_cases'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const cases = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).map(hydrateCaseWithSla);
    return res.json({ ok: true, tenantId, cases });
  });

  router.post('/cases', requireModuleEntitlement('crm', 'crm.segmentation_cases'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCrmData(tenantId);
    const body = req.body || {};
    const subject = String(body.subject || '').trim();
    if (!subject) {
      return res.status(400).json({ error: 'Case subject is required.' });
    }
    const accounts = persistence.listByTenant<CrmAccountRecord>('crmAccounts', tenantId);
    const matchedAccount = accounts.find((a) => a.id === body.accountId) || accounts[0];
    const now = new Date().toISOString();
    const count = persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId).length;
    const priority: CrmServiceCaseRecord['priority'] =
      body.priority === 'low' || body.priority === 'medium' || body.priority === 'high' || body.priority === 'urgent'
        ? body.priority
        : 'medium';
    const slaTargetHours =
      Number.isFinite(Number(body.slaTargetHours)) && Number(body.slaTargetHours) > 0
        ? Math.min(240, Math.round(Number(body.slaTargetHours)))
        : priority === 'urgent'
          ? 4
          : priority === 'high'
            ? 12
            : priority === 'medium'
              ? 24
              : 48;

    const item: CrmServiceCaseRecord = hydrateCaseWithSla({
      id: `crm-case-${crypto.randomBytes(5).toString('hex')}`,
      tenantId,
      caseNumber: `CASE-${2041 + count}`,
      accountId: matchedAccount?.id || 'unassigned',
      accountName: String(body.accountName || matchedAccount?.companyName || 'General Account'),
      subject,
      category: body.category || 'account_health',
      priority,
      status: 'open',
      assignee: String(body.assignee || req.auth?.email || 'Relationship Desk'),
      slaTargetHours,
      slaDueAt: new Date(Date.now() + slaTargetHours * 3600 * 1000).toISOString(),
      escalationLevel: 0,
      createdAt: now,
      updatedAt: now,
    });
    persistence.upsertInTenant('crmCases', item);
    return res.status(201).json({ ok: true, serviceCase: item });
  });

  router.patch(
    '/cases/:caseId',
    requireModuleEntitlement('crm', 'crm.segmentation_cases'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const existing = persistence.getInTenant<CrmServiceCaseRecord>(
        'crmCases',
        tenantId,
        String(req.params.caseId || '')
      );
      if (!existing) {
        return res.status(404).json({ error: 'CRM service case not found.' });
      }
      const nextStatus = req.body?.status;
      const updated = hydrateCaseWithSla({
        ...existing,
        status:
          nextStatus === 'open' || nextStatus === 'in_progress' || nextStatus === 'resolved'
            ? nextStatus
            : existing.status,
        priority: req.body?.priority || existing.priority,
        assignee: typeof req.body?.assignee === 'string' && req.body.assignee.trim() ? req.body.assignee.trim() : existing.assignee,
        updatedAt: new Date().toISOString(),
      });
      persistence.upsertInTenant('crmCases', updated);
      return res.json({ ok: true, serviceCase: updated });
    }
  );

  // Case Escalation with SLA & Executive Routing
  router.post(
    '/cases/:caseId/escalate',
    requireModuleEntitlement('crm', 'crm.segmentation_cases'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCrmData(tenantId);
      const existing = persistence.getInTenant<CrmServiceCaseRecord>(
        'crmCases',
        tenantId,
        String(req.params.caseId || '')
      );
      if (!existing) {
        return res.status(404).json({ error: 'CRM service case not found.' });
      }
      const nextLevel = Math.min(2, (existing.escalationLevel || 0) + 1) as 1 | 2;
      const now = new Date().toISOString();
      const escalatedTo = String(
        req.body?.escalatedTo || (nextLevel === 2 ? 'Chief Customer Officer' : 'VP Customer Success')
      ).trim();
      const escalationReason = String(
        req.body?.reason || 'Escalated for SLA target protection and executive intervention'
      ).trim();

      const updated = hydrateCaseWithSla({
        ...existing,
        priority: nextLevel === 2 ? 'urgent' : existing.priority === 'low' ? 'high' : existing.priority,
        status: existing.status === 'resolved' ? 'in_progress' : existing.status,
        escalationLevel: nextLevel,
        escalatedTo,
        escalatedAt: now,
        escalationReason,
        updatedAt: now,
      });
      persistence.upsertInTenant('crmCases', updated);
      return res.json({ ok: true, serviceCase: updated });
    }
  );
}
