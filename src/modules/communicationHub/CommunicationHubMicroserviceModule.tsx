import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  GitMerge,
  Inbox,
  Link2,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Star,
  Users,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type { ModuleServiceId } from '../moduleRegistry';

type CommTabId = 'inbox' | 'queues_agents' | 'identity_qa' | 'sla_analytics';

interface CommunicationHubMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const CommunicationHubMicroserviceModule: React.FC<CommunicationHubMicroserviceModuleProps> = ({
  tenantId = 'default-workspace',
  enabledSubmodules,
  onNavigateModule,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<CommTabId>('inbox');
  const [busy, setBusy] = useState(false);

  // Inbox filters & selection
  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState('all');
  const [selectedConvId, setSelectedConvId] = useState<string>('');
  const [composerBody, setComposerBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [attachmentName, setAttachmentName] = useState('');
  const [newTag, setNewTag] = useState('');
  const [csatScore, setCsatScore] = useState<number>(5);

  // New conversation form
  const [newSubject, setNewSubject] = useState('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newChannel, setNewChannel] = useState('web_chat');
  const [newBody, setNewBody] = useState('');

  // Business hours & retention
  const [awayMessage, setAwayMessage] = useState('');
  const [retentionDays, setRetentionDays] = useState(365);

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 5500);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      if (channelFilter !== 'all') qs.set('channel', channelFilter);
      const res = await authorizedFetch(`/api/services/communication-hub/overview?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Communication-Hub.');
      setData(json);
      setAwayMessage(json.businessHours?.awayMessage || '');
      setRetentionDays(json.businessHours?.retentionDays || 365);
      if (json.conversations?.length > 0) {
        setSelectedConvId((prev) =>
          json.conversations.some((c: any) => c.id === prev) ? prev : json.conversations[0].id
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Communication-Hub service.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, channelFilter]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, tenantId]);

  const mutate = async (url: string, method: string, body?: unknown, successMsg?: string) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Communication-Hub operation failed.');
      if (successMsg) showNotice(successMsg);
      await loadOverview();
      return json;
    } catch (err: any) {
      showNotice(err?.message || 'Operation failed.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const activeConv = data?.conversations?.find((c: any) => c.id === selectedConvId) || data?.conversations?.[0];
  const activeAssist = activeConv ? data?.deterministicAssistByThread?.[activeConv.id] : null;

  const tabs: Array<{ id: CommTabId; label: string; sub: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'inbox', label: 'Unified 2-Way Inbox', sub: 'commhub.inbox', icon: Inbox },
    { id: 'queues_agents', label: 'Queues, Presence & Workloads', sub: 'commhub.queues_presence', icon: Users },
    { id: 'identity_qa', label: 'Identity Resolution & QA', sub: 'commhub.inbox', icon: GitMerge },
    { id: 'sla_analytics', label: 'SLAs, Analytics & Sync Recovery', sub: 'commhub.sla_csat', icon: BarChart3 },
  ];
  const visibleTabs = tabs.filter((t) => isSubEnabled(t.sub));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Module 18 · Unified Two-Way Communication-Hub · Deterministic Rule-Assist Engine · {tenantId}
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Omnichannel Inbox, Identity Resolution &amp; Service Operations
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
            Two-way email, web chat, messaging, social, and voice workspace with queue routing, agent presence, internal notes, canned replies, CRM/Case/Order/Booking links, confidence-based identity merge/unmerge, deterministic rule-based replies &amp; source-cited summaries, redaction, and sync recovery.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onNavigateModule && (
            <button
              type="button"
              onClick={() => onNavigateModule('notifications')}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Notifications Alerts
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {data?.analytics && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Open Conversations</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {data.analytics.openConversations}
            </div>
            <div className="text-[11px] text-slate-500">{data.analytics.totalConversations} total</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Escalated Threads</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-1">
              {data.analytics.escalatedCount}
            </div>
            <div className="text-[11px] text-slate-500">{data.analytics.slaBreaches} SLA breaches</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Average CSAT</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {data.analytics.averageCsat || '—'} / 5
            </div>
            <div className="text-[11px] text-slate-500">{data.analytics.csatResponses} ratings</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Identity Matches</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
              {data.identityMatchCandidates.length}
            </div>
            <div className="text-[11px] text-slate-500">{data.identities.length} profiles</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">QA Samples</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {data.qualitySamples.length}
            </div>
            <div className="text-[11px] text-slate-500">Supervisor rubric</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Assist Engine</div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1.5">
              Deterministic Rules
            </div>
            <div className="text-[11px] text-slate-500">Zero external LLM</div>
          </div>
        </div>
      )}

      {notice && (
        <div className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Unified 2-Way Omnichannel Inbox + Deterministic Rule-Assist Rail */}
      {activeTab === 'inbox' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          {/* Left Pane: Search, Filters & Thread List */}
          <section className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  placeholder="Search threads..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="all">All</option>
                <option value="email">Email</option>
                <option value="web_chat">Chat</option>
                <option value="messaging">Messaging</option>
                <option value="social">Social</option>
                <option value="voice">Voice</option>
              </select>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
              {data.conversations.map((c: any) => {
                const selected = activeConv?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedConvId(c.id)}
                    className={`w-full text-left py-2.5 px-2 rounded-lg transition-colors cursor-pointer space-y-0.5 ${
                      selected ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-semibold text-[#FF6B1A]">{c.threadNumber}</span>
                      <span className="text-[11px] text-slate-500">{c.channel}</span>
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{c.customerDisplayName}</div>
                    <div className="text-slate-600 dark:text-slate-400 truncate">{c.subject}</div>
                    <div className="text-[11px] text-slate-500">
                      {c.status} · {c.priority} {c.escalated ? '· Escalated' : ''}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quick Inbound Thread Creator */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newSubject.trim() || !newBody.trim()) return;
                void mutate(
                  '/api/services/communication-hub/conversations',
                  'POST',
                  { subject: newSubject, customerDisplayName: newCustomerName || 'New Customer', channel: newChannel, body: newBody },
                  'Created new omnichannel conversation.'
                ).then((ok) => {
                  if (ok) {
                    setNewSubject('');
                    setNewCustomerName('');
                    setNewBody('');
                  }
                });
              }}
              className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className="font-semibold text-slate-700 dark:text-slate-300">Log Inbound Thread</div>
              <input type="text" placeholder="Customer name" value={newCustomerName} onChange={(e) => setNewCustomerName(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <div className="flex gap-1.5">
                <input type="text" placeholder="Subject" value={newSubject} onChange={(e) => setNewSubject(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <select value={newChannel} onChange={(e) => setNewChannel(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="web_chat">Chat</option>
                  <option value="email">Email</option>
                  <option value="messaging">Messaging</option>
                  <option value="social">Social</option>
                  <option value="voice">Voice</option>
                </select>
              </div>
              <input type="text" placeholder="Customer message..." value={newBody} onChange={(e) => setNewBody(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="submit" disabled={busy} className="w-full px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer">
                Create Thread
              </button>
            </form>
          </section>

          {/* Center Pane: 2-Way Timeline, Internal Notes, Canned Replies, Attachments & Redaction */}
          <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between space-y-4">
            {activeConv ? (
              <>
                <div className="space-y-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">{activeConv.subject}</div>
                      <div className="text-[11px] text-slate-500">
                        {activeConv.threadNumber} · {activeConv.customerDisplayName} ({activeConv.customerHandle}) · Tags: {activeConv.tags.join(', ') || 'none'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void mutate(`/api/services/communication-hub/conversations/${activeConv.id}/escalate`, 'POST', { reason: 'Agent escalated thread for supervisor review' }, `Escalated ${activeConv.threadNumber} & notified Alerts.`)}
                        className="text-rose-700 dark:text-rose-400 font-semibold hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Escalate
                      </button>
                      <select
                        value={activeConv.assignedAgentId || ''}
                        onChange={(e) =>
                          void mutate(`/api/services/communication-hub/conversations/${activeConv.id}/transfer`, 'POST', { assignedAgentId: e.target.value }, `Transferred ${activeConv.threadNumber}.`)
                        }
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                      >
                        {data.agents.map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Messages */}
                <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  {activeConv.messages.map((m: any) => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-lg border text-xs space-y-1 ${
                        m.isInternalNote
                          ? 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30'
                          : m.senderType === 'customer'
                            ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          <strong className="text-slate-900 dark:text-slate-100">{m.senderName}</strong>
                          {m.isInternalNote ? ' · Internal Note' : ''} · <span className="font-mono">{m.id}</span>
                        </span>
                        {!m.redacted && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void mutate(`/api/services/communication-hub/conversations/${activeConv.id}/messages/${m.id}/redact`, 'POST', {}, `Redacted sensitive data in ${m.id}.`)}
                            className="text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            Redact PII
                          </button>
                        )}
                      </div>
                      <div className="text-slate-800 dark:text-slate-200">{m.body}</div>
                      {m.attachments?.length > 0 && (
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Paperclip className="w-3 h-3" />
                          {m.attachments.map((a: any) => `${a.fileName} (${a.sizeKb} KB)`).join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Composer + Canned Replies + Tags */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input type="checkbox" checked={isInternalNote} onChange={(e) => setIsInternalNote(e.target.checked)} className="accent-[#FF6B1A]" />
                        <span>Internal Note</span>
                      </label>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const can = data.cannedResponses.find((c: any) => c.id === e.target.value);
                          if (can) setComposerBody(can.body.replace(/\{\{customer_name\}\}/g, activeConv.customerDisplayName.split(' ')[0]).replace(/\{\{reference\}\}/g, activeConv.threadNumber));
                        }}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="">Insert Canned Response...</option>
                        {data.cannedResponses.map((c: any) => <option key={c.id} value={c.id}>{c.shortcut} · {c.title}</option>)}
                      </select>
                    </div>
                    <input
                      type="text"
                      placeholder="Attach filename (optional)"
                      value={attachmentName}
                      onChange={(e) => setAttachmentName(e.target.value)}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 w-44"
                    />
                  </div>
                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      placeholder={isInternalNote ? 'Write internal team note...' : 'Write two-way reply to customer...'}
                      value={composerBody}
                      onChange={(e) => setComposerBody(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={busy || !composerBody.trim()}
                      onClick={() =>
                        void mutate(
                          `/api/services/communication-hub/conversations/${activeConv.id}/messages`,
                          'POST',
                          { body: composerBody, isInternalNote, attachmentFileName: attachmentName },
                          isInternalNote ? 'Posted internal collaboration note.' : 'Sent two-way customer reply.'
                        ).then((ok) => {
                          if (ok) {
                            setComposerBody('');
                            setAttachmentName('');
                          }
                        })
                      }
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap self-end"
                    >
                      <Send className="w-3.5 h-3.5" /> Send
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-slate-500">Select a conversation to inspect messages.</div>
            )}
          </section>

          {/* Right Pane: CRM/Case/Order/Booking Context + Deterministic Rule-Based Assist & Cited Summary */}
          <section className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            {activeConv && activeAssist && (
              <>
                <div className="space-y-1.5 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[#FF6B1A]" />
                    <span>Linked CRM, Case, Order &amp; Booking Context</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono space-y-0.5">
                    <div>CRM: {activeConv.linkedContext.crmCustomerId || 'Unlinked'} {activeConv.linkedContext.crmAccountName ? `(${activeConv.linkedContext.crmAccountName})` : ''}</div>
                    <div>Case: {activeConv.linkedContext.caseId || 'Unlinked'} · Order: {activeConv.linkedContext.orderId || 'Unlinked'} · Booking: {activeConv.linkedContext.bookingCode || 'Unlinked'}</div>
                  </div>
                  <div className="flex gap-1.5 pt-1">
                    <input type="text" placeholder="Add tag..." value={newTag} onChange={(e) => setNewTag(e.target.value)} className="flex-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                    <button
                      type="button"
                      disabled={busy || !newTag.trim()}
                      onClick={() => void mutate(`/api/services/communication-hub/conversations/${activeConv.id}/tags`, 'POST', { tag: newTag }, `Added tag "${newTag}".`).then((ok) => ok && setNewTag(''))}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Tag
                    </button>
                  </div>
                </div>

                {/* Deterministic Intent, Routing & Escalation Detection */}
                <div className="space-y-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Deterministic Rule-Assist &amp; Routing
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400">
                      {activeAssist.intentConfidence}% match
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    Intent: <strong className="font-mono">{activeAssist.detectedIntent}</strong> · Route to <strong>{activeAssist.recommendedQueueLabel}</strong>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void mutate(`/api/services/communication-hub/conversations/${activeConv.id}/transfer`, 'POST', { queueId: activeAssist.recommendedQueueId }, `Applied deterministic routing to ${activeAssist.recommendedQueueLabel}.`)}
                    className="text-[11px] font-semibold text-[#FF6B1A] hover:underline cursor-pointer"
                  >
                    Apply Recommended Queue Route
                  </button>
                  {activeAssist.escalationDetected && (
                    <div className="text-[11px] text-rose-700 dark:text-rose-400 space-y-0.5">
                      <div className="font-semibold flex items-center gap-1"><ShieldAlert className="w-3.5 h-3.5" /> Escalation Signals Detected</div>
                      {activeAssist.escalationSignals.map((sig: string, i: number) => <div key={i}>· {sig}</div>)}
                    </div>
                  )}
                </div>

                {/* Deterministic Reply Suggestions */}
                <div className="space-y-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">Rule-Based Reply Suggestions</div>
                  {activeAssist.replySuggestions.map((sug: any) => (
                    <div key={sug.id} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-slate-700 dark:text-slate-300">{sug.label}</span>
                        <button
                          type="button"
                          onClick={() => setComposerBody(sug.draft)}
                          className="text-[#FF6B1A] font-semibold hover:underline cursor-pointer"
                        >
                          Use Draft
                        </button>
                      </div>
                      <div className="text-[11px] text-slate-500 line-clamp-2">{sug.draft}</div>
                    </div>
                  ))}
                </div>

                {/* Cited Extractive Conversation Summary */}
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Cited Summary (Source Message References)
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">{activeAssist.citedSummary.overview}</div>
                  <div className="space-y-1 pt-1">
                    {activeAssist.citedSummary.keyPoints.map((kp: any) => (
                      <div key={kp.sourceMessageId} className="text-[11px] text-slate-700 dark:text-slate-300">
                        <span className="font-mono text-[#FF6B1A] mr-1">[{kp.sourceMessageId}]</span>
                        {kp.point}
                      </div>
                    ))}
                  </div>
                </div>

                {/* CSAT Collection */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                    <Star className="w-3.5 h-3.5 text-amber-500" /> Record CSAT
                  </span>
                  <div className="flex items-center gap-1.5">
                    <select value={csatScore} onChange={(e) => setCsatScore(Number(e.target.value))} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                      {[5, 4, 3, 2, 1].map((s) => <option key={s} value={s}>{s} / 5</option>)}
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void mutate(`/api/services/communication-hub/conversations/${activeConv.id}/csat`, 'POST', { score: csatScore }, `Captured CSAT ${csatScore}/5 for ${activeConv.threadNumber}.`)}
                      className="px-2.5 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Tab 2: Queues, Agent Presence, Workloads & Business Hours */}
      {activeTab === 'queues_agents' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Agent Presence &amp; Live Workload Dashboard
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.analytics.agentWorkloads.map((w: any) => (
                <div key={w.agentId} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {w.name} · <span className="text-slate-500 font-normal">{w.role}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Load {w.activeThreads}/{w.maxConcurrentThreads} ({w.utilizationPercent}%) · Escalated {w.escalatedThreads}
                    </div>
                  </div>
                  <select
                    value={w.presence}
                    disabled={busy}
                    onChange={(e) => void mutate(`/api/services/communication-hub/agents/${w.agentId}/presence`, 'PATCH', { presence: e.target.value }, `Updated ${w.name} presence to ${e.target.value}.`)}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="online">online</option>
                    <option value="busy">busy</option>
                    <option value="away">away</option>
                    <option value="offline">offline</option>
                  </select>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#FF6B1A]" />
              <span>Business Hours, Away Message &amp; Retention Controls</span>
            </h3>
            <div className="text-slate-600 dark:text-slate-400">
              Current state: <strong>{data.businessHoursStatus.isWithinBusinessHours ? 'Open' : 'After-Hours Away'}</strong> · {data.businessHoursStatus.activeBanner}
            </div>
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-slate-500">Away Message</span>
                <textarea rows={2} value={awayMessage} onChange={(e) => setAwayMessage(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Message Retention Days</span>
                <input type="number" min={30} max={2555} value={retentionDays} onChange={(e) => setRetentionDays(Number(e.target.value))} className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void mutate('/api/services/communication-hub/business-hours', 'PUT', { awayMessage, retentionDays }, 'Saved business hours, away message, and retention policy.')}
                className="px-3.5 py-2 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer"
              >
                Save Availability &amp; Retention
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Tab 3: Omnichannel Identity Resolution (Confidence Matching + Merge/Unmerge) & Quality Sampling */}
      {activeTab === 'identity_qa' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Omnichannel Identity Resolution &amp; Manual Merge / Unmerge
            </h3>
            {data.identityMatchCandidates.length > 0 && (
              <div className="space-y-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="font-semibold text-amber-700 dark:text-amber-400">
                  Confidence-Scored Merge Candidates ({data.identityMatchCandidates.length})
                </div>
                {data.identityMatchCandidates.map((cand: any, i: number) => (
                  <div key={i} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {cand.primaryName} ↔ {cand.duplicateName} · <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{cand.confidenceScore}%</span>
                      </div>
                      <div className="text-[11px] text-slate-500">{cand.matchReasons.join(' · ')}</div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void mutate('/api/services/communication-hub/identities/merge', 'POST', { primaryId: cand.primaryId, duplicateId: cand.duplicateId, confidenceScore: cand.confidenceScore }, `Merged ${cand.duplicateName} into ${cand.primaryName}.`)}
                      className="px-3 py-1 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer"
                    >
                      Merge
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.identities.map((id: any) => (
                <div key={id.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{id.canonicalName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {id.primaryEmail || '—'} · {id.primaryPhone || '—'} · Handles: {id.socialHandles.join(', ')}
                    </div>
                  </div>
                  {id.mergedFromIds?.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void mutate(`/api/services/communication-hub/identities/${id.id}/unmerge`, 'POST', {}, `Unmerged last linked identity from ${id.canonicalName}.`)}
                      className="text-amber-700 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                    >
                      Unmerge Last
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Quality Review Sampling</h3>
              <button
                type="button"
                disabled={busy || !activeConv}
                onClick={() => void mutate('/api/services/communication-hub/quality-samples', 'POST', { conversationId: activeConv?.id, rubricScore: 92 }, 'Sampled active conversation for QA review.')}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap"
              >
                Sample Active Thread
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.qualitySamples.map((s: any) => (
                <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 font-mono">{s.threadNumber} · Score {s.rubricScore}/100</div>
                    <div className="text-slate-500">{s.notes}</div>
                  </div>
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">{s.status}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab 4: Queue/Channel/Reason Analytics, Provider Callbacks & Partial Sync Recovery */}
      {activeTab === 'sla_analytics' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Queue, Channel &amp; Reason Analytics
            </h3>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300">By Channel</div>
                {Object.entries(data.analytics.byChannel).map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-slate-500">{k}</span>
                    <span className="font-mono tabular-nums font-semibold">{String(v)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300">By Queue</div>
                {Object.entries(data.analytics.byQueue).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-slate-500 truncate">{k}</span>
                    <span className="font-mono tabular-nums font-semibold">{String(v)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="font-semibold text-slate-700 dark:text-slate-300">By Reason Tag</div>
                {Object.entries(data.analytics.byTagReason).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-slate-500 truncate">{k}</span>
                    <span className="font-mono tabular-nums font-semibold">{String(v)}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Provider Callbacks &amp; Partial Synchronization Recovery</span>
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.providerCallbacks.map((cb: any) => (
                <div key={cb.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 font-mono">
                      {cb.provider} · {cb.eventType} ({cb.cursorCheckpoint})
                    </div>
                    <div className="text-slate-500">{cb.detail}</div>
                  </div>
                  {cb.status !== 'processed' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void mutate(`/api/services/communication-hub/callbacks/${cb.id}/recover`, 'POST', {}, `Recovered partial sync checkpoint ${cb.cursorCheckpoint}.`)}
                      className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Recover Sync
                    </button>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Synced</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
