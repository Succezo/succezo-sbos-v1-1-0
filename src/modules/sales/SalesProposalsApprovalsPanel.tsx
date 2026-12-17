import React, { useState } from 'react';
import {
  Check,
  CopyPlus,
  FileText,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type {
  ApprovedCatalogProduct,
  SalesOpportunity,
  SalesProposal,
  SalesProposalApprovalGate,
} from './salesTypes';

interface SalesProposalsApprovalsPanelProps {
  tenantId: string;
  opportunities: SalesOpportunity[];
  proposals: SalesProposal[];
  approvedCatalog: ApprovedCatalogProduct[];
  onRefresh: () => Promise<void> | void;
  onNotify: (tone: 'success' | 'error' | 'warning', message: string) => void;
}

export const SalesProposalsApprovalsPanel: React.FC<SalesProposalsApprovalsPanelProps> = ({
  tenantId,
  opportunities,
  proposals,
  approvedCatalog,
  onRefresh,
  onNotify,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);

  const [form, setForm] = useState({
    opportunityId: opportunities[0]?.id || '',
    sku: approvedCatalog[0]?.sku || '',
    quantity: 2,
    discountPercent: 10,
    paymentTerms: 'Net 30',
    nonStandardTermInput: '',
    legalClausesFlagged: false,
  });

  const handleGenerateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    const oppId = form.opportunityId || opportunities[0]?.id;
    const sku = form.sku || approvedCatalog[0]?.sku;
    if (!oppId || !sku) return;
    setBusyId('create-prop');
    try {
      const nonStandardTerms = form.nonStandardTermInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await authorizedFetch('/api/services/sales/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({
          opportunityId: oppId,
          lineItems: [{ sku, quantity: Number(form.quantity) || 1, discountPercent: Number(form.discountPercent) || 0 }],
          paymentTerms: form.paymentTerms,
          nonStandardTerms,
          legalClausesFlagged: form.legalClausesFlagged,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify('error', data?.error || 'Unable to generate proposal.');
        return;
      }
      setShowBuilder(false);
      setForm((p) => ({ ...p, nonStandardTermInput: '', legalClausesFlagged: false }));
      const pendingCount = (data.proposal?.approvalGates || []).filter(
        (g: SalesProposalApprovalGate) => g.required && g.status === 'pending'
      ).length;
      onNotify(
        pendingCount > 0 ? 'warning' : 'success',
        `Proposal ${data.proposal?.proposalNumber} v${data.proposal?.version} generated${
          pendingCount > 0 ? ` — ${pendingCount} approval gate(s) triggered.` : ' cleanly within guardrails.'
        }`
      );
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleReviseProposal = async (prop: SalesProposal) => {
    setBusyId(`rev-${prop.id}`);
    try {
      const nextDiscount = Math.max(0, prop.discountPercent - 5);
      const res = await authorizedFetch(`/api/services/sales/proposals/${prop.id}/revise`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({ discountPercent: nextDiscount }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify('error', data?.error || 'Revision failed.');
        return;
      }
      onNotify(
        'success',
        `Created ${data.proposal?.proposalNumber} v${data.proposal?.version} (prior v${prop.version} superseded).`
      );
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleGateDecision = async (
    prop: SalesProposal,
    gateType: SalesProposalApprovalGate['gateType'],
    decision: 'approved' | 'rejected'
  ) => {
    setBusyId(`gate-${prop.id}-${gateType}`);
    try {
      const res = await authorizedFetch(
        `/api/services/sales/proposals/${prop.id}/approvals/${gateType}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
          body: JSON.stringify({ decision }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify('error', data?.error || 'Unable to record approval decision.');
        return;
      }
      onNotify(
        decision === 'approved' ? 'success' : 'warning',
        `${gateType.replace(/_/g, ' ')} gate ${decision} for ${prop.proposalNumber} v${prop.version}.`
      );
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleProposalStatus = async (prop: SalesProposal, status: 'sent' | 'accepted' | 'rejected') => {
    setBusyId(`stat-${prop.id}-${status}`);
    try {
      const res = await authorizedFetch(`/api/services/sales/proposals/${prop.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        onNotify('warning', data?.error || 'Required commercial approval gates are still pending.');
        return;
      }
      if (!res.ok) {
        onNotify('error', data?.error || 'Status update failed.');
        return;
      }
      onNotify('success', `${prop.proposalNumber} v${prop.version} marked ${status.toUpperCase()}.`);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4" data-testid="sales-proposals-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            Versioned Quotations, Approved Catalog Pricing &amp; Commercial Approval Gates
          </h3>
          <p className="text-xs text-slate-500">
            Discounts &gt;15%, Margin &lt;35%, Non-Standard Terms, and Legal clauses automatically enforce maker-checker sign-off before customer dispatch.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowBuilder((v) => !v)}
          className="px-3.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> Generate Proposal
        </button>
      </div>

      {showBuilder && (
        <form
          onSubmit={handleGenerateProposal}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Create Approved-Catalog Proposal (Auto-Evaluates Discount, Margin &amp; Term Approvals)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <select
              value={form.opportunityId || opportunities[0]?.id || ''}
              onChange={(e) => setForm((p) => ({ ...p, opportunityId: e.target.value }))}
              className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            >
              {opportunities.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.dealCode} · {o.title}
                </option>
              ))}
            </select>
            <select
              value={form.sku || approvedCatalog[0]?.sku || ''}
              onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value }))}
              className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            >
              {approvedCatalog.map((c) => (
                <option key={c.sku} value={c.sku}>
                  {c.sku} · {c.title} (₹{c.unitListPriceINR.toLocaleString('en-IN')})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={100}
              value={form.quantity}
              onChange={(e) => setForm((p) => ({ ...p, quantity: Number(e.target.value) }))}
              placeholder="Quantity"
              className="px-2.5 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            />
            <input
              type="number"
              min={0}
              max={60}
              value={form.discountPercent}
              onChange={(e) => setForm((p) => ({ ...p, discountPercent: Number(e.target.value) }))}
              placeholder="Discount % (>15 triggers gate)"
              className="px-2.5 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
            <input
              type="text"
              placeholder="Non-standard terms (comma-separated, e.g. Net 60, Custom SLA)"
              value={form.nonStandardTermInput}
              onChange={(e) => setForm((p) => ({ ...p, nonStandardTermInput: e.target.value }))}
              className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 sm:col-span-2"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={form.legalClausesFlagged}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, legalClausesFlagged: e.target.checked }))
                  }
                />
                Legal Redlines
              </label>
              <button
                type="submit"
                disabled={busyId === 'create-prop'}
                className="px-3.5 py-2 rounded-md bg-indigo-600 text-white text-xs font-medium"
              >
                Create v1
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Proposals List */}
      <div className="space-y-3">
        {proposals.map((prop) => {
          const requiredGates = prop.approvalGates.filter((g) => g.required);
          const pendingGates = requiredGates.filter((g) => g.status === 'pending');
          return (
            <div
              key={prop.id}
              className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 ${
                prop.status === 'superseded' ? 'opacity-60' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                      {prop.proposalNumber} · v{prop.version}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white text-sm">
                      {prop.opportunityTitle}
                    </span>
                    <span
                      className={`font-mono uppercase text-[10px] font-semibold ${
                        prop.status === 'accepted'
                          ? 'text-emerald-600'
                          : prop.status === 'pending_approval'
                            ? 'text-amber-600'
                            : prop.status === 'rejected'
                              ? 'text-rose-600'
                              : 'text-slate-500'
                      }`}
                    >
                      [{prop.status.replace('_', ' ')}]
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {prop.accountName} · Terms: {prop.paymentTerms} · Valid until {prop.validUntil}
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums">
                  <div className="text-base font-semibold text-slate-900 dark:text-white">
                    ₹{prop.netTotalINR.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Disc {prop.discountPercent}% · Margin{' '}
                    <span
                      className={
                        prop.grossMarginPercent < 35
                          ? 'text-rose-600 font-semibold'
                          : 'text-emerald-600'
                      }
                    >
                      {prop.grossMarginPercent}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Multi-Gate Approval Bar */}
              {requiredGates.length > 0 ? (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-3 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                    Commercial Approval Gates ({requiredGates.length - pendingGates.length}/{requiredGates.length} cleared)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {requiredGates.map((gate) => (
                      <div
                        key={gate.gateType}
                        className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>{gate.label}</span>
                            <span
                              className={`font-mono text-[10px] uppercase ${
                                gate.status === 'approved'
                                  ? 'text-emerald-600'
                                  : gate.status === 'rejected'
                                    ? 'text-rose-600'
                                    : 'text-amber-600'
                              }`}
                            >
                              ({gate.status})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {gate.triggerReason}
                          </div>
                        </div>
                        {gate.status === 'pending' && prop.status !== 'superseded' && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={busyId === `gate-${prop.id}-${gate.gateType}`}
                              onClick={() => void handleGateDecision(prop, gate.gateType, 'approved')}
                              className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white"
                              title={`Approve ${gate.label}`}
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === `gate-${prop.id}-${gate.gateType}`}
                              onClick={() => void handleGateDecision(prop, gate.gateType, 'rejected')}
                              className="p-1.5 rounded bg-rose-600 hover:bg-rose-700 text-white"
                              title={`Reject ${gate.label}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> All commercial guardrails satisfied — zero special approvals required.
                </div>
              )}

              {/* Actions */}
              {prop.status !== 'superseded' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="font-mono text-[11px] text-slate-500">
                    {prop.lineItems.map((li) => `${li.quantity}× ${li.sku}`).join(' · ')}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === `rev-${prop.id}`}
                      onClick={() => void handleReviseProposal(prop)}
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
                    >
                      <CopyPlus className="w-3 h-3" /> New Version (v{prop.version + 1})
                    </button>
                    {prop.status !== 'accepted' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === `stat-${prop.id}-sent`}
                          onClick={() => void handleProposalStatus(prop, 'sent')}
                          className="px-2.5 py-1 rounded border border-indigo-300 text-indigo-700 dark:border-indigo-800 dark:text-indigo-300 flex items-center gap-1"
                        >
                          <Send className="w-3 h-3" /> Dispatch
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `stat-${prop.id}-accepted`}
                          onClick={() => void handleProposalStatus(prop, 'accepted')}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                        >
                          Mark Accepted
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
