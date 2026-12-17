import React, { useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Globe2,
  Plus,
  Scale,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type {
  SalesCommission,
  SalesOverviewPayload,
  SalesTarget,
  SalesTerritory,
} from './salesTypes';

interface SalesForecastQuotasPanelProps {
  tenantId: string;
  forecastReport: SalesOverviewPayload['forecastReport'];
  territories: SalesTerritory[];
  commissions: SalesCommission[];
  onRefresh: () => Promise<void> | void;
  onNotify: (tone: 'success' | 'error' | 'warning', message: string) => void;
}

type ForecastDimension = 'byEmployee' | 'byTeam' | 'byTerritory' | 'byProduct' | 'byPeriod';

export const SalesForecastQuotasPanel: React.FC<SalesForecastQuotasPanelProps> = ({
  tenantId,
  forecastReport,
  territories,
  commissions,
  onRefresh,
  onNotify,
}) => {
  const [dimension, setDimension] = useState<ForecastDimension>('byEmployee');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [disputeReasonByComm, setDisputeReasonByComm] = useState<Record<string, string>>({});

  const [targetForm, setTargetForm] = useState({
    scopeType: 'employee' as SalesTarget['scopeType'],
    scopeName: '',
    period: new Date().toISOString().slice(0, 7),
    targetINR: 2000000,
  });

  const [terrForm, setTerrForm] = useState({
    name: '',
    region: '',
    segment: 'Enterprise',
    owner: '',
    team: '',
    quotaAllocationINR: 3000000,
  });

  const dimRows = forecastReport.dimensions[dimension] || [];

  const handleAddTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetForm.scopeName.trim()) return;
    setBusyId('add-target');
    try {
      const res = await authorizedFetch('/api/services/sales/forecasts/targets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(targetForm),
      });
      if (res.ok) {
        setTargetForm((p) => ({ ...p, scopeName: '' }));
        onNotify('success', 'Sales quota target saved.');
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTarget = async (id: string) => {
    setBusyId(`del-tgt-${id}`);
    try {
      const res = await authorizedFetch(`/api/services/sales/forecasts/targets/${id}`, {
        method: 'DELETE',
        headers: { 'X-Tenant-ID': tenantId },
      });
      if (res.ok) {
        onNotify('success', 'Target removed.');
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleAddTerritory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!terrForm.name.trim() || !terrForm.owner.trim()) return;
    setBusyId('add-terr');
    try {
      const res = await authorizedFetch('/api/services/sales/forecasts/territories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify(terrForm),
      });
      if (res.ok) {
        setTerrForm({
          name: '',
          region: '',
          segment: 'Enterprise',
          owner: '',
          team: '',
          quotaAllocationINR: 3000000,
        });
        onNotify('success', 'Sales territory saved.');
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRecalculateCommissions = async () => {
    setBusyId('calc-comm');
    try {
      const res = await authorizedFetch('/api/services/sales/forecasts/commissions/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        onNotify('success', 'Commissions recalculated from closed-won deals & quota attainment tiers.');
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRaiseDispute = async (comm: SalesCommission) => {
    const reason = (disputeReasonByComm[comm.id] || '').trim() || 'Quota accelerator tier discrepancy';
    setBusyId(`disp-${comm.id}`);
    try {
      const res = await authorizedFetch(
        `/api/services/sales/forecasts/commissions/${comm.id}/dispute`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({
            reason,
            expectedAmountINR: Math.round(comm.commissionAmountINR * 1.15),
          }),
        }
      );
      if (res.ok) {
        onNotify('warning', `Commission dispute raised for ${comm.dealCode}.`);
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveDispute = async (comm: SalesCommission, reviewStatus: 'adjusted' | 'upheld') => {
    setBusyId(`res-disp-${comm.id}`);
    try {
      const res = await authorizedFetch(
        `/api/services/sales/forecasts/commissions/${comm.id}/dispute`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({
            reviewStatus,
            adjustedAmountINR:
              reviewStatus === 'adjusted'
                ? comm.dispute?.expectedAmountINR || Math.round(comm.commissionAmountINR * 1.1)
                : undefined,
            resolutionNote:
              reviewStatus === 'adjusted'
                ? 'Approved accelerator adjustment after Finance review'
                : 'Original calculation upheld per commission plan policy',
          }),
        }
      );
      if (res.ok) {
        onNotify('success', `Commission dispute ${reviewStatus} for ${comm.dealCode}.`);
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5" data-testid="sales-forecast-quotas-panel">
      {/* Forecast Scenario Analysis */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
              Forecast Scenario Analysis &amp; Multi-Dimensional Rollup
            </h3>
            <p className="text-xs text-slate-500">
              Slippage haircut applied in Downside scenario: ₹
              {forecastReport.summary.slippageRiskDiscountINR.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="flex items-center gap-1 text-xs">
            {(
              [
                { id: 'byEmployee', label: 'Employee' },
                { id: 'byTeam', label: 'Team' },
                { id: 'byTerritory', label: 'Territory' },
                { id: 'byProduct', label: 'Product' },
                { id: 'byPeriod', label: 'Period' },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDimension(d.id)}
                className={`px-2.5 py-1 rounded-md border text-xs ${
                  dimension === d.id
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {forecastReport.scenarios.map((sc) => (
            <div
              key={sc.id}
              className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 space-y-1"
            >
              <div className="text-[11px] uppercase tracking-wider text-slate-500">{sc.label}</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                ₹{sc.projectedRevenueINR.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-slate-500">{sc.assumptions}</div>
            </div>
          ))}
        </div>

        {/* Multi-Dimensional Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                <th className="py-2 pr-3 font-medium">Dimension</th>
                <th className="py-2 px-3 text-right font-medium">Deals</th>
                <th className="py-2 px-3 text-right font-medium">Closed Won</th>
                <th className="py-2 px-3 text-right font-medium">Open Pipeline</th>
                <th className="py-2 pl-3 text-right font-medium">Weighted Forecast</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
              {dimRows.map((row) => (
                <tr key={row.dimension}>
                  <td className="py-2.5 pr-3 font-sans font-medium text-slate-900 dark:text-white">
                    {row.dimension}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-500">{row.dealCount}</td>
                  <td className="py-2.5 px-3 text-right text-emerald-600">
                    ₹{row.closedWonINR.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                    ₹{row.openPipelineINR.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-semibold text-indigo-600 dark:text-indigo-400">
                    ₹{row.weightedForecastINR.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deal Slippage Analysis */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Deal Slippage Analysis
          </h3>
          <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
            {forecastReport.slippageAnalysis.slippedDealCount} slipped deal(s) · Avg +
            {forecastReport.slippageAnalysis.avgSlipDays}d · Value at risk: ₹
            {forecastReport.slippageAnalysis.totalSlippedValueINR.toLocaleString('en-IN')}
          </div>
        </div>
        {forecastReport.slippageAnalysis.deals.length === 0 ? (
          <div className="text-xs text-emerald-600 py-3">
            Zero close-date slips recorded across active opportunities.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {forecastReport.slippageAnalysis.deals.map((d) => (
              <div key={d.opportunityId} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">
                    <span className="font-mono text-slate-500 mr-1.5">{d.dealCode}</span>
                    {d.title}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Owner: {d.owner} · Original {d.originalCloseDate} → Current {d.expectedCloseDate} ·{' '}
                    {d.latestReason}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="font-semibold text-rose-600">
                    {d.slipCount}× slip (+{d.totalSlipDays}d)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    ₹{d.valueINR.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Targets / Quota Attainment & Territories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Target className="w-4 h-4 text-indigo-600" />
            Sales Targets &amp; Quota Attainment
          </h3>
          <form onSubmit={handleAddTarget} className="grid grid-cols-4 gap-2">
            <select
              value={targetForm.scopeType}
              onChange={(e) =>
                setTargetForm((p) => ({
                  ...p,
                  scopeType: e.target.value as SalesTarget['scopeType'],
                }))
              }
              className="px-2 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            >
              <option value="employee">Employee</option>
              <option value="team">Team</option>
              <option value="territory">Territory</option>
            </select>
            <input
              type="text"
              required
              placeholder="Owner / Team / Region"
              value={targetForm.scopeName}
              onChange={(e) => setTargetForm((p) => ({ ...p, scopeName: e.target.value }))}
              className="px-2 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            />
            <input
              type="number"
              required
              value={targetForm.targetINR}
              onChange={(e) => setTargetForm((p) => ({ ...p, targetINR: Number(e.target.value) }))}
              className="px-2 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={busyId === 'add-target'}
              className="px-2.5 py-1.5 rounded bg-indigo-600 text-white text-xs font-medium"
            >
              + Quota
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {forecastReport.quotaAttainment.map((q) => (
              <div key={q.id} className="py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono uppercase text-[10px] text-slate-500 mr-1.5">
                      {q.scopeType}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white">{q.scopeName}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {q.attainmentPercent}% won
                    </span>
                    <span className="text-slate-500">({q.projectedAttainmentPercent}% proj)</span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTarget(q.id)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full"
                    style={{ width: `${Math.min(100, q.attainmentPercent || 0)}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  Won ₹{(q.closedWonINR || 0).toLocaleString('en-IN')} / Target ₹
                  {q.targetINR.toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Territory Management */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-indigo-600" />
            Territory Ownership &amp; Quota Allocation
          </h3>
          <form onSubmit={handleAddTerritory} className="grid grid-cols-3 gap-2">
            <input
              type="text"
              required
              placeholder="Territory Name *"
              value={terrForm.name}
              onChange={(e) => setTerrForm((p) => ({ ...p, name: e.target.value }))}
              className="px-2 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              required
              placeholder="Owner Email *"
              value={terrForm.owner}
              onChange={(e) => setTerrForm((p) => ({ ...p, owner: e.target.value }))}
              className="px-2 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={busyId === 'add-terr'}
              className="px-2.5 py-1.5 rounded bg-slate-900 dark:bg-indigo-600 text-white text-xs font-medium flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Territory
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {territories.map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">{t.name}</div>
                  <div className="text-[11px] text-slate-500">
                    Owner: {t.owner} · {t.team} · {t.segment}
                  </div>
                </div>
                <div className="font-mono text-slate-700 dark:text-slate-300">
                  ₹{t.quotaAllocationINR.toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Commission Calculation & Dispute Review */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Calculator className="w-4 h-4 text-indigo-600" />
              Commission Calculation &amp; Dispute Review
            </h3>
            <p className="text-xs text-slate-500">
              Automatically applies deal-type rates, quota attainment accelerators (&gt;=80% / &gt;=100%), and excessive-discount clawbacks.
            </p>
          </div>
          <button
            type="button"
            disabled={busyId === 'calc-comm'}
            onClick={() => void handleRecalculateCommissions()}
            className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
          >
            Recalculate Commissions
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {commissions.map((comm) => (
            <div key={comm.id} className="py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">
                    <span className="font-mono text-slate-500 mr-1.5">{comm.dealCode}</span>
                    {comm.dealTitle}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Rep: {comm.owner} · Attainment {comm.quotaAttainmentPercent}% · Rate{' '}
                    {comm.appliedRatePercent}% · Clawback ₹{comm.discountClawbackINR.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-sm font-semibold text-emerald-600">
                    ₹{comm.commissionAmountINR.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] uppercase text-slate-500">{comm.status}</div>
                </div>
              </div>

              {comm.dispute ? (
                <div className="p-2.5 rounded-md border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-medium text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <Scale className="w-3.5 h-3.5" />
                      Dispute [{comm.dispute.reviewStatus.toUpperCase()}]: {comm.dispute.reason}
                    </div>
                    {comm.dispute.resolutionNote && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        Resolution: {comm.dispute.resolutionNote}
                      </div>
                    )}
                  </div>
                  {comm.dispute.reviewStatus === 'open' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === `res-disp-${comm.id}`}
                        onClick={() => void handleResolveDispute(comm, 'adjusted')}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-medium"
                      >
                        Approve Adjustment
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `res-disp-${comm.id}`}
                        onClick={() => void handleResolveDispute(comm, 'upheld')}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px]"
                      >
                        Uphold Original
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Raise commission dispute reason (optional)..."
                    value={disputeReasonByComm[comm.id] || ''}
                    onChange={(e) =>
                      setDisputeReasonByComm((p) => ({ ...p, [comm.id]: e.target.value }))
                    }
                    className="flex-1 px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    disabled={busyId === `disp-${comm.id}`}
                    onClick={() => void handleRaiseDispute(comm)}
                    className="px-2.5 py-1 rounded border border-amber-300 text-amber-800 dark:border-amber-800 dark:text-amber-300 text-[11px]"
                  >
                    Flag Dispute
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
