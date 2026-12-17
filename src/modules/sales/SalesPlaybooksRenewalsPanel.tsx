import React, { useState } from 'react';
import { BookOpen, Check, Plus, RefreshCw, Shield, SlidersHorizontal, Swords, Trash2 } from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type {
  SalesCompetitor,
  SalesOpportunity,
  SalesPipelineConfig,
  SalesPlaybook,
  SalesStageKey,
} from './salesTypes';

interface SalesPlaybooksRenewalsPanelProps {
  tenantId: string;
  activePipeline: SalesPipelineConfig;
  competitors: SalesCompetitor[];
  playbooks: SalesPlaybook[];
  renewalsAndExpansions: SalesOpportunity[];
  onRefresh: () => Promise<void> | void;
  onNotify: (tone: 'success' | 'error' | 'warning', message: string) => void;
}

export const SalesPlaybooksRenewalsPanel: React.FC<SalesPlaybooksRenewalsPanelProps> = ({
  tenantId,
  activePipeline,
  competitors,
  playbooks,
  renewalsAndExpansions,
  onRefresh,
  onNotify,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [compForm, setCompForm] = useState({
    name: '',
    tier: 'primary' as SalesCompetitor['tier'],
    strengths: '',
    weaknesses: '',
    winStrategy: '',
  });
  const [pbForm, setPbForm] = useState({
    stageKey: 'discovery' as SalesStageKey,
    title: '',
    objective: '',
    talkTrack: '',
  });
  const [renForm, setRenForm] = useState({
    title: '',
    accountName: '',
    dealType: 'renewal' as 'renewal' | 'expansion',
    currentArrINR: 900000,
    expansionDeltaINR: 250000,
    expectedCloseDate: new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10),
  });

  const handleAddCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compForm.name.trim()) return;
    setBusyId('add-comp');
    try {
      const res = await authorizedFetch('/api/services/sales/renewals/competitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(compForm),
      });
      if (res.ok) {
        setCompForm({ name: '', tier: 'primary', strengths: '', weaknesses: '', winStrategy: '' });
        onNotify('success', 'Competitor battlecard recorded.');
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCompetitor = async (id: string) => {
    setBusyId(`del-comp-${id}`);
    try {
      const res = await authorizedFetch(`/api/services/sales/renewals/competitors/${id}`, {
        method: 'DELETE',
        headers: { 'X-Tenant-ID': tenantId },
      });
      if (res.ok) {
        onNotify('success', 'Competitor removed.');
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleAddPlaybook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pbForm.title.trim()) return;
    setBusyId('add-pb');
    try {
      const res = await authorizedFetch('/api/services/sales/renewals/playbooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(pbForm),
      });
      if (res.ok) {
        setPbForm({ stageKey: 'discovery', title: '', objective: '', talkTrack: '' });
        onNotify('success', 'Sales playbook saved.');
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateRenewalOrExpansion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renForm.title.trim() || !renForm.accountName.trim()) return;
    setBusyId('add-ren');
    try {
      const totalVal = Number(renForm.currentArrINR) + Number(renForm.expansionDeltaINR);
      const res = await authorizedFetch('/api/services/sales/pipeline/opportunities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({
          title: renForm.title,
          accountName: renForm.accountName,
          dealType: renForm.dealType,
          valueINR: totalVal,
          currentArrINR: Number(renForm.currentArrINR),
          expansionDeltaINR: Number(renForm.expansionDeltaINR),
          expectedCloseDate: renForm.expectedCloseDate,
          stageKey: 'discovery',
          nextStep: 'Confirm renewal & expansion commercial scope with Account Sponsor',
        }),
      });
      if (res.ok) {
        setRenForm((p) => ({ ...p, title: '', accountName: '' }));
        onNotify('success', `${renForm.dealType} opportunity added to pipeline.`);
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5" data-testid="sales-playbooks-renewals-panel">
      {/* Renewal & Expansion Opportunities */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-indigo-600" />
            Renewal &amp; Expansion Opportunities ({renewalsAndExpansions.length})
          </h3>
          <p className="text-xs text-slate-500">
            Track base ARR retention alongside net-new expansion uplift across existing customer accounts.
          </p>
        </div>

        <form onSubmit={handleCreateRenewalOrExpansion} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
          <input
            type="text"
            required
            placeholder="Opportunity Title *"
            value={renForm.title}
            onChange={(e) => setRenForm((p) => ({ ...p, title: e.target.value }))}
            className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 sm:col-span-2"
          />
          <input
            type="text"
            required
            placeholder="Account Name *"
            value={renForm.accountName}
            onChange={(e) => setRenForm((p) => ({ ...p, accountName: e.target.value }))}
            className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
          />
          <select
            value={renForm.dealType}
            onChange={(e) =>
              setRenForm((p) => ({ ...p, dealType: e.target.value as 'renewal' | 'expansion' }))
            }
            className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
          >
            <option value="renewal">Renewal</option>
            <option value="expansion">Expansion</option>
          </select>
          <input
            type="number"
            placeholder="Expansion Delta ₹"
            value={renForm.expansionDeltaINR}
            onChange={(e) => setRenForm((p) => ({ ...p, expansionDeltaINR: Number(e.target.value) }))}
            className="px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={busyId === 'add-ren'}
            className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium"
          >
            + Track Deal
          </button>
        </form>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {renewalsAndExpansions.map((opp) => (
            <div key={opp.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="font-mono text-indigo-600 uppercase text-[10px]">
                    [{opp.dealType}]
                  </span>
                  <span>{opp.title}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {opp.accountName} · Stage: {opp.stageKey} · Target Close: {opp.expectedCloseDate}
                </div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="font-semibold text-slate-900 dark:text-white">
                  ₹{opp.valueINR.toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-emerald-600">
                  Base ₹{(opp.currentArrINR || 0).toLocaleString('en-IN')} + Uplift ₹
                  {(opp.expansionDeltaINR || 0).toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Competitor Battlecards & Sales Playbooks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Competitor Tracking */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Swords className="w-4 h-4 text-rose-600" />
            Competitor Tracking &amp; Battlecards
          </h3>
          <form onSubmit={handleAddCompetitor} className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                placeholder="Competitor Name *"
                value={compForm.name}
                onChange={(e) => setCompForm((p) => ({ ...p, name: e.target.value }))}
                className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 col-span-2"
              />
              <select
                value={compForm.tier}
                onChange={(e) =>
                  setCompForm((p) => ({ ...p, tier: e.target.value as SalesCompetitor['tier'] }))
                }
                className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              >
                <option value="primary">Primary</option>
                <option value="legacy">Legacy</option>
                <option value="niche">Niche</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Win strategy / differentiator..."
                value={compForm.winStrategy}
                onChange={(e) => setCompForm((p) => ({ ...p, winStrategy: e.target.value }))}
                className="flex-1 px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={busyId === 'add-comp'}
                className="px-3 py-1.5 rounded bg-slate-900 dark:bg-indigo-600 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {competitors.map((c) => (
              <div key={c.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {c.name}{' '}
                    <span className="font-mono text-[10px] uppercase text-slate-500">[{c.tier}]</span>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `del-comp-${c.id}`}
                    onClick={() => void handleDeleteCompetitor(c.id)}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">Win Strategy:</span>{' '}
                  {c.winStrategy}
                </div>
                {c.weaknesses.length > 0 && (
                  <div className="text-[11px] text-slate-500">
                    Weaknesses: {c.weaknesses.join(' · ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Sales Playbooks */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-indigo-600" />
            Stage-Linked Sales Playbooks
          </h3>
          <form onSubmit={handleAddPlaybook} className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <select
                value={pbForm.stageKey}
                onChange={(e) => setPbForm((p) => ({ ...p, stageKey: e.target.value as SalesStageKey }))}
                className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              >
                <option value="qualification">Qualification</option>
                <option value="discovery">Discovery</option>
                <option value="proposal">Proposal</option>
                <option value="negotiation">Negotiation</option>
              </select>
              <input
                type="text"
                required
                placeholder="Playbook Title *"
                value={pbForm.title}
                onChange={(e) => setPbForm((p) => ({ ...p, title: e.target.value }))}
                className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 col-span-2"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Talk track / discovery prompt..."
                value={pbForm.talkTrack}
                onChange={(e) => setPbForm((p) => ({ ...p, talkTrack: e.target.value }))}
                className="flex-1 px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={busyId === 'add-pb'}
                className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {playbooks.map((pb) => (
              <div key={pb.id} className="py-3 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono uppercase text-[10px] text-indigo-600">
                    [{pb.stageKey}]
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">{pb.title}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400">{pb.objective}</p>
                {pb.checklist.length > 0 && (
                  <ul className="space-y-0.5 text-[11px] text-slate-500">
                    {pb.checklist.map((item, i) => (
                      <li key={i} className="flex items-start gap-1">
                        <Check className="w-3 h-3 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Configured Pipeline Stages & Stage-Exit Validation Rules */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
            Configured Pipeline Stages &amp; Stage-Exit Validation Matrix ({activePipeline.name})
          </h3>
          <span className="text-[11px] font-mono text-slate-500">
            Enforced server-side on stage advancement
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {activePipeline.stages.map((stg) => (
            <div
              key={stg.id}
              className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1"
            >
              <div className="flex items-center justify-between font-medium">
                <span className="text-slate-900 dark:text-white">
                  {stg.order}. {stg.name}
                </span>
                <span className="font-mono text-indigo-600">{stg.defaultProbability}%</span>
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                Max {stg.maxDaysInStage}d · Forecast: {stg.forecastCategory}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                <Shield className="w-3 h-3 inline mr-1 text-emerald-600" />
                Exit Rules:{' '}
                {stg.exitRequirements.length > 0
                  ? stg.exitRequirements.map((r) => r.replace(/_/g, ' ')).join(', ')
                  : 'Terminal stage'}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
