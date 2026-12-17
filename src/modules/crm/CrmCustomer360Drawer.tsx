import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Megaphone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type {
  CrmAccount360Dossier,
  CrmActivityKind,
  CrmCampaignChannel,
  CrmCampaignStatus,
  CrmContactRole,
  CrmNextBestAction,
} from './crmTypes';

interface CrmCustomer360DrawerProps {
  tenantId: string;
  accountId: string;
  onClose: () => void;
  onMutated: () => Promise<void> | void;
  onNotify: (tone: 'success' | 'error' | 'warning', message: string) => void;
}

type DossierSection = 'intelligence' | 'contacts' | 'activities' | 'campaigns' | 'visibility' | 'timeline';

export const CrmCustomer360Drawer: React.FC<CrmCustomer360DrawerProps> = ({
  tenantId,
  accountId,
  onClose,
  onMutated,
  onNotify,
}) => {
  const [dossier, setDossier] = useState<CrmAccount360Dossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<DossierSection>('intelligence');
  const [windowDays, setWindowDays] = useState<number>(30);
  const [includeRestricted, setIncludeRestricted] = useState<boolean>(false);

  // Add Contact state
  const [contactForm, setContactForm] = useState({
    fullName: '',
    title: '',
    role: 'decision_maker' as CrmContactRole,
    email: '',
    phone: '',
    isPrimary: false,
  });

  // Add Activity / Reminder state
  const [activityForm, setActivityForm] = useState({
    kind: 'call' as CrmActivityKind,
    subject: '',
    summary: '',
    dueAt: '',
    sentiment: 'neutral' as 'positive' | 'neutral' | 'negative',
    restricted: false,
  });

  // Enroll Campaign Membership state
  const [campaignForm, setCampaignForm] = useState({
    campaignName: '',
    channel: 'email' as CrmCampaignChannel,
    status: 'active' as CrmCampaignStatus,
  });

  const loadDossier = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authorizedFetch(
        `/api/services/crm/accounts/${accountId}/360?windowDays=${windowDays}&includeRestricted=${includeRestricted}`,
        { headers: { 'X-Tenant-ID': tenantId } }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify('error', data?.error || 'Failed to load Customer 360 dossier.');
        return;
      }
      setDossier(data as CrmAccount360Dossier);
    } catch {
      onNotify('error', 'Network error while loading Customer 360 dossier.');
    } finally {
      setLoading(false);
    }
  }, [accountId, includeRestricted, onNotify, tenantId, windowDays]);

  useEffect(() => {
    void loadDossier();
  }, [loadDossier]);

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.fullName.trim() || !contactForm.email.trim()) return;
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/crm/accounts/${accountId}/contacts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(contactForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify('error', data?.error || 'Unable to add contact.');
        return;
      }
      setContactForm({
        fullName: '',
        title: '',
        role: 'decision_maker',
        email: '',
        phone: '',
        isPrimary: false,
      });
      onNotify('success', `Contact "${data.contact?.fullName}" linked to account.`);
      await loadDossier();
      await onMutated();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteContact = async (contactId: string) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(
        `/api/services/crm/accounts/${accountId}/contacts/${contactId}`,
        { method: 'DELETE', headers: { 'X-Tenant-ID': tenantId } }
      );
      if (!res.ok) {
        onNotify('error', 'Unable to remove contact.');
        return;
      }
      onNotify('success', 'Contact unlinked from account.');
      await loadDossier();
      await onMutated();
    } finally {
      setBusy(false);
    }
  };

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activityForm.subject.trim() && !activityForm.summary.trim()) return;
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/crm/accounts/${accountId}/activities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({
          ...activityForm,
          dueAt: activityForm.dueAt ? new Date(activityForm.dueAt).toISOString() : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify('error', data?.error || 'Unable to log activity.');
        return;
      }
      setActivityForm({
        kind: 'call',
        subject: '',
        summary: '',
        dueAt: '',
        sentiment: 'neutral',
        restricted: false,
      });
      onNotify('success', `Activity "${data.activity?.subject}" recorded.`);
      await loadDossier();
      await onMutated();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActivityStatus = async (activityId: string, currentStatus: 'open' | 'completed') => {
    setBusy(true);
    try {
      const nextStatus = currentStatus === 'open' ? 'completed' : 'open';
      const res = await authorizedFetch(
        `/api/services/crm/accounts/${accountId}/activities/${activityId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (res.ok) {
        await loadDossier();
        await onMutated();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignForm.campaignName.trim()) return;
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/crm/accounts/${accountId}/campaigns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(campaignForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify(res.status === 409 ? 'warning' : 'error', data?.error || 'Unable to enroll campaign membership.');
        return;
      }
      setCampaignForm({ campaignName: '', channel: 'email', status: 'active' });
      onNotify('success', `Recorded campaign membership "${data.membership?.campaignName}".`);
      await loadDossier();
      await onMutated();
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateCampaignStatus = async (membershipId: string, status: CrmCampaignStatus) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(
        `/api/services/crm/accounts/${accountId}/campaigns/${membershipId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({ status }),
        }
      );
      if (res.ok) {
        onNotify('success', `Campaign status updated to ${status}.`);
        await loadDossier();
        await onMutated();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteNba = async (nba: CrmNextBestAction) => {
    setBusy(true);
    try {
      if (nba.actionType === 'assign_owner') {
        const res = await authorizedFetch(`/api/services/crm/accounts/${accountId}/assign`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({ autoAssign: true }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          onNotify('success', `Account routed to ${data.account?.accountOwner} (${data.matchedRuleName || 'Rule'}).`);
        } else {
          onNotify('error', data?.error || 'Auto-assign failed.');
        }
      } else if (nba.actionType === 'renew_consent') {
        const res = await authorizedFetch(`/api/services/crm/accounts/${accountId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({
            consent: { emailOptIn: true, whatsappOptIn: true },
            noteKind: 'consent_update',
            noteSummary: 'Consent renewal verified via Next-Best-Action workflow.',
          }),
        });
        if (res.ok) onNotify('success', 'Email & WhatsApp consent verified and logged.');
      } else if (nba.actionType === 'escalate_case') {
        const targetCase = dossier?.cases.find((c) => c.status !== 'resolved');
        if (targetCase) {
          const res = await authorizedFetch(`/api/services/crm/cases/${targetCase.id}/escalate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
            body: JSON.stringify({ reason: nba.rationale }),
          });
          if (res.ok) onNotify('success', `Escalated ${targetCase.caseNumber} to executive desk.`);
        }
      } else if (nba.actionType === 'add_decision_maker') {
        setSection('contacts');
        setBusy(false);
        return;
      } else {
        const dueDate = new Date(Date.now() + Math.max(1, nba.suggestedDueInDays) * 86400 * 1000).toISOString();
        const res = await authorizedFetch(`/api/services/crm/accounts/${accountId}/activities`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({
            kind: 'reminder',
            subject: nba.title,
            summary: nba.rationale,
            dueAt: dueDate,
          }),
        });
        if (res.ok) onNotify('success', `Scheduled follow-up reminder: "${nba.title}".`);
      }
      await loadDossier();
      await onMutated();
    } finally {
      setBusy(false);
    }
  };

  const account = dossier?.account;
  const intel = account?.intelligence;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
      data-testid="crm-customer-360-drawer"
    >
      <div className="w-full max-w-4xl h-full bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
              <span>{account?.accountCode || 'ACCOUNT'}</span>
              <span>·</span>
              <span className="uppercase">{account?.lifecycleTier?.replace('_', ' ') || 'LOADING'}</span>
              {account?.accountOwner && (
                <>
                  <span>·</span>
                  <span>Owner: {account.accountOwner}</span>
                </>
              )}
            </div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white truncate mt-0.5">
              {account?.companyName || 'Customer 360 Dossier'}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDossier()}
              disabled={loading || busy}
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
              title="Refresh 360 dossier"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
              aria-label="Close Customer 360"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="px-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-5 overflow-x-auto text-xs font-medium">
          {[
            { id: 'intelligence' as const, label: 'Health, Churn & NBA' },
            { id: 'contacts' as const, label: `Contacts (${account?.contacts?.length || 0})` },
            { id: 'activities' as const, label: `Activities (${account?.activities?.length || 0})` },
            { id: 'campaigns' as const, label: `Campaigns (${account?.campaignMemberships?.length || 0})` },
            { id: 'visibility' as const, label: 'Permitted 360 Data' },
            { id: 'timeline' as const, label: 'Controlled Timeline' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`py-2.5 whitespace-nowrap border-b-2 transition-colors ${
                section === tab.id
                  ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading || !dossier || !account ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Loading Customer 360 dossier...
            </div>
          ) : (
            <>
              {/* SECTION 1: Health, Event-Driven Churn Risk & Explainable NBA */}
              {section === 'intelligence' && intel && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
                      <div className="text-[11px] uppercase tracking-wider text-slate-500">
                        Composite Health Score
                      </div>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                          {intel.healthScore}
                        </span>
                        <span className="text-xs font-mono text-slate-500">/ 100</span>
                        <span
                          className={`ml-auto text-xs font-semibold uppercase ${
                            intel.healthStatus === 'healthy'
                              ? 'text-emerald-600'
                              : intel.healthStatus === 'watch'
                                ? 'text-amber-600'
                                : 'text-rose-600'
                          }`}
                        >
                          {intel.healthStatus}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
                      <div className="text-[11px] uppercase tracking-wider text-slate-500">
                        Event-Driven Churn Risk
                      </div>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                          {intel.churnRiskScore}%
                        </span>
                        <span
                          className={`ml-auto text-xs font-semibold uppercase ${
                            intel.churnRisk === 'high'
                              ? 'text-rose-600'
                              : intel.churnRisk === 'medium'
                                ? 'text-amber-600'
                                : 'text-emerald-600'
                          }`}
                        >
                          {intel.churnRisk} risk
                        </span>
                      </div>
                    </div>

                    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
                      <div className="text-[11px] uppercase tracking-wider text-slate-500">
                        Ownership & Territory
                      </div>
                      <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {account.accountOwner || 'Unassigned'}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {account.ownerTeam || 'Relationship Desk'} · {account.territory}
                      </div>
                    </div>
                  </div>

                  {/* Transparent Health Factor Breakdown */}
                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Health Indicator Factor Breakdown
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                      {[
                        { label: 'Engagement', value: intel.healthFactors.engagement, max: 25 },
                        { label: 'Case SLA', value: intel.healthFactors.caseSla, max: 25 },
                        { label: 'Consent', value: intel.healthFactors.consentPosture, max: 20 },
                        { label: 'Relationships', value: intel.healthFactors.relationshipDepth, max: 15 },
                        { label: 'Commercial', value: intel.healthFactors.commercialVitality, max: 15 },
                      ].map((f) => (
                        <div key={f.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-600 dark:text-slate-400">{f.label}</span>
                            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                              {f.value}/{f.max}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-indigo-600 rounded-full"
                              style={{ width: `${Math.round((f.value / f.max) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Recorded Event Churn Drivers */}
                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        Recorded Churn-Risk Drivers
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        {intel.churnDrivers.length} active signal(s)
                      </span>
                    </div>
                    {intel.churnDrivers.length === 0 ? (
                      <div className="text-xs text-emerald-700 dark:text-emerald-400 py-2">
                        No adverse churn signals detected across recorded activities, SLA cases, or consent logs.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {intel.churnDrivers.map((d) => (
                          <div key={d.code} className="py-2 flex items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-medium text-slate-900 dark:text-white">
                                {d.label}
                              </div>
                              <div className="text-xs text-slate-500">{d.evidence}</div>
                            </div>
                            <span
                              className={`text-xs font-mono font-semibold whitespace-nowrap ${
                                d.severity === 'high'
                                  ? 'text-rose-600'
                                  : d.severity === 'medium'
                                    ? 'text-amber-600'
                                    : 'text-slate-500'
                              }`}
                            >
                              +{d.riskPoints} risk
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Explainable Next-Best-Action Suggestions */}
                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      Explainable Next-Best-Action (NBA) Suggestions
                    </div>
                    <div className="space-y-2.5">
                      {intel.nextBestActions.map((nba) => (
                        <div
                          key={nba.id}
                          className="p-3 rounded-md border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-[10px] font-mono font-semibold uppercase ${
                                  nba.priority === 'urgent'
                                    ? 'text-rose-600'
                                    : nba.priority === 'high'
                                      ? 'text-amber-600'
                                      : 'text-indigo-600'
                                }`}
                              >
                                [{nba.priority}]
                              </span>
                              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                {nba.title}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400">{nba.rationale}</p>
                            <div className="text-[11px] font-mono text-slate-500">
                              Triggers: {nba.triggerSignals.join(' · ')}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleExecuteNba(nba)}
                            className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium whitespace-nowrap disabled:opacity-50"
                          >
                            Execute Action
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 2: Multi-Contact Management */}
              {section === 'contacts' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleAddContact}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5" /> Add Stakeholder Contact
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        required
                        placeholder="Full Name *"
                        value={contactForm.fullName}
                        onChange={(e) => setContactForm((p) => ({ ...p, fullName: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      />
                      <input
                        type="email"
                        required
                        placeholder="Email Address *"
                        value={contactForm.email}
                        onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      />
                      <input
                        type="text"
                        placeholder="Phone"
                        value={contactForm.phone}
                        onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      />
                      <input
                        type="text"
                        placeholder="Title (e.g. VP Finance)"
                        value={contactForm.title}
                        onChange={(e) => setContactForm((p) => ({ ...p, title: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      />
                      <select
                        value={contactForm.role}
                        onChange={(e) => setContactForm((p) => ({ ...p, role: e.target.value as CrmContactRole }))}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      >
                        <option value="decision_maker">Decision Maker</option>
                        <option value="sponsor">Executive Sponsor</option>
                        <option value="champion">Champion</option>
                        <option value="billing">Billing Contact</option>
                        <option value="technical">Technical Lead</option>
                        <option value="influencer">Influencer</option>
                      </select>
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-3 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" /> Link Contact
                      </button>
                    </div>
                  </form>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
                    {(account.contacts || []).map((c) => (
                      <div key={c.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                              {c.fullName}
                            </span>
                            <span className="text-[11px] font-mono uppercase text-indigo-600 dark:text-indigo-400">
                              {c.role.replace('_', ' ')}
                            </span>
                            {c.isPrimary && (
                              <span className="text-[10px] font-mono uppercase text-emerald-600">
                                PRIMARY
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            {c.title} · {c.email} {c.phone ? `· ${c.phone}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteContact(c.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600"
                          title="Remove contact"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SECTION 3: Activities, Tasks & Follow-up Reminders */}
              {section === 'activities' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleAddActivity}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <CalendarClock className="w-3.5 h-3.5" /> Record Interaction or Follow-Up Reminder
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={activityForm.kind}
                        onChange={(e) => setActivityForm((p) => ({ ...p, kind: e.target.value as CrmActivityKind }))}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      >
                        <option value="call">Phone Call</option>
                        <option value="meeting">Meeting / QBR</option>
                        <option value="task">Follow-Up Task</option>
                        <option value="reminder">Reminder</option>
                        <option value="email">Email Touchpoint</option>
                        <option value="note">Internal Note</option>
                      </select>
                      <input
                        type="text"
                        required
                        placeholder="Subject *"
                        value={activityForm.subject}
                        onChange={(e) => setActivityForm((p) => ({ ...p, subject: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sm:col-span-2"
                      />
                      <input
                        type="text"
                        placeholder="Summary / outcome notes"
                        value={activityForm.summary}
                        onChange={(e) => setActivityForm((p) => ({ ...p, summary: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sm:col-span-2"
                      />
                      <input
                        type="date"
                        value={activityForm.dueAt}
                        onChange={(e) => setActivityForm((p) => ({ ...p, dueAt: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3 text-xs">
                        <select
                          value={activityForm.sentiment}
                          onChange={(e) =>
                            setActivityForm((p) => ({
                              ...p,
                              sentiment: e.target.value as 'positive' | 'neutral' | 'negative',
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                        >
                          <option value="positive">Sentiment: Positive</option>
                          <option value="neutral">Sentiment: Neutral</option>
                          <option value="negative">Sentiment: Negative (flags churn watch)</option>
                        </select>
                        <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={activityForm.restricted}
                            onChange={(e) => setActivityForm((p) => ({ ...p, restricted: e.target.checked }))}
                          />
                          Mark restricted (redact in standard timeline summary)
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                      >
                        Record Activity
                      </button>
                    </div>
                  </form>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
                    {(account.activities || []).map((act) => (
                      <div key={act.id} className="p-3.5 flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono uppercase font-semibold text-indigo-600 dark:text-indigo-400">
                              {act.kind}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {act.subject}
                            </span>
                            {act.restricted && (
                              <span className="font-mono text-[10px] uppercase text-amber-600">
                                RESTRICTED
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">{act.summary}</p>
                          <div className="text-[11px] font-mono text-slate-500">
                            Owner: {act.owner}
                            {act.dueAt ? ` · Due ${new Date(act.dueAt).toLocaleDateString()}` : ''}
                            {' · '}
                            {new Date(act.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleActivityStatus(act.id, act.status)}
                          className={`px-2.5 py-1 rounded-md border text-xs font-medium flex items-center gap-1 whitespace-nowrap ${
                            act.status === 'completed'
                              ? 'border-emerald-200 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400'
                              : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {act.status === 'completed' ? 'Completed' : 'Mark Done'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SECTION 4: Consent-Gated Campaign Membership */}
              {section === 'campaigns' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleEnrollCampaign}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <Megaphone className="w-3.5 h-3.5" /> Track Campaign Membership (Consent-Gated)
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        Consent: Email {account.consent.emailOptIn ? 'YES' : 'NO'} · WA{' '}
                        {account.consent.whatsappOptIn ? 'YES' : 'NO'} · SMS{' '}
                        {account.consent.smsOptIn ? 'YES' : 'NO'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        required
                        placeholder="Campaign Name *"
                        value={campaignForm.campaignName}
                        onChange={(e) => setCampaignForm((p) => ({ ...p, campaignName: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sm:col-span-2"
                      />
                      <select
                        value={campaignForm.channel}
                        onChange={(e) =>
                          setCampaignForm((p) => ({ ...p, channel: e.target.value as CrmCampaignChannel }))
                        }
                        className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                      >
                        <option value="email">Email (Consent Checked)</option>
                        <option value="whatsapp">WhatsApp (Consent Checked)</option>
                        <option value="sms">SMS (Consent Checked)</option>
                        <option value="event">Executive Event</option>
                        <option value="webinar">Webinar</option>
                      </select>
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-3 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                      >
                        Record Membership
                      </button>
                    </div>
                  </form>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
                    {(account.campaignMemberships || []).length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No campaign memberships recorded for this account yet.
                      </div>
                    ) : (
                      (account.campaignMemberships || []).map((m) => (
                        <div key={m.id} className="p-3.5 flex items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">
                              {m.campaignName}
                            </div>
                            <div className="text-xs font-mono text-slate-500">
                              {m.campaignId} · {m.channel.toUpperCase()} · {m.consentBasis}
                            </div>
                          </div>
                          <select
                            value={m.status}
                            disabled={busy}
                            onChange={(e) =>
                              void handleUpdateCampaignStatus(m.id, e.target.value as CrmCampaignStatus)
                            }
                            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono"
                          >
                            <option value="invited">invited</option>
                            <option value="active">active</option>
                            <option value="responded">responded</option>
                            <option value="converted">converted</option>
                            <option value="opted_out">opted_out</option>
                          </select>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* SECTION 5: Permitted Cross-Module 360 Visibility */}
              {section === 'visibility' && (
                <div className="space-y-4">
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{dossier.permittedVisibility.isolationNote}</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {[
                      { label: 'Sales Handoffs', count: dossier.permittedVisibility.salesHandoffs.length },
                      { label: 'Orders', count: dossier.permittedVisibility.orders.length },
                      { label: 'Bookings', count: dossier.permittedVisibility.bookings.length },
                      { label: 'Invoices', count: dossier.permittedVisibility.invoices.length },
                      { label: 'Reviews', count: dossier.permittedVisibility.reviews.length },
                    ].map((tile) => (
                      <div
                        key={tile.label}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"
                      >
                        <div className="text-[11px] uppercase tracking-wider text-slate-500">
                          {tile.label}
                        </div>
                        <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                          {tile.count}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Cases linked to this account */}
                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Support & Relationship Cases ({dossier.cases.length})
                    </div>
                    {dossier.cases.length === 0 ? (
                      <div className="text-xs text-slate-500">No service cases linked to this account.</div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {dossier.cases.map((c) => (
                          <div key={c.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                                {c.caseNumber}
                              </span>{' '}
                              <span className="text-slate-900 dark:text-white">{c.subject}</span>
                            </div>
                            <span
                              className={`font-mono uppercase ${
                                c.slaStatus === 'breached'
                                  ? 'text-rose-600 font-semibold'
                                  : c.slaStatus === 'at_risk'
                                    ? 'text-amber-600'
                                    : 'text-emerald-600'
                              }`}
                            >
                              {c.status} · SLA {c.slaStatus || 'on_track'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Sales Handoffs, Orders, Invoices, Bookings, Reviews */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Orders & Invoices
                      </div>
                      {dossier.permittedVisibility.orders.length === 0 &&
                      dossier.permittedVisibility.invoices.length === 0 ? (
                        <div className="text-xs text-slate-500">
                          No matched Commerce orders or Finance invoices for this account&apos;s contacts yet.
                        </div>
                      ) : (
                        <div className="space-y-1.5 text-xs">
                          {dossier.permittedVisibility.orders.map((o) => (
                            <div key={o.id} className="flex justify-between font-mono">
                              <span>Order {o.orderNumber}</span>
                              <span>
                                ₹{o.totalINR.toLocaleString('en-IN')} · {o.status}
                              </span>
                            </div>
                          ))}
                          {dossier.permittedVisibility.invoices.map((inv) => (
                            <div key={inv.id} className="flex justify-between font-mono">
                              <span>Invoice {inv.invoiceNumber}</span>
                              <span>
                                ₹{inv.totalINR.toLocaleString('en-IN')} · {inv.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Bookings, Reviews & Sales Handoffs
                      </div>
                      {dossier.permittedVisibility.bookings.length === 0 &&
                      dossier.permittedVisibility.reviews.length === 0 &&
                      dossier.permittedVisibility.salesHandoffs.length === 0 ? (
                        <div className="text-xs text-slate-500">
                          No matched bookings, reviews, or Sales lead handoffs recorded yet.
                        </div>
                      ) : (
                        <div className="space-y-1.5 text-xs">
                          {dossier.permittedVisibility.salesHandoffs.map((h) => (
                            <div key={h.leadId} className="flex justify-between">
                              <span>Lead {h.leadCode} ({h.fullName})</span>
                              <span className="font-mono text-emerald-600">Score {h.score}</span>
                            </div>
                          ))}
                          {dossier.permittedVisibility.bookings.map((b) => (
                            <div key={b.id} className="flex justify-between">
                              <span>{b.serviceName}</span>
                              <span className="font-mono">{b.status}</span>
                            </div>
                          ))}
                          {dossier.permittedVisibility.reviews.map((r) => (
                            <div key={r.id} className="flex justify-between">
                              <span className="truncate">{r.comment || 'Customer review'}</span>
                              <span className="font-mono">{r.rating}/5★</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 6: Controlled Customer Timeline Summarization */}
              {section === 'timeline' && (
                <div className="space-y-4" data-testid="crm-controlled-timeline-summary">
                  <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <FileText className="w-3.5 h-3.5 text-indigo-600" />
                        Controlled Timeline Summarization
                      </div>
                      <div className="flex items-center gap-2">
                        {[7, 30, 90, 0].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setWindowDays(d)}
                            className={`px-2.5 py-1 rounded-md text-xs font-mono border ${
                              windowDays === d
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {d === 0 ? 'ALL' : `${d}D`}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={!dossier.canViewRestricted}
                          onClick={() => setIncludeRestricted((v) => !v)}
                          className="px-2.5 py-1 rounded-md text-xs border border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-slate-700 dark:text-slate-300 disabled:opacity-40"
                          title={
                            dossier.canViewRestricted
                              ? 'Toggle restricted/sensitive field visibility'
                              : 'Elevated role required to view restricted items'
                          }
                        >
                          {includeRestricted ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          {includeRestricted ? 'Restricted Shown' : 'Redacted Mode'}
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-slate-900 dark:text-white font-medium">
                      {dossier.timelineSummary.headline}
                    </p>
                    <div className="text-[11px] font-mono text-slate-500">
                      Redacted items in view: {dossier.timelineSummary.redactedItemCount} · Generated{' '}
                      {new Date(dossier.timelineSummary.generatedAt).toLocaleTimeString()}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/60 space-y-1">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Key Milestones
                        </div>
                        {dossier.timelineSummary.keyMilestones.map((m, i) => (
                          <div key={i} className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{m}</span>
                          </div>
                        ))}
                      </div>
                      <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/60 space-y-1">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Risk Highlights
                        </div>
                        {dossier.timelineSummary.riskHighlights.length === 0 ? (
                          <div className="text-xs text-emerald-600">No risk flags in this time window.</div>
                        ) : (
                          dossier.timelineSummary.riskHighlights.map((r, i) => (
                            <div key={i} className="text-xs text-rose-600 dark:text-rose-400">
                              • {r}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Chronological Event Feed */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
                    {dossier.timelineSummary.items.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No timeline items inside the selected time window.
                      </div>
                    ) : (
                      dossier.timelineSummary.items.map((item) => (
                        <div key={item.id} className="p-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-mono uppercase text-indigo-600 dark:text-indigo-400">
                                {item.domain}
                              </span>
                              <span className="font-medium text-slate-900 dark:text-white">
                                {item.title}
                              </span>
                              {item.redacted && (
                                <span className="text-[10px] font-mono uppercase text-amber-600">
                                  REDACTED
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                              {item.detail}
                            </p>
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                            {new Date(item.timestamp).toLocaleDateString()}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
