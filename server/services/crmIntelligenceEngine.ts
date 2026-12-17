import crypto from 'crypto';

/**
 * CRM Domain Intelligence Engine
 *
 * Pure, deterministic, explainable engines for:
 *  - Configurable Lead Scoring with Decay & Suppression Rules
 *  - Multi-Signal Entity Resolution & Duplicate Merge Preview
 *  - Territory & Account/Lead Assignment Rules
 *  - Event-Driven Customer Health & Churn-Risk Indicators
 *  - Explainable Next-Best-Action (NBA) Recommendations
 *  - Controlled Customer Timeline Summarization with Redaction
 *  - Account & Contact Relationship Graph Construction
 */

export type CrmContactRole =
  | 'decision_maker'
  | 'champion'
  | 'sponsor'
  | 'billing'
  | 'technical'
  | 'influencer';

export interface CrmContactRecord {
  id: string;
  fullName: string;
  title: string;
  role: CrmContactRole;
  email: string;
  phone: string;
  isPrimary: boolean;
  consentEmail: boolean;
  consentWhatsapp: boolean;
  linkedSince: string;
  notes?: string;
}

export type CrmActivityKind =
  | 'call'
  | 'meeting'
  | 'note'
  | 'task'
  | 'reminder'
  | 'email'
  | 'consent_update'
  | 'handoff';

export interface CrmActivityRecord {
  id: string;
  kind: CrmActivityKind;
  subject: string;
  summary: string;
  actor: string;
  owner: string;
  contactId?: string;
  dueAt?: string;
  completedAt?: string;
  status: 'open' | 'completed';
  sentiment?: 'positive' | 'neutral' | 'negative';
  restricted?: boolean;
  createdAt: string;
}

export type CrmCampaignChannel = 'email' | 'whatsapp' | 'sms' | 'event' | 'webinar';
export type CrmCampaignStatus = 'invited' | 'active' | 'responded' | 'converted' | 'opted_out';

export interface CrmCampaignMembershipRecord {
  id: string;
  campaignId: string;
  campaignName: string;
  channel: CrmCampaignChannel;
  status: CrmCampaignStatus;
  consentBasis: string;
  enrolledBy: string;
  enrolledAt: string;
  lastEngagedAt: string;
}

export type CrmRelationshipType =
  | 'parent_of'
  | 'subsidiary_of'
  | 'partner_of'
  | 'referred_by'
  | 'executive_sponsor'
  | 'account_owner'
  | 'reports_to';

export interface CrmRelationshipLinkRecord {
  id: string;
  targetAccountId?: string;
  targetContactId?: string;
  targetLabel: string;
  relationType: CrmRelationshipType;
  strength: 'strong' | 'moderate' | 'emerging';
  notes?: string;
  createdAt: string;
}

export interface CrmScoringConfig {
  id: 'crm-scoring-config';
  tenantId: string;
  weights: {
    profileCompleteness: number; // default 30
    businessDomain: number; // default 25
    consentVerified: number; // default 25
    engagementSignal: number; // default 20
  };
  decay: {
    enabled: boolean;
    graceDays: number; // inactivity days before decay starts
    pointsPerWeek: number; // points deducted per inactive week after grace
    maxDecayPoints: number;
  };
  suppression: {
    suppressNoConsent: boolean;
    suppressDisqualified: boolean;
    suppressedDomains: string[];
    competitorKeywords: string[];
  };
  qualificationThreshold: number;
  updatedAt: string;
  updatedBy: string;
}

export interface CrmAssignmentRule {
  id: string;
  name: string;
  priority: number; // lower runs first
  active: boolean;
  targetEntity: 'lead' | 'account' | 'both';
  territoryContains?: string;
  industryContains?: string;
  lifecycleTier?: 'prospect' | 'active' | 'strategic' | 'at_risk';
  minLeadScore?: number;
  source?: 'inbound_web' | 'vcard_qr' | 'partner_referral' | 'event' | 'support_inquiry';
  assignToOwner: string;
  assignToTeam: string;
  createdAt: string;
}

export interface CrmLeadScoreEvaluation {
  score: number;
  rawScore: number;
  decayPenalty: number;
  inactiveDays: number;
  suppressed: boolean;
  suppressionReasons: string[];
  factors: {
    profileCompleteness: number;
    businessDomain: number;
    consentVerified: number;
    engagementSignal: number;
  };
}

export interface CrmEntityMatchSignal {
  signal: 'exact_email' | 'normalized_phone' | 'name_similarity' | 'company_similarity' | 'existing_account_overlap';
  label: string;
  weight: number;
}

export interface CrmMergeFieldDiff {
  field: string;
  label: string;
  primaryValue: string;
  duplicateValue: string;
  resolvedValue: string;
  resolutionSource: 'primary' | 'duplicate' | 'combined' | 'unchanged';
}

export interface CrmMergePreview {
  primaryLeadId: string;
  primaryLeadCode: string;
  duplicateLeadId: string;
  duplicateLeadCode: string;
  confidencePercent: number;
  matchReason: string;
  signals: CrmEntityMatchSignal[];
  fieldDiffs: CrmMergeFieldDiff[];
  predictedScore: number;
  warnings: string[];
}

export interface CrmMergeAuditEntry {
  id: string;
  tenantId: string;
  primaryLeadId: string;
  primaryLeadCode: string;
  duplicateLeadId: string;
  duplicateLeadCode: string;
  mergedBy: string;
  mergedAt: string;
  confidencePercent: number;
  matchReason: string;
  reason: string;
  fieldResolutionSummary: string[];
}

export interface CrmHealthFactorBreakdown {
  engagement: number; // 0-25
  caseSla: number; // 0-25
  consentPosture: number; // 0-20
  relationshipDepth: number; // 0-15
  commercialVitality: number; // 0-15
}

export interface CrmChurnDriver {
  code: string;
  severity: 'low' | 'medium' | 'high';
  label: string;
  evidence: string;
  riskPoints: number;
}

export interface CrmNextBestAction {
  id: string;
  entityType: 'account' | 'lead';
  entityId: string;
  actionType:
    | 'log_followup'
    | 'escalate_case'
    | 'renew_consent'
    | 'add_decision_maker'
    | 'qualify_sales'
    | 'resolve_duplicate'
    | 'schedule_qbr'
    | 'assign_owner';
  priority: 'urgent' | 'high' | 'medium' | 'low';
  title: string;
  rationale: string;
  triggerSignals: string[];
  suggestedDueInDays: number;
}

export interface CrmAccountIntelligence {
  healthScore: number;
  healthStatus: 'healthy' | 'watch' | 'critical';
  healthFactors: CrmHealthFactorBreakdown;
  churnRisk: 'low' | 'medium' | 'high';
  churnRiskScore: number; // 0-100
  churnDrivers: CrmChurnDriver[];
  nextBestActions: CrmNextBestAction[];
}

export interface CrmTimelineSummaryItem {
  id: string;
  timestamp: string;
  domain: 'activity' | 'case' | 'order' | 'booking' | 'invoice' | 'review' | 'campaign';
  kind: string;
  title: string;
  detail: string;
  redacted: boolean;
}

export interface CrmControlledTimelineSummary {
  accountId: string;
  accountName: string;
  windowDays: number;
  includeRestricted: boolean;
  redactedItemCount: number;
  generatedAt: string;
  headline: string;
  counts: {
    activities: number;
    openTasks: number;
    completedTasks: number;
    openCases: number;
    breachedCases: number;
    orders: number;
    bookings: number;
    invoices: number;
    reviews: number;
    campaigns: number;
  };
  keyMilestones: string[];
  riskHighlights: string[];
  upcomingReminders: Array<{
    id: string;
    subject: string;
    kind: CrmActivityKind;
    dueAt: string;
    owner: string;
  }>;
  items: CrmTimelineSummaryItem[];
}

export interface CrmRelationshipGraphNode {
  id: string;
  kind: 'account' | 'contact' | 'owner';
  label: string;
  sublabel: string;
  territory?: string;
  tier?: string;
  healthScore?: number;
  role?: string;
}

export interface CrmRelationshipGraphEdge {
  id: string;
  source: string;
  target: string;
  relationType: string;
  label: string;
  strength: 'strong' | 'moderate' | 'emerging';
}

export interface CrmRelationshipGraph {
  nodes: CrmRelationshipGraphNode[];
  edges: CrmRelationshipGraphEdge[];
}

export function getDefaultCrmScoringConfig(tenantId: string): CrmScoringConfig {
  return {
    id: 'crm-scoring-config',
    tenantId,
    weights: {
      profileCompleteness: 30,
      businessDomain: 25,
      consentVerified: 25,
      engagementSignal: 20,
    },
    decay: {
      enabled: true,
      graceDays: 14,
      pointsPerWeek: 5,
      maxDecayPoints: 30,
    },
    suppression: {
      suppressNoConsent: false,
      suppressDisqualified: true,
      suppressedDomains: ['mailinator.com', 'tempmail.com', 'guerrillamail.com'],
      competitorKeywords: ['competitor-corp', 'rival-solutions'],
    },
    qualificationThreshold: 70,
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  };
}

export function getDefaultCrmAssignmentRules(): CrmAssignmentRule[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'crm-rule-west-enterprise',
      name: 'West India · Strategic & Enterprise Desk',
      priority: 10,
      active: true,
      targetEntity: 'both',
      territoryContains: 'West',
      assignToOwner: 'ananya.deshmukh@succezo.in',
      assignToTeam: 'West Enterprise Pod',
      createdAt: now,
    },
    {
      id: 'crm-rule-south-tech',
      name: 'South India · High-Score & Tech Accounts',
      priority: 20,
      active: true,
      targetEntity: 'both',
      territoryContains: 'South',
      assignToOwner: 'karthik.iyer@succezo.in',
      assignToTeam: 'South Strategic Pod',
      createdAt: now,
    },
    {
      id: 'crm-rule-partner-fasttrack',
      name: 'Partner Referrals · Priority Routing',
      priority: 30,
      active: true,
      targetEntity: 'lead',
      source: 'partner_referral',
      minLeadScore: 65,
      assignToOwner: 'rohit.mehta@succezo.in',
      assignToTeam: 'Partner Alliances Desk',
      createdAt: now,
    },
    {
      id: 'crm-rule-national-default',
      name: 'National Inbound · Relationship Desk Fallback',
      priority: 90,
      active: true,
      targetEntity: 'both',
      assignToOwner: 'priya.nair@succezo.in',
      assignToTeam: 'National Relationship Desk',
      createdAt: now,
    },
  ];
}

export function normalizePhoneDigits(phone: string): string {
  const digits = String(phone || '').replace(/\D+/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function tokenizeNormalized(value: string): Set<string> {
  const tokens = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !['pvt', 'ltd', 'inc', 'llc', 'llp', 'corp', 'co', 'the', 'and'].includes(t));
  return new Set(tokens);
}

export function computeTokenSimilarity(a: string, b: string): number {
  const setA = tokenizeNormalized(a);
  const setB = tokenizeNormalized(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function evaluateLeadScoreWithConfig(
  lead: {
    fullName: string;
    email: string;
    phone: string;
    company: string;
    consentVerified: boolean;
    source: 'inbound_web' | 'vcard_qr' | 'partner_referral' | 'event' | 'support_inquiry';
    status?: string;
    lastActivityAt?: string;
    updatedAt?: string;
    createdAt?: string;
  },
  config: CrmScoringConfig,
  nowMs: number = Date.now()
): CrmLeadScoreEvaluation {
  const w = config.weights;

  const completenessRatio =
    (lead.fullName.trim() ? 0.27 : 0) +
    (lead.email.trim() ? 0.27 : 0) +
    (lead.phone.trim() ? 0.23 : 0) +
    (lead.company.trim() && lead.company.trim().toLowerCase() !== 'independent organization' ? 0.23 : 0.1);
  const profileCompleteness = Math.round(Math.min(1, completenessRatio) * w.profileCompleteness);

  const lowerEmail = lead.email.trim().toLowerCase();
  const emailDomain = lowerEmail.includes('@') ? lowerEmail.split('@')[1] : '';
  const freeDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com'];
  const domainRatio = !emailDomain ? 0 : freeDomains.includes(emailDomain) ? 0.4 : 1;
  const businessDomain = Math.round(domainRatio * w.businessDomain);

  const consentRatio = lead.consentVerified ? 1 : 0.2;
  const consentVerified = Math.round(consentRatio * w.consentVerified);

  const sourceRatio =
    lead.source === 'partner_referral'
      ? 1
      : lead.source === 'inbound_web'
        ? 0.9
        : lead.source === 'vcard_qr'
          ? 0.85
          : lead.source === 'event'
            ? 0.75
            : 0.65;
  const engagementSignal = Math.round(sourceRatio * w.engagementSignal);

  const rawScore = Math.max(
    0,
    Math.min(100, profileCompleteness + businessDomain + consentVerified + engagementSignal)
  );

  // Inactivity decay
  const refIso = lead.lastActivityAt || lead.updatedAt || lead.createdAt;
  const refMs = refIso ? Date.parse(refIso) : nowMs;
  const inactiveDays = Number.isFinite(refMs)
    ? Math.max(0, Math.floor((nowMs - refMs) / (24 * 60 * 60 * 1000)))
    : 0;

  let decayPenalty = 0;
  if (config.decay.enabled && inactiveDays > config.decay.graceDays) {
    const weeksPastGrace = Math.ceil((inactiveDays - config.decay.graceDays) / 7);
    decayPenalty = Math.min(config.decay.maxDecayPoints, weeksPastGrace * config.decay.pointsPerWeek);
  }

  // Suppression rules
  const suppressionReasons: string[] = [];
  if (config.suppression.suppressDisqualified && lead.status === 'disqualified') {
    suppressionReasons.push('Lead status is Disqualified');
  }
  if (config.suppression.suppressNoConsent && !lead.consentVerified) {
    suppressionReasons.push('Consent verification missing (suppression policy active)');
  }
  if (
    emailDomain &&
    config.suppression.suppressedDomains.some((d) => d.trim().toLowerCase() === emailDomain)
  ) {
    suppressionReasons.push(`Suppressed email domain (${emailDomain})`);
  }
  const haystack = `${lead.company} ${lead.email} ${lead.fullName}`.toLowerCase();
  for (const kw of config.suppression.competitorKeywords) {
    const cleanKw = kw.trim().toLowerCase();
    if (cleanKw && haystack.includes(cleanKw)) {
      suppressionReasons.push(`Matched suppression keyword "${cleanKw}"`);
    }
  }

  const suppressed = suppressionReasons.length > 0;
  const effectiveScore = suppressed ? 0 : Math.max(0, Math.min(100, rawScore - decayPenalty));

  return {
    score: effectiveScore,
    rawScore,
    decayPenalty,
    inactiveDays,
    suppressed,
    suppressionReasons,
    factors: {
      profileCompleteness,
      businessDomain,
      consentVerified,
      engagementSignal,
    },
  };
}

export interface EntityResolutionCandidate {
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

export function detectEntityDuplicates(
  leads: Array<{
    id: string;
    leadCode: string;
    fullName: string;
    email: string;
    phone: string;
    company: string;
    score: number;
    status: string;
  }>,
  accounts: Array<{
    id: string;
    accountCode: string;
    companyName: string;
    primaryContactEmail: string;
    primaryContactPhone: string;
    contacts?: CrmContactRecord[];
  }> = []
): EntityResolutionCandidate[] {
  const active = leads.filter((l) => l.status !== 'merged' && l.status !== 'disqualified');
  const pairs: EntityResolutionCandidate[] = [];

  const findAccountOverlap = (email: string, phone: string, company: string) => {
    const normEmail = email.trim().toLowerCase();
    const normPhone = normalizePhoneDigits(phone);
    for (const acc of accounts) {
      const contactEmails = [
        acc.primaryContactEmail.toLowerCase(),
        ...(acc.contacts || []).map((c) => c.email.toLowerCase()),
      ].filter(Boolean);
      const contactPhones = [
        normalizePhoneDigits(acc.primaryContactPhone),
        ...(acc.contacts || []).map((c) => normalizePhoneDigits(c.phone)),
      ].filter((p) => p.length >= 8);

      if (normEmail && contactEmails.includes(normEmail)) {
        return {
          accountId: acc.id,
          accountCode: acc.accountCode,
          companyName: acc.companyName,
          matchReason: `Email matches existing account ${acc.accountCode}`,
        };
      }
      if (normPhone.length >= 8 && contactPhones.includes(normPhone)) {
        return {
          accountId: acc.id,
          accountCode: acc.accountCode,
          companyName: acc.companyName,
          matchReason: `Phone matches existing account ${acc.accountCode}`,
        };
      }
      if (computeTokenSimilarity(company, acc.companyName) >= 0.75) {
        return {
          accountId: acc.id,
          accountCode: acc.accountCode,
          companyName: acc.companyName,
          matchReason: `Organization name closely matches ${acc.companyName}`,
        };
      }
    }
    return undefined;
  };

  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const a = active[i];
      const b = active[j];
      const emailA = a.email.trim().toLowerCase();
      const emailB = b.email.trim().toLowerCase();
      const phoneA = normalizePhoneDigits(a.phone);
      const phoneB = normalizePhoneDigits(b.phone);

      const signals: CrmEntityMatchSignal[] = [];
      if (emailA && emailA === emailB) {
        signals.push({
          signal: 'exact_email',
          label: `Exact email match (${emailA})`,
          weight: 55,
        });
      }
      if (phoneA.length >= 8 && phoneA === phoneB) {
        signals.push({
          signal: 'normalized_phone',
          label: `Normalized phone match (${phoneA})`,
          weight: 45,
        });
      }

      const nameSim = computeTokenSimilarity(a.fullName, b.fullName);
      if (nameSim >= 0.5) {
        signals.push({
          signal: 'name_similarity',
          label: `Name token similarity ${Math.round(nameSim * 100)}%`,
          weight: Math.round(nameSim * 35),
        });
      }

      const companySim = computeTokenSimilarity(a.company, b.company);
      if (companySim >= 0.5) {
        signals.push({
          signal: 'company_similarity',
          label: `Organization similarity ${Math.round(companySim * 100)}%`,
          weight: Math.round(companySim * 35),
        });
      }

      const hasExactEmail = signals.some((s) => s.signal === 'exact_email');
      const hasExactPhone = signals.some((s) => s.signal === 'normalized_phone');
      const strongFuzzy = nameSim >= 0.5 && companySim >= 0.5;

      if (!hasExactEmail && !hasExactPhone && !strongFuzzy) {
        continue;
      }

      let confidencePercent = 0;
      if (hasExactEmail && hasExactPhone) {
        confidencePercent = 99;
      } else if (hasExactEmail) {
        confidencePercent = Math.min(98, 92 + Math.round((nameSim + companySim) * 3));
      } else if (hasExactPhone) {
        confidencePercent = Math.min(96, 88 + Math.round((nameSim + companySim) * 4));
      } else {
        confidencePercent = Math.min(89, Math.max(70, Math.round((nameSim * 45 + companySim * 45))));
      }

      const primary = a.score >= b.score ? a : b;
      const duplicate = primary.id === a.id ? b : a;
      const overlap = findAccountOverlap(primary.email, primary.phone, primary.company);
      if (overlap) {
        signals.push({
          signal: 'existing_account_overlap',
          label: overlap.matchReason,
          weight: 10,
        });
      }

      pairs.push({
        primaryLeadId: primary.id,
        duplicateLeadId: duplicate.id,
        matchReason: signals.map((s) => s.label).slice(0, 2).join(' + '),
        confidencePercent,
        signals,
        existingAccountMatch: overlap,
      });
    }
  }

  return pairs.sort((x, y) => y.confidencePercent - x.confidencePercent);
}

export function buildDuplicateMergePreview(
  primary: {
    id: string;
    leadCode: string;
    fullName: string;
    email: string;
    phone: string;
    company: string;
    territory?: string;
    assignedOwner?: string;
    assignedTeam?: string;
    consentVerified: boolean;
    score: number;
    source: string;
    status: string;
  },
  duplicate: {
    id: string;
    leadCode: string;
    fullName: string;
    email: string;
    phone: string;
    company: string;
    territory?: string;
    assignedOwner?: string;
    assignedTeam?: string;
    consentVerified: boolean;
    score: number;
    source: string;
    status: string;
  },
  matchCandidate?: EntityResolutionCandidate
): CrmMergePreview {
  const pickField = (
    field: string,
    label: string,
    pVal: string,
    dVal: string,
    preferLonger = false
  ): CrmMergeFieldDiff => {
    const cleanP = (pVal || '').trim();
    const cleanD = (dVal || '').trim();
    if (cleanP === cleanD) {
      return {
        field,
        label,
        primaryValue: cleanP || '—',
        duplicateValue: cleanD || '—',
        resolvedValue: cleanP || '—',
        resolutionSource: 'unchanged',
      };
    }
    if (!cleanP && cleanD) {
      return {
        field,
        label,
        primaryValue: '—',
        duplicateValue: cleanD,
        resolvedValue: cleanD,
        resolutionSource: 'duplicate',
      };
    }
    if (preferLonger && cleanD.length > cleanP.length && cleanD.toLowerCase() !== 'independent organization') {
      return {
        field,
        label,
        primaryValue: cleanP || '—',
        duplicateValue: cleanD,
        resolvedValue: cleanD,
        resolutionSource: 'duplicate',
      };
    }
    return {
      field,
      label,
      primaryValue: cleanP || '—',
      duplicateValue: cleanD || '—',
      resolvedValue: cleanP || cleanD || '—',
      resolutionSource: 'primary',
    };
  };

  const fieldDiffs: CrmMergeFieldDiff[] = [
    pickField('fullName', 'Full Name', primary.fullName, duplicate.fullName, true),
    pickField('email', 'Email Address', primary.email, duplicate.email, false),
    pickField('phone', 'Phone Number', primary.phone, duplicate.phone, false),
    pickField('company', 'Organization', primary.company, duplicate.company, true),
    pickField('territory', 'Territory', primary.territory || '', duplicate.territory || '', false),
    pickField('assignedOwner', 'Assigned Owner', primary.assignedOwner || '', duplicate.assignedOwner || '', false),
    {
      field: 'consentVerified',
      label: 'Consent Status',
      primaryValue: primary.consentVerified ? 'Verified' : 'Unverified',
      duplicateValue: duplicate.consentVerified ? 'Verified' : 'Unverified',
      resolvedValue: primary.consentVerified || duplicate.consentVerified ? 'Verified' : 'Unverified',
      resolutionSource:
        primary.consentVerified === duplicate.consentVerified
          ? 'unchanged'
          : primary.consentVerified
            ? 'primary'
            : 'combined',
    },
  ];

  const warnings: string[] = [];
  if (primary.email.toLowerCase() !== duplicate.email.toLowerCase()) {
    warnings.push('Different email addresses detected; primary email will survive while secondary is archived in audit history.');
  }
  if (duplicate.status === 'qualified_handed_off') {
    warnings.push('Duplicate lead was already qualified to Sales; review Sales correlation ID before confirming merge.');
  }

  return {
    primaryLeadId: primary.id,
    primaryLeadCode: primary.leadCode,
    duplicateLeadId: duplicate.id,
    duplicateLeadCode: duplicate.leadCode,
    confidencePercent: matchCandidate?.confidencePercent ?? 85,
    matchReason: matchCandidate?.matchReason ?? 'Manual duplicate review',
    signals: matchCandidate?.signals ?? [],
    fieldDiffs,
    predictedScore: Math.min(100, Math.max(primary.score, duplicate.score) + 4),
    warnings,
  };
}

export function resolveAssignmentByRules(
  entity: {
    entityType: 'lead' | 'account';
    territory?: string;
    industry?: string;
    lifecycleTier?: string;
    score?: number;
    source?: string;
  },
  rules: CrmAssignmentRule[]
): { owner: string; team: string; ruleId: string; ruleName: string } | null {
  const ordered = [...rules]
    .filter((r) => r.active && (r.targetEntity === 'both' || r.targetEntity === entity.entityType))
    .sort((a, b) => a.priority - b.priority);

  const territoryLower = String(entity.territory || '').toLowerCase();
  const industryLower = String(entity.industry || '').toLowerCase();

  for (const rule of ordered) {
    if (rule.territoryContains && !territoryLower.includes(rule.territoryContains.toLowerCase())) {
      continue;
    }
    if (rule.industryContains && !industryLower.includes(rule.industryContains.toLowerCase())) {
      continue;
    }
    if (rule.lifecycleTier && entity.lifecycleTier !== rule.lifecycleTier) {
      continue;
    }
    if (typeof rule.minLeadScore === 'number' && (entity.score ?? 0) < rule.minLeadScore) {
      continue;
    }
    if (rule.source && entity.source !== rule.source) {
      continue;
    }
    return {
      owner: rule.assignToOwner,
      team: rule.assignToTeam,
      ruleId: rule.id,
      ruleName: rule.name,
    };
  }
  return null;
}

export function computeCaseSlaMetrics(
  serviceCase: {
    priority: 'low' | 'medium' | 'high' | 'urgent';
    status: 'open' | 'in_progress' | 'resolved';
    createdAt: string;
    slaTargetHours?: number;
    slaDueAt?: string;
  },
  nowMs: number = Date.now()
): {
  slaTargetHours: number;
  slaDueAt: string;
  slaStatus: 'on_track' | 'at_risk' | 'breached' | 'met';
  remainingHours: number;
} {
  const defaultHours =
    serviceCase.priority === 'urgent'
      ? 4
      : serviceCase.priority === 'high'
        ? 12
        : serviceCase.priority === 'medium'
          ? 24
          : 48;
  const slaTargetHours = serviceCase.slaTargetHours || defaultHours;
  const createdMs = Date.parse(serviceCase.createdAt) || nowMs;
  const dueMs = serviceCase.slaDueAt ? Date.parse(serviceCase.slaDueAt) : createdMs + slaTargetHours * 3600 * 1000;
  const slaDueAt = new Date(dueMs).toISOString();

  if (serviceCase.status === 'resolved') {
    return {
      slaTargetHours,
      slaDueAt,
      slaStatus: 'met',
      remainingHours: 0,
    };
  }

  const remainingHours = Math.round(((dueMs - nowMs) / (3600 * 1000)) * 10) / 10;
  const slaStatus =
    remainingHours < 0
      ? 'breached'
      : remainingHours <= Math.max(2, slaTargetHours * 0.25)
        ? 'at_risk'
        : 'on_track';

  return {
    slaTargetHours,
    slaDueAt,
    slaStatus,
    remainingHours,
  };
}

export function computeAccountIntelligence(params: {
  account: {
    id: string;
    companyName: string;
    lifecycleTier: 'prospect' | 'active' | 'strategic' | 'at_risk';
    accountOwner?: string;
    consent: { emailOptIn: boolean; smsOptIn: boolean; whatsappOptIn: boolean };
    contacts: CrmContactRecord[];
    activities: CrmActivityRecord[];
    campaignMemberships: CrmCampaignMembershipRecord[];
    relationships: CrmRelationshipLinkRecord[];
    updatedAt: string;
  };
  cases: Array<{
    id: string;
    caseNumber: string;
    subject: string;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    status: 'open' | 'in_progress' | 'resolved';
    escalationLevel?: number;
    createdAt: string;
    slaTargetHours?: number;
    slaDueAt?: string;
  }>;
  crossModuleCounts?: {
    ordersCount: number;
    bookingsCount: number;
    invoicesCount: number;
    overdueInvoicesCount: number;
    negativeReviewsCount: number;
  };
  nowMs?: number;
}): CrmAccountIntelligence {
  const { account, cases } = params;
  const nowMs = params.nowMs ?? Date.now();
  const counts = params.crossModuleCounts || {
    ordersCount: 0,
    bookingsCount: 0,
    invoicesCount: 0,
    overdueInvoicesCount: 0,
    negativeReviewsCount: 0,
  };

  // 1. Engagement recency (0-25)
  const sortedActivities = [...account.activities].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
  const latestActivityMs = sortedActivities[0]
    ? Date.parse(sortedActivities[0].createdAt)
    : Date.parse(account.updatedAt);
  const daysSinceTouch = Math.max(0, Math.floor((nowMs - (latestActivityMs || nowMs)) / (86400 * 1000)));
  const negativeActivities = account.activities.filter((a) => a.sentiment === 'negative').length;
  const overdueTasks = account.activities.filter(
    (a) => a.status === 'open' && a.dueAt && Date.parse(a.dueAt) < nowMs
  ).length;

  let engagement = daysSinceTouch <= 7 ? 24 : daysSinceTouch <= 14 ? 20 : daysSinceTouch <= 30 ? 14 : 7;
  if (negativeActivities > 0) engagement = Math.max(2, engagement - negativeActivities * 5);
  if (overdueTasks > 0) engagement = Math.max(2, engagement - Math.min(6, overdueTasks * 3));

  // 2. Case & SLA posture (0-25)
  const openCases = cases.filter((c) => c.status !== 'resolved');
  const breachedCases = openCases.filter((c) => computeCaseSlaMetrics(c, nowMs).slaStatus === 'breached');
  const escalatedCases = openCases.filter((c) => (c.escalationLevel || 0) > 0);
  const urgentCases = openCases.filter((c) => c.priority === 'urgent' || c.priority === 'high');

  let caseSla = 25;
  caseSla -= openCases.length * 4;
  caseSla -= urgentCases.length * 4;
  caseSla -= breachedCases.length * 8;
  caseSla -= escalatedCases.length * 5;
  caseSla = Math.max(0, Math.min(25, caseSla));

  // 3. Consent posture (0-20)
  const optedInChannels =
    (account.consent.emailOptIn ? 1 : 0) +
    (account.consent.whatsappOptIn ? 1 : 0) +
    (account.consent.smsOptIn ? 1 : 0);
  const optedOutCampaigns = account.campaignMemberships.filter((m) => m.status === 'opted_out').length;
  const consentPosture = Math.max(
    0,
    Math.min(20, optedInChannels * 7 - optedOutCampaigns * 5)
  );

  // 4. Relationship depth (0-15)
  const hasDecisionMaker = account.contacts.some(
    (c) => c.role === 'decision_maker' || c.role === 'sponsor'
  );
  const relationshipDepth = Math.min(
    15,
    (account.contacts.length >= 2 ? 7 : account.contacts.length === 1 ? 4 : 0) +
      (hasDecisionMaker ? 5 : 0) +
      (account.relationships.length > 0 ? 3 : 0)
  );

  // 5. Commercial vitality (0-15)
  const tierBase =
    account.lifecycleTier === 'strategic'
      ? 14
      : account.lifecycleTier === 'active'
        ? 12
        : account.lifecycleTier === 'prospect'
          ? 9
          : 4;
  const commercialBoost = Math.min(3, counts.ordersCount + counts.bookingsCount);
  const commercialPenalty = counts.overdueInvoicesCount * 4 + counts.negativeReviewsCount * 4;
  const commercialVitality = Math.max(0, Math.min(15, tierBase + commercialBoost - commercialPenalty));

  const healthScore = Math.max(
    0,
    Math.min(100, engagement + caseSla + consentPosture + relationshipDepth + commercialVitality)
  );
  const healthStatus: 'healthy' | 'watch' | 'critical' =
    healthScore >= 75 ? 'healthy' : healthScore >= 55 ? 'watch' : 'critical';

  // Event-driven churn risk drivers
  const churnDrivers: CrmChurnDriver[] = [];
  if (breachedCases.length > 0) {
    churnDrivers.push({
      code: 'SLA_BREACH',
      severity: 'high',
      label: `${breachedCases.length} SLA-breached service case(s)`,
      evidence: breachedCases.map((c) => `${c.caseNumber}: ${c.subject}`).slice(0, 2).join('; '),
      riskPoints: Math.min(35, breachedCases.length * 22),
    });
  }
  if (escalatedCases.length > 0) {
    churnDrivers.push({
      code: 'ACTIVE_ESCALATION',
      severity: 'high',
      label: `${escalatedCases.length} escalated customer issue(s)`,
      evidence: escalatedCases.map((c) => `${c.caseNumber} (L${c.escalationLevel})`).join(', '),
      riskPoints: Math.min(25, escalatedCases.length * 16),
    });
  }
  if (daysSinceTouch > 21) {
    churnDrivers.push({
      code: 'INACTIVITY_DRIFT',
      severity: daysSinceTouch > 45 ? 'high' : 'medium',
      label: `No recorded activity for ${daysSinceTouch} days`,
      evidence: 'Engagement gap exceeds 21-day retention threshold.',
      riskPoints: daysSinceTouch > 45 ? 24 : 14,
    });
  }
  if (optedInChannels === 0 || optedOutCampaigns > 0) {
    churnDrivers.push({
      code: 'CONSENT_OPT_OUT',
      severity: optedInChannels === 0 ? 'high' : 'medium',
      label: optedInChannels === 0 ? 'All outreach channels opted out' : `${optedOutCampaigns} campaign opt-out event(s)`,
      evidence: 'Reduced communication reach limits proactive retention.',
      riskPoints: optedInChannels === 0 ? 22 : 12,
    });
  }
  if (negativeActivities > 0 || counts.negativeReviewsCount > 0) {
    churnDrivers.push({
      code: 'NEGATIVE_SENTIMENT',
      severity: 'high',
      label: 'Negative sentiment recorded in interactions/reviews',
      evidence: `${negativeActivities} negative note(s), ${counts.negativeReviewsCount} low-rating review(s).`,
      riskPoints: 18,
    });
  }
  if (account.lifecycleTier === 'at_risk') {
    churnDrivers.push({
      code: 'AT_RISK_LIFECYCLE',
      severity: 'medium',
      label: 'Account classified in At-Risk lifecycle tier',
      evidence: 'Flagged by account management for retention intervention.',
      riskPoints: 16,
    });
  }
  if (overdueTasks > 0) {
    churnDrivers.push({
      code: 'OVERDUE_FOLLOWUPS',
      severity: 'low',
      label: `${overdueTasks} overdue follow-up task(s)/reminder(s)`,
      evidence: 'Uncompleted commitments reduce account responsiveness.',
      riskPoints: 10,
    });
  }
  if (!hasDecisionMaker) {
    churnDrivers.push({
      code: 'SINGLE_THREADED',
      severity: 'low',
      label: 'No executive sponsor or decision-maker mapped',
      evidence: `Only ${account.contacts.length} contact(s) linked without decision-maker role.`,
      riskPoints: 8,
    });
  }

  const churnRiskScore = Math.min(
    100,
    churnDrivers.reduce((sum, d) => sum + d.riskPoints, 0)
  );
  const churnRisk: 'low' | 'medium' | 'high' =
    churnRiskScore >= 45 || healthScore < 55
      ? 'high'
      : churnRiskScore >= 20 || healthScore < 75
        ? 'medium'
        : 'low';

  // Explainable Next-Best-Actions
  const nextBestActions: CrmNextBestAction[] = [];

  if (breachedCases.length > 0 || urgentCases.length > 0) {
    const targetCase = breachedCases[0] || urgentCases[0];
    nextBestActions.push({
      id: `nba-case-${targetCase.id}`,
      entityType: 'account',
      entityId: account.id,
      actionType: 'escalate_case',
      priority: 'urgent',
      title: `Escalate & resolve ${targetCase.caseNumber}`,
      rationale:
        breachedCases.length > 0
          ? `Case ${targetCase.caseNumber} has breached its SLA target and is directly lowering Account Health (-${25 - caseSla} pts).`
          : `Urgent/high-priority case ${targetCase.caseNumber} requires executive oversight to prevent churn escalation.`,
      triggerSignals: [
        `Open cases: ${openCases.length}`,
        `SLA breached: ${breachedCases.length}`,
        `Case priority: ${targetCase.priority}`,
      ],
      suggestedDueInDays: 0,
    });
  }

  if (!account.accountOwner) {
    nextBestActions.push({
      id: `nba-owner-${account.id}`,
      entityType: 'account',
      entityId: account.id,
      actionType: 'assign_owner',
      priority: 'high',
      title: 'Apply territory assignment rule to designate Account Owner',
      rationale: 'Account has no named owner, creating accountability risk across renewals and support.',
      triggerSignals: ['accountOwner = unassigned'],
      suggestedDueInDays: 1,
    });
  }

  if (optedInChannels === 0 || !account.consent.emailOptIn) {
    nextBestActions.push({
      id: `nba-consent-${account.id}`,
      entityType: 'account',
      entityId: account.id,
      actionType: 'renew_consent',
      priority: optedInChannels === 0 ? 'high' : 'medium',
      title: 'Capture explicit Email/WhatsApp communication consent',
      rationale: 'Missing channel consent excludes this account from compliant lifecycle updates and campaign memberships.',
      triggerSignals: [
        `Email opt-in: ${account.consent.emailOptIn}`,
        `WhatsApp opt-in: ${account.consent.whatsappOptIn}`,
      ],
      suggestedDueInDays: 2,
    });
  }

  if (!hasDecisionMaker || account.contacts.length < 2) {
    nextBestActions.push({
      id: `nba-contact-${account.id}`,
      entityType: 'account',
      entityId: account.id,
      actionType: 'add_decision_maker',
      priority: 'medium',
      title: 'Multi-thread account by adding Decision Maker / Sponsor contact',
      rationale: `Relationship depth is ${relationshipDepth}/15. Mapping an executive sponsor reduces single-contact churn risk.`,
      triggerSignals: [`Mapped contacts: ${account.contacts.length}`, `Has decision maker: ${hasDecisionMaker}`],
      suggestedDueInDays: 5,
    });
  }

  if (daysSinceTouch >= 10 || overdueTasks > 0 || nextBestActions.length === 0) {
    nextBestActions.push({
      id: `nba-followup-${account.id}`,
      entityType: 'account',
      entityId: account.id,
      actionType: account.lifecycleTier === 'strategic' ? 'schedule_qbr' : 'log_followup',
      priority: daysSinceTouch > 21 || overdueTasks > 0 ? 'high' : 'low',
      title:
        account.lifecycleTier === 'strategic'
          ? 'Schedule Quarterly Business Review (QBR) with stakeholders'
          : 'Log proactive check-in call and next follow-up reminder',
      rationale:
        overdueTasks > 0
          ? `${overdueTasks} overdue follow-up reminder(s) detected; closing the loop protects account trust.`
          : `Last interaction was ${daysSinceTouch} day(s) ago; consistent touchpoints maintain health above 80.`,
      triggerSignals: [`Days since touch: ${daysSinceTouch}`, `Overdue tasks: ${overdueTasks}`],
      suggestedDueInDays: 3,
    });
  }

  return {
    healthScore,
    healthStatus,
    healthFactors: {
      engagement,
      caseSla,
      consentPosture,
      relationshipDepth,
      commercialVitality,
    },
    churnRisk,
    churnRiskScore,
    churnDrivers,
    nextBestActions: nextBestActions.slice(0, 4),
  };
}

export function computeLeadNextBestActions(
  lead: {
    id: string;
    leadCode: string;
    score: number;
    suppressed?: boolean;
    suppressionReasons?: string[];
    status: string;
    assignedOwner?: string;
    consentVerified: boolean;
  },
  duplicates: EntityResolutionCandidate[],
  qualificationThreshold = 70
): CrmNextBestAction[] {
  const actions: CrmNextBestAction[] = [];
  if (lead.status === 'merged' || lead.status === 'disqualified' || lead.status === 'qualified_handed_off') {
    return actions;
  }

  const matchedDup = duplicates.find(
    (d) => d.primaryLeadId === lead.id || d.duplicateLeadId === lead.id
  );
  if (matchedDup) {
    actions.push({
      id: `nba-dup-${lead.id}`,
      entityType: 'lead',
      entityId: lead.id,
      actionType: 'resolve_duplicate',
      priority: 'urgent',
      title: `Preview & merge duplicate (${matchedDup.confidencePercent}% confidence)`,
      rationale: `Duplicate candidate detected via ${matchedDup.matchReason}. Resolving prevents split Sales handoffs.`,
      triggerSignals: matchedDup.signals.map((s) => s.label),
      suggestedDueInDays: 0,
    });
  }

  if (!lead.assignedOwner) {
    actions.push({
      id: `nba-assign-${lead.id}`,
      entityType: 'lead',
      entityId: lead.id,
      actionType: 'assign_owner',
      priority: 'high',
      title: 'Auto-assign lead via territory routing rule',
      rationale: 'Unassigned leads suffer rapid scoring decay; route to territory owner immediately.',
      triggerSignals: ['assignedOwner = unassigned'],
      suggestedDueInDays: 0,
    });
  }

  if (!lead.suppressed && lead.score >= qualificationThreshold) {
    actions.push({
      id: `nba-qualify-${lead.id}`,
      entityType: 'lead',
      entityId: lead.id,
      actionType: 'qualify_sales',
      priority: 'high',
      title: 'Qualify & hand off lead to Sales Pipeline',
      rationale: `Effective score (${lead.score}) meets qualification threshold (>=${qualificationThreshold}) with clean eligibility.`,
      triggerSignals: [`Score ${lead.score} >= ${qualificationThreshold}`, `Consent verified: ${lead.consentVerified}`],
      suggestedDueInDays: 1,
    });
  }

  return actions;
}

function redactSensitiveText(text: string): string {
  return String(text || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/(\+?\d[\d\s-]{7,}\d)/g, '[redacted-phone]')
    .replace(/₹\s?[\d,]+(\.\d+)?/g, '[redacted-amount]');
}

export function buildControlledTimelineSummary(params: {
  accountId: string;
  accountName: string;
  windowDays: number;
  includeRestricted: boolean;
  activities: CrmActivityRecord[];
  cases: Array<{
    id: string;
    caseNumber: string;
    subject: string;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    status: 'open' | 'in_progress' | 'resolved';
    escalationLevel?: number;
    createdAt: string;
    updatedAt: string;
    slaTargetHours?: number;
    slaDueAt?: string;
  }>;
  campaigns: CrmCampaignMembershipRecord[];
  orders: Array<{ id: string; orderNumber?: string; totalINR?: number; status?: string; createdAt?: string }>;
  bookings: Array<{ id: string; title?: string; serviceName?: string; status?: string; date?: string; createdAt?: string }>;
  invoices: Array<{ id: string; invoiceNumber?: string; totalINR?: number; status?: string; createdAt?: string }>;
  reviews: Array<{ id: string; rating?: number; comment?: string; authorName?: string; createdAt?: string }>;
  nowMs?: number;
}): CrmControlledTimelineSummary {
  const nowMs = params.nowMs ?? Date.now();
  const cutoffMs = params.windowDays > 0 ? nowMs - params.windowDays * 86400 * 1000 : 0;
  const inWindow = (iso?: string) => {
    if (!iso || params.windowDays <= 0) return true;
    const ts = Date.parse(iso);
    return !Number.isFinite(ts) || ts >= cutoffMs;
  };

  let redactedItemCount = 0;
  const items: CrmTimelineSummaryItem[] = [];

  for (const act of params.activities) {
    if (!inWindow(act.createdAt)) continue;
    const mustRedact = Boolean(act.restricted) && !params.includeRestricted;
    if (mustRedact) redactedItemCount += 1;
    items.push({
      id: act.id,
      timestamp: act.createdAt,
      domain: 'activity',
      kind: act.kind,
      title: mustRedact ? `[Restricted ${act.kind}]` : act.subject || act.kind,
      detail: mustRedact
        ? 'Redacted under controlled timeline policy. Enable restricted view with appropriate permissions.'
        : params.includeRestricted
          ? act.summary
          : redactSensitiveText(act.summary),
      redacted: mustRedact,
    });
  }

  for (const c of params.cases) {
    if (!inWindow(c.updatedAt || c.createdAt)) continue;
    const sla = computeCaseSlaMetrics(c, nowMs);
    items.push({
      id: c.id,
      timestamp: c.updatedAt || c.createdAt,
      domain: 'case',
      kind: c.status,
      title: `${c.caseNumber} · ${c.subject}`,
      detail: `Priority ${c.priority.toUpperCase()} · SLA ${sla.slaStatus.replace('_', ' ')}${
        (c.escalationLevel || 0) > 0 ? ` · Escalated L${c.escalationLevel}` : ''
      }`,
      redacted: false,
    });
  }

  for (const camp of params.campaigns) {
    if (!inWindow(camp.lastEngagedAt || camp.enrolledAt)) continue;
    items.push({
      id: camp.id,
      timestamp: camp.lastEngagedAt || camp.enrolledAt,
      domain: 'campaign',
      kind: camp.channel,
      title: `Campaign: ${camp.campaignName}`,
      detail: `Status: ${camp.status} (${camp.channel}) · Basis: ${camp.consentBasis}`,
      redacted: false,
    });
  }

  for (const o of params.orders) {
    if (!inWindow(o.createdAt)) continue;
    items.push({
      id: o.id,
      timestamp: o.createdAt || new Date(nowMs).toISOString(),
      domain: 'order',
      kind: o.status || 'order',
      title: `Order ${o.orderNumber || o.id}`,
      detail: params.includeRestricted
        ? `Status ${o.status || 'recorded'} · Value ₹${Number(o.totalINR || 0).toLocaleString('en-IN')}`
        : `Status ${o.status || 'recorded'} · Commercial amount masked`,
      redacted: !params.includeRestricted,
    });
    if (!params.includeRestricted) redactedItemCount += 1;
  }

  for (const b of params.bookings) {
    if (!inWindow(b.createdAt || b.date)) continue;
    items.push({
      id: b.id,
      timestamp: b.createdAt || b.date || new Date(nowMs).toISOString(),
      domain: 'booking',
      kind: b.status || 'scheduled',
      title: `Booking: ${b.serviceName || b.title || b.id}`,
      detail: `Status: ${b.status || 'scheduled'}`,
      redacted: false,
    });
  }

  for (const inv of params.invoices) {
    if (!inWindow(inv.createdAt)) continue;
    items.push({
      id: inv.id,
      timestamp: inv.createdAt || new Date(nowMs).toISOString(),
      domain: 'invoice',
      kind: inv.status || 'issued',
      title: `Invoice ${inv.invoiceNumber || inv.id}`,
      detail: params.includeRestricted
        ? `Status ${inv.status || 'issued'} · Total ₹${Number(inv.totalINR || 0).toLocaleString('en-IN')}`
        : `Status ${inv.status || 'issued'} · Billing figures masked`,
      redacted: !params.includeRestricted,
    });
    if (!params.includeRestricted) redactedItemCount += 1;
  }

  for (const rev of params.reviews) {
    if (!inWindow(rev.createdAt)) continue;
    items.push({
      id: rev.id,
      timestamp: rev.createdAt || new Date(nowMs).toISOString(),
      domain: 'review',
      kind: `${rev.rating ?? 5}★`,
      title: `Customer Review (${rev.rating ?? 5}/5)`,
      detail: params.includeRestricted
        ? String(rev.comment || 'Verified customer feedback.')
        : redactSensitiveText(String(rev.comment || 'Verified customer feedback.')),
      redacted: false,
    });
  }

  items.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));

  const openTasks = params.activities.filter((a) => a.status === 'open' && (a.kind === 'task' || a.kind === 'reminder')).length;
  const completedTasks = params.activities.filter((a) => a.status === 'completed' && (a.kind === 'task' || a.kind === 'reminder')).length;
  const openCases = params.cases.filter((c) => c.status !== 'resolved');
  const breachedCases = openCases.filter((c) => computeCaseSlaMetrics(c, nowMs).slaStatus === 'breached');

  const upcomingReminders = params.activities
    .filter((a) => a.status === 'open' && a.dueAt)
    .sort((a, b) => Date.parse(a.dueAt || '') - Date.parse(b.dueAt || ''))
    .slice(0, 5)
    .map((a) => ({
      id: a.id,
      subject: a.subject || a.summary.slice(0, 64),
      kind: a.kind,
      dueAt: a.dueAt || a.createdAt,
      owner: a.owner,
    }));

  const keyMilestones: string[] = [];
  if (items.length > 0) {
    keyMilestones.push(`Latest touchpoint: ${items[0].title} (${items[0].domain}).`);
  }
  if (params.campaigns.length > 0) {
    const responded = params.campaigns.filter((c) => c.status === 'responded' || c.status === 'converted').length;
    keyMilestones.push(`Participated in ${params.campaigns.length} campaign(s) (${responded} responded/converted).`);
  }
  if (params.orders.length > 0 || params.invoices.length > 0) {
    keyMilestones.push(
      `Cross-module commercial footprint: ${params.orders.length} order(s), ${params.bookings.length} booking(s), ${params.invoices.length} invoice(s).`
    );
  }
  if (keyMilestones.length === 0) {
    keyMilestones.push('No recorded touchpoints inside the selected time window.');
  }

  const riskHighlights: string[] = [];
  if (breachedCases.length > 0) {
    riskHighlights.push(`${breachedCases.length} open service case(s) have breached SLA target.`);
  }
  if (openTasks > 0) {
    riskHighlights.push(`${openTasks} pending follow-up task(s)/reminder(s) require completion.`);
  }
  if (params.reviews.some((r) => (r.rating ?? 5) <= 3)) {
    riskHighlights.push('Low customer review rating (<=3★) logged in Reputation records.');
  }

  const windowLabel = params.windowDays > 0 ? `last ${params.windowDays} days` : 'full account lifecycle';
  const headline = `${params.accountName} recorded ${items.length} permitted event(s) over the ${windowLabel} — ${openCases.length} open case(s), ${openTasks} open follow-up(s), and ${params.campaigns.length} campaign membership(s).`;

  return {
    accountId: params.accountId,
    accountName: params.accountName,
    windowDays: params.windowDays,
    includeRestricted: params.includeRestricted,
    redactedItemCount,
    generatedAt: new Date(nowMs).toISOString(),
    headline,
    counts: {
      activities: params.activities.filter((a) => inWindow(a.createdAt)).length,
      openTasks,
      completedTasks,
      openCases: openCases.length,
      breachedCases: breachedCases.length,
      orders: params.orders.filter((o) => inWindow(o.createdAt)).length,
      bookings: params.bookings.filter((b) => inWindow(b.createdAt || b.date)).length,
      invoices: params.invoices.filter((i) => inWindow(i.createdAt)).length,
      reviews: params.reviews.filter((r) => inWindow(r.createdAt)).length,
      campaigns: params.campaigns.length,
    },
    keyMilestones,
    riskHighlights,
    upcomingReminders,
    items: items.slice(0, 40),
  };
}

export function buildCrmRelationshipGraph(
  accounts: Array<{
    id: string;
    accountCode: string;
    companyName: string;
    territory: string;
    lifecycleTier: string;
    healthScore: number;
    accountOwner?: string;
    ownerTeam?: string;
    contacts: CrmContactRecord[];
    relationships: CrmRelationshipLinkRecord[];
  }>,
  focusAccountId?: string
): CrmRelationshipGraph {
  const nodesMap = new Map<string, CrmRelationshipGraphNode>();
  const edges: CrmRelationshipGraphEdge[] = [];

  const targetAccounts = focusAccountId
    ? accounts.filter((a) => {
        if (a.id === focusAccountId) return true;
        const focused = accounts.find((f) => f.id === focusAccountId);
        if (!focused) return false;
        const linkedFromFocused = focused.relationships.some((r) => r.targetAccountId === a.id);
        const linkedToFocused = a.relationships.some((r) => r.targetAccountId === focusAccountId);
        return linkedFromFocused || linkedToFocused;
      })
    : accounts;

  for (const acc of targetAccounts) {
    nodesMap.set(acc.id, {
      id: acc.id,
      kind: 'account',
      label: acc.companyName,
      sublabel: `${acc.accountCode} · ${acc.territory}`,
      territory: acc.territory,
      tier: acc.lifecycleTier,
      healthScore: acc.healthScore,
    });

    if (acc.accountOwner) {
      const ownerNodeId = `owner-${acc.accountOwner.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      if (!nodesMap.has(ownerNodeId)) {
        nodesMap.set(ownerNodeId, {
          id: ownerNodeId,
          kind: 'owner',
          label: acc.accountOwner.split('@')[0].replace(/[._-]+/g, ' '),
          sublabel: acc.ownerTeam || 'Account Management',
          role: 'account_owner',
        });
      }
      edges.push({
        id: `edge-own-${ownerNodeId}-${acc.id}`,
        source: ownerNodeId,
        target: acc.id,
        relationType: 'account_owner',
        label: 'Owns',
        strength: 'strong',
      });
    }

    for (const c of acc.contacts) {
      const contactNodeId = `contact-${acc.id}-${c.id}`;
      nodesMap.set(contactNodeId, {
        id: contactNodeId,
        kind: 'contact',
        label: c.fullName,
        sublabel: `${c.title || c.role.replace('_', ' ')}`,
        role: c.role,
      });
      edges.push({
        id: `edge-cnt-${contactNodeId}-${acc.id}`,
        source: contactNodeId,
        target: acc.id,
        relationType: c.role,
        label: c.role.replace('_', ' '),
        strength: c.isPrimary || c.role === 'decision_maker' ? 'strong' : 'moderate',
      });
    }

    for (const rel of acc.relationships) {
      let targetId = rel.targetAccountId;
      if (!targetId) {
        targetId = `ext-${crypto.createHash('md5').update(rel.targetLabel).digest('hex').slice(0, 8)}`;
        if (!nodesMap.has(targetId)) {
          nodesMap.set(targetId, {
            id: targetId,
            kind: 'account',
            label: rel.targetLabel,
            sublabel: 'External Related Entity',
          });
        }
      }
      edges.push({
        id: rel.id,
        source: acc.id,
        target: targetId,
        relationType: rel.relationType,
        label: rel.relationType.replace(/_/g, ' '),
        strength: rel.strength,
      });
    }
  }

  return {
    nodes: Array.from(nodesMap.values()),
    edges,
  };
}
