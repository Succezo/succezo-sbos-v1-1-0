import crypto from 'crypto';
import type { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  AgentPresenceStatus,
  analyzeConversationDeterministically,
  CommAgent,
  CommBusinessHoursConfig,
  CommCannedResponse,
  CommChannel,
  CommConversation,
  CommIdentityProfile,
  CommMessage,
  CommProviderCallbackEvent,
  CommQualityReviewSample,
  CommQueue,
  computeCommHubAnalytics,
  evaluateBusinessHoursState,
  findIdentityMatchCandidates,
  redactSensitiveMessageBody,
} from './communicationHubIntelligenceEngine';

interface CommunicationHubTenantState {
  id: string;
  tenantId: string;
  queues: CommQueue[];
  agents: CommAgent[];
  cannedResponses: CommCannedResponse[];
  identities: CommIdentityProfile[];
  conversations: CommConversation[];
  qualitySamples: CommQualityReviewSample[];
  businessHours: CommBusinessHoursConfig;
  providerCallbacks: CommProviderCallbackEvent[];
  updatedAt: string;
  [key: string]: unknown;
}

const STATE_RECORD_ID = 'communication-hub-state';

function minsFromNowIso(mins: number): string {
  return new Date(Date.now() + mins * 60000).toISOString();
}

function seedCommHubState(tenantId: string): CommunicationHubTenantState {
  const queues: CommQueue[] = [
    { id: 'q-general', name: 'General Frontline', channels: ['email', 'web_chat', 'messaging'], slaFirstResponseMinutes: 15, slaResolutionMinutes: 240, supervisorName: 'Rohan Deshmukh' },
    { id: 'q-bookings', name: 'Bookings & Concierge', channels: ['web_chat', 'messaging', 'voice'], slaFirstResponseMinutes: 10, slaResolutionMinutes: 120, supervisorName: 'Rohan Deshmukh' },
    { id: 'q-billing', name: 'Billing & Refunds', channels: ['email', 'web_chat'], slaFirstResponseMinutes: 20, slaResolutionMinutes: 360, supervisorName: 'Priya Subramanian' },
    { id: 'q-escalations', name: 'Tier-2 Escalations', channels: ['email', 'voice', 'social'], slaFirstResponseMinutes: 5, slaResolutionMinutes: 60, supervisorName: 'Rohan Deshmukh' },
    { id: 'q-technical', name: 'Technical Support', channels: ['email', 'web_chat'], slaFirstResponseMinutes: 15, slaResolutionMinutes: 180, supervisorName: 'Aarav Kulkarni' },
  ];

  const agents: CommAgent[] = [
    { id: 'agt-1', name: 'Ananya Verma', email: 'ananya.verma@succezo.io', role: 'senior_agent', presence: 'online', skills: ['booking', 'billing'], queueIds: ['q-bookings', 'q-general'], maxConcurrentThreads: 6 },
    { id: 'agt-2', name: 'Kabir Sharma', email: 'kabir.sharma@succezo.io', role: 'agent', presence: 'online', skills: ['technical', 'orders'], queueIds: ['q-technical', 'q-general'], maxConcurrentThreads: 5 },
    { id: 'agt-3', name: 'Rohan Deshmukh', email: 'rohan.deshmukh@succezo.io', role: 'supervisor', presence: 'busy', skills: ['escalation', 'vip'], queueIds: ['q-escalations', 'q-bookings'], maxConcurrentThreads: 4 },
  ];

  const cannedResponses: CommCannedResponse[] = [
    {
      id: 'can-1',
      shortcut: '/reschedule',
      title: 'Zero-Penalty Slot Reschedule',
      category: 'booking',
      body: 'Hi {{customer_name}}, we have opened priority slots for {{reference}}. Reply with your preferred window and we will confirm the updated reservation immediately.',
    },
    {
      id: 'can-2',
      shortcut: '/refund-audit',
      title: 'Billing & Refund Reconciliation',
      category: 'billing',
      body: 'Hi {{customer_name}}, we have logged a billing verification against {{reference}}. Any duplicate charge will be reversed to your original payment method within 3–5 business days.',
    },
    {
      id: 'can-3',
      shortcut: '/vip-esc',
      title: 'Supervisor Priority Escalation',
      category: 'escalation',
      body: 'Hi {{customer_name}}, a duty supervisor has taken ownership of {{reference}} with accelerated SLA tracking.',
    },
  ];

  const identities: CommIdentityProfile[] = [
    {
      id: 'id-cust-1',
      canonicalName: 'Vikramaditya Rao',
      primaryEmail: 'vikram.rao@horizonventures.in',
      primaryPhone: '+91-9820112233',
      socialHandles: ['@vikramrao_hv'],
      crmCustomerId: 'CRM-ACC-401',
      mergedFromIds: [],
      mergeHistory: [],
    },
    {
      id: 'id-cust-1-dup',
      canonicalName: 'Vikram Rao (WhatsApp)',
      primaryEmail: 'vikram.rao@horizonventures.in',
      primaryPhone: '9820112233',
      socialHandles: ['wa:+919820112233'],
      mergedFromIds: [],
      mergeHistory: [],
    },
    {
      id: 'id-cust-2',
      canonicalName: 'Neha Kapoor',
      primaryEmail: 'neha.kapoor@studioatelier.co',
      primaryPhone: '+91-9811445566',
      socialHandles: ['@nehakapoor'],
      crmCustomerId: 'CRM-ACC-409',
      mergedFromIds: [],
      mergeHistory: [],
    },
  ];

  const conversations: CommConversation[] = [
    {
      id: 'conv-101',
      threadNumber: 'THR-9001',
      subject: 'Need to reschedule tomorrow booking slot & verify deposit',
      channel: 'web_chat',
      queueId: 'q-bookings',
      assignedAgentId: 'agt-1',
      status: 'open',
      priority: 'high',
      customerIdentityId: 'id-cust-1',
      customerDisplayName: 'Vikramaditya Rao',
      customerHandle: 'vikram.rao@horizonventures.in',
      tags: ['booking_reschedule', 'vip'],
      linkedContext: {
        crmCustomerId: 'CRM-ACC-401',
        crmAccountName: 'Horizon Ventures',
        caseId: 'CASE-312',
        bookingCode: 'BK-2026-4410',
      },
      sla: {
        firstResponseDueAt: minsFromNowIso(12),
        resolutionDueAt: minsFromNowIso(110),
        firstRespondedAt: minsFromNowIso(-4),
        firstResponseBreached: false,
        resolutionBreached: false,
      },
      escalated: false,
      supervisorWatching: true,
      messages: [
        {
          id: 'msg-101-1',
          senderType: 'customer',
          senderName: 'Vikramaditya Rao',
          body: 'Hi team, I need to reschedule my booking reservation BK-2026-4410 to 15:00 tomorrow. My phone is +91-9820112233.',
          isInternalNote: false,
          channel: 'web_chat',
          createdAt: minsFromNowIso(-18),
          attachments: [
            {
              id: 'att-f1',
              fileName: 'booking-receipt-4410.pdf',
              mimeType: 'application/pdf',
              sizeKb: 145,
              storageRef: 'storage://comm-hub/booking-receipt-4410.pdf',
              uploadedAt: minsFromNowIso(-18),
            },
          ],
        },
        {
          id: 'msg-101-2',
          senderType: 'agent',
          senderName: 'Ananya Verma',
          body: 'Checked slot inventory in Booking engine—15:00 slot is open with zero penalty.',
          isInternalNote: true,
          channel: 'web_chat',
          createdAt: minsFromNowIso(-10),
          attachments: [],
        },
        {
          id: 'msg-101-3',
          senderType: 'agent',
          senderName: 'Ananya Verma',
          body: 'Hi Vikramaditya, I see your reservation BK-2026-4410. Would you like me to lock the 15:00 hold right now?',
          isInternalNote: false,
          channel: 'web_chat',
          createdAt: minsFromNowIso(-6),
          attachments: [],
        },
      ],
      createdAt: minsFromNowIso(-18),
      updatedAt: minsFromNowIso(-6),
    },
    {
      id: 'conv-102',
      threadNumber: 'THR-9002',
      subject: 'Duplicate invoice payment charged — requesting urgent escalation',
      channel: 'email',
      queueId: 'q-billing',
      assignedAgentId: 'agt-3',
      status: 'escalated',
      priority: 'urgent',
      customerIdentityId: 'id-cust-2',
      customerDisplayName: 'Neha Kapoor',
      customerHandle: 'neha.kapoor@studioatelier.co',
      tags: ['billing_refund', 'sla_risk'],
      linkedContext: {
        crmCustomerId: 'CRM-ACC-409',
        crmAccountName: 'Studio Atelier',
        caseId: 'CASE-319',
        orderId: 'ORD-8821',
      },
      sla: {
        firstResponseDueAt: minsFromNowIso(-8),
        resolutionDueAt: minsFromNowIso(40),
        firstResponseBreached: true,
        resolutionBreached: false,
      },
      escalated: true,
      escalationReason: 'SLA first response breached + customer flagged duplicate charge',
      supervisorWatching: true,
      messages: [
        {
          id: 'msg-102-1',
          senderType: 'customer',
          senderName: 'Neha Kapoor',
          body: 'We were charged twice on invoice for order ORD-8821. This is unacceptable and we are still waiting—please escalate to a supervisor for an immediate refund.',
          isInternalNote: false,
          channel: 'email',
          createdAt: minsFromNowIso(-32),
          attachments: [],
        },
      ],
      createdAt: minsFromNowIso(-32),
      updatedAt: minsFromNowIso(-32),
    },
    {
      id: 'conv-103',
      threadNumber: 'THR-9003',
      subject: 'Webhook sync timeout question on social DM',
      channel: 'social',
      queueId: 'q-technical',
      assignedAgentId: 'agt-2',
      status: 'resolved',
      priority: 'normal',
      customerIdentityId: 'id-cust-1-dup',
      customerDisplayName: 'Vikram Rao (WhatsApp)',
      customerHandle: 'wa:+919820112233',
      tags: ['technical_issue'],
      linkedContext: {
        caseId: 'CASE-298',
      },
      sla: {
        firstResponseDueAt: minsFromNowIso(-90),
        resolutionDueAt: minsFromNowIso(-10),
        firstRespondedAt: minsFromNowIso(-100),
        firstResponseBreached: false,
        resolutionBreached: false,
      },
      escalated: false,
      supervisorWatching: false,
      csat: {
        score: 5,
        comment: 'Fast diagnosis and clear steps.',
        submittedAt: minsFromNowIso(-15),
      },
      messages: [
        {
          id: 'msg-103-1',
          senderType: 'customer',
          senderName: 'Vikram Rao',
          body: 'Getting a 500 timeout when testing our webhook sync callback.',
          isInternalNote: false,
          channel: 'social',
          createdAt: minsFromNowIso(-115),
          attachments: [],
        },
        {
          id: 'msg-103-2',
          senderType: 'agent',
          senderName: 'Kabir Sharma',
          body: 'We refreshed the endpoint certificate and verified 200 OK delivery.',
          isInternalNote: false,
          channel: 'social',
          createdAt: minsFromNowIso(-95),
          attachments: [],
        },
      ],
      createdAt: minsFromNowIso(-115),
      updatedAt: minsFromNowIso(-15),
    },
  ];

  const qualitySamples: CommQualityReviewSample[] = [
    {
      id: 'qa-1',
      conversationId: 'conv-103',
      threadNumber: 'THR-9003',
      agentId: 'agt-2',
      sampledAt: minsFromNowIso(-10),
      reviewer: 'Rohan Deshmukh',
      rubricScore: 94,
      status: 'reviewed',
      notes: 'Concise resolution within SLA and accurate root-cause confirmation.',
    },
  ];

  const businessHours: CommBusinessHoursConfig = {
    timezone: 'Asia/Kolkata',
    openDays: [1, 2, 3, 4, 5, 6],
    startTime: '09:00',
    endTime: '20:00',
    awayMessage: 'Our live desk is currently outside business hours (09:00–20:00 IST). Your thread is queued with SLA tracking for next opening.',
    retentionDays: 365,
    autoRedactPatterns: true,
  };

  const providerCallbacks: CommProviderCallbackEvent[] = [
    {
      id: 'cb-1',
      provider: 'whatsapp_cloud',
      eventType: 'message.delivery_receipt',
      status: 'processed',
      receivedAt: minsFromNowIso(-22),
      cursorCheckpoint: 'wa-cur-88421',
      detail: 'Inbound message synced cleanly to THR-9003.',
    },
    {
      id: 'cb-2',
      provider: 'smtp_imap',
      eventType: 'thread.delta_sync',
      status: 'partial_sync',
      receivedAt: minsFromNowIso(-7),
      cursorCheckpoint: 'imap-uid-44109',
      detail: '2 inline attachments paused during upstream IMAP rate throttle; eligible for partial sync recovery.',
    },
  ];

  return {
    id: STATE_RECORD_ID,
    tenantId,
    queues,
    agents,
    cannedResponses,
    identities,
    conversations,
    qualitySamples,
    businessHours,
    providerCallbacks,
    updatedAt: new Date().toISOString(),
  };
}

function getOrCreateState(tenantId: string): CommunicationHubTenantState {
  const existing = persistence.getInTenant<CommunicationHubTenantState>('communicationHubData', tenantId, STATE_RECORD_ID);
  if (existing) return existing;
  const seeded = seedCommHubState(tenantId);
  persistence.upsertInTenant('communicationHubData', seeded);
  return seeded;
}

function saveState(state: CommunicationHubTenantState): CommunicationHubTenantState {
  state.updatedAt = new Date().toISOString();
  persistence.upsertInTenant('communicationHubData', state);
  return state;
}

export function attachCommunicationHubMicroserviceRoutes(router: Router): void {
  // Overview with deterministic rule-assist precomputed per conversation + analytics + identity candidates
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const channelFilter = typeof req.query.channel === 'string' ? req.query.channel : 'all';
    const queueFilter = typeof req.query.queueId === 'string' ? req.query.queueId : 'all';

    const filteredConversations = state.conversations.filter((c) => {
      if (channelFilter !== 'all' && c.channel !== channelFilter) return false;
      if (queueFilter !== 'all' && c.queueId !== queueFilter) return false;
      if (search) {
        const hay = `${c.threadNumber} ${c.subject} ${c.customerDisplayName} ${c.customerHandle} ${c.tags.join(' ')} ${c.messages.map((m) => m.body).join(' ')}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const deterministicAssistByThread: Record<string, ReturnType<typeof analyzeConversationDeterministically>> = {};
    for (const c of state.conversations) {
      deterministicAssistByThread[c.id] = analyzeConversationDeterministically(c, state.cannedResponses);
    }

    const analytics = computeCommHubAnalytics(state.conversations, state.queues, state.agents);
    const identityMatchCandidates = findIdentityMatchCandidates(state.identities);
    const businessHoursStatus = evaluateBusinessHoursState(state.businessHours);

    return res.json({
      ok: true,
      tenantId,
      assistEngineMode: 'deterministic_rule_engine',
      analytics,
      businessHours: state.businessHours,
      businessHoursStatus,
      queues: state.queues,
      agents: state.agents,
      cannedResponses: state.cannedResponses,
      identities: state.identities,
      identityMatchCandidates,
      conversations: filteredConversations,
      deterministicAssistByThread,
      qualitySamples: state.qualitySamples,
      providerCallbacks: state.providerCallbacks,
    });
  });

  // --------------------------------------------------------------------------
  // Submodule 1: commhub.inbox (Unified 2-Way Inbox, Create Thread, Reply, Attachments, Identity Merge/Unmerge)
  // --------------------------------------------------------------------------
  router.post('/conversations', requireModuleEntitlement('communication-hub', 'commhub.inbox'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const body = req.body || {};
    const subject = String(body.subject || '').trim();
    const initialBody = String(body.body || '').trim();
    if (!subject || !initialBody) {
      return res.status(400).json({ error: 'subject and body are required.' });
    }
    const channel: CommChannel = body.channel || 'web_chat';
    const queue = state.queues.find((q) => q.id === body.queueId) || state.queues[0];
    const convId = `conv-${crypto.randomBytes(4).toString('hex')}`;
    const threadNumber = `THR-${9001 + state.conversations.length}`;

    const conv: CommConversation = {
      id: convId,
      threadNumber,
      subject,
      channel,
      queueId: queue.id,
      assignedAgentId: body.assignedAgentId || state.agents[0]?.id,
      status: 'open',
      priority: body.priority || 'normal',
      customerIdentityId: String(body.customerIdentityId || state.identities[0]?.id || 'id-cust-1'),
      customerDisplayName: String(body.customerDisplayName || 'Customer Contact').trim(),
      customerHandle: String(body.customerHandle || 'customer@example.com').trim(),
      tags: Array.isArray(body.tags) ? body.tags : [],
      linkedContext: {
        crmCustomerId: body.crmCustomerId || undefined,
        caseId: body.caseId || undefined,
        orderId: body.orderId || undefined,
        bookingCode: body.bookingCode || undefined,
      },
      sla: {
        firstResponseDueAt: minsFromNowIso(queue.slaFirstResponseMinutes),
        resolutionDueAt: minsFromNowIso(queue.slaResolutionMinutes),
        firstResponseBreached: false,
        resolutionBreached: false,
      },
      escalated: false,
      supervisorWatching: false,
      messages: [
        {
          id: `msg-${crypto.randomBytes(4).toString('hex')}`,
          senderType: 'customer',
          senderName: String(body.customerDisplayName || 'Customer Contact').trim(),
          body: initialBody,
          isInternalNote: false,
          channel,
          createdAt: new Date().toISOString(),
          attachments: [],
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    state.conversations.unshift(conv);
    saveState(state);
    return res.status(201).json({
      ok: true,
      conversation: conv,
      assist: analyzeConversationDeterministically(conv, state.cannedResponses),
    });
  });

  router.post('/conversations/:convId/messages', requireModuleEntitlement('communication-hub', 'commhub.inbox'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const conv = state.conversations.find((c) => c.id === req.params.convId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

    const bodyText = String(req.body?.body || '').trim();
    if (!bodyText) return res.status(400).json({ error: 'Message body is required.' });

    const isInternalNote = Boolean(req.body?.isInternalNote);
    const senderType = req.body?.senderType === 'customer' ? 'customer' : 'agent';
    const attachmentName = typeof req.body?.attachmentFileName === 'string' ? req.body.attachmentFileName.trim() : '';

    const message: CommMessage = {
      id: `msg-${crypto.randomBytes(4).toString('hex')}`,
      senderType,
      senderName:
        senderType === 'customer'
          ? conv.customerDisplayName
          : String(req.body?.senderName || req.auth?.email || 'Support Agent'),
      body: bodyText,
      isInternalNote,
      channel: conv.channel,
      createdAt: new Date().toISOString(),
      attachments: attachmentName
        ? [
            {
              id: `att-${crypto.randomBytes(3).toString('hex')}`,
              fileName: attachmentName,
              mimeType: 'application/octet-stream',
              sizeKb: Math.max(12, Number(req.body?.attachmentSizeKb) || 128),
              storageRef: `storage://comm-hub/${attachmentName}`,
              uploadedAt: new Date().toISOString(),
            },
          ]
        : [],
    };

    conv.messages.push(message);
    if (!isInternalNote && senderType === 'agent' && !conv.sla.firstRespondedAt) {
      conv.sla.firstRespondedAt = message.createdAt;
    }
    conv.updatedAt = message.createdAt;
    saveState(state);

    return res.status(201).json({
      ok: true,
      message,
      assist: analyzeConversationDeterministically(conv, state.cannedResponses),
    });
  });

  router.post('/identities/merge', requireModuleEntitlement('communication-hub', 'commhub.inbox'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const primary = state.identities.find((i) => i.id === req.body?.primaryId);
    const duplicate = state.identities.find((i) => i.id === req.body?.duplicateId);
    if (!primary || !duplicate || primary.id === duplicate.id) {
      return res.status(400).json({ error: 'Two distinct identity profiles (primaryId, duplicateId) are required.' });
    }

    primary.mergeHistory.push({
      action: 'merge',
      sourceProfileId: duplicate.id,
      confidenceScore: Number(req.body?.confidenceScore) || 88,
      actor: req.auth?.email || 'supervisor',
      at: new Date().toISOString(),
      snapshot: {
        canonicalName: duplicate.canonicalName,
        primaryEmail: duplicate.primaryEmail,
        primaryPhone: duplicate.primaryPhone,
        socialHandles: [...duplicate.socialHandles],
      },
    });
    primary.mergedFromIds = Array.from(new Set([...primary.mergedFromIds, duplicate.id]));
    primary.socialHandles = Array.from(new Set([...primary.socialHandles, ...duplicate.socialHandles]));
    if (!primary.primaryEmail && duplicate.primaryEmail) primary.primaryEmail = duplicate.primaryEmail;
    if (!primary.primaryPhone && duplicate.primaryPhone) primary.primaryPhone = duplicate.primaryPhone;

    for (const c of state.conversations) {
      if (c.customerIdentityId === duplicate.id) {
        c.customerIdentityId = primary.id;
      }
    }
    state.identities = state.identities.filter((i) => i.id !== duplicate.id);
    saveState(state);
    return res.json({ ok: true, mergedIdentity: primary });
  });

  router.post('/identities/:primaryId/unmerge', requireModuleEntitlement('communication-hub', 'commhub.inbox'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const primary = state.identities.find((i) => i.id === req.params.primaryId);
    if (!primary) return res.status(404).json({ error: 'Primary identity not found.' });

    const sourceId = String(req.body?.sourceProfileId || primary.mergedFromIds[primary.mergedFromIds.length - 1] || '');
    const mergeRecord = [...primary.mergeHistory]
      .reverse()
      .find((h) => h.action === 'merge' && h.sourceProfileId === sourceId && h.snapshot);
    if (!mergeRecord || !mergeRecord.snapshot) {
      return res.status(404).json({ error: 'No reversible merge record found for unmerge.' });
    }

    const restored: CommIdentityProfile = {
      id: sourceId,
      canonicalName: mergeRecord.snapshot.canonicalName,
      primaryEmail: mergeRecord.snapshot.primaryEmail,
      primaryPhone: mergeRecord.snapshot.primaryPhone,
      socialHandles: [...mergeRecord.snapshot.socialHandles],
      mergedFromIds: [],
      mergeHistory: [],
    };
    primary.mergedFromIds = primary.mergedFromIds.filter((id) => id !== sourceId);
    primary.mergeHistory.push({
      action: 'unmerge',
      sourceProfileId: sourceId,
      confidenceScore: mergeRecord.confidenceScore,
      actor: req.auth?.email || 'supervisor',
      at: new Date().toISOString(),
    });
    state.identities.push(restored);
    saveState(state);
    return res.json({ ok: true, primary, restored });
  });

  // --------------------------------------------------------------------------
  // Submodule 2: commhub.queues_presence (Queues, Assignment, Transfer, Agent Presence, Business Hours)
  // --------------------------------------------------------------------------
  router.patch('/agents/:agentId/presence', requireModuleEntitlement('communication-hub', 'commhub.queues_presence'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const agent = state.agents.find((a) => a.id === req.params.agentId);
    if (!agent) return res.status(404).json({ error: 'Agent not found.' });
    agent.presence = (req.body?.presence as AgentPresenceStatus) || 'online';
    saveState(state);
    return res.json({ ok: true, agent });
  });

  router.post('/conversations/:convId/transfer', requireModuleEntitlement('communication-hub', 'commhub.queues_presence'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const conv = state.conversations.find((c) => c.id === req.params.convId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

    if (typeof req.body?.queueId === 'string' && req.body.queueId) {
      conv.queueId = req.body.queueId;
    }
    if (typeof req.body?.assignedAgentId === 'string') {
      conv.assignedAgentId = req.body.assignedAgentId || undefined;
    }
    if (typeof req.body?.supervisorWatching === 'boolean') {
      conv.supervisorWatching = req.body.supervisorWatching;
    }
    if (typeof req.body?.status === 'string') {
      conv.status = req.body.status as any;
    }
    conv.messages.push({
      id: `msg-${crypto.randomBytes(4).toString('hex')}`,
      senderType: 'system',
      senderName: 'Routing Engine',
      body: `Conversation routed/transferred (queue: ${conv.queueId}, agent: ${conv.assignedAgentId || 'unassigned'}).`,
      isInternalNote: true,
      channel: conv.channel,
      createdAt: new Date().toISOString(),
      attachments: [],
    });
    conv.updatedAt = new Date().toISOString();
    saveState(state);
    return res.json({ ok: true, conversation: conv });
  });

  router.put('/business-hours', requireModuleEntitlement('communication-hub', 'commhub.queues_presence'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    state.businessHours = {
      ...state.businessHours,
      startTime: String(req.body?.startTime || state.businessHours.startTime),
      endTime: String(req.body?.endTime || state.businessHours.endTime),
      awayMessage: String(req.body?.awayMessage || state.businessHours.awayMessage),
      retentionDays: Math.max(30, Number(req.body?.retentionDays) || state.businessHours.retentionDays),
      autoRedactPatterns:
        typeof req.body?.autoRedactPatterns === 'boolean'
          ? req.body.autoRedactPatterns
          : state.businessHours.autoRedactPatterns,
    };
    saveState(state);
    return res.json({
      ok: true,
      businessHours: state.businessHours,
      status: evaluateBusinessHoursState(state.businessHours),
    });
  });

  // --------------------------------------------------------------------------
  // Submodule 3: commhub.collab_ai (Deterministic Rule Assist, Canned Responses, Tags)
  // --------------------------------------------------------------------------
  router.get('/conversations/:convId/assist', requireModuleEntitlement('communication-hub', 'commhub.collab_ai'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const conv = state.conversations.find((c) => c.id === req.params.convId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    return res.json({
      ok: true,
      assist: analyzeConversationDeterministically(conv, state.cannedResponses),
    });
  });

  router.post('/canned-responses', requireModuleEntitlement('communication-hub', 'commhub.collab_ai'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    if (!title || !body) return res.status(400).json({ error: 'title and body are required.' });
    const item: CommCannedResponse = {
      id: `can-${crypto.randomBytes(3).toString('hex')}`,
      shortcut: String(req.body?.shortcut || `/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 14)}`),
      title,
      category: req.body?.category || 'general',
      body,
    };
    state.cannedResponses.unshift(item);
    saveState(state);
    return res.status(201).json({ ok: true, cannedResponse: item });
  });

  router.post('/conversations/:convId/tags', requireModuleEntitlement('communication-hub', 'commhub.collab_ai'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const conv = state.conversations.find((c) => c.id === req.params.convId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    const tag = String(req.body?.tag || '').trim().toLowerCase();
    if (!tag) return res.status(400).json({ error: 'tag is required.' });
    if (req.body?.remove) {
      conv.tags = conv.tags.filter((t) => t !== tag);
    } else if (!conv.tags.includes(tag)) {
      conv.tags.push(tag);
    }
    saveState(state);
    return res.json({ ok: true, tags: conv.tags });
  });

  // --------------------------------------------------------------------------
  // Submodule 4: commhub.sla_csat (Escalations, CRM/Case/Order/Booking Link, CSAT, Redaction, QA Sampling, Sync Recovery)
  // --------------------------------------------------------------------------
  router.post('/conversations/:convId/escalate', requireModuleEntitlement('communication-hub', 'commhub.sla_csat'), async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const conv = state.conversations.find((c) => c.id === req.params.convId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

    const reason = String(req.body?.reason || 'Supervisor escalation requested').trim();
    conv.escalated = true;
    conv.escalationReason = reason;
    conv.status = 'escalated';
    conv.queueId = 'q-escalations';
    conv.supervisorWatching = true;
    conv.sla.firstResponseBreached = Boolean(req.body?.slaBreached ?? conv.sla.firstResponseBreached);
    conv.updatedAt = new Date().toISOString();
    saveState(state);

    // Emit canonical SLA escalation event to Notifications
    await crossModuleEventBus.publish({
      tenantId,
      sourceModule: 'communication-hub',
      targetModule: 'notifications',
      eventType: 'communication-hub.sla.breached',
      summary: `Escalated ${conv.threadNumber} (${conv.customerDisplayName}): ${reason}`,
      payload: { threadNumber: conv.threadNumber, queueId: conv.queueId, reason },
      actorUid: req.auth?.email || 'supervisor',
    });

    return res.json({ ok: true, conversation: conv });
  });

  router.patch('/conversations/:convId/links', requireModuleEntitlement('communication-hub', 'commhub.sla_csat'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const conv = state.conversations.find((c) => c.id === req.params.convId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

    conv.linkedContext = {
      crmCustomerId: req.body?.crmCustomerId ?? conv.linkedContext.crmCustomerId,
      crmAccountName: req.body?.crmAccountName ?? conv.linkedContext.crmAccountName,
      caseId: req.body?.caseId ?? conv.linkedContext.caseId,
      orderId: req.body?.orderId ?? conv.linkedContext.orderId,
      bookingCode: req.body?.bookingCode ?? conv.linkedContext.bookingCode,
    };
    saveState(state);
    return res.json({ ok: true, linkedContext: conv.linkedContext });
  });

  router.post('/conversations/:convId/csat', requireModuleEntitlement('communication-hub', 'commhub.sla_csat'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const conv = state.conversations.find((c) => c.id === req.params.convId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    const score = Math.min(5, Math.max(1, Number(req.body?.score) || 5)) as 1 | 2 | 3 | 4 | 5;
    conv.csat = {
      score,
      comment: String(req.body?.comment || '').trim() || undefined,
      submittedAt: new Date().toISOString(),
    };
    saveState(state);
    return res.json({ ok: true, csat: conv.csat });
  });

  router.post('/conversations/:convId/messages/:messageId/redact', requireModuleEntitlement('communication-hub', 'commhub.sla_csat'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const conv = state.conversations.find((c) => c.id === req.params.convId);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    const msg = conv.messages.find((m) => m.id === req.params.messageId);
    if (!msg) return res.status(404).json({ error: 'Message not found.' });

    const { redactedBody, originalHash } = redactSensitiveMessageBody(msg.body);
    msg.body = redactedBody;
    msg.redacted = {
      redactedAt: new Date().toISOString(),
      redactedBy: req.auth?.email || 'compliance-officer',
      reason: String(req.body?.reason || 'PII / payment data redaction policy'),
      originalHash,
    };
    saveState(state);
    return res.json({ ok: true, message: msg });
  });

  router.post('/quality-samples', requireModuleEntitlement('communication-hub', 'commhub.sla_csat'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const conv = state.conversations.find((c) => c.id === req.body?.conversationId) || state.conversations[0];
    if (!conv) return res.status(404).json({ error: 'No conversation available for QA sampling.' });

    const sample: CommQualityReviewSample = {
      id: `qa-${crypto.randomBytes(3).toString('hex')}`,
      conversationId: conv.id,
      threadNumber: conv.threadNumber,
      agentId: conv.assignedAgentId,
      sampledAt: new Date().toISOString(),
      reviewer: req.auth?.email || 'supervisor',
      rubricScore: req.body?.rubricScore ? Math.min(100, Math.max(0, Number(req.body.rubricScore))) : 90,
      status: 'reviewed',
      notes: String(req.body?.notes || 'Sampled for tone, accuracy, and SLA adherence.').trim(),
    };
    state.qualitySamples.unshift(sample);
    saveState(state);
    return res.status(201).json({ ok: true, sample });
  });

  router.post('/callbacks/:callbackId/recover', requireModuleEntitlement('communication-hub', 'commhub.sla_csat'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const state = getOrCreateState(tenantId);
    const cb = state.providerCallbacks.find((c) => c.id === req.params.callbackId);
    if (!cb) return res.status(404).json({ error: 'Provider callback event not found.' });

    cb.status = 'processed';
    cb.recoveredAt = new Date().toISOString();
    cb.detail = `Partial synchronization recovered cleanly from checkpoint ${cb.cursorCheckpoint}.`;
    saveState(state);
    return res.json({ ok: true, callback: cb });
  });
}
