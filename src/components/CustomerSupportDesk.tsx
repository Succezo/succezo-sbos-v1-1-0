import React, { useState, useEffect, useRef } from 'react';
import {
  LifeBuoy,
  Clock,
  Send,
  Sparkles,
  CheckCircle,
  AlertTriangle,
  MessageSquare,
  X,
  Mic,
  MicOff,
  Volume2,
  ShieldCheck,
  FileText,
  Plus,
  RefreshCw,
  Tag,
  Download,
} from 'lucide-react';
import {
  BusinessKnowledgeDoc,
  SupportDraftTone,
  SupportTicketItem,
  SupportTicketTopic,
  TicketPriority,
  TicketStatus,
} from '../types';
import { DEFAULT_BUSINESS_KNOWLEDGE } from '../data/defaultCrm';
import { auth } from '../firebase/config';
import {
  saveSupportTicketToFirestore,
  subscribeSupportTickets,
  fetchUserRoleFromFirestore,
} from '../firebase/firestoreService';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson, pickNumber, pickString } from '../utils/dataPortability';
import { authorizedFetch } from '../utils/apiClient';
import { loadUgcSnapshot, saveUgcSnapshot } from '../utils/offlineUgcDb';
import {
  RagFeedbackControls,
  SupportRagAnswerResponse,
  SupportRagKnowledgeSearch,
  buildClassificationAwareLocalDraft,
  getConfidenceDisplayMeta,
} from './SupportRagKnowledgeSearch';
import { getContrastingTextColor } from '../utils/brandingTheme';
import { clampFiniteNumber, isValidEmail } from '../utils/fieldValidation';

interface CustomerSupportDeskProps {
  accentColor?: string;
  tenantId?: string;
  knowledgeDocs?: BusinessKnowledgeDoc[];
  onClose?: () => void;
}

const KB_QUICK_REPLIES = [
  {
    label: 'GST Invoice & Ledger',
    text: 'We have verified the GST tax invoice and ledger entries in your workspace. A reconciled statement is attached to your portal record.',
  },
  {
    label: 'Dispatch / Logistics ETA',
    text: 'Your shipment has cleared quality verification and is scheduled for carrier dispatch within 24 hours. Live tracking details will update automatically.',
  },
  {
    label: 'Escalated to Specialist',
    text: 'This request has been escalated to our senior operations specialist with priority SLA coverage. You will receive an update shortly.',
  },
];

function formatSlaCountdown(deadlineIso: string, status: TicketStatus, nowMs: number): {
  label: string;
  tone: 'ok' | 'warn' | 'breach' | 'done';
} {
  if (status === 'resolved' || status === 'closed') {
    return { label: 'SLA Closed', tone: 'done' };
  }
  const diffMs = new Date(deadlineIso).getTime() - nowMs;
  if (!Number.isFinite(diffMs)) return { label: 'SLA Active', tone: 'ok' };
  if (diffMs <= 0) {
    const overdueMins = Math.abs(Math.floor(diffMs / 60000));
    const hrs = Math.floor(overdueMins / 60);
    const mins = overdueMins % 60;
    return { label: `Breached (${hrs}h ${mins}m)`, tone: 'breach' };
  }
  const totalMins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return {
    label: `${hrs}h ${mins}m left`,
    tone: diffMs <= 3600_000 ? 'warn' : 'ok',
  };
}

interface TicketClassificationSummary {
  urgency: TicketPriority;
  topic: SupportTicketTopic | string;
  tags: string[];
  confidenceScore: number;
  provider: 'gemini' | 'deterministic_fallback';
}

function classifyTicketOfflineFallback(
  subject: string,
  message?: string,
  requestedPriority: TicketPriority = 'Medium'
): TicketClassificationSummary {
  const combined = `${subject} ${message || ''}`.toLowerCase();
  let urgency: TicketPriority = requestedPriority;
  if (/\b(outage|down|breach|fraud|urgent|critical|blocked|emergency)\b/.test(combined)) {
    urgency = 'Critical';
  } else if (/\b(gst|credit note|irn|delay|sla|escalate|refund|damaged|missing|overdue|high)\b/.test(combined)) {
    urgency = 'High';
  } else if (/\b(question|how to|general|brochure|info)\b/.test(combined)) {
    urgency = 'Low';
  }

  let topic: SupportTicketTopic = 'General Inquiry';
  const tags: string[] = [];
  if (/\b(gst|invoice|irn|credit note|tds|ledger|billing|payment|reconciliation|tax|refund)\b/.test(combined)) {
    topic = 'Billing & GST';
    tags.push('gst-compliance', 'billing');
  } else if (/\b(ship|dispatch|delivery|courier|awb|blue dart|dhl|tracking|transit|delay|logistics)\b/.test(combined)) {
    topic = 'Logistics & Shipping';
    tags.push('logistics', 'shipment-tracking');
  } else if (/\b(warranty|bug|crash|offline|sync|error|technical|barcode|scanner|hardware|defect)\b/.test(combined)) {
    topic = 'Technical & Warranty';
    tags.push('technical-support', 'warranty');
  } else if (/\b(login|password|access|permission|role|rbac|sso|oauth|locked|account)\b/.test(combined)) {
    topic = 'Account & Access';
    tags.push('access-control', 'auth');
  } else if (/\b(return|rma|exchange|cancel|order|damaged|replacement|stock)\b/.test(combined)) {
    topic = 'Orders & Returns';
    tags.push('orders', 'rma');
  } else {
    tags.push('general-support');
  }
  tags.push(`urgency:${urgency.toLowerCase()}`);

  return {
    urgency,
    topic,
    tags: Array.from(new Set(tags)),
    confidenceScore: 84,
    provider: 'deterministic_fallback',
  };
}

const DEFAULT_TICKETS: SupportTicketItem[] = [
  {
    id: 'TICK-1042',
    customerId: 'cust-ops-01',
    customerName: 'Raghavendra Nair',
    customerEmail: 'raghavendra@nakshatra-retail.in',
    subject: 'Request for GST Credit Note & Multi-Branch Reconciliation Log',
    priority: 'High',
    urgency: 'High',
    topic: 'Billing & GST',
    tags: ['gst-compliance', 'credit-note', 'urgency:high'],
    classificationConfidence: 94,
    classificationProvider: 'gemini',
    status: 'open',
    channel: 'email',
    assignedAgent: 'Kavita Sharma',
    slaDeadline: new Date(Date.now() + 14400000).toISOString(),
    slaHours: 4,
    createdAt: new Date().toISOString(),
    messages: [
      {
        id: 'm-1',
        sender: 'customer',
        authorName: 'Raghavendra Nair',
        text: 'Hello Kavita, please share the reconciled GST credit note reference for our Mumbai BKC branch POS batch.',
        timestamp: '10:15 AM',
      },
    ],
  },
];

export const CustomerSupportDesk: React.FC<CustomerSupportDeskProps> = ({
  accentColor = '#d4af37',
  tenantId = 'default-workspace',
  knowledgeDocs = DEFAULT_BUSINESS_KNOWLEDGE,
  onClose,
}) => {
  const [tickets, setTickets] = useState<SupportTicketItem[]>(() => {
    try {
      const saved =
        localStorage.getItem('succezo_support_tickets_v1') || localStorage.getItem('sest_support_tickets_v1');
      if (saved) {
        localStorage.setItem('succezo_support_tickets_v1', saved);
        return JSON.parse(saved);
      }
    } catch (e) {}
    return DEFAULT_TICKETS;
  });

  const [activeTicketId, setActiveTicketId] = useState<string>(DEFAULT_TICKETS[0].id);
  const [replyText, setReplyText] = useState('');
  const [isAiDrafting, setIsAiDrafting] = useState(false);
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [portabilityNotice, setPortabilityNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isNewTicketOpen, setIsNewTicketOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerEmail, setNewCustomerEmail] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newPriority, setNewPriority] = useState<TicketPriority>('Medium');
  const [newChannel, setNewChannel] = useState<SupportTicketItem['channel']>('email');
  const [newSlaHours, setNewSlaHours] = useState<number>(8);
  const [newInitialMessage, setNewInitialMessage] = useState('');
  const [ticketFormError, setTicketFormError] = useState('');
  const [isClassifyingTicket, setIsClassifyingTicket] = useState(false);
  const [isExportingKnowledgeBase, setIsExportingKnowledgeBase] = useState(false);

  // Automatic Ticket-Context RAG Sidebar & AI Suggested Draft State
  const [sidebarRagResult, setSidebarRagResult] = useState<SupportRagAnswerResponse | null>(null);
  const [sidebarRagLoading, setSidebarRagLoading] = useState(false);
  const [sidebarRagError, setSidebarRagError] = useState<string | null>(null);
  const [sidebarRefreshKey, setSidebarRefreshKey] = useState(0);
  const [preferredDraftTone, setPreferredDraftTone] = useState<SupportDraftTone>('empathetic');

  const activeTicket = tickets.find((t) => t.id === activeTicketId) || tickets[0];

  // Voice-to-Text Dictation State & Web Speech API Engine
  const [isDictating, setIsDictating] = useState(false);
  const [dictatedInterim, setDictatedInterim] = useState('');
  const [dictationTarget, setDictationTarget] = useState<'reply' | 'log'>('reply');
  const [dictationNotice, setDictationNotice] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
        recognitionRef.current = null;
      }
    };
  }, []);

  const startVoiceDictation = (target: 'reply' | 'log' = 'reply') => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setDictationNotice(
        'Voice speech recognition is supported in Chrome, Safari, and Edge. Please verify browser microphone permissions.'
      );
      setTimeout(() => setDictationNotice(null), 4000);
      return;
    }

    if (isDictating) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {}
      }
      setIsDictating(false);
      setDictationNotice(null);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      setDictationTarget(target);
      setIsDictating(true);
      setDictatedInterim('');
      setDictationNotice(
        target === 'log'
          ? 'Listening... Dictate internal customer interaction log'
          : 'Listening... Dictate response resolution for patron'
      );

      recognition.onresult = (event: any) => {
        let currentInterim = '';
        let finalized = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalized += event.results[i][0].transcript;
          } else {
            currentInterim += event.results[i][0].transcript;
          }
        }

        setDictatedInterim(currentInterim);

        if (finalized) {
          if (target === 'reply') {
            setReplyText((prev) => (prev ? `${prev} ${finalized.trim()}` : finalized.trim()));
          } else {
            handleLogInteractionNote(finalized.trim());
          }
        }
      };

      recognition.onerror = (err: any) => {
        console.warn('Speech recognition notice:', err);
        setIsDictating(false);
        setDictationNotice(
          err.error === 'not-allowed'
            ? 'Microphone permission denied. Please allow microphone access in browser.'
            : `Voice dictation ended (${err.error || 'idle'}).`
        );
        setTimeout(() => setDictationNotice(null), 4000);
      };

      recognition.onend = () => {
        setIsDictating(false);
        setDictatedInterim('');
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (e: any) {
      setIsDictating(false);
      setDictationNotice(`Unable to activate microphone: ${e.message}`);
      setTimeout(() => setDictationNotice(null), 4000);
    }
  };

  const handleLogInteractionNote = (noteText: string) => {
    if (!activeTicket || !noteText.trim()) return;
    const logMsg = {
      id: `m-log-${Date.now().toString(36)}`,
      sender: 'staff' as const,
      authorName: `${activeTicket.assignedAgent || 'Concierge'} [Voice Interaction Log]`,
      text: `🎙️ Dictated Interaction Note: "${noteText.trim()}"`,
      timestamp: 'Just now',
    };

    let changedTicket: SupportTicketItem | undefined;
    const updated = tickets.map((t) => {
      if (t.id === activeTicket.id) {
        changedTicket = {
          ...t,
          messages: [...t.messages, logMsg],
        };
        return changedTicket;
      }
      return t;
    });

    saveTickets(updated, changedTicket);
    setDictationNotice('Voice interaction log recorded into ticket timeline!');
    setTimeout(() => setDictationNotice(null), 3500);
  };

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    loadUgcSnapshot<SupportTicketItem[]>(tenantId, 'tickets')
      .then((snap) => {
        if (active && snap?.data?.length) {
          setTickets(snap.data);
          setActiveTicketId(snap.data[0].id);
        }
      })
      .catch(() => {});

    authorizedFetch('/api/support/tickets', {
      headers: { 'x-tenant-id': tenantId },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.tickets?.length > 0) {
          setTickets(data.tickets);
          setActiveTicketId(data.tickets[0].id);
          saveUgcSnapshot(tenantId, 'tickets', data.tickets).catch(() => {});
        }
      })
      .catch(() => {});

    const user = auth.currentUser;
    if (!user) return () => { active = false; };
    let unsub = () => {};

    fetchUserRoleFromFirestore(user.uid, user.email).then((role) => {
      if (!active || !auth.currentUser) return;
      const isStaffMember = role === 'superadmin' || role === 'admin' || role === 'staff';
      unsub = subscribeSupportTickets(
        (remoteItems) => {
          if (remoteItems && remoteItems.length > 0) {
            setTickets(remoteItems);
            saveUgcSnapshot(tenantId, 'tickets', remoteItems).catch(() => {});
          }
        },
        (err) => console.warn('Tickets Firestore sync note:', err.message),
        isStaffMember
      );
    });

    return () => {
      active = false;
      unsub();
    };
  }, [tenantId]);

  const persistLocalTickets = (list: SupportTicketItem[]) => {
    setTickets(list);
    try {
      localStorage.setItem('succezo_support_tickets_v1', JSON.stringify(list));
    } catch (e) {}
    saveUgcSnapshot(tenantId, 'tickets', list).catch(() => {});
  };

  const patchTicketRemote = (ticket: SupportTicketItem) => {
    authorizedFetch(`/api/support/tickets/${encodeURIComponent(ticket.id)}`, {
      method: 'PATCH',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify(ticket),
    })
      .then((r) => {
        if (r.status === 404) {
          return authorizedFetch('/api/support/tickets', {
            method: 'POST',
            headers: { 'x-tenant-id': tenantId },
            body: JSON.stringify(ticket),
          });
        }
        return r;
      })
      .catch(() => {});
    saveSupportTicketToFirestore(ticket).catch(() => {});
  };

  const saveTickets = (list: SupportTicketItem[], changedItem?: SupportTicketItem, isNew?: boolean) => {
    persistLocalTickets(list);
    if (changedItem) {
      if (isNew) {
        authorizedFetch('/api/support/tickets', {
          method: 'POST',
          headers: { 'x-tenant-id': tenantId },
          body: JSON.stringify(changedItem),
        }).catch(() => {});
        saveSupportTicketToFirestore(changedItem).catch(() => {});
      } else {
        patchTicketRemote(changedItem);
      }
    }
  };

  const classifyIncomingTicketBeforeSave = async (params: {
    subject: string;
    message?: string;
    channel?: string;
    requestedPriority?: TicketPriority;
  }): Promise<TicketClassificationSummary> => {
    try {
      const resp = await authorizedFetch('/api/support/tickets/classify', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify(params),
      });
      if (resp.ok) {
        const data = await resp.json();
        const c = data?.classification || data;
        if (c?.urgency && c?.topic) {
          return {
            urgency: c.urgency as TicketPriority,
            topic: String(c.topic),
            tags: Array.isArray(c.tags) ? c.tags : [],
            confidenceScore: Number(c.confidenceScore) || 88,
            provider: c.provider === 'gemini' ? 'gemini' : 'deterministic_fallback',
          };
        }
      }
    } catch {
      // Fall back cleanly if offline or local sandbox
    }
    return classifyTicketOfflineFallback(
      params.subject,
      params.message,
      params.requestedPriority || 'Medium'
    );
  };

  useEffect(() => {
    if (!activeTicket) {
      setSidebarRagResult(null);
      setSidebarRagError(null);
      return;
    }

    let cancelled = false;
    const latestMessage =
      activeTicket.messages?.[activeTicket.messages.length - 1]?.text || '';
    const queryText = [
      activeTicket.subject,
      activeTicket.topic || '',
      ...(activeTicket.tags || []).slice(0, 3),
    ]
      .filter(Boolean)
      .join(' ');

    setSidebarRagLoading(true);
    setSidebarRagError(null);

    authorizedFetch('/api/rag/support-answer', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        query: queryText,
        ticketSubject: activeTicket.subject,
        ticketCustomerName: activeTicket.customerName,
        ticketLatestMessage: latestMessage,
        ticketUrgency: activeTicket.urgency || activeTicket.priority,
        ticketTopic: activeTicket.topic,
        ticketTags: activeTicket.tags,
        preferredTone: preferredDraftTone,
        knowledgeDocs,
        limit: 4,
      }),
    })
      .then(async (resp) => {
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data?.error || 'Unable to retrieve knowledge context.');
        }
        return data as SupportRagAnswerResponse;
      })
      .then((data) => {
        if (!cancelled) {
          setSidebarRagResult(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          // Graceful offline fallback grounded in classification + local Business Knowledge docs
          const localFallback = buildClassificationAwareLocalDraft({
            ticket: activeTicket,
            knowledgeDocs,
            tone: preferredDraftTone,
          });
          setSidebarRagResult(localFallback);
          setSidebarRagError(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSidebarRagLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    tenantId,
    activeTicket?.id,
    activeTicket?.subject,
    activeTicket?.topic,
    activeTicket?.urgency,
    activeTicket?.messages?.length,
    knowledgeDocs,
    preferredDraftTone,
    sidebarRefreshKey,
  ]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isClassifyingTicket) return;
    const cleanCustomerName = newCustomerName.trim();
    const cleanCustomerEmail = newCustomerEmail.trim();
    const cleanSubject = newSubject.trim();

    if (!cleanCustomerName || cleanCustomerName.length > 120) {
      setTicketFormError('Client name is required (max 120 characters).');
      return;
    }
    if (cleanCustomerEmail && !isValidEmail(cleanCustomerEmail)) {
      setTicketFormError('Please provide a valid client email address.');
      return;
    }
    if (!cleanSubject || cleanSubject.length > 240) {
      setTicketFormError('Ticket subject is required (max 240 characters).');
      return;
    }

    setTicketFormError('');
    setIsClassifyingTicket(true);
    try {
      const slaHrs = Math.round(clampFiniteNumber(newSlaHours || 8, 1, 168, 8));
      const initialMsgText = newInitialMessage.trim() || cleanSubject;
      const classification = await classifyIncomingTicketBeforeSave({
        subject: cleanSubject,
        message: initialMsgText,
        channel: newChannel,
        requestedPriority: newPriority,
      });

      const resolvedUrgency = classification.urgency || newPriority;
      const resolvedPriority =
        newPriority === 'Medium' ? resolvedUrgency : newPriority;

      const ticket: SupportTicketItem = {
        id: `TICK-${Math.floor(1000 + Math.random() * 8999)}`,
        customerId: `cust-${Date.now().toString(36)}`,
        customerName: cleanCustomerName,
        customerEmail: cleanCustomerEmail || 'client@succezo.internal',
        subject: cleanSubject,
        priority: resolvedPriority,
        urgency: resolvedUrgency,
        topic: classification.topic,
        tags: classification.tags,
        classificationConfidence: classification.confidenceScore,
        classificationProvider: classification.provider,
        status: 'open',
        channel: newChannel,
        assignedAgent: 'Kavita Sharma',
        slaHours: slaHrs,
        slaDeadline: new Date(Date.now() + slaHrs * 3600_000).toISOString(),
        createdAt: new Date().toISOString(),
        messages: [
          {
            id: `m-${Date.now().toString(36)}`,
            sender: 'customer',
            authorName: cleanCustomerName,
            text: initialMsgText,
            timestamp: 'Just now',
          },
        ],
      };

      saveTickets([ticket, ...tickets], ticket, true);
      setActiveTicketId(ticket.id);
      setIsNewTicketOpen(false);
      setTicketFormError('');
      setNewCustomerName('');
      setNewCustomerEmail('');
      setNewSubject('');
      setNewInitialMessage('');
      setPortabilityNotice(
        `Ticket ${ticket.id} auto-tagged [${classification.topic} · ${resolvedUrgency} urgency] and persisted with ${slaHrs}h SLA.`
      );
    } finally {
      setIsClassifyingTicket(false);
    }
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !activeTicket) return;

    const newMsg = {
      id: `m-${Date.now().toString(36)}`,
      sender: 'staff' as const,
      authorName: activeTicket.assignedAgent || 'Succezo Support Desk',
      text: replyText.trim(),
      timestamp: 'Just now',
    };

    let changedTicket: SupportTicketItem | undefined;
    const updated = tickets.map((t) => {
      if (t.id === activeTicket.id) {
        changedTicket = {
          ...t,
          status: t.status === 'open' ? ('in_progress' as TicketStatus) : t.status,
          messages: [...t.messages, newMsg],
        };
        return changedTicket;
      }
      return t;
    });

    saveTickets(updated, changedTicket);
    setReplyText('');
  };

  const handleAiDraftResponse = async () => {
    if (!activeTicket) return;
    setIsAiDrafting(true);
    try {
      const latestMessage =
        activeTicket.messages?.[activeTicket.messages.length - 1]?.text || activeTicket.subject;
      const resp = await authorizedFetch('/api/rag/support-answer', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify({
          query: [activeTicket.subject, activeTicket.topic || ''].filter(Boolean).join(' '),
          ticketSubject: activeTicket.subject,
          ticketCustomerName: activeTicket.customerName,
          ticketLatestMessage: latestMessage,
          ticketUrgency: activeTicket.urgency || activeTicket.priority,
          ticketTopic: activeTicket.topic,
          ticketTags: activeTicket.tags,
          preferredTone: preferredDraftTone,
          knowledgeDocs,
          limit: 4,
        }),
      });
      const data = await resp.json();
      if (resp.ok && data?.suggestedReplyDraft) {
        setSidebarRagResult(data as SupportRagAnswerResponse);
        setReplyText(data.suggestedReplyDraft);
        return;
      }
      throw new Error(data?.error || 'Draft generation unavailable.');
    } catch {
      const fallback = buildClassificationAwareLocalDraft({
        ticket: activeTicket,
        knowledgeDocs,
        tone: preferredDraftTone,
      });
      setSidebarRagResult(fallback);
      setReplyText(fallback.suggestedReplyDraft);
    } finally {
      setIsAiDrafting(false);
    }
  };

  const handleUpdateStatus = (status: TicketStatus) => {
    if (!activeTicket) return;
    let changed: SupportTicketItem | undefined;
    const updated = tickets.map((t) => {
      if (t.id === activeTicket.id) {
        changed = { ...t, status };
        return changed;
      }
      return t;
    });
    saveTickets(updated, changed);
  };

  const ticketExportCols = [
    { key: 'id', header: 'Ticket ID' },
    { key: 'customerId', header: 'Customer ID' },
    { key: 'customerName', header: 'Client Name' },
    { key: 'customerEmail', header: 'Client Email' },
    { key: 'subject', header: 'Subject' },
    { key: 'priority', header: 'Priority' },
    { key: 'status', header: 'Status' },
    { key: 'channel', header: 'Channel' },
    { key: 'assignedAgent', header: 'Assigned Agent' },
    { key: 'slaHours', header: 'SLA Hours' },
    { key: 'slaDeadline', header: 'SLA Deadline' },
    { key: 'createdAt', header: 'Created At' },
  ];

  const handleImportTickets = async (rows: Record<string, unknown>[], format: 'csv' | 'json') => {
    const validStatuses: TicketStatus[] = ['open', 'in_progress', 'resolved', 'closed'];
    const validPriorities: TicketPriority[] = ['Low', 'Medium', 'High', 'Critical'];
    const rawImported: SupportTicketItem[] = rows
      .map((r, idx) => {
        const subject = pickString(r, ['subject', 'Subject', 'title'], '');
        if (!subject) return null;
        const customerName = pickString(r, ['customerName', 'Patron Name', 'customer_name', 'name'], 'VIP Patron');
        const rawStatus = pickString(r, ['status', 'Status'], 'open') as TicketStatus;
        const rawPriority = pickString(r, ['priority', 'Priority'], 'Medium') as TicketPriority;
        const rawChannel = pickString(r, ['channel', 'Channel'], 'email');
        const safeChannel = (['whatsapp', 'email', 'web_chat', 'phone'].includes(rawChannel)
          ? rawChannel
          : 'email') as SupportTicketItem['channel'];
        const rawMessages = Array.isArray(r.messages) && r.messages.length > 0
          ? (r.messages as SupportTicketItem['messages'])
          : [
              {
                id: `m-imp-${Date.now()}-${idx}`,
                sender: 'customer' as const,
                authorName: customerName,
                text: pickString(r, ['message', 'Message', 'initialMessage'], subject),
                timestamp: 'Imported',
              },
            ];
        return {
          id: pickString(r, ['id', 'Ticket ID'], `TICK-IMP-${Date.now().toString(36).toUpperCase()}-${idx}`),
          customerId: pickString(r, ['customerId', 'Customer ID'], `cust-imp-${idx}`),
          customerName,
          customerEmail: pickString(r, ['customerEmail', 'Patron Email', 'email'], 'client@succezo.internal'),
          subject,
          priority: validPriorities.includes(rawPriority) ? rawPriority : 'Medium',
          status: validStatuses.includes(rawStatus) ? rawStatus : 'open',
          channel: safeChannel,
          assignedAgent: pickString(r, ['assignedAgent', 'Assigned Agent'], 'Kavita Sharma'),
          slaDeadline: pickString(r, ['slaDeadline', 'SLA Deadline'], new Date(Date.now() + 28800000).toISOString()),
          slaHours: pickNumber(r, ['slaHours', 'SLA Hours'], 8),
          createdAt: pickString(r, ['createdAt', 'Created At'], new Date().toISOString()),
          messages: rawMessages,
        } as SupportTicketItem;
      })
      .filter((x): x is SupportTicketItem => Boolean(x));

    if (rawImported.length === 0) {
      setPortabilityNotice(`No valid support ticket rows found in imported ${format.toUpperCase()} file.`);
      return;
    }

    const imported = await Promise.all(
      rawImported.map(async (t) => {
        const cls = await classifyIncomingTicketBeforeSave({
          subject: t.subject,
          message: t.messages[0]?.text,
          channel: t.channel,
          requestedPriority: t.priority,
        });
        return {
          ...t,
          urgency: cls.urgency,
          topic: cls.topic,
          tags: cls.tags,
          classificationConfidence: cls.confidenceScore,
          classificationProvider: cls.provider,
        };
      })
    );

    const existingIds = new Set(tickets.map((t) => t.id));
    const merged = [
      ...imported.filter((t) => !existingIds.has(t.id)),
      ...tickets.map((prev) => imported.find((imp) => imp.id === prev.id) || prev),
    ];
    saveTickets(merged);
    imported.forEach((t) => saveSupportTicketToFirestore(t).catch(() => {}));
    setActiveTicketId(merged[0].id);
    setPortabilityNotice(`Imported & auto-tagged ${imported.length} support ticket(s) from ${format.toUpperCase()}.`);
    setTimeout(() => setPortabilityNotice(null), 5000);
  };

  const toggleSelectTicket = (id: string) => {
    setSelectedTicketIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkTicketStatus = (status: TicketStatus) => {
    const idSet = new Set(selectedTicketIds);
    const updated = tickets.map((t) => (idSet.has(t.id) ? { ...t, status } : t));
    persistLocalTickets(updated);
    updated.filter((t) => idSet.has(t.id)).forEach((t) => patchTicketRemote(t));
    setPortabilityNotice(`Updated ${selectedTicketIds.length} ticket(s) to status "${status.replace('_', ' ')}".`);
    setSelectedTicketIds([]);
  };

  const handleBulkTicketPriority = (priority: TicketPriority) => {
    const idSet = new Set(selectedTicketIds);
    const updated = tickets.map((t) => (idSet.has(t.id) ? { ...t, priority } : t));
    persistLocalTickets(updated);
    updated.filter((t) => idSet.has(t.id)).forEach((t) => patchTicketRemote(t));
    setPortabilityNotice(`Updated ${selectedTicketIds.length} ticket(s) priority to ${priority}.`);
    setSelectedTicketIds([]);
  };

  const handleBulkDeleteTickets = () => {
    const idSet = new Set(selectedTicketIds);
    const remaining = tickets.filter((t) => !idSet.has(t.id));
    persistLocalTickets(remaining);
    selectedTicketIds.forEach((id) => {
      authorizedFetch(`/api/support/tickets/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-tenant-id': tenantId },
      }).catch(() => {});
    });
    if (remaining.length > 0 && idSet.has(activeTicketId)) {
      setActiveTicketId(remaining[0].id);
    }
    setPortabilityNotice(`Removed ${selectedTicketIds.length} ticket(s) from helpdesk queue.`);
    setSelectedTicketIds([]);
  };

  const handleExportKnowledgeBase = async () => {
    if (isExportingKnowledgeBase) return;
    setIsExportingKnowledgeBase(true);
    try {
      let backupPayload: any = null;
      try {
        const resp = await authorizedFetch('/api/rag/export', {
          method: 'POST',
          headers: { 'x-tenant-id': tenantId },
          body: JSON.stringify({
            knowledgeDocs,
            includeVectors: true,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data?.backup) {
            backupPayload = data.backup;
          }
        }
      } catch {
        // Offline / disconnected sandbox fallback handled below
      }

      if (!backupPayload) {
        backupPayload = {
          schemaVersion: 'succezo.rag.kb.backup.v1',
          exportedAt: new Date().toISOString(),
          tenantId,
          ragEngine: 'pgvector',
          pgvectorConnected: false,
          source: 'client_local_fallback',
          summary: {
            totalDocuments: knowledgeDocs.length,
            totalChunks: knowledgeDocs.length,
            vectorIndexedChunks: 0,
            embeddingDimensions: 0,
          },
          documents: knowledgeDocs.map((doc) => ({
            id: `kdoc-bk_${doc.id}`,
            title: doc.title,
            category: doc.category,
            summary: doc.summary,
            keywords: doc.keywords,
            sourceModule: doc.category === 'catalog' ? 'catalog' : doc.category === 'technical_specs' ? 'compliance' : 'sop',
            mimeType: 'text/plain',
            byteSize: doc.content.length,
            chunkCount: 1,
            ragEngine: 'pgvector',
            updatedAt: doc.updatedAt,
            chunks: [
              {
                id: `kdoc-bk_${doc.id}-c0`,
                chunkIndex: 0,
                content: doc.content,
                embeddingDimensions: 0,
                embeddingVector: null,
              },
            ],
          })),
        };
      }

      const dateStamp = new Date().toISOString().slice(0, 10);
      exportToJson(`succezo-knowledge-base-backup-${dateStamp}`, backupPayload);

      const docCount = backupPayload.summary?.totalDocuments ?? backupPayload.documents?.length ?? 0;
      const vecCount = backupPayload.summary?.vectorIndexedChunks ?? 0;
      setPortabilityNotice(
        `Exported ${docCount} Business Knowledge doc(s) (${vecCount} vector-indexed chunks · ${
          backupPayload.pgvectorConnected ? 'PostgreSQL pgvector' : backupPayload.ragEngine || 'pgvector'
        }) to JSON backup.`
      );
    } finally {
      setIsExportingKnowledgeBase(false);
    }
  };

  return (
    <div className="bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 rounded-xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-6 shadow-sm">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="px-2 py-0.5 rounded text-[10px] font-mono tracking-widest uppercase font-semibold"
              style={{ backgroundColor: `${accentColor}20`, color: accentColor }}
            >
              Module 20
            </span>
            <h2 className="text-xl font-bold font-serif-luxury tracking-wide text-neutral-950 dark:text-neutral-100">
              Customer Support Helpdesk & SLA Console
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Omnichannel ticketing queue, priority SLA monitoring, customer communication thread, and AI response copilot
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DataPortabilityBar
            label="Tickets"
            count={tickets.length}
            onImport={handleImportTickets}
            onExportCsv={() => {
              exportToCsv('succezo-support-tickets', tickets, ticketExportCols);
              setPortabilityNotice(`Exported ${tickets.length} support ticket(s) to CSV.`);
            }}
            onExportJson={() => {
              exportToJson('succezo-support-tickets', tickets);
              setPortabilityNotice(`Exported ${tickets.length} support ticket(s) to JSON.`);
            }}
          />
          <button
            type="button"
            data-testid="export-knowledge-base-btn"
            onClick={() => void handleExportKnowledgeBase()}
            disabled={isExportingKnowledgeBase}
            title="Download vector-indexed Business Knowledge documents and embeddings as a structured JSON backup"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Download className={`w-3.5 h-3.5 shrink-0 ${isExportingKnowledgeBase ? 'animate-pulse' : ''}`} />
            <span>{isExportingKnowledgeBase ? 'Exporting KB...' : 'Export Knowledge Base'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTicketFormError('');
              setIsNewTicketOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-sm hover:opacity-90 whitespace-nowrap"
            style={{ backgroundColor: accentColor, color: getContrastingTextColor(accentColor) }}
          >
            <Plus className="w-3.5 h-3.5" />
            New Ticket
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {portabilityNotice && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800/70 rounded-lg text-xs font-mono text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <span>{portabilityNotice}</span>
          <button onClick={() => setPortabilityNotice(null)} className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <BulkActionBar
        selectedCount={selectedTicketIds.length}
        totalCount={tickets.length}
        onClear={() => setSelectedTicketIds([])}
        actions={[
          { label: 'In Progress', onClick: () => handleBulkTicketStatus('in_progress') },
          { label: 'Mark Resolved', tone: 'primary', onClick: () => handleBulkTicketStatus('resolved') },
          { label: 'Close Tickets', onClick: () => handleBulkTicketStatus('closed') },
          { label: 'Set High Priority', onClick: () => handleBulkTicketPriority('High') },
          {
            label: 'Export CSV',
            onClick: () => {
              const sel = tickets.filter((t) => selectedTicketIds.includes(t.id));
              exportToCsv('succezo-support-tickets-selected', sel, ticketExportCols);
            },
          },
          {
            label: 'Export JSON',
            onClick: () => {
              const sel = tickets.filter((t) => selectedTicketIds.includes(t.id));
              exportToJson('succezo-support-tickets-selected', sel);
            },
          },
          { label: 'Delete Selected', tone: 'danger', onClick: handleBulkDeleteTickets },
        ]}
      />

      <SupportRagKnowledgeSearch
        tenantId={tenantId}
        knowledgeDocs={knowledgeDocs}
        activeTicket={activeTicket}
        accentColor={accentColor}
        onInsertIntoReply={(draft) =>
          setReplyText((prev) => (prev.trim() ? `${prev}\n\n${draft}` : draft))
        }
      />

      {/* Main 3-Column Split View: Queue | Conversation | Knowledge Context Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Ticket List Column */}
        <div className="lg:col-span-3 space-y-3">
          <div className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400 font-mono">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tickets.length > 0 && selectedTicketIds.length === tickets.length}
                onChange={() =>
                  setSelectedTicketIds((prev) =>
                    prev.length === tickets.length ? [] : tickets.map((t) => t.id)
                  )
                }
                aria-label="Select all support tickets"
                className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
              />
              <span>Active Tickets ({tickets.length})</span>
            </label>
            <span>Priority Queue</span>
          </div>

          <div className="space-y-2">
            {tickets.map((t) => {
              const displayUrgency = t.urgency || t.priority;
              return (
                <div
                  key={t.id}
                  onClick={() => setActiveTicketId(t.id)}
                  className={`p-3 rounded-lg border transition-colors cursor-pointer space-y-1.5 ${
                    activeTicket?.id === t.id
                      ? 'bg-amber-50/70 dark:bg-neutral-900 border-amber-500 dark:border-amber-400/60'
                      : 'bg-neutral-50 dark:bg-neutral-950/60 border-neutral-200 dark:border-neutral-800/80 hover:border-neutral-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedTicketIds.includes(t.id)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelectTicket(t.id)}
                        aria-label={`Select ticket ${t.id}`}
                        className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                      />
                      <span className="text-amber-700 dark:text-amber-400 font-semibold">{t.id}</span>
                    </div>
                    <span
                      className={`font-semibold uppercase ${
                        displayUrgency === 'Critical'
                          ? 'text-rose-700 dark:text-rose-400'
                          : displayUrgency === 'High'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      {displayUrgency}
                    </span>
                  </div>

                  <h4 className="font-semibold text-xs text-neutral-900 dark:text-neutral-200 line-clamp-1">
                    {t.subject}
                  </h4>

                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                    <span className="truncate">{t.topic || 'General Inquiry'}</span>
                    <span className="capitalize shrink-0">{t.status.replace('_', ' ')}</span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-400">
                    <span className="truncate">{t.customerName}</span>
                    <span className="capitalize text-[10px] text-neutral-500 shrink-0">{t.channel}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Ticket Conversation & Action Column */}
        {activeTicket ? (
          <div className="lg:col-span-5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 flex flex-col justify-between space-y-4 min-h-[500px]">
            {/* Ticket Header Bar */}
            {(() => {
              const sla = formatSlaCountdown(activeTicket.slaDeadline, activeTicket.status, nowMs);
              const displayUrgency = activeTicket.urgency || activeTicket.priority;
              return (
                <div className="flex flex-col gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs text-amber-700 dark:text-amber-400 font-semibold">
                          {activeTicket.id}
                        </span>
                        <span className="font-bold text-sm text-neutral-950 dark:text-neutral-100 leading-snug">
                          {activeTicket.subject}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                        Client: {activeTicket.customerName} ({activeTicket.customerEmail}) · Assignee:{' '}
                        {activeTicket.assignedAgent}
                      </p>
                      <div
                        data-testid="active-ticket-classification-meta"
                        className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-neutral-600 dark:text-neutral-400"
                      >
                        <span className="inline-flex items-center gap-1 text-neutral-800 dark:text-neutral-200 font-semibold">
                          <Tag className="w-3 h-3 text-neutral-400 shrink-0" />
                          <span>{activeTicket.topic || 'General Inquiry'}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            displayUrgency === 'Critical'
                              ? 'text-rose-700 dark:text-rose-400'
                              : displayUrgency === 'High'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-neutral-700 dark:text-neutral-300'
                          }`}
                        >
                          {displayUrgency} Urgency
                        </span>
                        {activeTicket.classificationConfidence ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              AI Triage {activeTicket.classificationConfidence}%
                            </span>
                          </>
                        ) : null}
                        {activeTicket.tags && activeTicket.tags.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-neutral-500 dark:text-neutral-400">
                              {activeTicket.tags.slice(0, 3).join(', ')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-mono px-2 py-0.5 rounded border flex items-center gap-1 whitespace-nowrap ${
                          sla.tone === 'breach'
                            ? 'bg-rose-50 dark:bg-rose-950/80 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 font-semibold'
                            : sla.tone === 'warn'
                            ? 'bg-amber-50 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 font-semibold'
                            : sla.tone === 'done'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            : 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-300'
                        }`}
                      >
                        <Clock className="w-3 h-3 shrink-0" />
                        <span className="tabular-nums">{sla.label}</span>
                      </span>

                      <select
                        value={activeTicket.status}
                        onChange={(e) => handleUpdateStatus(e.target.value as TicketStatus)}
                        className="bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded px-2 py-1 text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                  </div>
                </div>
              );
            })()}

          {/* Conversation Messages */}
          <div className="space-y-3 flex-1 overflow-y-auto pr-1">
            {activeTicket.messages.map((m) => (
              <div
                key={m.id}
                className={`p-3 rounded-lg max-w-[85%] text-xs space-y-1 shadow-sm ${
                  m.sender === 'customer'
                    ? 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-200 ml-0 mr-auto'
                    : 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 text-amber-950 dark:text-amber-100 ml-auto mr-0'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-neutral-600 dark:text-neutral-400 font-mono">
                  <span className="font-semibold">{m.authorName}</span>
                  <span>{m.timestamp}</span>
                </div>
                <p className="whitespace-pre-line leading-relaxed">{m.text}</p>
              </div>
            ))}
          </div>

          {/* Reply Box */}
          <form onSubmit={handleSendReply} className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
            {/* Dictation Feedback Banner */}
            {dictationNotice && (
              <div className="p-2 bg-amber-50 dark:bg-neutral-900 border border-amber-300 dark:border-amber-500/30 rounded text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {isDictating ? (
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping inline-block" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  )}
                  <span>{dictationNotice}</span>
                </div>
                {isDictating && (
                  <button
                    type="button"
                    onClick={() => startVoiceDictation()}
                    className="text-rose-700 dark:text-rose-400 font-semibold hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                  >
                    Stop Listening
                  </button>
                )}
              </div>
            )}

            {isDictating && dictatedInterim && (
              <div className="p-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-500/40 rounded text-xs text-rose-800 dark:text-rose-200 font-mono italic animate-pulse">
                🎙️ "{dictatedInterim}..."
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400 font-medium">Compose Resolution & Dictation</span>

              <div className="flex items-center gap-1.5">
                {/* Voice-to-Text Button: Dictate Customer Log */}
                <button
                  type="button"
                  onClick={() => startVoiceDictation('log')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] cursor-pointer transition-colors border ${
                    isDictating && dictationTarget === 'log'
                      ? 'bg-rose-100 dark:bg-rose-900/80 text-rose-800 dark:text-rose-200 border-rose-400 dark:border-rose-500 animate-pulse'
                      : 'bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 border-neutral-300 dark:border-transparent'
                  }`}
                  title="Dictate internal customer interaction log note"
                >
                  {isDictating && dictationTarget === 'log' ? (
                    <MicOff className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  )}
                  <span>{isDictating && dictationTarget === 'log' ? 'Stop Log Dictation' : 'Dictate Log Note'}</span>
                </button>

                {/* Voice-to-Text Button: Dictate Response */}
                <button
                  type="button"
                  onClick={() => startVoiceDictation('reply')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] cursor-pointer transition-colors border ${
                    isDictating && dictationTarget === 'reply'
                      ? 'bg-rose-100 dark:bg-rose-900/80 text-rose-800 dark:text-rose-200 border-rose-400 dark:border-rose-500 animate-pulse'
                      : 'bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 border-neutral-300 dark:border-transparent'
                  }`}
                  title="Dictate response text directly into composition field"
                >
                  {isDictating && dictationTarget === 'reply' ? (
                    <MicOff className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  )}
                  <span>{isDictating && dictationTarget === 'reply' ? 'Stop Speech' : 'Dictate Reply'}</span>
                </button>

                {/* AI Copilot Draft */}
                <button
                  type="button"
                  onClick={handleAiDraftResponse}
                  disabled={isAiDrafting}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 dark:bg-neutral-800 hover:bg-amber-100 dark:hover:bg-neutral-700 border border-amber-300 dark:border-transparent text-amber-800 dark:text-amber-300 text-[11px] font-medium cursor-pointer transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                  <span>{isAiDrafting ? 'Drafting...' : 'AI Copilot'}</span>
                </button>
              </div>
            </div>

            {/* AI-Assisted Context-Aware Suggested Draft (Auto-Generated on Ticket Selection) */}
            <div
              data-testid="support-ai-draft-suggestion"
              className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-1.5">
                <div className="min-w-0 flex items-center gap-1.5 text-[11px] font-mono text-neutral-700 dark:text-neutral-300 flex-wrap">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
                  <span className="font-semibold text-neutral-950 dark:text-neutral-100">
                    AI Suggested Draft
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeTicket.topic || 'General Inquiry'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeTicket.urgency || activeTicket.priority} Urgency</span>
                  {sidebarRagResult && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums text-neutral-500 dark:text-neutral-400">
                        {sidebarRagResult.confidenceScore}% match
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <label
                    htmlFor="support-tone-adjuster-select"
                    className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 whitespace-nowrap"
                  >
                    Tone Adjuster:
                  </label>
                  <select
                    id="support-tone-adjuster-select"
                    aria-label="Tone Adjuster"
                    data-testid="support-ai-draft-tone"
                    value={preferredDraftTone}
                    onChange={(e) =>
                      setPreferredDraftTone(e.target.value as SupportDraftTone)
                    }
                    className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded px-2 py-1 text-[10px] font-mono text-neutral-800 dark:text-neutral-200 focus:outline-none cursor-pointer"
                  >
                    <option value="empathetic">Empathetic</option>
                    <option value="professional">Professional</option>
                    <option value="technical">Technical</option>
                    <option value="concise">Concise</option>
                    <option value="formal">Formal</option>
                  </select>
                  <button
                    type="button"
                    data-testid="support-refine-tone-btn"
                    onClick={() => setSidebarRefreshKey((k) => k + 1)}
                    disabled={sidebarRagLoading}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 text-[10px] font-mono text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer disabled:opacity-50"
                    title="Refine suggested draft with selected Tone Adjuster profile"
                  >
                    <RefreshCw className={`w-2.5 h-2.5 ${sidebarRagLoading ? 'animate-spin' : ''}`} />
                    <span>Refine</span>
                  </button>
                </div>
              </div>

              {sidebarRagLoading ? (
                <div className="space-y-1.5 animate-pulse py-1">
                  <div className="h-3 w-3/4 rounded bg-neutral-200 dark:bg-neutral-800" />
                  <div className="h-3 w-full rounded bg-neutral-200 dark:bg-neutral-800" />
                  <div className="h-3 w-2/3 rounded bg-neutral-200 dark:bg-neutral-800" />
                </div>
              ) : sidebarRagResult?.suggestedReplyDraft ? (
                <>
                  <p className="text-[11px] text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap leading-relaxed max-h-28 overflow-y-auto pr-1">
                    {sidebarRagResult.suggestedReplyDraft}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 truncate max-w-[260px]">
                      Grounded in: {sidebarRagResult.primarySourceTitle}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setReplyText((prev) =>
                            prev.trim()
                              ? `${prev}\n\n${sidebarRagResult.suggestedReplyDraft}`
                              : sidebarRagResult.suggestedReplyDraft
                          )
                        }
                        className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 text-[10px] font-mono text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                      >
                        Append
                      </button>
                      <button
                        type="button"
                        data-testid="support-apply-ai-draft-btn"
                        onClick={() => setReplyText(sidebarRagResult.suggestedReplyDraft)}
                        style={{ backgroundColor: accentColor, color: getContrastingTextColor(accentColor) }}
                        className="px-2.5 py-1 rounded text-[10px] font-semibold cursor-pointer hover:opacity-90"
                      >
                        Use Suggested Draft
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-[11px] text-neutral-500 font-mono">
                  Select a ticket or click Regenerate to synthesize a reply draft.
                </p>
              )}
            </div>

            {/* Quick Knowledge Base Templates */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono text-neutral-500">Quick KB Replies:</span>
              {KB_QUICK_REPLIES.map((kb) => (
                <button
                  key={kb.label}
                  type="button"
                  onClick={() => setReplyText((prev) => (prev ? `${prev}\n${kb.text}` : kb.text))}
                  className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-[10px] font-mono text-neutral-700 dark:text-neutral-300 cursor-pointer"
                >
                  + {kb.label}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Type your response to the client..."
              className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 text-xs focus:outline-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer shadow-sm hover:opacity-90"
                style={{ backgroundColor: accentColor, color: getContrastingTextColor(accentColor) }}
              >
                <Send className="w-3.5 h-3.5" />
                Dispatch Response
              </button>
            </div>
          </form>
        </div>
        ) : (
          <div className="lg:col-span-5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl p-8 flex items-center justify-center text-xs font-mono text-neutral-500">
            No support tickets selected or remaining in queue. Import or create tickets to view conversation threads.
          </div>
        )}

        {/* Knowledge Context Sidebar (Auto-retrieved from Business Knowledge via pgvector RAG) */}
        <aside
          data-testid="support-knowledge-context-sidebar"
          aria-label="Business Knowledge Context Sidebar"
          className="lg:col-span-4 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 space-y-3 min-h-[500px]"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-200 dark:border-neutral-800">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
                <h3 className="text-xs font-bold text-neutral-950 dark:text-neutral-100 truncate">
                  Knowledge Context Sidebar
                </h3>
              </div>
              <p className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                {activeTicket
                  ? `Ticket Context · ${activeTicket.id}`
                  : 'Select a ticket to retrieve SOP snippets'}
              </p>
            </div>

            {activeTicket && (
              <button
                type="button"
                onClick={() => setSidebarRefreshKey((k) => k + 1)}
                disabled={sidebarRagLoading}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-[10px] font-mono text-neutral-700 dark:text-neutral-300 hover:border-neutral-400 cursor-pointer disabled:opacity-50 shrink-0"
                title="Refresh ticket knowledge context"
              >
                <RefreshCw className={`w-3 h-3 ${sidebarRagLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            )}
          </div>

          {!activeTicket ? (
            <div className="py-12 text-center text-xs font-mono text-neutral-500">
              Select a support ticket to display matched Business Knowledge snippets.
            </div>
          ) : sidebarRagLoading ? (
            <div className="space-y-2.5 animate-pulse" aria-busy="true">
              <div className="h-20 rounded-lg bg-neutral-200/70 dark:bg-neutral-800/70" />
              <div className="h-16 rounded-lg bg-neutral-200/70 dark:bg-neutral-800/70" />
              <div className="h-16 rounded-lg bg-neutral-200/70 dark:bg-neutral-800/70" />
            </div>
          ) : sidebarRagError ? (
            <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-300 space-y-2">
              <p>{sidebarRagError}</p>
              <button
                type="button"
                onClick={() => setSidebarRefreshKey((k) => k + 1)}
                className="text-[11px] font-mono font-semibold underline cursor-pointer"
              >
                Retry Knowledge Lookup
              </button>
            </div>
          ) : sidebarRagResult ? (
            (() => {
              const confScore = Number.isFinite(sidebarRagResult.confidenceScore)
                ? sidebarRagResult.confidenceScore
                : sidebarRagResult.citations[0]
                ? Math.round(
                    Math.max(
                      sidebarRagResult.citations[0].score,
                      sidebarRagResult.citations[0].vectorScore
                    ) * 100
                  )
                : 0;
              const confMeta = getConfidenceDisplayMeta(confScore);
              const sourceTitle =
                sidebarRagResult.primarySourceTitle ||
                sidebarRagResult.citations[0]?.documentTitle ||
                'Business Knowledge Base';

              return (
                <div className="space-y-3">
                  {/* AI Grounded Answer + Source Document Verification + Feedback */}
                  <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-2">
                    <div className="space-y-1 border-b border-neutral-100 dark:border-neutral-800 pb-2">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                          AI Knowledge Verification
                        </span>
                        <span
                          data-testid="sidebar-rag-confidence-score"
                          className={`font-semibold tabular-nums ${confMeta.textClass}`}
                        >
                          {confScore}% Confidence
                        </span>
                      </div>

                      <div
                        data-testid="sidebar-rag-source-title"
                        className="text-[11px] font-mono text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5 truncate"
                        title={sourceTitle}
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                        <span className="text-neutral-500 dark:text-neutral-400 shrink-0">
                          Source:
                        </span>
                        <span className="font-semibold truncate">{sourceTitle}</span>
                      </div>
                    </div>

                    <p className="text-[11px] text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto pr-1">
                      {sidebarRagResult.answerText}
                    </p>

                    <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                      <button
                        type="button"
                        data-testid="sidebar-rag-insert-reply-btn"
                        onClick={() =>
                          setReplyText((prev) =>
                            prev.trim()
                              ? `${prev}\n\n${sidebarRagResult.suggestedReplyDraft}`
                              : sidebarRagResult.suggestedReplyDraft
                          )
                        }
                        style={{ backgroundColor: accentColor, color: getContrastingTextColor(accentColor) }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer hover:opacity-90"
                      >
                        <Sparkles className="w-3 h-3 shrink-0" />
                        <span>Insert Grounded Reply</span>
                      </button>

                      <RagFeedbackControls
                        tenantId={tenantId}
                        result={sidebarRagResult}
                        activeTicket={activeTicket}
                        testIdPrefix="sidebar-rag"
                      />
                    </div>
                  </div>

                  {/* Retrieved Knowledge Document Snippets */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                      <span>Retrieved Knowledge Snippets ({sidebarRagResult.citations.length})</span>
                      <span>pgvector</span>
                    </div>

                    {sidebarRagResult.citations.length === 0 ? (
                      <div className="p-3 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 text-[11px] text-neutral-500">
                        No matching Business Knowledge snippets found for this ticket.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {sidebarRagResult.citations.map((cit, idx) => (
                          <div
                            key={cit.chunkId}
                            className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                              <span className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                                [{idx + 1}] {cit.documentTitle}
                              </span>
                              <span className="text-neutral-500 tabular-nums shrink-0">
                                {Math.round(cit.score * 100)}%
                              </span>
                            </div>
                            <p className="text-[11px] text-neutral-700 dark:text-neutral-300 leading-snug line-clamp-3">
                              {cit.snippet}
                            </p>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setReplyText((prev) =>
                                    prev.trim()
                                      ? `${prev}\n\nPer "${cit.documentTitle}":\n${cit.snippet.trim()}`
                                      : `Per "${cit.documentTitle}":\n${cit.snippet.trim()}`
                                  )
                                }
                                className="text-[10px] font-mono font-semibold text-neutral-700 dark:text-neutral-300 hover:underline cursor-pointer"
                              >
                                + Quote Snippet
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          ) : null}
        </aside>
      </div>

      {/* New Ticket Modal */}
      {isNewTicketOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="font-bold text-base text-neutral-950 dark:text-neutral-100">Create Support Ticket</h3>
              <button
                type="button"
                onClick={() => {
                  setTicketFormError('');
                  setIsNewTicketOpen(false);
                }}
                className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-3 text-xs">
              {ticketFormError && (
                <div className="p-2.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs">
                  {ticketFormError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Client Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    placeholder="e.g. Meera Krishnan"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Client Email</label>
                  <input
                    type="email"
                    maxLength={150}
                    value={newCustomerEmail}
                    onChange={(e) => setNewCustomerEmail(e.target.value)}
                    placeholder="client@company.in"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  maxLength={240}
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="e.g. GST e-Invoice IRN verification for order..."
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TicketPriority)}
                    className="w-full px-2 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Channel</label>
                  <select
                    value={newChannel}
                    onChange={(e) => setNewChannel(e.target.value as SupportTicketItem['channel'])}
                    className="w-full px-2 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  >
                    <option value="email">Email</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="portal">Portal</option>
                    <option value="phone">Phone</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">SLA (Hours)</label>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={newSlaHours}
                    onChange={(e) => setNewSlaHours(Number(e.target.value))}
                    className="w-full px-2 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Initial Details</label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={newInitialMessage}
                  onChange={(e) => setNewInitialMessage(e.target.value)}
                  placeholder="Describe customer inquiry or SLA context..."
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                  Gemini auto-tags urgency &amp; topic on save
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTicketFormError('');
                      setIsNewTicketOpen(false);
                    }}
                    className="px-3 py-2 rounded bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isClassifyingTicket}
                    className="px-4 py-2 rounded font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
                    style={{ backgroundColor: accentColor, color: getContrastingTextColor(accentColor) }}
                  >
                    {isClassifyingTicket ? 'Classifying & Saving...' : 'Create Ticket'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
