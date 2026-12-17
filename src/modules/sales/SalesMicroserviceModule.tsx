import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';
import { SalesForecastQuotasPanel } from './SalesForecastQuotasPanel';
import { SalesPlaybooksRenewalsPanel } from './SalesPlaybooksRenewalsPanel';
import { SalesProposalsApprovalsPanel } from './SalesProposalsApprovalsPanel';
import type {
  SalesOpportunity,
  SalesOverviewPayload,
  SalesStageKey,
} from './salesTypes';

export interface SalesMicroserviceModuleProps {
  tenantId: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

type SalesSubTab = 'pipeline' | 'proposals' | 'forecasting' | 'playbooks_renewals';

/**
 * Isolated Sales Microservice Workspace (`#03` — `/api/services/sales/*`)
 *
 * Strictly owns Opportunity Pipelines, Stage-Exit Validation, Deal Qualification,
 * Versioned Approved-Catalog Proposals, Multi-Gate Commercial Approvals,
 * Multi-Dimensional Forecasting & Scenario/Slippage Analysis, Quotas, Territories,
 * Competitors, Playbooks, Renewals/Expansions, Pipeline Hygiene, and Commissions.
 */
export const SalesMicroserviceModule: React.FC<SalesMicroserviceModuleProps> = ({
  tenantId,
  enabledSubmodules,
  onNavigateModule,
}) => {
  const [activeTab, setActiveTab] = useState<SalesSubTab>('pipeline');
  const [data, setData] = useState<SalesOverviewPayload | null>(null);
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

  // Filters & interactive modals
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [showCreateOpp, setShowCreateOpp] = useState(false);
  const [editingOpp, setEditingOpp] = useState<SalesOpportunity | null>(null);
  const [stageBlockModal, setStageBlockModal] = useState<{
    opp: SalesOpportunity;
    toStage: SalesStageKey;
    missingCriteria: Array<{ requirement: string; label: string; guidance: string }>;
  } | null>(null);
  const [lossModal, setLossModal] = useState<{
    opp: SalesOpportunity;
    lossCategory: string;
    lossReason: string;
  } | null>(null);

  const [newOppForm, setNewOppForm] = useState({
    title: '',
    accountName: '',
    dealType: 'new_business' as SalesOpportunity['dealType'],
    productLine: 'Enterprise Suite',
    valueINR: 850000,
    territory: 'West India · Enterprise',
    expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    nextStep: '',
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
      const res = await authorizedFetch('/api/services/sales/overview', {
        headers: { 'X-Tenant-ID': tenantId },
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 403) {
        setBlocked403({
          message:
            json?.error ||
            'Sales Microservice is disabled for this client by Agency/Platform Policy.',
          code: json?.code,
          reason: json?.reason,
        });
        setData(null);
        return;
      }
      if (!res.ok) {
        notify('error', json?.error || 'Failed to load Sales microservice.');
        return;
      }
      setData(json as SalesOverviewPayload);
    } catch {
      notify('error', 'Unable to reach isolated Sales microservice endpoint.');
    } finally {
      setLoading(false);
    }
  }, [notify, tenantId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredOpps = useMemo(() => {
    const list = data?.opportunities || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((o) => {
      if (stageFilter !== 'all' && o.stageKey !== stageFilter) return false;
      if (!q) return true;
      return (
        o.title.toLowerCase().includes(q) ||
        o.accountName.toLowerCase().includes(q) ||
        o.dealCode.toLowerCase().includes(q) ||
        o.owner.toLowerCase().includes(q) ||
        o.territory.toLowerCase().includes(q)
      );
    });
  }, [data?.opportunities, searchQuery, stageFilter]);

  const handleCreateOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-opp');
    try {
      const res = await authorizedFetch('/api/services/sales/pipeline/opportunities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(newOppForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('error', json?.error || 'Unable to create opportunity.');
        return;
      }
      setShowCreateOpp(false);
      setNewOppForm({
        title: '',
        accountName: '',
        dealType: 'new_business',
        productLine: 'Enterprise Suite',
        valueINR: 850000,
        territory: 'West India · Enterprise',
        expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        nextStep: '',
      });
      notify('success', `Opportunity ${json.opportunity?.dealCode} created in pipeline.`);
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveStage = async (
    opp: SalesOpportunity,
    toStage: SalesStageKey,
    extra?: { managerOverride?: boolean; lossReason?: string; lossCategory?: string }
  ) => {
    if (toStage === opp.stageKey) return;
    if (toStage === 'closed_lost' && !extra?.lossReason) {
      setLossModal({ opp, lossCategory: 'price', lossReason: '' });
      return;
    }

    setBusyId(`stage-${opp.id}`);
    try {
      const res = await authorizedFetch(
        `/api/services/sales/pipeline/opportunities/${opp.id}/stage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({ toStage, ...extra }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (res.status === 422 && json?.code === 'STAGE_EXIT_VALIDATION_FAILED') {
        setStageBlockModal({
          opp,
          toStage,
          missingCriteria: json.validation?.missingCriteria || [],
        });
        return;
      }
      if (!res.ok) {
        notify('error', json?.error || 'Unable to advance stage.');
        return;
      }
      setStageBlockModal(null);
      setLossModal(null);
      notify(
        'success',
        `${opp.dealCode} moved to ${toStage.replace('_', ' ').toUpperCase()}${
          toStage === 'closed_won' ? ' & handed off to Accounting via Event Bus.' : '.'
        }`
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveOpportunityDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOpp) return;
    setBusyId(`edit-${editingOpp.id}`);
    try {
      const res = await authorizedFetch(
        `/api/services/sales/pipeline/opportunities/${editingOpp.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({
            valueINR: editingOpp.valueINR,
            probability: editingOpp.probability,
            expectedCloseDate: editingOpp.expectedCloseDate,
            closeDateChangeReason: 'Updated via Sales Deal Qualification panel',
            nextStep: editingOpp.nextStep,
            qualification: editingOpp.qualification,
            competitorIds: editingOpp.competitorIds,
          }),
        }
      );
      if (!res.ok) {
        notify('error', 'Failed to update opportunity details.');
        return;
      }
      setEditingOpp(null);
      notify('success', `Updated ${editingOpp.dealCode} qualification, next step & close date.`);
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  if (blocked403) {
    return (
      <div
        className="max-w-3xl mx-auto my-8 rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 p-8 text-center space-y-4"
        data-testid="sales-microservice-403-state"
      >
        <div className="w-12 h-12 mx-auto rounded-xl bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center text-rose-600">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Sales Microservice Disabled (HTTP 403)
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">{blocked403.message}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="sales-microservice-module">
      {/* Header & Strict Isolation Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Module #03 · Isolated Sales Execution Microservice
            </div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
              Sales Pipeline, Proposals &amp; Revenue Forecasting
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete control over opportunity progression, stage-exit validation, multi-gate proposal approvals, scenario forecasting, slippage analysis, and commissions.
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
                onClick={() => onNavigateModule('crm')}
                className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
              >
                CRM Accounts <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          data-testid="sales-isolation-boundary-strip"
        >
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">Strict Domain Ownership:</span>
            <span className="text-slate-500">
              CRM (#02) owns relationships; Sales (#03) owns opportunities, proposals, approvals &amp; forecasts; Accounting (#08) receives Closed-Won via Event Bus.
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            Events: crm.lead.qualified → sales → sales.deal.won
          </span>
        </div>

        {/* KPI Strip */}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
            {[
              {
                label: 'Open Pipeline',
                value: `₹${(data.kpis.openPipelineINR / 100000).toFixed(1)}L`,
                accent: 'text-slate-900 dark:text-white',
              },
              {
                label: 'Weighted Forecast',
                value: `₹${(data.kpis.weightedForecastINR / 100000).toFixed(1)}L`,
                accent: 'text-indigo-600 dark:text-indigo-400',
              },
              {
                label: 'Closed Won',
                value: `₹${(data.kpis.closedWonINR / 100000).toFixed(1)}L`,
                accent: 'text-emerald-600',
              },
              {
                label: 'Stalled / Hygiene Alerts',
                value: `${data.kpis.stalledDeals} / ${data.kpis.hygieneAlerts}`,
                accent: data.kpis.hygieneAlerts > 0 ? 'text-rose-600' : 'text-emerald-600',
              },
              {
                label: 'Pending Approvals',
                value: `${data.kpis.pendingApprovals}`,
                accent: data.kpis.pendingApprovals > 0 ? 'text-amber-600' : 'text-emerald-600',
              },
              {
                label: 'Slipped Deals / Renewals',
                value: `${data.kpis.slippedDeals} · ${data.kpis.renewalExpansionCount}`,
                accent: data.kpis.slippedDeals > 0 ? 'text-amber-600' : 'text-slate-900 dark:text-white',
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

      {/* Sub-navigation Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800 flex items-center gap-6 overflow-x-auto text-xs font-medium">
        <button
          type="button"
          data-testid="sales-tab-pipeline"
          disabled={!isSubmoduleEnabled('sales.pipeline')}
          onClick={() => setActiveTab('pipeline')}
          className={`pb-2.5 border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
            activeTab === 'pipeline'
              ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          Pipeline, Stages &amp; Hygiene ({data?.opportunities.length || 0})
        </button>

        <button
          type="button"
          data-testid="sales-tab-proposals"
          disabled={!isSubmoduleEnabled('sales.proposals')}
          onClick={() => setActiveTab('proposals')}
          className={`pb-2.5 border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
            activeTab === 'proposals'
              ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Proposals &amp; Approvals ({data?.proposals.length || 0})
        </button>

        <button
          type="button"
          data-testid="sales-tab-forecasting"
          disabled={!isSubmoduleEnabled('sales.forecasting')}
          onClick={() => setActiveTab('forecasting')}
          className={`pb-2.5 border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
            activeTab === 'forecasting'
              ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          Forecasting, Quotas &amp; Commissions
        </button>

        <button
          type="button"
          data-testid="sales-tab-playbooks"
          disabled={!isSubmoduleEnabled('sales.playbooks_renewals')}
          onClick={() => setActiveTab('playbooks_renewals')}
          className={`pb-2.5 border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
            activeTab === 'playbooks_renewals'
              ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Playbooks, Competitors &amp; Renewals
        </button>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: PIPELINE, STAGE-EXIT VALIDATION & HYGIENE ASSISTANT          */}
      {/* =================================================================== */}
      {activeTab === 'pipeline' && data && (
        <div className="space-y-4">
          {/* Pipeline Hygiene Assistant */}
          {data.hygieneAssistant.items.length > 0 && (
            <div
              className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-2.5"
              data-testid="sales-pipeline-hygiene-assistant"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  Pipeline Hygiene Assistant · Avg Hygiene Score:{' '}
                  <span className="font-mono">{data.hygieneAssistant.avgHygieneScore}/100</span>
                </div>
                <div className="text-[11px] font-mono text-amber-800 dark:text-amber-300">
                  Stalled: {data.hygieneAssistant.stalledCount} · Missing Next-Step:{' '}
                  {data.hygieneAssistant.missingNextStepCount} · Stale Close-Date:{' '}
                  {data.hygieneAssistant.staleCloseDateCount}
                </div>
              </div>
              <div className="divide-y divide-amber-200/60 dark:divide-amber-900/40">
                {data.hygieneAssistant.items.map((item) => {
                  const fullOpp = data.opportunities.find((o) => o.id === item.opportunityId);
                  return (
                    <div
                      key={item.opportunityId}
                      className="py-2 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-medium text-slate-900 dark:text-white">
                          <span className="font-mono text-slate-500 mr-1.5">{item.dealCode}</span>
                          {item.title}{' '}
                          <span className="font-mono text-rose-600">
                            (Hygiene {item.hygieneScore}/100)
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">
                          {item.issues.map((iss) => iss.label).join(' · ')}
                        </div>
                      </div>
                      {fullOpp && (
                        <button
                          type="button"
                          onClick={() => setEditingOpp(fullOpp)}
                          className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium"
                        >
                          Fix Deal Hygiene
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Search opportunities, accounts, owners..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 w-72"
                />
              </div>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <option value="all">All Stages</option>
                {data.activePipeline.stages.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateOpp((v) => !v)}
              className="px-3.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> New Opportunity
            </button>
          </div>

          {showCreateOpp && (
            <form
              onSubmit={handleCreateOpp}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Create Sales Opportunity
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Opportunity Title *"
                  value={newOppForm.title}
                  onChange={(e) => setNewOppForm((p) => ({ ...p, title: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  required
                  placeholder="Customer / Account Name *"
                  value={newOppForm.accountName}
                  onChange={(e) => setNewOppForm((p) => ({ ...p, accountName: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="number"
                  required
                  placeholder="Deal Value (INR)"
                  value={newOppForm.valueINR}
                  onChange={(e) => setNewOppForm((p) => ({ ...p, valueINR: Number(e.target.value) }))}
                  className="px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <select
                  value={newOppForm.dealType}
                  onChange={(e) =>
                    setNewOppForm((p) => ({
                      ...p,
                      dealType: e.target.value as SalesOpportunity['dealType'],
                    }))
                  }
                  className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  <option value="new_business">New Business</option>
                  <option value="renewal">Renewal</option>
                  <option value="expansion">Expansion</option>
                </select>
                <input
                  type="date"
                  value={newOppForm.expectedCloseDate}
                  onChange={(e) =>
                    setNewOppForm((p) => ({ ...p, expectedCloseDate: e.target.value }))
                  }
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  placeholder="Territory"
                  value={newOppForm.territory}
                  onChange={(e) => setNewOppForm((p) => ({ ...p, territory: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  placeholder="Concrete Next Step"
                  value={newOppForm.nextStep}
                  onChange={(e) => setNewOppForm((p) => ({ ...p, nextStep: e.target.value }))}
                  className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  disabled={busyId === 'create-opp'}
                  className="px-3.5 py-2 rounded-md bg-indigo-600 text-white text-xs font-medium"
                >
                  Create Deal
                </button>
              </div>
            </form>
          )}

          {/* Opportunities Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Opportunity &amp; Account</th>
                  <th className="py-2.5 px-3 font-medium">Value / Close Date</th>
                  <th className="py-2.5 px-3 font-medium">Stage (Exit-Validated)</th>
                  <th className="py-2.5 px-3 font-medium">BANT &amp; Next Step</th>
                  <th className="py-2.5 px-3 font-medium">Hygiene</th>
                  <th className="py-2.5 px-4 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredOpps.map((opp) => (
                  <tr key={opp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-500">{opp.dealCode}</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {opp.title}
                        </span>
                        {opp.dealType !== 'new_business' && (
                          <span className="font-mono text-[10px] uppercase text-indigo-600">
                            [{opp.dealType}]
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {opp.accountName} · {opp.owner} · {opp.territory}
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono tabular-nums">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        ₹{opp.valueINR.toLocaleString('en-IN')}{' '}
                        <span className="text-slate-400 font-normal">({opp.probability}%)</span>
                      </div>
                      <div
                        className={`text-[11px] ${
                          opp.hygiene?.staleCloseDate ? 'text-rose-600 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        Close: {opp.expectedCloseDate}
                        {(opp.hygiene?.closeDateSlipCount || 0) > 0
                          ? ` · ${opp.hygiene?.closeDateSlipCount}× slip`
                          : ''}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <select
                        value={opp.stageKey}
                        disabled={busyId === `stage-${opp.id}`}
                        onChange={(e) =>
                          void handleMoveStage(opp, e.target.value as SalesStageKey)
                        }
                        className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
                      >
                        {data.activePipeline.stages.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="py-3 px-3 max-w-[230px]">
                      <div className="flex items-center gap-1 font-mono text-[10px]">
                        {[
                          { k: 'B', ok: opp.qualification.budgetVerified },
                          { k: 'A', ok: opp.qualification.authorityMapped },
                          { k: 'N', ok: opp.qualification.needDocumented },
                          { k: 'T', ok: opp.qualification.timelineConfirmed },
                        ].map((b) => (
                          <span
                            key={b.k}
                            className={`px-1 rounded border ${
                              b.ok
                                ? 'border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400'
                                : 'border-slate-200 text-slate-400 dark:border-slate-800'
                            }`}
                          >
                            {b.k}
                          </span>
                        ))}
                      </div>
                      <div
                        className={`text-[11px] truncate mt-0.5 ${
                          opp.hygiene?.missingNextStep ? 'text-rose-600 font-medium' : 'text-slate-500'
                        }`}
                      >
                        {opp.nextStep || 'Missing next step'}
                      </div>
                    </td>

                    <td className="py-3 px-3 font-mono tabular-nums">
                      <span
                        className={`font-semibold ${
                          (opp.hygiene?.hygieneScore ?? 100) >= 80
                            ? 'text-emerald-600'
                            : (opp.hygiene?.hygieneScore ?? 100) >= 60
                              ? 'text-amber-600'
                              : 'text-rose-600'
                        }`}
                      >
                        {opp.hygiene?.hygieneScore ?? 100}/100
                      </span>
                      {opp.hygiene?.isStalled && (
                        <div className="text-[10px] text-rose-600 uppercase">STALLED</div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditingOpp(opp)}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Qualify / Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PROPOSALS & MULTI-GATE APPROVALS */}
      {activeTab === 'proposals' && data && (
        <SalesProposalsApprovalsPanel
          tenantId={tenantId}
          opportunities={data.opportunities}
          proposals={data.proposals}
          approvedCatalog={data.approvedCatalog}
          onRefresh={loadOverview}
          onNotify={notify}
        />
      )}

      {/* TAB 3: FORECASTING, QUOTAS, TERRITORIES & COMMISSIONS */}
      {activeTab === 'forecasting' && data && (
        <SalesForecastQuotasPanel
          tenantId={tenantId}
          forecastReport={data.forecastReport}
          territories={data.territories}
          commissions={data.commissions}
          onRefresh={loadOverview}
          onNotify={notify}
        />
      )}

      {/* TAB 4: PLAYBOOKS, COMPETITORS, RENEWALS & PIPELINE RULES */}
      {activeTab === 'playbooks_renewals' && data && (
        <SalesPlaybooksRenewalsPanel
          tenantId={tenantId}
          activePipeline={data.activePipeline}
          competitors={data.competitors}
          playbooks={data.playbooks}
          renewalsAndExpansions={data.renewalsAndExpansions}
          onRefresh={loadOverview}
          onNotify={notify}
        />
      )}

      {/* Stage-Exit Validation Block Modal */}
      {stageBlockModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          data-testid="sales-stage-exit-modal"
        >
          <div className="w-full max-w-lg rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-950 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  Stage-Exit Validation Blocked ({stageBlockModal.opp.dealCode})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Required exit criteria must be satisfied before advancing to{' '}
                  <span className="font-mono uppercase">{stageBlockModal.toStage.replace('_', ' ')}</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStageBlockModal(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {stageBlockModal.missingCriteria.map((m) => (
                <div key={m.requirement} className="py-2">
                  <div className="font-semibold text-rose-600">{m.label}</div>
                  <div className="text-slate-500">{m.guidance}</div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const target = stageBlockModal.opp;
                  setStageBlockModal(null);
                  setEditingOpp(target);
                }}
                className="px-3 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-medium"
              >
                Complete Qualification Fields
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleMoveStage(stageBlockModal.opp, stageBlockModal.toStage, {
                    managerOverride: true,
                  })
                }
                className="px-3 py-1.5 rounded-md border border-amber-400 text-amber-800 dark:text-amber-300 text-xs font-medium"
              >
                Manager Override
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loss Reason Modal */}
      {lossModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Capture Loss Reason ({lossModal.opp.dealCode})
            </h3>
            <select
              value={lossModal.lossCategory}
              onChange={(e) => setLossModal((p) => (p ? { ...p, lossCategory: e.target.value } : null))}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <option value="price">Price / Commercial Fit</option>
              <option value="competitor">Lost to Competitor</option>
              <option value="no_decision">No Decision / Budget Frozen</option>
              <option value="timing">Timing / Project Deferred</option>
              <option value="product_gap">Product Capability Gap</option>
            </select>
            <textarea
              rows={3}
              placeholder="Document detailed loss reason..."
              value={lossModal.lossReason}
              onChange={(e) => setLossModal((p) => (p ? { ...p, lossReason: e.target.value } : null))}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLossModal(null)}
                className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!lossModal.lossReason.trim()}
                onClick={() =>
                  void handleMoveStage(lossModal.opp, 'closed_lost', {
                    lossCategory: lossModal.lossCategory,
                    lossReason: lossModal.lossReason,
                  })
                }
                className="px-3 py-1.5 rounded bg-rose-600 text-white text-xs font-medium disabled:opacity-50"
              >
                Confirm Closed Lost
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deal Qualification, Next Step & Close Date Editor Modal */}
      {editingOpp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleSaveOpportunityDetails}
            className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-slate-500">{editingOpp.dealCode}</div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {editingOpp.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingOpp(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-500 block">Deal Value (INR)</span>
                <input
                  type="number"
                  value={editingOpp.valueINR}
                  onChange={(e) =>
                    setEditingOpp((p) => (p ? { ...p, valueINR: Number(e.target.value) } : null))
                  }
                  className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 block">Probability %</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editingOpp.probability}
                  onChange={(e) =>
                    setEditingOpp((p) => (p ? { ...p, probability: Number(e.target.value) } : null))
                  }
                  className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 block">Expected Close Date</span>
                <input
                  type="date"
                  value={editingOpp.expectedCloseDate}
                  onChange={(e) =>
                    setEditingOpp((p) =>
                      p ? { ...p, expectedCloseDate: e.target.value } : null
                    )
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                />
              </label>
            </div>

            <label className="space-y-1 block text-xs">
              <span className="text-slate-500 block">Concrete Next Step</span>
              <input
                type="text"
                value={editingOpp.nextStep}
                onChange={(e) =>
                  setEditingOpp((p) => (p ? { ...p, nextStep: e.target.value } : null))
                }
                placeholder="e.g. Confirm CFO budget sign-off on Thursday"
                className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              />
            </label>

            <div className="space-y-2 text-xs">
              <div className="font-semibold text-slate-500 uppercase tracking-wider text-[11px]">
                Deal Qualification Checklist (BANT)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { key: 'budgetVerified', label: 'Budget Verified' },
                    { key: 'authorityMapped', label: 'Authority Mapped' },
                    { key: 'needDocumented', label: 'Need Documented' },
                    { key: 'timelineConfirmed', label: 'Timeline Confirmed' },
                  ] as const
                ).map((q) => (
                  <label
                    key={q.key}
                    className="flex items-center gap-2 p-2 rounded border border-slate-200 dark:border-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={editingOpp.qualification[q.key]}
                      onChange={(e) =>
                        setEditingOpp((p) =>
                          p
                            ? {
                                ...p,
                                qualification: {
                                  ...p.qualification,
                                  [q.key]: e.target.checked,
                                },
                              }
                            : null
                        )
                      }
                    />
                    <span>{q.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingOpp(null)}
                className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === `edit-${editingOpp.id}`}
                className="px-3.5 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Save Qualification
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
