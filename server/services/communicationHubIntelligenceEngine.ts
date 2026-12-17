import crypto from 'crypto';

// ============================================================================
// Communication-Hub (#18) — Pure Deterministic Two-Way Omnichannel Engine
// ZERO LLM CALLS: 100% deterministic rule-based replies, cited summaries,
// intent/routing suggestions, escalation detection, and identity resolution.
// Covers all 19 Core + 13 Advanced Communication-Hub Capabilities.
// ============================================================================

export type CommChannel = 'email' | 'web_chat' | 'messaging' | 'social' | 'voice';
export type AgentPresenceStatus = 'online' | 'busy' | 'away' | 'offline';
export type ConversationStatus = 'open' | 'pending_customer' | 'escalated' | 'resolved' | 'closed';

export interface CommAttachmentRef {
  id: string;
  fileName: string;
  mimeType: string;
  sizeKb: number;
  storageRef: string;
  uploadedAt: string;
}

export interface CommMessage {
  id: string;
  senderType: 'customer' | 'agent' | 'system';
  senderName: string;
  body: string;
  isInternalNote: boolean;
  channel: CommChannel;
  createdAt: string;
  attachments: CommAttachmentRef[];
  redacted?: {
    redactedAt: string;
    redactedBy: string;
    reason: string;
    originalHash: string;
  };
}

export interface CommConversation {
  id: string;
  threadNumber: string;
  subject: string;
  channel: CommChannel;
  queueId: string;
  assignedAgentId?: string;
  status: ConversationStatus;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  customerIdentityId: string;
  customerDisplayName: string;
  customerHandle: string; // email / phone / @handle
  tags: string[];
  linkedContext: {
    crmCustomerId?: string;
    crmAccountName?: string;
    caseId?: string;
    orderId?: string;
    bookingCode?: string;
  };
  sla: {
    firstResponseDueAt: string;
    resolutionDueAt: string;
    firstRespondedAt?: string;
    firstResponseBreached: boolean;
    resolutionBreached: boolean;
  };
  escalated: boolean;
  escalationReason?: string;
  supervisorWatching: boolean;
  csat?: {
    score: 1 | 2 | 3 | 4 | 5;
    comment?: string;
    submittedAt: string;
  };
  messages: CommMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface CommQueue {
  id: string;
  name: string;
  channels: CommChannel[];
  slaFirstResponseMinutes: number;
  slaResolutionMinutes: number;
  supervisorName: string;
}

export interface CommAgent {
  id: string;
  name: string;
  email: string;
  role: 'agent' | 'senior_agent' | 'supervisor';
  presence: AgentPresenceStatus;
  skills: string[];
  queueIds: string[];
  maxConcurrentThreads: number;
}

export interface CommCannedResponse {
  id: string;
  shortcut: string;
  title: string;
  category: 'billing' | 'booking' | 'technical' | 'general' | 'escalation';
  body: string;
}

export interface CommIdentityProfile {
  id: string;
  canonicalName: string;
  primaryEmail?: string;
  primaryPhone?: string;
  socialHandles: string[];
  crmCustomerId?: string;
  mergedFromIds: string[];
  mergeHistory: Array<{
    action: 'merge' | 'unmerge';
    sourceProfileId: string;
    confidenceScore: number;
    actor: string;
    at: string;
    snapshot?: {
      canonicalName: string;
      primaryEmail?: string;
      primaryPhone?: string;
      socialHandles: string[];
    };
  }>;
}

export interface CommQualityReviewSample {
  id: string;
  conversationId: string;
  threadNumber: string;
  agentId?: string;
  sampledAt: string;
  reviewer?: string;
  rubricScore?: number; // 0..100
  status: 'queued' | 'reviewed';
  notes?: string;
}

export interface CommBusinessHoursConfig {
  timezone: string;
  openDays: number[]; // 0=Sun..6=Sat
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  awayMessage: string;
  retentionDays: number;
  autoRedactPatterns: boolean;
}

export interface CommProviderCallbackEvent {
  id: string;
  provider: 'smtp_imap' | 'whatsapp_cloud' | 'meta_social' | 'twilio_voice' | 'web_widget';
  eventType: string;
  status: 'processed' | 'partial_sync' | 'failed';
  receivedAt: string;
  cursorCheckpoint: string;
  recoveredAt?: string;
  detail: string;
}

// ============================================================================
// Deterministic Rule-Based Assist Engine (ZERO LLM Calls)
// ============================================================================

export interface DeterministicAssistAnalysis {
  engineMode: 'deterministic_rule_engine';
  detectedIntent: 'billing_refund' | 'booking_reschedule' | 'technical_issue' | 'order_status' | 'vip_escalation' | 'general_inquiry';
  intentConfidence: number; // 0..100
  recommendedQueueId: string;
  recommendedQueueLabel: string;
  escalationDetected: boolean;
  escalationSignals: string[];
  replySuggestions: Array<{
    id: string;
    label: string;
    draft: string;
    matchedRule: string;
  }>;
  citedSummary: {
    overview: string;
    keyPoints: Array<{
      point: string;
      sourceMessageId: string;
      senderName: string;
      timestamp: string;
    }>;
  };
}

const INTENT_RULES: Array<{
  intent: DeterministicAssistAnalysis['detectedIntent'];
  keywords: string[];
  queueId: string;
  queueLabel: string;
}> = [
  {
    intent: 'vip_escalation',
    keywords: ['legal', 'lawyer', 'chargeback', 'regulator', 'outage', 'unacceptable', 'escalate', 'executive', 'urgent'],
    queueId: 'q-escalations',
    queueLabel: 'Tier-2 Escalations',
  },
  {
    intent: 'billing_refund',
    keywords: ['refund', 'invoice', 'charged', 'billing', 'payment', 'overcharged', 'receipt', 'gst'],
    queueId: 'q-billing',
    queueLabel: 'Billing & Refunds',
  },
  {
    intent: 'booking_reschedule',
    keywords: ['booking', 'reservation', 'reschedule', 'slot', 'appointment', 'cancel booking', 'check-in'],
    queueId: 'q-bookings',
    queueLabel: 'Bookings & Concierge',
  },
  {
    intent: 'order_status',
    keywords: ['order', 'shipment', 'delivery', 'tracking', 'damaged', 'dispatch'],
    queueId: 'q-orders',
    queueLabel: 'Orders & Fulfillment',
  },
  {
    intent: 'technical_issue',
    keywords: ['error', 'bug', 'login', 'sync', 'webhook', 'api', 'crash', '403', '500', 'timeout'],
    queueId: 'q-technical',
    queueLabel: 'Technical Support',
  },
];

const ESCALATION_KEYWORDS = [
  'escalate',
  'manager',
  'supervisor',
  'legal',
  'chargeback',
  'cancel account',
  'unacceptable',
  'breach',
  'still waiting',
  'third time',
];

export function analyzeConversationDeterministically(
  conversation: CommConversation,
  cannedResponses: CommCannedResponse[]
): DeterministicAssistAnalysis {
  const publicMessages = conversation.messages.filter((m) => !m.isInternalNote);
  const customerMessages = publicMessages.filter((m) => m.senderType === 'customer');
  const combinedText = `${conversation.subject} ${customerMessages.map((m) => m.body).join(' ')}`.toLowerCase();

  let bestIntent: DeterministicAssistAnalysis['detectedIntent'] = 'general_inquiry';
  let bestScore = 0;
  let recommendedQueueId = conversation.queueId || 'q-general';
  let recommendedQueueLabel = 'General Frontline';

  for (const rule of INTENT_RULES) {
    const hits = rule.keywords.filter((kw) => combinedText.includes(kw));
    if (hits.length > bestScore) {
      bestScore = hits.length;
      bestIntent = rule.intent;
      recommendedQueueId = rule.queueId;
      recommendedQueueLabel = rule.queueLabel;
    }
  }

  const intentConfidence = bestScore === 0 ? 64 : Math.min(98, 72 + bestScore * 9);

  // Escalation detection
  const escalationSignals: string[] = [];
  for (const kw of ESCALATION_KEYWORDS) {
    if (combinedText.includes(kw)) {
      escalationSignals.push(`Matched escalation phrase: "${kw}"`);
    }
  }
  if (conversation.sla.firstResponseBreached || conversation.sla.resolutionBreached) {
    escalationSignals.push('Active SLA target breach detected');
  }
  if (conversation.priority === 'urgent' || conversation.priority === 'high') {
    escalationSignals.push(`Conversation priority marked ${conversation.priority}`);
  }
  const escalationDetected = escalationSignals.length > 0;

  // Deterministic grounded reply suggestions using context links + canned templates
  const customerFirst = conversation.customerDisplayName.split(' ')[0] || 'there';
  const contextParts: string[] = [];
  if (conversation.linkedContext.bookingCode) {
    contextParts.push(`booking ${conversation.linkedContext.bookingCode}`);
  }
  if (conversation.linkedContext.orderId) {
    contextParts.push(`order ${conversation.linkedContext.orderId}`);
  }
  if (conversation.linkedContext.caseId) {
    contextParts.push(`case ${conversation.linkedContext.caseId}`);
  }
  const contextRef = contextParts.length > 0 ? contextParts.join(' / ') : `thread ${conversation.threadNumber}`;

  const replySuggestions: DeterministicAssistAnalysis['replySuggestions'] = [];

  if (bestIntent === 'booking_reschedule') {
    replySuggestions.push({
      id: 'rule-booking-reschedule',
      label: 'Confirm reschedule options',
      matchedRule: 'intent:booking_reschedule',
      draft: `Hi ${customerFirst}, I have pulled up ${contextRef}. We can move your slot with zero penalty—please share your preferred date and time window and I will lock the hold immediately.`,
    });
  } else if (bestIntent === 'billing_refund') {
    replySuggestions.push({
      id: 'rule-billing-verify',
      label: 'Acknowledge billing & refund check',
      matchedRule: 'intent:billing_refund',
      draft: `Hi ${customerFirst}, thank you for flagging this regarding ${contextRef}. I am auditing the invoice line items and payment settlement reference now and will confirm the adjustment timeline within 15 minutes.`,
    });
  } else if (bestIntent === 'vip_escalation') {
    replySuggestions.push({
      id: 'rule-vip-deescalate',
      label: 'Priority supervisor de-escalation',
      matchedRule: 'intent:vip_escalation',
      draft: `Hi ${customerFirst}, I have escalated ${contextRef} to our duty supervisor with priority SLA tracking. You have a single dedicated owner on this thread and we will provide a concrete resolution update shortly.`,
    });
  } else if (bestIntent === 'technical_issue') {
    replySuggestions.push({
      id: 'rule-tech-triage',
      label: 'Request diagnostic confirmation',
      matchedRule: 'intent:technical_issue',
      draft: `Hi ${customerFirst}, I am reviewing ${contextRef} with our engineering triage desk. We have verified your workspace status—could you confirm whether the issue persists after refreshing your session?`,
    });
  } else {
    replySuggestions.push({
      id: 'rule-general-ack',
      label: 'Structured status update',
      matchedRule: 'intent:general_inquiry',
      draft: `Hi ${customerFirst}, thanks for reaching out regarding ${contextRef}. I am reviewing your account details now and will follow up with the exact next steps shortly.`,
    });
  }

  // Append top matching canned response as second deterministic suggestion
  const matchingCanned = cannedResponses.find(
    (c) =>
      (bestIntent === 'billing_refund' && c.category === 'billing') ||
      (bestIntent === 'booking_reschedule' && c.category === 'booking') ||
      (bestIntent === 'technical_issue' && c.category === 'technical') ||
      (bestIntent === 'vip_escalation' && c.category === 'escalation')
  ) || cannedResponses[0];

  if (matchingCanned) {
    replySuggestions.push({
      id: `canned-${matchingCanned.id}`,
      label: `Template: ${matchingCanned.title}`,
      matchedRule: `canned:${matchingCanned.shortcut}`,
      draft: matchingCanned.body
        .replace(/\{\{customer_name\}\}/g, customerFirst)
        .replace(/\{\{reference\}\}/g, contextRef),
    });
  }

  // Extractive conversation summary with exact source-message ID citations
  const sourcePool = publicMessages.slice(-4);
  const keyPoints = sourcePool.map((m) => {
    const cleanText = m.redacted ? '[Redacted sensitive content]' : m.body.trim();
    const snippet = cleanText.length > 130 ? `${cleanText.slice(0, 127)}...` : cleanText;
    return {
      point: `${m.senderType === 'customer' ? 'Customer' : 'Agent'}: ${snippet}`,
      sourceMessageId: m.id,
      senderName: m.senderName,
      timestamp: m.createdAt,
    };
  });

  const overview = `Thread ${conversation.threadNumber} (${conversation.channel}) classified as ${bestIntent.replace(/_/g, ' ')} (${intentConfidence}% rule confidence) with ${publicMessages.length} public message(s)${
    escalationDetected ? ' and active escalation flags.' : '.'
  }`;

  return {
    engineMode: 'deterministic_rule_engine',
    detectedIntent: bestIntent,
    intentConfidence,
    recommendedQueueId,
    recommendedQueueLabel,
    escalationDetected,
    escalationSignals,
    replySuggestions,
    citedSummary: {
      overview,
      keyPoints,
    },
  };
}

export function findIdentityMatchCandidates(
  identities: CommIdentityProfile[]
): Array<{
  primaryId: string;
  primaryName: string;
  duplicateId: string;
  duplicateName: string;
  confidenceScore: number;
  matchReasons: string[];
}> {
  const candidates: Array<{
    primaryId: string;
    primaryName: string;
    duplicateId: string;
    duplicateName: string;
    confidenceScore: number;
    matchReasons: string[];
  }> = [];

  for (let i = 0; i < identities.length; i++) {
    for (let j = i + 1; j < identities.length; j++) {
      const a = identities[i];
      const b = identities[j];
      const reasons: string[] = [];
      let score = 0;

      if (a.primaryEmail && b.primaryEmail && a.primaryEmail.toLowerCase() === b.primaryEmail.toLowerCase()) {
        score += 55;
        reasons.push('Exact email match');
      } else if (
        a.primaryEmail &&
        b.primaryEmail &&
        a.primaryEmail.split('@')[1] === b.primaryEmail.split('@')[1]
      ) {
        score += 18;
        reasons.push('Same email domain');
      }

      const normPhoneA = (a.primaryPhone || '').replace(/\D/g, '').slice(-10);
      const normPhoneB = (b.primaryPhone || '').replace(/\D/g, '').slice(-10);
      if (normPhoneA && normPhoneB && normPhoneA === normPhoneB) {
        score += 50;
        reasons.push('Matching 10-digit phone');
      }

      const wordsA = new Set(a.canonicalName.toLowerCase().split(/\s+/).filter((w) => w.length > 2));
      const wordsB = b.canonicalName.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
      const overlap = wordsB.filter((w) => wordsA.has(w));
      if (overlap.length > 0) {
        score += Math.min(35, overlap.length * 20);
        reasons.push(`Name token overlap (${overlap.join(', ')})`);
      }

      if (score >= 35) {
        candidates.push({
          primaryId: a.id,
          primaryName: a.canonicalName,
          duplicateId: b.id,
          duplicateName: b.canonicalName,
          confidenceScore: Math.min(99, score),
          matchReasons: reasons,
        });
      }
    }
  }
  return candidates.sort((x, y) => y.confidenceScore - x.confidenceScore);
}

export function redactSensitiveMessageBody(body: string): { redactedBody: string; originalHash: string } {
  const originalHash = crypto.createHash('sha256').update(body).digest('hex').slice(0, 16);
  const redactedBody = body
    .replace(/\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g, '[REDACTED-CARD]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED-EMAIL]')
    .replace(/\b(?:\+?\d{1,3}[-\s]?)?\d{10}\b/g, '[REDACTED-PHONE]');

  return {
    redactedBody: redactedBody === body ? '[REDACTED BY OPERATOR POLICY]' : redactedBody,
    originalHash,
  };
}

export function evaluateBusinessHoursState(
  config: CommBusinessHoursConfig,
  now: Date = new Date()
): { isWithinBusinessHours: boolean; activeBanner: string } {
  const day = now.getDay();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const isOpen =
    config.openDays.includes(day) &&
    hhmm >= config.startTime &&
    hhmm <= config.endTime;
  return {
    isWithinBusinessHours: isOpen,
    activeBanner: isOpen
      ? `Live hours active (${config.startTime}–${config.endTime} ${config.timezone})`
      : config.awayMessage,
  };
}

export function computeCommHubAnalytics(
  conversations: CommConversation[],
  queues: CommQueue[],
  agents: CommAgent[]
) {
  const byQueue: Record<string, number> = {};
  const byChannel: Record<CommChannel, number> = {
    email: 0,
    web_chat: 0,
    messaging: 0,
    social: 0,
    voice: 0,
  };
  const byTagReason: Record<string, number> = {};
  let csatSum = 0;
  let csatCount = 0;
  let slaBreaches = 0;

  const queueMap = new Map(queues.map((q) => [q.id, q.name]));

  for (const c of conversations) {
    const qLabel = queueMap.get(c.queueId) || c.queueId;
    byQueue[qLabel] = (byQueue[qLabel] || 0) + 1;
    byChannel[c.channel] = (byChannel[c.channel] || 0) + 1;
    for (const t of c.tags) {
      byTagReason[t] = (byTagReason[t] || 0) + 1;
    }
    if (c.csat) {
      csatSum += c.csat.score;
      csatCount += 1;
    }
    if (c.sla.firstResponseBreached || c.sla.resolutionBreached) {
      slaBreaches += 1;
    }
  }

  const agentWorkloads = agents.map((a) => {
    const openAssigned = conversations.filter(
      (c) => c.assignedAgentId === a.id && c.status !== 'resolved' && c.status !== 'closed'
    ).length;
    const escalatedAssigned = conversations.filter(
      (c) => c.assignedAgentId === a.id && c.escalated
    ).length;
    return {
      agentId: a.id,
      name: a.name,
      role: a.role,
      presence: a.presence,
      activeThreads: openAssigned,
      maxConcurrentThreads: a.maxConcurrentThreads,
      utilizationPercent: Math.min(100, Math.round((openAssigned / Math.max(1, a.maxConcurrentThreads)) * 100)),
      escalatedThreads: escalatedAssigned,
    };
  });

  return {
    totalConversations: conversations.length,
    openConversations: conversations.filter((c) => c.status !== 'resolved' && c.status !== 'closed').length,
    escalatedCount: conversations.filter((c) => c.escalated).length,
    slaBreaches,
    averageCsat: csatCount > 0 ? Number((csatSum / csatCount).toFixed(2)) : 0,
    csatResponses: csatCount,
    byQueue,
    byChannel,
    byTagReason,
    agentWorkloads,
  };
}
