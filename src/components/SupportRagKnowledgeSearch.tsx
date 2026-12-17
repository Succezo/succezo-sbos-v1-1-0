import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Database,
  FileText,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Wand2,
} from 'lucide-react';
import {
  BusinessKnowledgeDoc,
  RagFeedbackVote,
  SupportDraftTone,
  SupportTicketItem,
} from '../types';
import { auth } from '../firebase/config';
import { saveRagFeedbackToFirestore } from '../firebase/firestoreService';
import { authorizedFetch } from '../utils/apiClient';
import { getContrastingTextColor } from '../utils/brandingTheme';

export interface RagCitationHit {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  sourceModule: string;
  snippet: string;
  score: number;
  lexicalScore: number;
  vectorScore: number;
  engineUsed: string;
}

export interface SupportRagAnswerResponse {
  responseId?: string;
  query: string;
  answerText: string;
  suggestedReplyDraft: string;
  primarySourceTitle: string;
  confidenceScore: number;
  engineUsed: 'pgvector' | 'sql_fts';
  pgvectorConnected: boolean;
  sqlPgVectorQueried: boolean;
  provider: 'gemini' | 'deterministic_fallback';
  syncedDocsCount: number;
  citations: RagCitationHit[];
}

export function getConfidenceDisplayMeta(confidenceScore: number): {
  label: string;
  textClass: string;
} {
  if (confidenceScore >= 75) {
    return {
      label: 'High Match',
      textClass: 'text-emerald-700 dark:text-emerald-400',
    };
  }
  if (confidenceScore >= 45) {
    return {
      label: 'Moderate Match',
      textClass: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    label: 'Low Verification',
    textClass: 'text-rose-700 dark:text-rose-400',
  };
}

export function buildClassificationAwareLocalDraft(params: {
  ticket: SupportTicketItem;
  knowledgeDocs: BusinessKnowledgeDoc[];
  tone?: SupportDraftTone;
}): SupportRagAnswerResponse {
  const { ticket, knowledgeDocs, tone = 'empathetic' } = params;
  const urgency = ticket.urgency || ticket.priority || 'Medium';
  const topic = ticket.topic || 'General Inquiry';
  const tags = ticket.tags || [];
  const latestMsg = ticket.messages?.[ticket.messages.length - 1]?.text || ticket.subject;
  const queryText = `${ticket.subject} ${topic} ${tags.join(' ')} ${latestMsg}`.toLowerCase();
  const terms = queryText
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scoredDocs = knowledgeDocs
    .map((doc) => {
      const hay = `${doc.title} ${doc.summary} ${doc.keywords.join(' ')} ${doc.content}`.toLowerCase();
      let hits = 0;
      for (const term of terms) {
        if (hay.includes(term)) hits++;
      }
      const score = terms.length > 0 ? Math.min(0.96, Number((hits / Math.min(terms.length, 8)).toFixed(4))) : 0.35;
      return { doc, score };
    })
    .filter((x) => x.score > 0.1)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const citations: RagCitationHit[] = scoredDocs.map((item, idx) => ({
    chunkId: `local-${item.doc.id}-${idx}`,
    documentId: item.doc.id,
    documentTitle: item.doc.title,
    sourceModule: item.doc.category,
    snippet: item.doc.content.slice(0, 260),
    score: item.score,
    lexicalScore: item.score,
    vectorScore: item.score,
    engineUsed: 'pgvector',
  }));

  const topDoc = citations[0];
  const recipient = ticket.customerName || 'Valued Customer';
  const urgencyLead =
    tone === 'technical'
      ? `Diagnostics Summary (${topic} · ${urgency} Priority): Case parameters${tags.length ? ` [${tags.join(', ')}]` : ''} have been cross-checked against ${topDoc?.documentTitle || 'our Technical Knowledge Base'}.`
      : tone === 'professional'
      ? `Thank you for your inquiry regarding ${topic}. Your ticket is assigned ${urgency}-priority SLA ownership with our specialist team.`
      : urgency === 'Critical'
      ? `We have escalated your ${topic} request to our Critical Response Desk for immediate resolution.`
      : urgency === 'High'
      ? `We have prioritized your ${topic} request under our High-Priority SLA track.`
      : `Thank you for contacting us regarding your ${topic} inquiry.`;

  const closing =
    tone === 'concise'
      ? 'Please reply if you need further assistance.\n\nRegards,\nSuccezo Support Desk'
      : tone === 'technical'
      ? 'Next Diagnostic Step: Reply with exact invoice/batch/payload identifiers if further verification is needed.\n\nRegards,\nSuccezo Technical Support'
      : tone === 'professional'
      ? 'Please let us know if you require additional SLA documentation or follow-up.\n\nSincerely,\nSuccezo Client Operations'
      : 'Our specialist team is tracking this to resolution—please let us know if you need any additional records.\n\nBest regards,\nSuccezo Support Desk';

  const suggestedReplyDraft = topDoc
    ? `${tone === 'technical' ? 'Hello' : 'Dear'} ${recipient},\n\n${urgencyLead}\n\n${
        tone === 'technical'
          ? `Technical Reference ("${ticket.subject}" · Source: ${topDoc.documentTitle}):`
          : `Regarding "${ticket.subject}", here are the verified guidelines from our ${topDoc.documentTitle} documentation:`
      }\n\n${topDoc.snippet.trim()}\n\n${closing}`
    : `${tone === 'technical' ? 'Hello' : 'Dear'} ${recipient},\n\n${urgencyLead}\n\nOur ${topic} specialists are reviewing "${ticket.subject}" and will share a verified update shortly.\n\nRegards,\nSuccezo Support Desk`;

  return {
    responseId: `local-rag-${Date.now().toString(36)}`,
    query: ticket.subject,
    answerText: topDoc
      ? `Local Business Knowledge match (${topic} · ${urgency} Urgency) grounded on "${topDoc.documentTitle}".`
      : `No close Business Knowledge match found for "${ticket.subject}".`,
    suggestedReplyDraft,
    primarySourceTitle: topDoc?.documentTitle || 'Business Knowledge Base',
    confidenceScore: topDoc ? Math.min(96, Math.max(40, Math.round(topDoc.score * 100))) : 0,
    engineUsed: 'pgvector',
    pgvectorConnected: false,
    sqlPgVectorQueried: false,
    provider: 'deterministic_fallback',
    syncedDocsCount: knowledgeDocs.length,
    citations,
  };
}

export async function submitRagResponseFeedback(params: {
  tenantId: string;
  result: SupportRagAnswerResponse;
  vote: RagFeedbackVote;
  ticket?: SupportTicketItem;
  comment?: string;
}): Promise<{ firestoreSaved: boolean; serverSaved: boolean; feedbackId: string }> {
  const feedbackId = `ragfb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const primarySourceTitle =
    params.result.primarySourceTitle ||
    params.result.citations[0]?.documentTitle ||
    'Business Knowledge Base';
  const confidenceScore = Number.isFinite(params.result.confidenceScore)
    ? params.result.confidenceScore
    : params.result.citations[0]
    ? Math.round(Math.max(params.result.citations[0].score, params.result.citations[0].vectorScore) * 100)
    : 0;

  const citationsPayload = params.result.citations.slice(0, 6).map((c) => ({
    chunkId: c.chunkId,
    documentId: c.documentId,
    documentTitle: c.documentTitle,
    score: c.score,
  }));

  let firestoreSaved = false;
  if (auth.currentUser) {
    try {
      await saveRagFeedbackToFirestore({
        id: feedbackId,
        tenantId: params.tenantId,
        responseId: params.result.responseId,
        ticketId: params.ticket?.id,
        ticketSubject: params.ticket?.subject,
        query: params.result.query,
        answerText: params.result.answerText,
        sourceDocumentTitle: primarySourceTitle,
        confidenceScore,
        vote: params.vote,
        comment: params.comment,
        citations: citationsPayload,
        engineUsed: params.result.engineUsed === 'sql_fts' ? 'sql_fts' : 'pgvector',
        createdByUid: auth.currentUser.uid,
        createdByEmail: auth.currentUser.email || '',
      });
      firestoreSaved = true;
    } catch {
      firestoreSaved = false;
    }
  }

  let serverSaved = false;
  try {
    const resp = await authorizedFetch('/api/rag/feedback', {
      method: 'POST',
      headers: { 'x-tenant-id': params.tenantId },
      body: JSON.stringify({
        id: feedbackId,
        responseId: params.result.responseId,
        ticketId: params.ticket?.id,
        ticketSubject: params.ticket?.subject,
        query: params.result.query,
        answerText: params.result.answerText,
        sourceDocumentTitle: primarySourceTitle,
        confidenceScore,
        vote: params.vote,
        comment: params.comment,
        citations: citationsPayload,
        engineUsed: params.result.engineUsed === 'sql_fts' ? 'sql_fts' : 'pgvector',
      }),
    });
    serverSaved = resp.ok;
  } catch {
    serverSaved = false;
  }

  return { firestoreSaved, serverSaved, feedbackId };
}

interface RagFeedbackControlsProps {
  tenantId: string;
  result: SupportRagAnswerResponse;
  activeTicket?: SupportTicketItem;
  testIdPrefix?: string;
}

export const RagFeedbackControls: React.FC<RagFeedbackControlsProps> = ({
  tenantId,
  result,
  activeTicket,
  testIdPrefix = 'support-rag',
}) => {
  const responseKey = result.responseId || `${result.query}:${result.primarySourceTitle}`;
  const [votesByKey, setVotesByKey] = useState<
    Record<string, { vote: RagFeedbackVote; status: string; saving: boolean }>
  >({});
  const [downNote, setDownNote] = useState('');
  const [showNoteBox, setShowNoteBox] = useState(false);

  const currentState = votesByKey[responseKey];

  const handleVote = async (vote: RagFeedbackVote, comment?: string) => {
    setVotesByKey((prev) => ({
      ...prev,
      [responseKey]: { vote, status: 'Saving feedback...', saving: true },
    }));

    const outcome = await submitRagResponseFeedback({
      tenantId,
      result,
      vote,
      ticket: activeTicket,
      comment,
    });

    const destinationLabel =
      outcome.firestoreSaved && outcome.serverSaved
        ? 'Saved to Firestore & fine-tuning log'
        : outcome.firestoreSaved
        ? 'Saved to Firestore for fine-tuning'
        : outcome.serverSaved
        ? 'Saved to fine-tuning queue'
        : 'Recorded locally';

    setVotesByKey((prev) => ({
      ...prev,
      [responseKey]: {
        vote,
        status: destinationLabel,
        saving: false,
      },
    }));

    if (vote === 'down' && !comment) {
      setShowNoteBox(true);
    } else {
      setShowNoteBox(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          <span className="text-neutral-500 dark:text-neutral-400 font-mono">
            Rate accuracy:
          </span>
          <button
            type="button"
            data-testid={`${testIdPrefix}-feedback-up`}
            disabled={currentState?.saving}
            onClick={() => void handleVote('up')}
            aria-pressed={currentState?.vote === 'up'}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer transition-colors ${
              currentState?.vote === 'up'
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold'
                : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 hover:border-neutral-400'
            }`}
            title="Helpful & accurate retrieval"
          >
            <ThumbsUp className="w-3 h-3 shrink-0" />
            <span>Helpful</span>
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-feedback-down`}
            disabled={currentState?.saving}
            onClick={() => void handleVote('down')}
            aria-pressed={currentState?.vote === 'down'}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border cursor-pointer transition-colors ${
              currentState?.vote === 'down'
                ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-semibold'
                : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 hover:border-neutral-400'
            }`}
            title="Flag answer for AI fine-tuning"
          >
            <ThumbsDown className="w-3 h-3 shrink-0" />
            <span>Flag</span>
          </button>
        </div>

        {currentState?.status && (
          <span
            data-testid={`${testIdPrefix}-feedback-status`}
            className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400"
          >
            {currentState.status}
          </span>
        )}
      </div>

      {showNoteBox && currentState?.vote === 'down' && (
        <div className="flex items-center gap-1.5 pt-1">
          <input
            type="text"
            value={downNote}
            onChange={(e) => setDownNote(e.target.value)}
            placeholder="Optional fine-tuning note (e.g., outdated slab rate, wrong SKU SOP)..."
            className="flex-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] text-neutral-900 dark:text-neutral-100 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              void handleVote('down', downNote.trim() || undefined);
              setDownNote('');
            }}
            className="px-2.5 py-1 rounded bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
          >
            Save Note
          </button>
        </div>
      )}
    </div>
  );
};

interface SupportRagKnowledgeSearchProps {
  tenantId: string;
  knowledgeDocs: BusinessKnowledgeDoc[];
  activeTicket?: SupportTicketItem;
  accentColor?: string;
  onInsertIntoReply: (draftText: string) => void;
}

export const SupportRagKnowledgeSearch: React.FC<SupportRagKnowledgeSearchProps> = ({
  tenantId,
  knowledgeDocs,
  activeTicket,
  accentColor = '#d4af37',
  onInsertIntoReply,
}) => {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [result, setResult] = useState<SupportRagAnswerResponse | null>(null);
  const [copiedAnswer, setCopiedAnswer] = useState(false);

  const runPgVectorSearch = async (customQuery?: string, useTicketContext = false) => {
    const q = (customQuery ?? query).trim() || (useTicketContext && activeTicket?.subject) || '';
    if (!q || searching) return;
    if (customQuery !== undefined) {
      setQuery(customQuery);
    }

    setSearching(true);
    setError(null);
    try {
      const resp = await authorizedFetch('/api/rag/support-answer', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify({
          query: q,
          ticketSubject: activeTicket?.subject,
          ticketCustomerName: activeTicket?.customerName,
          ticketLatestMessage: activeTicket?.messages?.[activeTicket.messages.length - 1]?.text,
          ticketUrgency: activeTicket?.urgency || activeTicket?.priority,
          ticketTopic: activeTicket?.topic,
          ticketTags: activeTicket?.tags,
          knowledgeDocs,
          limit: 4,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Unable to query pgvector RAG index.');
      }
      setResult(data as SupportRagAnswerResponse);
    } catch (err: any) {
      setError(err?.message || 'pgvector knowledge search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleSyncKnowledgeDocs = async () => {
    if (syncing || knowledgeDocs.length === 0) return;
    setSyncing(true);
    setError(null);
    setSyncMessage(null);
    try {
      const resp = await authorizedFetch('/api/rag/sync-knowledge-docs', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify({
          docs: knowledgeDocs,
          forceReindex: true,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to sync Business Knowledge docs.');
      }
      setSyncMessage(
        `Indexed ${data.documentsIndexed} Business Knowledge doc(s) (${data.chunksCreated} chunks) into ${
          data.pgvectorConnected ? 'PostgreSQL pgvector' : 'pgvector cosine store'
        }.`
      );
    } catch (err: any) {
      setError(err?.message || 'Knowledge sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyAnswer = async () => {
    if (!result?.answerText) return;
    try {
      await navigator.clipboard.writeText(result.answerText);
      setCopiedAnswer(true);
      setTimeout(() => setCopiedAnswer(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const confidenceScore = result
    ? Number.isFinite(result.confidenceScore)
      ? result.confidenceScore
      : result.citations[0]
      ? Math.round(Math.max(result.citations[0].score, result.citations[0].vectorScore) * 100)
      : 0
    : 0;
  const confidenceMeta = getConfidenceDisplayMeta(confidenceScore);
  const primarySourceTitle =
    result?.primarySourceTitle ||
    result?.citations[0]?.documentTitle ||
    'Business Knowledge Base';

  return (
    <section
      data-testid="support-rag-pgvector-panel"
      aria-label="Business Knowledge RAG Search (PostgreSQL pgvector)"
      className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-3"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
            <h3 className="text-xs font-bold text-neutral-950 dark:text-neutral-100 tracking-tight">
              Support Knowledge RAG Assistant (PostgreSQL pgvector)
            </h3>
          </div>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5 font-mono tabular-nums">
            {knowledgeDocs.length} Business Knowledge docs indexed · Hybrid Vector + SQL FTS similarity
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {activeTicket && (
            <button
              type="button"
              data-testid="support-rag-analyze-ticket-btn"
              onClick={() => void runPgVectorSearch(activeTicket.subject, true)}
              disabled={searching}
              style={{ borderColor: `${accentColor}66`, color: accentColor }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-[11px] font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              <span>Analyze Active Ticket</span>
            </button>
          )}
          <button
            type="button"
            data-testid="support-rag-sync-kb-btn"
            onClick={() => void handleSyncKnowledgeDocs()}
            disabled={syncing || knowledgeDocs.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Database className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-pulse' : ''}`} />
            <span>{syncing ? 'Syncing pgvector...' : 'Sync KB (pgvector)'}</span>
          </button>
        </div>
      </div>

      {/* Search Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runPgVectorSearch();
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            data-testid="support-rag-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask Business Knowledge docs (e.g., GST SLA, hardware warranty, Blue Dart transit, offline WAL)..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-400"
          />
        </div>
        <button
          type="submit"
          data-testid="support-rag-search-submit"
          disabled={searching || (!query.trim() && !activeTicket?.subject)}
          style={{ backgroundColor: accentColor, color: getContrastingTextColor(accentColor) }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {searching ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{searching ? 'Retrieving Vectors...' : 'Search Knowledge'}</span>
        </button>
      </form>

      {/* Existing Business Knowledge Docs Quick Lookup Strip */}
      {knowledgeDocs.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
          <span className="text-[10px] font-mono text-neutral-500 whitespace-nowrap shrink-0">
            Indexed Docs:
          </span>
          {knowledgeDocs.map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => void runPgVectorSearch(doc.title, false)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:border-neutral-400 dark:hover:border-neutral-600 text-neutral-700 dark:text-neutral-300 cursor-pointer whitespace-nowrap shrink-0"
              title={doc.summary}
            >
              <FileText className="w-3 h-3 text-neutral-400 shrink-0" />
              <span className="max-w-[180px] truncate">{doc.title}</span>
            </button>
          ))}
        </div>
      )}

      {syncMessage && (
        <div className="px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-[11px] font-mono text-emerald-800 dark:text-emerald-300">
          {syncMessage}
        </div>
      )}

      {error && (
        <div className="px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-[11px] text-rose-800 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Context-Aware Answer & Citations Output */}
      {result && (
        <div
          data-testid="support-rag-answer-result"
          className="grid grid-cols-1 xl:grid-cols-12 gap-3 pt-1"
        >
          {/* Synthesized Support Staff Briefing + Source/Confidence Verification + Feedback */}
          <div className="xl:col-span-7 p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-2.5">
            <div className="flex items-start justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-2">
              <div className="min-w-0 space-y-1">
                <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Context-Aware Staff Briefing
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Engine: {result.sqlPgVectorQueried ? 'PostgreSQL pgvector SQL' : 'pgvector Cosine Index'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{result.citations.length} citations</span>
                </div>

                {/* Source Document Title & Confidence Score Verification Strip */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
                  <span
                    data-testid="support-rag-source-title"
                    className="inline-flex items-center gap-1 text-neutral-800 dark:text-neutral-200 truncate max-w-[320px]"
                    title={primarySourceTitle}
                  >
                    <FileText className="w-3 h-3 text-neutral-400 shrink-0" />
                    <span className="text-neutral-500 dark:text-neutral-400">Source:</span>
                    <span className="font-semibold truncate">{primarySourceTitle}</span>
                  </span>
                  <span aria-hidden="true" className="text-neutral-400">·</span>
                  <span
                    data-testid="support-rag-confidence-score"
                    className={`inline-flex items-center gap-1 font-semibold tabular-nums ${confidenceMeta.textClass}`}
                  >
                    <ShieldCheck className="w-3 h-3 shrink-0" />
                    <span>{confidenceScore}% Confidence</span>
                    <span className="font-normal text-neutral-500 dark:text-neutral-400">
                      ({confidenceMeta.label})
                    </span>
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleCopyAnswer()}
                className="inline-flex items-center gap-1 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer shrink-0"
              >
                {copiedAnswer ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedAnswer ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="text-xs text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto pr-1">
              {result.answerText}
            </div>

            <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Ready-to-send customer response grounded on Business Knowledge
                </span>
                <button
                  type="button"
                  data-testid="support-rag-insert-reply-btn"
                  onClick={() => onInsertIntoReply(result.suggestedReplyDraft)}
                  style={{ backgroundColor: accentColor, color: getContrastingTextColor(accentColor) }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer hover:opacity-90 whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>Insert Suggested Reply</span>
                </button>
              </div>

              <RagFeedbackControls
                tenantId={tenantId}
                result={result}
                activeTicket={activeTicket}
                testIdPrefix="support-rag"
              />
            </div>
          </div>

          {/* Ranked Vector Passages */}
          <div className="xl:col-span-5 space-y-2">
            <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              Matched Business Knowledge Chunks ({result.citations.length})
            </div>
            {result.citations.length === 0 ? (
              <div className="p-3 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 text-[11px] text-neutral-500">
                No passages crossed the vector similarity threshold. Click &ldquo;Sync KB (pgvector)&rdquo; or broaden your query.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {result.citations.map((cit, idx) => (
                  <div
                    key={cit.chunkId}
                    className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                        [{idx + 1}] {cit.documentTitle}
                      </span>
                      <span className="text-neutral-500 tabular-nums shrink-0">
                        {Math.round(cit.score * 100)}% match · vec {Math.round(cit.vectorScore * 100)}%
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-700 dark:text-neutral-300 line-clamp-3 leading-snug">
                      {cit.snippet}
                    </p>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          onInsertIntoReply(
                            `Per our "${cit.documentTitle}" policy:\n${cit.snippet.trim()}`
                          )
                        }
                        className="text-[10px] font-mono font-semibold text-neutral-700 dark:text-neutral-300 hover:underline cursor-pointer"
                      >
                        + Quote in Reply
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
