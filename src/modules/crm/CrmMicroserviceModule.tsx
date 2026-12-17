import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  Eye,
  GitMerge,
  LifeBuoy,
  Lock,
  Network,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';
import { FunnelAnalyticsDashboard } from '../../components/FunnelAnalyticsDashboard';
import { CrmCustomer360Drawer } from './CrmCustomer360Drawer';
import { CrmRelationshipGraphView } from './CrmRelationshipGraphView';
import { CrmScoringAndRulesPanel } from './CrmScoringAndRulesPanel';
import type {
  CrmAccount,
  CrmDuplicatePair,
  CrmLead,
  CrmMergePreview,
  CrmOverviewPayload,
  CrmSegment,
  CrmServiceCase,
} from './crmTypes';

export interface CrmMicroserviceModuleProps {
  tenantId: string;
  accentColor?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
  legacyCustomer360Slot?: React.ReactNode;
}

type CrmSubTab =
  | 'accounts'
  | 'leads'
  | 'funnel_analytics'
  | 'relationships'
  | 'segments_cases'
  | 'scoring_rules'
  | 'legacy_360';

/**
 * Isolated CRM Microservice Workspace (`#02` — `/api/services/crm/*`)
 *
 * Implements all 13 Core & 10 Advanced CRM capabilities while staying strictly
 * isolated from Sales Pipelines (#03) and Marketing Campaigns (#18/#20).
 */
export const CrmMicroserviceModule: React.FC<CrmMicroserviceModuleProps> = ({
  tenantId,
  enabledSubmodules,
  onNavigateModule,
  legacyCustomer360Slot,
}) => {
  const [activeTab, setActiveTab] = useState<CrmSubTab>('accounts');
  const [data, setData] = useState<CrmOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [blocked403, setBlocked403] = useState<{
    message: string;
    code?: string;
    reason?: string;
  } | null>(null);
  const [banner, setBanner] = useState<{
    tone: 'success' | 'error' | 'warning';
    message: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filters & active drawers/modals
  const [accountQuery, setAccountQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [leadQuery, setLeadQuery] = useState('');
  const [selected360AccountId, setSelected360AccountId] = useState<string | null>(null);
  const [mergePreview, setMergePreview] = useState<CrmMergePreview | null>(null);
  const [mergeReason, setMergeReason] = useState('');

  // Create Forms
  const [showAccountForm, setShowAccountForm] = useState(false);
  const [accountForm, setAccountForm] = useState({
    companyName: '',
    industry: '',
    primaryContactName: '',
    primaryContactEmail: '',
    primaryContactPhone: '',
    territory: 'West India · Mumbai',
    lifecycleTier: 'prospect' as CrmAccount['lifecycleTier'],
  });

  const [showLeadForm, setShowLeadForm] = useState(false);
  const [leadForm, setLeadForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    company: '',
    territory: 'South India · Bengaluru',
    source: 'inbound_web' as CrmLead['source'],
    consentVerified: true,
  });

  const [showSegmentForm, setShowSegmentForm] = useState(false);
  const [segmentForm, setSegmentForm] = useState({
    name: '',
    lifecycleFilter: 'active' as CrmSegment['lifecycleFilter'],
    requireConsentChannel: 'email' as CrmSegment['requireConsentChannel'],
    territoryFilter: '',
    churnRiskFilter: 'all' as 'all' | 'low' | 'medium' | 'high',
  });

  const [showCaseForm, setShowCaseForm] = useState(false);
  const [caseForm, setCaseForm] = useState({
    accountId: '',
    subject: '',
    category: 'account_health' as CrmServiceCase['category'],
    priority: 'medium' as CrmServiceCase['priority'],
    slaTargetHours: 24,
  });

  const notify = useCallback((tone: 'success' | 'error' | 'warning', message: string) => {
    setBanner({ tone, message });
  }, []);

  const isSubmoduleEnabled = useCallback(
    (subId: string) => {
      if (!enabledSubmodules || enabledSubmodules.length === 0) return true;
      return enabledSubmodules.includes(subId);
    },
    [enabledSubmodules]
  );

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setBlocked403(null);
    try {
      const res = await authorizedFetch('/api/services/crm/overview', {
        headers: { 'X-Tenant-ID': tenantId },
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 403) {
        setBlocked403({
          message:
            json?.error ||
            'CRM Microservice is disabled for this client by Agency/Platform Policy.',
          code: json?.code,
          reason: json?.reason,
        });
        setData(null);
        return;
      }
      if (!res.ok) {
        notify('error', json?.error || 'Failed to load isolated CRM microservice.');
        return;
      }
      setData(json as CrmOverviewPayload);
    } catch {
      notify('error', 'Unable to reach isolated CRM microservice endpoint.');
    } finally {
      setLoading(false);
    }
  }, [notify, tenantId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredAccounts = useMemo(() => {
    const list = data?.accounts || [];
    const q = accountQuery.trim().toLowerCase();
    return list.filter((a) => {
      if (tierFilter !== 'all' && a.lifecycleTier !== tierFilter) return false;
      if (!q) return true;
      return (
        a.companyName.toLowerCase().includes(q) ||
        a.accountCode.toLowerCase().includes(q) ||
        a.primaryContactName.toLowerCase().includes(q) ||
        a.primaryContactEmail.toLowerCase().includes(q) ||
        a.territory.toLowerCase().includes(q) ||
        (a.accountOwner || '').toLowerCase().includes(q)
      );
    });
  }, [accountQuery, data?.accounts, tierFilter]);

  const filteredLeads = useMemo(() => {
    const list = data?.leads || [];
    const q = leadQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (l) =>
        l.fullName.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.company.toLowerCase().includes(q) ||
        l.leadCode.toLowerCase().includes(q) ||
        (l.assignedOwner || '').toLowerCase().includes(q)
    );
  }, [data?.leads, leadQuery]);

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------
  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-account');
    try {
      const res = await authorizedFetch('/api/services/crm/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(accountForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('error', json?.error || 'Unable to create account.');
        return;
      }
      setShowAccountForm(false);
      setAccountForm({
        companyName: '',
        industry: '',
        primaryContactName: '',
        primaryContactEmail: '',
        primaryContactPhone: '',
        territory: 'West India · Mumbai',
        lifecycleTier: 'prospect',
      });
      notify(
        'success',
        `Account ${json.account?.accountCode} created & assigned to ${json.account?.accountOwner || 'desk'}.`
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleConsent = async (
    account: CrmAccount,
    channel: 'emailOptIn' | 'whatsappOptIn' | 'smsOptIn'
  ) => {
    setBusyId(`consent-${account.id}-${channel}`);
    try {
      const nextVal = !account.consent[channel];
      const res = await authorizedFetch(`/api/services/crm/accounts/${account.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({
          consent: { [channel]: nextVal },
          noteKind: 'consent_update',
          noteSummary: `${channel.replace('OptIn', '').toUpperCase()} consent set to ${nextVal ? 'OPT-IN' : 'OPT-OUT'}.`,
        }),
      });
      if (res.ok) {
        notify('success', `Updated consent posture for ${account.companyName}.`);
        await loadOverview();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleAutoAssignAccount = async (accountId: string) => {
    setBusyId(`assign-acc-${accountId}`);
    try {
      const res = await authorizedFetch(`/api/services/crm/accounts/${accountId}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({ autoAssign: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('error', json?.error || 'Unable to route account.');
        return;
      }
      notify(
        'success',
        `Account routed to ${json.account?.accountOwner} via ${json.matchedRuleName || 'territory rule'}.`
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-lead');
    try {
      const res = await authorizedFetch('/api/services/crm/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(leadForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('error', json?.error || 'Unable to capture lead.');
        return;
      }
      setShowLeadForm(false);
      setLeadForm({
        fullName: '',
        email: '',
        phone: '',
        company: '',
        territory: 'South India · Bengaluru',
        source: 'inbound_web',
        consentVerified: true,
      });
      const dupCount = Array.isArray(json.duplicates) ? json.duplicates.length : 0;
      notify(
        dupCount > 0 ? 'warning' : 'success',
        `Lead ${json.lead?.leadCode} captured (Score ${json.lead?.score}/100 · Owner: ${json.lead?.assignedOwner || 'Unassigned'})${
          dupCount > 0 ? ` — ${dupCount} duplicate pair(s) flagged.` : '.'
        }`
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handlePreviewMerge = async (pair: CrmDuplicatePair) => {
    setBusyId(`preview-${pair.duplicateLeadId}`);
    try {
      const res = await authorizedFetch('/api/services/crm/leads/merge-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({
          primaryLeadId: pair.primaryLeadId,
          duplicateLeadId: pair.duplicateLeadId,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('error', json?.error || 'Unable to build merge preview.');
        return;
      }
      setMergePreview(json.preview as CrmMergePreview);
      setMergeReason('');
    } finally {
      setBusyId(null);
    }
  };

  const handleMergeDuplicate = async (
    primaryLeadId: string,
    duplicateLeadId: string,
    reason?: string
  ) => {
    setBusyId(`merge-${duplicateLeadId}`);
    try {
      const res = await authorizedFetch('/api/services/crm/leads/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({ primaryLeadId, duplicateLeadId, reason }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('error', json?.error || 'Merge failed.');
        return;
      }
      setMergePreview(null);
      notify(
        'success',
        `Merged ${json.mergedDuplicate?.leadCode} into ${json.primary?.leadCode} and logged audit entry.`
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleAutoAssignLead = async (leadId: string) => {
    setBusyId(`assign-lead-${leadId}`);
    try {
      const res = await authorizedFetch(`/api/services/crm/leads/${leadId}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({ autoAssign: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('error', json?.error || 'Unable to auto-assign lead.');
        return;
      }
      notify('success', `Lead assigned to ${json.lead?.assignedOwner} (${json.matchedRuleName || 'Rule'}).`);
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleDisqualifyLead = async (lead: CrmLead) => {
    setBusyId(`disq-${lead.id}`);
    try {
      const reopen = lead.status === 'disqualified';
      const res = await authorizedFetch(`/api/services/crm/leads/${lead.id}/disqualify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({
          reopen,
          reason: reopen ? undefined : 'Failed qualification criteria during CRM review',
        }),
      });
      if (res.ok) {
        notify('success', reopen ? `Re-opened ${lead.leadCode}.` : `Disqualified ${lead.leadCode} (score suppressed).`);
        await loadOverview();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleQualifyLeadToSales = async (lead: CrmLead) => {
    setBusyId(`qualify-${lead.id}`);
    try {
      const res = await authorizedFetch(`/api/services/crm/leads/${lead.id}/qualify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 403) {
        notify(
          'warning',
          `Sales handoff blocked by Cross-Module Event Bus (403): ${json?.error || 'Sales module disabled.'}`
        );
        return;
      }
      if (!res.ok) {
        notify('error', json?.error || 'Unable to qualify lead.');
        return;
      }
      notify(
        'success',
        `Lead ${lead.leadCode} qualified & handed off to Sales via Event Bus (${json.handoffEvent?.correlationId || 'ok'}).`
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateSegment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-segment');
    try {
      const res = await authorizedFetch('/api/services/crm/segments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(segmentForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('error', json?.error || 'Unable to create segment.');
        return;
      }
      setShowSegmentForm(false);
      setSegmentForm({
        name: '',
        lifecycleFilter: 'active',
        requireConsentChannel: 'email',
        territoryFilter: '',
        churnRiskFilter: 'all',
      });
      notify('success', `Segment "${json.segment?.name}" created (${json.segment?.memberCount} matched accounts).`);
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleExportSegment = async (seg: CrmSegment) => {
    setBusyId(`export-${seg.id}`);
    try {
      const res = await authorizedFetch(
        `/api/services/crm/segments/${seg.id}/publish-audience`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({}),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (res.status === 403) {
        notify('warning', `Audience export blocked (403): ${json?.error || 'Engagement Hub disabled.'}`);
        return;
      }
      if (!res.ok) {
        notify('error', json?.error || 'Audience export failed.');
        return;
      }
      notify(
        'success',
        `Consented audience "${seg.name}" exported via Event Bus (${json.handoffEvent?.correlationId || 'ok'}).`
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-case');
    try {
      const res = await authorizedFetch('/api/services/crm/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(caseForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('error', json?.error || 'Unable to log service case.');
        return;
      }
      setShowCaseForm(false);
      setCaseForm({
        accountId: '',
        subject: '',
        category: 'account_health',
        priority: 'medium',
        slaTargetHours: 24,
      });
      notify('success', `Service Case ${json.serviceCase?.caseNumber} opened with ${json.serviceCase?.slaTargetHours}h SLA target.`);
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateCaseStatus = async (
    item: CrmServiceCase,
    status: CrmServiceCase['status']
  ) => {
    setBusyId(`case-${item.id}`);
    try {
      const res = await authorizedFetch(`/api/services/crm/cases/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        notify('success', `${item.caseNumber} updated to ${status.replace('_', ' ')}.`);
        await loadOverview();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleEscalateCase = async (item: CrmServiceCase) => {
    setBusyId(`esc-${item.id}`);
    try {
      const res = await authorizedFetch(`/api/services/crm/cases/${item.id}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({
          reason: `Manual SLA escalation from ${item.slaStatus || 'active'} state`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(
          'warning',
          `Escalated ${item.caseNumber} to Level ${json.serviceCase?.escalationLevel} (${json.serviceCase?.escalatedTo}).`
        );
        await loadOverview();
      }
    } finally {
      setBusyId(null);
    }
  };

  // HTTP 403 Entitlement Gate Screen
  if (blocked403) {
    return (
      <div
        className="max-w-3xl mx-auto my-8 rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 p-8 text-center space-y-4"
        data-testid="crm-microservice-403-state"
      >
        <div className="w-12 h-12 mx-auto rounded-xl bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center text-rose-600">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          CRM Microservice Disabled (HTTP 403)
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">{blocked403.message}</p>
        {blocked403.code && (
          <div className="text-xs font-mono text-rose-600">
            Code: {blocked403.code} {blocked403.reason ? `· ${blocked403.reason}` : ''}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="crm-microservice-module">
      {/* Header & Strict Domain Isolation Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Module #02 · Isolated CRM Microservice
            </div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
              Customer Relationship Management
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Centralized customer record connecting acquisition, multi-contact ownership, Customer 360 intelligence, and SLA service cases.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading}
              className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {onNavigateModule && (
              <button
                type="button"
                onClick={() => onNavigateModule('sales')}
                className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
              >
                Sales Pipeline <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Strict Isolation Contract Strip */}
        <div
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          data-testid="crm-isolation-boundary-strip"
        >
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">Strict Microservice Isolation:</span>
            <span className="text-slate-500">
              Decoupled from Sales (#03) &amp; Marketing (#18/#20) — handoffs flow strictly via Cross-Module Event Bus.
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            Events: crm.lead.qualified · crm.segment.audience_exported
          </span>
        </div>

        {/* KPI Strip (Single-Elevation Tabular Numerals) */}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 pt-1">
            {[
              {
                label: 'Accounts / Contacts',
                value: `${data.kpis.totalAccounts} / ${data.kpis.totalContacts ?? data.kpis.totalAccounts}`,
                accent: 'text-slate-900 dark:text-white',
              },
              {
                label: 'Avg Health Score',
                value: `${data.kpis.avgHealthScore}`,
                accent:
                  data.kpis.avgHealthScore >= 75
                    ? 'text-emerald-600'
                    : data.kpis.avgHealthScore >= 55
                      ? 'text-amber-600'
                      : 'text-rose-600',
              },
              {
                label: 'High Churn Watch',
                value: `${data.kpis.highChurnAccounts ?? 0}`,
                accent: (data.kpis.highChurnAccounts ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-600',
              },
              {
                label: 'Active Leads / Dups',
                value: `${data.kpis.activeLeads} / ${data.kpis.duplicateCandidates}`,
                accent: data.kpis.duplicateCandidates > 0 ? 'text-amber-600' : 'text-slate-900 dark:text-white',
              },
              {
                label: 'Open Cases / Breached',
                value: `${data.kpis.openCases} / ${data.kpis.breachedSlaCases ?? 0}`,
                accent: (data.kpis.breachedSlaCases ?? 0) > 0 ? 'text-rose-600' : 'text-slate-900 dark:text-white',
              },
              {
                label: 'Consent / Campaigns',
                value: `${data.kpis.consentRatePercent}% · ${data.kpis.activeCampaignMemberships ?? 0}`,
                accent: 'text-indigo-600 dark:text-indigo-400',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40"
              >
                <div className="text-[11px] text-slate-500 truncate">{kpi.label}</div>
                <div className={`text-lg font-semibold font-mono tabular-nums mt-0.5 ${kpi.accent}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
            banner.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
              : banner.tone === 'warning'
                ? 'border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
                : 'border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          <span>{banner.message}</span>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800 flex items-center gap-6 overflow-x-auto text-xs font-medium">
        <button
          type="button"
          data-testid="crm-tab-accounts"
          disabled={!isSubmoduleEnabled('crm.customer_360')}
          onClick={() => setActiveTab('accounts')}
          className={`pb-2.5 border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
            activeTab === 'accounts'
              ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          Accounts &amp; Customer 360 ({data?.accounts.length || 0})
        </button>

        <button
          type="button"
          data-testid="crm-tab-leads"
          disabled={!isSubmoduleEnabled('crm.leads_scoring')}
          onClick={() => setActiveTab('leads')}
          className={`pb-2.5 border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
            activeTab === 'leads'
              ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Leads, Scoring &amp; Deduplication ({data?.leads.length || 0})
        </button>

        <button
          type="button"
          data-testid="crm-tab-funnel-analytics"
          disabled={!isSubmoduleEnabled('crm.leads_scoring')}
          onClick={() => setActiveTab('funnel_analytics')}
          className={`pb-2.5 border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
            activeTab === 'funnel_analytics'
              ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          Funnel Analytics
        </button>

        <button
          type="button"
          data-testid="crm-tab-relationships"
          disabled={!isSubmoduleEnabled('crm.customer_360')}
          onClick={() => setActiveTab('relationships')}
          className={`pb-2.5 border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
            activeTab === 'relationships'
              ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Network className="w-3.5 h-3.5" />
          Relationship Graph
        </button>

        <button
          type="button"
          data-testid="crm-tab-segments-cases"
          disabled={!isSubmoduleEnabled('crm.segmentation_cases')}
          onClick={() => setActiveTab('segments_cases')}
          className={`pb-2.5 border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
            activeTab === 'segments_cases'
              ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <LifeBuoy className="w-3.5 h-3.5" />
          Segments &amp; SLA Cases ({data?.cases.length || 0})
        </button>

        <button
          type="button"
          data-testid="crm-tab-scoring-rules"
          disabled={!isSubmoduleEnabled('crm.leads_scoring')}
          onClick={() => setActiveTab('scoring_rules')}
          className={`pb-2.5 border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
            activeTab === 'scoring_rules'
              ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Scoring, Decay &amp; Rules
        </button>

        {legacyCustomer360Slot && (
          <button
            type="button"
            onClick={() => setActiveTab('legacy_360')}
            className={`pb-2.5 border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'legacy_360'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Legacy Timeline &amp; vCards
          </button>
        )}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: ACCOUNTS & CUSTOMER 360                                      */}
      {/* =================================================================== */}
      {activeTab === 'accounts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Search accounts, contacts, territory, owner..."
                  value={accountQuery}
                  onChange={(e) => setAccountQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 w-72"
                />
              </div>
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <option value="all">All Lifecycles</option>
                <option value="strategic">Strategic</option>
                <option value="active">Active</option>
                <option value="prospect">Prospect</option>
                <option value="at_risk">At Risk</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setShowAccountForm((v) => !v)}
              className="px-3.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> New Account
            </button>
          </div>

          {showAccountForm && (
            <form
              onSubmit={handleCreateAccount}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Create Organization Account (Auto-Routed by Territory Rules)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Organization / Company Name *"
                  value={accountForm.companyName}
                  onChange={(e) => setAccountForm((p) => ({ ...p, companyName: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  placeholder="Industry"
                  value={accountForm.industry}
                  onChange={(e) => setAccountForm((p) => ({ ...p, industry: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  placeholder="Territory (e.g. West India · Mumbai)"
                  value={accountForm.territory}
                  onChange={(e) => setAccountForm((p) => ({ ...p, territory: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  required
                  placeholder="Primary Contact Name *"
                  value={accountForm.primaryContactName}
                  onChange={(e) =>
                    setAccountForm((p) => ({ ...p, primaryContactName: e.target.value }))
                  }
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="email"
                  required
                  placeholder="Primary Contact Email *"
                  value={accountForm.primaryContactEmail}
                  onChange={(e) =>
                    setAccountForm((p) => ({ ...p, primaryContactEmail: e.target.value }))
                  }
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <div className="flex gap-2">
                  <select
                    value={accountForm.lifecycleTier}
                    onChange={(e) =>
                      setAccountForm((p) => ({
                        ...p,
                        lifecycleTier: e.target.value as CrmAccount['lifecycleTier'],
                      }))
                    }
                    className="flex-1 px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                  >
                    <option value="prospect">Prospect</option>
                    <option value="active">Active</option>
                    <option value="strategic">Strategic</option>
                    <option value="at_risk">At Risk</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busyId === 'create-account'}
                    className="px-3.5 py-2 rounded-md bg-indigo-600 text-white text-xs font-medium"
                  >
                    Create
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Account Directory Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Account &amp; Territory</th>
                  <th className="py-2.5 px-3 font-medium">Owner &amp; Contacts</th>
                  <th className="py-2.5 px-3 font-medium">Health / Churn Risk</th>
                  <th className="py-2.5 px-3 font-medium">Top Next-Best-Action</th>
                  <th className="py-2.5 px-3 font-medium">Consent</th>
                  <th className="py-2.5 px-4 text-right font-medium">360 &amp; Routing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No accounts match the active filter.
                    </td>
                  </tr>
                ) : (
                  filteredAccounts.map((acc) => {
                    const topNba = acc.intelligence?.nextBestActions?.[0];
                    return (
                      <tr
                        key={acc.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-500">
                              {acc.accountCode}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {acc.companyName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {acc.industry} · {acc.territory} ·{' '}
                            <span className="font-mono uppercase">{acc.lifecycleTier.replace('_', ' ')}</span>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {acc.accountOwner || 'Unassigned'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {acc.contacts?.length || 1} contact(s) ·{' '}
                            {(acc.campaignMemberships || []).length} campaign(s)
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2 font-mono tabular-nums">
                            <span
                              className={`text-sm font-semibold ${
                                acc.healthScore >= 75
                                  ? 'text-emerald-600'
                                  : acc.healthScore >= 55
                                    ? 'text-amber-600'
                                    : 'text-rose-600'
                              }`}
                            >
                              {acc.healthScore}
                            </span>
                            <span className="text-[11px] text-slate-400">/100</span>
                            <span
                              className={`text-[10px] uppercase font-semibold ${
                                acc.churnRisk === 'high'
                                  ? 'text-rose-600'
                                  : acc.churnRisk === 'medium'
                                    ? 'text-amber-600'
                                    : 'text-emerald-600'
                              }`}
                            >
                              {acc.churnRisk} churn
                            </span>
                          </div>
                          {acc.intelligence?.churnDrivers?.[0] && (
                            <div className="text-[11px] text-rose-600/90 dark:text-rose-400 truncate max-w-[200px]">
                              {acc.intelligence.churnDrivers[0].label}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 max-w-[230px]">
                          {topNba ? (
                            <div className="space-y-0.5">
                              <div className="font-medium text-slate-800 dark:text-slate-200 truncate flex items-center gap-1">
                                <Sparkles className="w-3 h-3 text-indigo-600 shrink-0" />
                                <span className="truncate">{topNba.title}</span>
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {topNba.rationale}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Healthy cadence</span>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1 font-mono text-[10px]">
                            {(
                              [
                                { k: 'emailOptIn', label: 'EM' },
                                { k: 'whatsappOptIn', label: 'WA' },
                                { k: 'smsOptIn', label: 'SMS' },
                              ] as const
                            ).map((ch) => (
                              <button
                                key={ch.k}
                                type="button"
                                disabled={busyId === `consent-${acc.id}-${ch.k}`}
                                onClick={() => void handleToggleConsent(acc, ch.k)}
                                className={`px-1.5 py-0.5 rounded border ${
                                  acc.consent[ch.k]
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : 'border-slate-200 text-slate-400 dark:border-slate-800'
                                }`}
                              >
                                {ch.label}
                              </button>
                            ))}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            disabled={busyId === `assign-acc-${acc.id}`}
                            onClick={() => void handleAutoAssignAccount(acc.id)}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            title="Apply territory assignment rule"
                          >
                            Route
                          </button>
                          <button
                            type="button"
                            data-testid={`crm-open-360-${acc.id}`}
                            onClick={() => setSelected360AccountId(acc.id)}
                            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium"
                          >
                            360 View
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: LEADS, SCORING & ENTITY RESOLUTION                           */}
      {/* =================================================================== */}
      {activeTab === 'leads' && (
        <div className="space-y-4">
          {/* Entity Resolution Duplicate Detector */}
          {(data?.duplicates?.length || 0) > 0 && (
            <div
              className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-2.5"
              data-testid="crm-duplicate-detector"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <GitMerge className="w-4 h-4 text-amber-600" />
                  Entity Resolution: {data?.duplicates.length} Duplicate Candidate Pair(s) Detected
                </div>
                <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                  Preview side-by-side field diff before committing merge
                </span>
              </div>
              <div className="divide-y divide-amber-200/60 dark:divide-amber-900/40">
                {data?.duplicates.map((pair) => {
                  const primary = data.leads.find((l) => l.id === pair.primaryLeadId);
                  const dup = data.leads.find((l) => l.id === pair.duplicateLeadId);
                  return (
                    <div
                      key={`${pair.primaryLeadId}-${pair.duplicateLeadId}`}
                      className="py-2 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-medium text-slate-900 dark:text-white">
                          <span className="font-mono">{dup?.leadCode}</span> ({dup?.fullName}) →{' '}
                          <span className="font-mono">{primary?.leadCode}</span> ({primary?.fullName}){' '}
                          <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                            {pair.confidencePercent}% match
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">
                          {pair.matchReason}
                          {pair.existingAccountMatch
                            ? ` · Also matches existing account ${pair.existingAccountMatch.accountCode}`
                            : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handlePreviewMerge(pair)}
                          className="px-2.5 py-1 rounded border border-amber-400 text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 text-xs font-medium flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Preview Merge
                        </button>
                        <button
                          type="button"
                          data-testid={`crm-merge-btn-${pair.duplicateLeadId}`}
                          disabled={busyId === `merge-${pair.duplicateLeadId}`}
                          onClick={() =>
                            void handleMergeDuplicate(pair.primaryLeadId, pair.duplicateLeadId)
                          }
                          className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
                        >
                          Merge Now
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lead Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search leads, company, email, owner..."
                value={leadQuery}
                onChange={(e) => setLeadQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 w-72"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowLeadForm((v) => !v)}
              className="px-3.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Capture Lead
            </button>
          </div>

          {showLeadForm && (
            <form
              onSubmit={handleCreateLead}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Capture Lead (Auto-Scored, Deduplicated &amp; Territory-Assigned)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Full Name *"
                  value={leadForm.fullName}
                  onChange={(e) => setLeadForm((p) => ({ ...p, fullName: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="email"
                  required
                  placeholder="Business Email *"
                  value={leadForm.email}
                  onChange={(e) => setLeadForm((p) => ({ ...p, email: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  placeholder="Phone Number"
                  value={leadForm.phone}
                  onChange={(e) => setLeadForm((p) => ({ ...p, phone: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  placeholder="Organization / Company"
                  value={leadForm.company}
                  onChange={(e) => setLeadForm((p) => ({ ...p, company: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  placeholder="Territory (e.g. South India · Kochi)"
                  value={leadForm.territory}
                  onChange={(e) => setLeadForm((p) => ({ ...p, territory: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <div className="flex gap-2">
                  <select
                    value={leadForm.source}
                    onChange={(e) =>
                      setLeadForm((p) => ({ ...p, source: e.target.value as CrmLead['source'] }))
                    }
                    className="flex-1 px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                  >
                    <option value="inbound_web">Inbound Web</option>
                    <option value="partner_referral">Partner Referral</option>
                    <option value="vcard_qr">Staff vCard QR</option>
                    <option value="event">Event</option>
                    <option value="support_inquiry">Support Inquiry</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busyId === 'create-lead'}
                    className="px-3.5 py-2 rounded-md bg-indigo-600 text-white text-xs font-medium"
                  >
                    Save
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Leads Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Lead &amp; Organization</th>
                  <th className="py-2.5 px-3 font-medium">Effective Score &amp; Decay</th>
                  <th className="py-2.5 px-3 font-medium">Transparent Factors</th>
                  <th className="py-2.5 px-3 font-medium">Owner / Territory</th>
                  <th className="py-2.5 px-3 font-medium">Qualification Status</th>
                  <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLeads.map((lead) => (
                  <tr
                    key={lead.id}
                    className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                      lead.status === 'merged' || lead.status === 'disqualified' ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-500">{lead.leadCode}</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {lead.fullName}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {lead.company} · {lead.email}
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono tabular-nums">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-sm font-semibold ${
                            lead.suppressed
                              ? 'text-rose-600'
                              : lead.score >= (data?.scoringConfig?.qualificationThreshold ?? 70)
                                ? 'text-emerald-600'
                                : 'text-amber-600'
                          }`}
                        >
                          {lead.score}
                        </span>
                        <span className="text-[11px] text-slate-400">/100</span>
                      </div>
                      {lead.suppressed ? (
                        <div className="text-[10px] text-rose-600 truncate max-w-[160px]">
                          SUPPRESSED: {lead.suppressionReasons?.[0]}
                        </div>
                      ) : (lead.decayPenalty || 0) > 0 ? (
                        <div className="text-[10px] text-amber-600">
                          Raw {lead.rawScore} · Decay -{lead.decayPenalty} ({lead.inactiveDays}d idle)
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-400">No decay</div>
                      )}
                    </td>

                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      P:{lead.scoreFactors.profileCompleteness} · D:{lead.scoreFactors.businessDomain} ·
                      C:{lead.scoreFactors.consentVerified} · E:{lead.scoreFactors.engagementSignal}
                    </td>

                    <td className="py-3 px-3">
                      <div className="text-slate-800 dark:text-slate-200 font-medium">
                        {lead.assignedOwner || 'Unassigned'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {lead.assignedTeam || lead.territory || lead.source}
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono text-[11px] uppercase">
                      <span
                        className={
                          lead.status === 'qualified_handed_off'
                            ? 'text-emerald-600 font-semibold'
                            : lead.status === 'disqualified'
                              ? 'text-rose-600'
                              : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {lead.status.replace(/_/g, ' ')}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      {lead.status !== 'merged' && lead.status !== 'qualified_handed_off' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === `assign-lead-${lead.id}`}
                            onClick={() => void handleAutoAssignLead(lead.id)}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            title="Auto-assign via territory rule"
                          >
                            <UserCheck className="w-3 h-3 inline mr-1" />
                            Assign
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `disq-${lead.id}`}
                            onClick={() => void handleToggleDisqualifyLead(lead)}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-400 hover:text-rose-600"
                          >
                            {lead.status === 'disqualified' ? 'Re-open' : 'Disqualify'}
                          </button>
                          {lead.status !== 'disqualified' && (
                            <button
                              type="button"
                              data-testid={`crm-qualify-sales-${lead.id}`}
                              disabled={busyId === `qualify-${lead.id}`}
                              onClick={() => void handleQualifyLeadToSales(lead)}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium"
                            >
                              Qualify → Sales
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: RELATIONSHIP GRAPH                                           */}
      {/* =================================================================== */}
      {activeTab === 'relationships' && (
        <CrmRelationshipGraphView
          tenantId={tenantId}
          accounts={data?.accounts || []}
          graph={data?.relationshipGraph}
          onRefresh={loadOverview}
          onSelectAccount={(accId) => setSelected360AccountId(accId)}
          onNotify={notify}
        />
      )}

      {/* =================================================================== */}
      {/* TAB 4: SEGMENTS & SLA SERVICE CASES                                 */}
      {/* =================================================================== */}
      {activeTab === 'segments_cases' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Customer Segmentation */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Consented Customer Segments
                </h3>
                <p className="text-xs text-slate-500">
                  Group accounts by lifecycle, territory, churn risk &amp; consent channel.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSegmentForm((v) => !v)}
                className="px-2.5 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Segment
              </button>
            </div>

            {showSegmentForm && (
              <form onSubmit={handleCreateSegment} className="space-y-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <input
                  type="text"
                  required
                  placeholder="Segment Name *"
                  value={segmentForm.name}
                  onChange={(e) => setSegmentForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={segmentForm.lifecycleFilter}
                    onChange={(e) =>
                      setSegmentForm((p) => ({
                        ...p,
                        lifecycleFilter: e.target.value as CrmSegment['lifecycleFilter'],
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  >
                    <option value="all">Lifecycle: All</option>
                    <option value="strategic">Strategic</option>
                    <option value="active">Active + Strategic</option>
                    <option value="prospect">Prospect</option>
                    <option value="at_risk">At Risk</option>
                  </select>
                  <select
                    value={segmentForm.requireConsentChannel}
                    onChange={(e) =>
                      setSegmentForm((p) => ({
                        ...p,
                        requireConsentChannel: e.target.value as CrmSegment['requireConsentChannel'],
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  >
                    <option value="email">Consent: Email</option>
                    <option value="whatsapp">Consent: WhatsApp</option>
                    <option value="sms">Consent: SMS</option>
                    <option value="any">Consent: Any Channel</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Territory filter (optional)"
                    value={segmentForm.territoryFilter}
                    onChange={(e) =>
                      setSegmentForm((p) => ({ ...p, territoryFilter: e.target.value }))
                    }
                    className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  />
                  <select
                    value={segmentForm.churnRiskFilter}
                    onChange={(e) =>
                      setSegmentForm((p) => ({
                        ...p,
                        churnRiskFilter: e.target.value as 'all' | 'low' | 'medium' | 'high',
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  >
                    <option value="all">Churn Risk: Any</option>
                    <option value="high">High Churn Only</option>
                    <option value="medium">Medium Churn</option>
                    <option value="low">Low Churn</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busyId === 'create-segment'}
                  className="px-3 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-medium"
                >
                  Save Segment
                </button>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(data?.segments || []).map((seg) => (
                <div key={seg.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {seg.name}
                    </div>
                    <div className="text-xs text-slate-500">{seg.criteriaSummary}</div>
                    <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                      {seg.memberCount} matched account(s) · channel:{seg.requireConsentChannel}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `export-${seg.id}`}
                    onClick={() => void handleExportSegment(seg)}
                    className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                  >
                    <Send className="w-3 h-3" /> Export Audience
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* SLA & Escalated Service Cases */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Service Cases, SLA Targets &amp; Escalations
                </h3>
                <p className="text-xs text-slate-500">
                  Live SLA breach monitoring directly updates Account Health &amp; Churn Risk.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCaseForm((v) => !v)}
                className="px-2.5 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Log Case
              </button>
            </div>

            {showCaseForm && (
              <form onSubmit={handleCreateCase} className="space-y-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <input
                  type="text"
                  required
                  placeholder="Case Subject *"
                  value={caseForm.subject}
                  onChange={(e) => setCaseForm((p) => ({ ...p, subject: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                />
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={caseForm.accountId}
                    onChange={(e) => setCaseForm((p) => ({ ...p, accountId: e.target.value }))}
                    className="px-2 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  >
                    <option value="">Primary Account</option>
                    {(data?.accounts || []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.companyName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={caseForm.priority}
                    onChange={(e) =>
                      setCaseForm((p) => ({
                        ...p,
                        priority: e.target.value as CrmServiceCase['priority'],
                      }))
                    }
                    className="px-2 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  >
                    <option value="low">Low (48h SLA)</option>
                    <option value="medium">Medium (24h SLA)</option>
                    <option value="high">High (12h SLA)</option>
                    <option value="urgent">Urgent (4h SLA)</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busyId === 'create-case'}
                    className="px-3 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-medium"
                  >
                    Open Case
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(data?.cases || []).map((item) => (
                <div key={item.id} className="py-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-600 dark:text-slate-400">
                          {item.caseNumber}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {item.subject}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.accountName} · Assignee: {item.assignee}
                      </div>
                    </div>
                    <span
                      className={`font-mono text-[10px] uppercase font-semibold whitespace-nowrap ${
                        item.slaStatus === 'breached'
                          ? 'text-rose-600'
                          : item.slaStatus === 'at_risk'
                            ? 'text-amber-600'
                            : item.slaStatus === 'met'
                              ? 'text-emerald-600'
                              : 'text-slate-500'
                      }`}
                    >
                      SLA: {item.slaStatus?.replace('_', ' ') || 'on track'}
                      {typeof item.remainingHours === 'number' && item.status !== 'resolved'
                        ? ` (${item.remainingHours}h)`
                        : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 font-mono">
                      <span className="uppercase text-slate-500">Pri: {item.priority}</span>
                      {(item.escalationLevel || 0) > 0 && (
                        <span className="text-rose-600 font-semibold flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3" /> Escalated L{item.escalationLevel} (
                          {item.escalatedTo})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {item.status !== 'resolved' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === `esc-${item.id}`}
                            onClick={() => void handleEscalateCase(item)}
                            className="px-2 py-0.5 rounded border border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium"
                          >
                            Escalate
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `case-${item.id}`}
                            onClick={() => void handleUpdateCaseStatus(item, 'resolved')}
                            className="px-2 py-0.5 rounded bg-emerald-600 text-white font-medium flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" /> Resolve
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: CONFIGURABLE SCORING, DECAY, TERRITORY RULES & MERGE AUDIT   */}
      {/* =================================================================== */}
      {activeTab === 'scoring_rules' && (
        <CrmScoringAndRulesPanel
          tenantId={tenantId}
          scoringConfig={data?.scoringConfig}
          assignmentRules={data?.assignmentRules || []}
          mergeHistory={data?.mergeHistory || []}
          onRefresh={loadOverview}
          onNotify={notify}
        />
      )}

      {/* =================================================================== */}
      {/* TAB 6: LEGACY CUSTOMER 360 & STAFF VCARDS                           */}
      {/* =================================================================== */}
      {activeTab === 'legacy_360' && legacyCustomer360Slot && (
        <div>{legacyCustomer360Slot}</div>
      )}

      {/* =================================================================== */}
      {/* TAB 7: RECHARTS FUNNEL ANALYTICS (SIMULATED VISITS -> CRM LEADS)    */}
      {/* =================================================================== */}
      {activeTab === 'funnel_analytics' && (
        <FunnelAnalyticsDashboard
          tenantId={tenantId}
          onNavigateToLeads={() => setActiveTab('leads')}
        />
      )}

      {/* Customer 360 Interactive Drawer */}
      {selected360AccountId && (
        <CrmCustomer360Drawer
          tenantId={tenantId}
          accountId={selected360AccountId}
          onClose={() => setSelected360AccountId(null)}
          onMutated={loadOverview}
          onNotify={notify}
        />
      )}

      {/* Duplicate Merge Preview Modal */}
      {mergePreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          data-testid="crm-merge-preview-modal"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <GitMerge className="w-4 h-4 text-amber-600" />
                  Duplicate Merge Preview ({mergePreview.confidencePercent}% Match Confidence)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Merging <span className="font-mono">{mergePreview.duplicateLeadCode}</span> into
                  surviving master <span className="font-mono">{mergePreview.primaryLeadCode}</span>{' '}
                  · Predicted Score: <span className="font-mono font-semibold">{mergePreview.predictedScore}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMergePreview(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {mergePreview.warnings.length > 0 && (
              <div className="p-2.5 rounded-md border border-amber-200 bg-amber-50/70 text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>{mergePreview.warnings.join(' ')}</div>
              </div>
            )}

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <th className="py-2 px-3">Field</th>
                    <th className="py-2 px-3">Primary ({mergePreview.primaryLeadCode})</th>
                    <th className="py-2 px-3">Duplicate ({mergePreview.duplicateLeadCode})</th>
                    <th className="py-2 px-3">Surviving Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {mergePreview.fieldDiffs.map((diff) => (
                    <tr key={diff.field}>
                      <td className="py-2 px-3 font-medium text-slate-700 dark:text-slate-300">
                        {diff.label}
                      </td>
                      <td className="py-2 px-3 text-slate-500">{diff.primaryValue}</td>
                      <td className="py-2 px-3 text-slate-500">{diff.duplicateValue}</td>
                      <td className="py-2 px-3 font-semibold text-emerald-700 dark:text-emerald-400">
                        {diff.resolvedValue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
              <input
                type="text"
                placeholder="Audit reason (optional, e.g. Confirmed duplicate inquiry)"
                value={mergeReason}
                onChange={(e) => setMergeReason(e.target.value)}
                className="flex-1 px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMergePreview(null)}
                  className="px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyId === `merge-${mergePreview.duplicateLeadId}`}
                  onClick={() =>
                    void handleMergeDuplicate(
                      mergePreview.primaryLeadId,
                      mergePreview.duplicateLeadId,
                      mergeReason
                    )
                  }
                  className="px-3.5 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium"
                >
                  Confirm Merge &amp; Record Audit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
