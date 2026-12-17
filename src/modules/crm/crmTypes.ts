export interface CrmConsent {
  emailOptIn: boolean;
  smsOptIn: boolean;
  whatsappOptIn: boolean;
  updatedAt: string;
}

export type CrmContactRole =
  | 'decision_maker'
  | 'champion'
  | 'sponsor'
  | 'billing'
  | 'technical'
  | 'influencer';

export interface CrmContact {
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

export interface CrmActivity {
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

export interface CrmCampaignMembership {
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

export interface CrmRelationshipLink {
  id: string;
  targetAccountId?: string;
  targetLabel: string;
  relationType: CrmRelationshipType;
  strength: 'strong' | 'moderate' | 'emerging';
  notes?: string;
  createdAt: string;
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
  healthFactors: {
    engagement: number;
    caseSla: number;
    consentPosture: number;
    relationshipDepth: number;
    commercialVitality: number;
  };
  churnRisk: 'low' | 'medium' | 'high';
  churnRiskScore: number;
  churnDrivers: CrmChurnDriver[];
  nextBestActions: CrmNextBestAction[];
}

export interface CrmAccount {
  id: string;
  accountCode: string;
  companyName: string;
  industry: string;
  primaryContactName: string;
  primaryContactEmail: string;
  primaryContactPhone: string;
  territory: string;
  lifecycleTier: 'prospect' | 'active' | 'strategic' | 'at_risk';
  healthScore: number;
  churnRisk: 'low' | 'medium' | 'high';
  accountOwner?: string;
  ownerTeam?: string;
  annualValueINR?: number;
  tags?: string[];
  consent: CrmConsent;
  notes: Array<{
    id: string;
    kind: string;
    summary: string;
    actor: string;
    createdAt: string;
  }>;
  contacts?: CrmContact[];
  activities?: CrmActivity[];
  campaignMemberships?: CrmCampaignMembership[];
  relationships?: CrmRelationshipLink[];
  intelligence?: CrmAccountIntelligence;
  updatedAt: string;
}

export interface CrmLead {
  id: string;
  leadCode: string;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  territory?: string;
  industry?: string;
  source: 'inbound_web' | 'vcard_qr' | 'partner_referral' | 'event' | 'support_inquiry';
  score: number;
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
  nextBestActions?: CrmNextBestAction[];
  updatedAt: string;
}

export interface CrmEntityMatchSignal {
  signal: string;
  label: string;
  weight: number;
}

export interface CrmDuplicatePair {
  primaryLeadId: string;
  duplicateLeadId: string;
  matchReason: string;
  confidencePercent: number;
  signals?: CrmEntityMatchSignal[];
  existingAccountMatch?: {
    accountId: string;
    accountCode: string;
    companyName: string;
    matchReason: string;
  };
}

export interface CrmMergePreview {
  primaryLeadId: string;
  primaryLeadCode: string;
  duplicateLeadId: string;
  duplicateLeadCode: string;
  confidencePercent: number;
  matchReason: string;
  signals: CrmEntityMatchSignal[];
  fieldDiffs: Array<{
    field: string;
    label: string;
    primaryValue: string;
    duplicateValue: string;
    resolvedValue: string;
    resolutionSource: 'primary' | 'duplicate' | 'combined' | 'unchanged';
  }>;
  predictedScore: number;
  warnings: string[];
}

export interface CrmMergeAuditEntry {
  id: string;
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

export interface CrmScoringConfig {
  weights: {
    profileCompleteness: number;
    businessDomain: number;
    consentVerified: number;
    engagementSignal: number;
  };
  decay: {
    enabled: boolean;
    graceDays: number;
    pointsPerWeek: number;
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
  priority: number;
  active: boolean;
  targetEntity: 'lead' | 'account' | 'both';
  territoryContains?: string;
  industryContains?: string;
  lifecycleTier?: 'prospect' | 'active' | 'strategic' | 'at_risk';
  minLeadScore?: number;
  source?: CrmLead['source'];
  assignToOwner: string;
  assignToTeam: string;
  createdAt: string;
}

export interface CrmSegment {
  id: string;
  name: string;
  criteriaSummary: string;
  lifecycleFilter: 'all' | 'prospect' | 'active' | 'strategic' | 'at_risk';
  requireConsentChannel: 'email' | 'whatsapp' | 'sms' | 'any';
  territoryFilter?: string;
  industryFilter?: string;
  churnRiskFilter?: 'all' | 'low' | 'medium' | 'high';
  memberCount: number;
  memberAccountIds?: string[];
  lastExportCorrelationId?: string;
  lastExportedAt?: string;
}

export interface CrmServiceCase {
  id: string;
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
  updatedAt: string;
}

export interface CrmRelationshipGraph {
  nodes: Array<{
    id: string;
    kind: 'account' | 'contact' | 'owner';
    label: string;
    sublabel: string;
    territory?: string;
    tier?: string;
    healthScore?: number;
    role?: string;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    relationType: string;
    label: string;
    strength: 'strong' | 'moderate' | 'emerging';
  }>;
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
  items: Array<{
    id: string;
    timestamp: string;
    domain: string;
    kind: string;
    title: string;
    detail: string;
    redacted: boolean;
  }>;
}

export interface CrmAccount360Dossier {
  account: CrmAccount;
  cases: CrmServiceCase[];
  canViewRestricted: boolean;
  permittedVisibility: {
    salesHandoffs: Array<{
      leadId: string;
      leadCode: string;
      fullName: string;
      score: number;
      correlationId?: string;
      updatedAt: string;
    }>;
    orders: Array<{ id: string; orderNumber: string; totalINR: number; status: string; createdAt: string }>;
    bookings: Array<{ id: string; title: string; serviceName: string; status: string; date: string; createdAt: string }>;
    invoices: Array<{ id: string; invoiceNumber: string; totalINR: number; status: string; createdAt: string }>;
    reviews: Array<{ id: string; rating: number; comment: string; authorName: string; createdAt: string }>;
    consent: CrmConsent;
    isolationNote: string;
  };
  timelineSummary: CrmControlledTimelineSummary;
  relationshipGraph: CrmRelationshipGraph;
}

export interface CrmOverviewPayload {
  isolationContract: {
    serviceId: 'crm';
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
    totalAccounts: number;
    totalContacts?: number;
    activeLeads: number;
    qualifiedHandedOffToSales: number;
    duplicateCandidates: number;
    avgHealthScore: number;
    consentRatePercent: number;
    openCases: number;
    breachedSlaCases?: number;
    openTasks?: number;
    highChurnAccounts?: number;
    activeCampaignMemberships?: number;
    totalSegments: number;
  };
  accounts: CrmAccount[];
  leads: CrmLead[];
  duplicates: CrmDuplicatePair[];
  segments: CrmSegment[];
  cases: CrmServiceCase[];
  scoringConfig?: CrmScoringConfig;
  assignmentRules?: CrmAssignmentRule[];
  mergeHistory?: CrmMergeAuditEntry[];
  relationshipGraph?: CrmRelationshipGraph;
}
