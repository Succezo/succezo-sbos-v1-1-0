import React, { useMemo, useState } from 'react';
import { Building2, Link2, Network, Plus, Trash2, User } from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type { CrmAccount, CrmRelationshipGraph, CrmRelationshipType } from './crmTypes';

interface CrmRelationshipGraphViewProps {
  tenantId: string;
  accounts: CrmAccount[];
  graph?: CrmRelationshipGraph;
  onRefresh: () => Promise<void> | void;
  onSelectAccount: (accountId: string) => void;
  onNotify: (tone: 'success' | 'error' | 'warning', message: string) => void;
}

export const CrmRelationshipGraphView: React.FC<CrmRelationshipGraphViewProps> = ({
  tenantId,
  accounts,
  graph,
  onRefresh,
  onSelectAccount,
  onNotify,
}) => {
  const [focusAccountId, setFocusAccountId] = useState<string>('all');
  const [busy, setBusy] = useState(false);
  const [linkForm, setLinkForm] = useState({
    sourceAccountId: accounts[0]?.id || '',
    targetAccountId: accounts[1]?.id || '',
    targetLabel: '',
    relationType: 'partner_of' as CrmRelationshipType,
    strength: 'strong' as 'strong' | 'moderate' | 'emerging',
    notes: '',
  });

  const filteredGraph = useMemo(() => {
    const nodes = graph?.nodes || [];
    const edges = graph?.edges || [];
    if (focusAccountId === 'all') {
      return { nodes, edges };
    }
    const connectedIds = new Set<string>([focusAccountId]);
    for (const e of edges) {
      if (e.source === focusAccountId) connectedIds.add(e.target);
      if (e.target === focusAccountId) connectedIds.add(e.source);
    }
    return {
      nodes: nodes.filter((n) => connectedIds.has(n.id)),
      edges: edges.filter((e) => connectedIds.has(e.source) && connectedIds.has(e.target)),
    };
  }, [focusAccountId, graph]);

  // Deterministic 3-column architectural graph layout: Owners (left), Accounts (center), Contacts (right)
  const layout = useMemo(() => {
    const owners = filteredGraph.nodes.filter((n) => n.kind === 'owner');
    const accNodes = filteredGraph.nodes.filter((n) => n.kind === 'account');
    const contacts = filteredGraph.nodes.filter((n) => n.kind === 'contact');

    const maxCol = Math.max(owners.length, accNodes.length, contacts.length, 1);
    const height = Math.max(300, maxCol * 84 + 60);
    const width = 880;

    const coords = new Map<string, { x: number; y: number }>();
    const placeColumn = (list: typeof owners, x: number) => {
      const gap = height / (list.length + 1);
      list.forEach((n, idx) => {
        coords.set(n.id, { x, y: Math.round(gap * (idx + 1)) });
      });
    };

    placeColumn(owners, 130);
    placeColumn(accNodes, 440);
    placeColumn(contacts, 750);

    return { width, height, coords };
  }, [filteredGraph]);

  const handleCreateRelationship = async (e: React.FormEvent) => {
    e.preventDefault();
    const srcId = linkForm.sourceAccountId || accounts[0]?.id;
    if (!srcId) return;
    setBusy(true);
    try {
      const res = await authorizedFetch(`/api/services/crm/accounts/${srcId}/relationships`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({
          targetAccountId: linkForm.targetAccountId || undefined,
          targetLabel: linkForm.targetLabel || undefined,
          relationType: linkForm.relationType,
          strength: linkForm.strength,
          notes: linkForm.notes || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify('error', data?.error || 'Unable to create relationship link.');
        return;
      }
      setLinkForm((p) => ({ ...p, targetLabel: '', notes: '' }));
      onNotify('success', 'Account relationship link recorded on graph.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRelationship = async (accountId: string, relId: string) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(
        `/api/services/crm/accounts/${accountId}/relationships/${relId}`,
        { method: 'DELETE', headers: { 'X-Tenant-ID': tenantId } }
      );
      if (res.ok) {
        onNotify('success', 'Relationship link removed.');
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="crm-relationship-graph-view">
      {/* Toolbar + SVG Graph */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Network className="w-4 h-4 text-indigo-600" />
              Account Ownership, Hierarchy &amp; Contact Relationship Graph
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any Account node to open its Customer 360 Dossier.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Focus:</span>
            <select
              value={focusAccountId}
              onChange={(e) => setFocusAccountId(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="all">All Tenant Accounts ({accounts.length})</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.accountCode} · {a.companyName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Column Legend */}
        <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Account Owners (Left)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 inline-block" /> Customer Accounts (Center)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Role-Tagged Contacts (Right)
          </span>
          <span className="ml-auto">
            {filteredGraph.nodes.length} nodes · {filteredGraph.edges.length} edges
          </span>
        </div>

        <div className="w-full overflow-x-auto rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60">
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="w-full min-w-[740px] h-auto"
          >
            {/* Edges */}
            {filteredGraph.edges.map((edge) => {
              const src = layout.coords.get(edge.source);
              const tgt = layout.coords.get(edge.target);
              if (!src || !tgt) return null;
              const isAccToAcc = Math.abs(src.x - tgt.x) < 10;
              const pathD = isAccToAcc
                ? `M ${src.x} ${src.y} C ${src.x - 110} ${src.y}, ${tgt.x - 110} ${tgt.y}, ${tgt.x} ${tgt.y}`
                : `M ${src.x} ${src.y} C ${(src.x + tgt.x) / 2} ${src.y}, ${(src.x + tgt.x) / 2} ${tgt.y}, ${tgt.x} ${tgt.y}`;
              const midX = isAccToAcc ? src.x - 86 : (src.x + tgt.x) / 2;
              const midY = (src.y + tgt.y) / 2;
              return (
                <g key={edge.id}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={
                      edge.relationType === 'account_owner'
                        ? '#10b981'
                        : isAccToAcc
                          ? '#4f46e5'
                          : '#94a3b8'
                    }
                    strokeWidth={edge.strength === 'strong' ? 1.8 : 1.2}
                    strokeDasharray={edge.strength === 'emerging' ? '4 3' : undefined}
                    opacity={0.65}
                  />
                  <text
                    x={midX}
                    y={midY - 4}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
                  >
                    {edge.label}
                  </text>
                </g>
              );
            })}

            {/* Nodes */}
            {filteredGraph.nodes.map((node) => {
              const pos = layout.coords.get(node.id);
              if (!pos) return null;
              const isAccount = node.kind === 'account';
              const isOwner = node.kind === 'owner';
              const boxW = isAccount ? 210 : 176;
              const boxH = 52;
              return (
                <g
                  key={node.id}
                  transform={`translate(${pos.x - boxW / 2}, ${pos.y - boxH / 2})`}
                  onClick={() => {
                    if (isAccount && accounts.some((a) => a.id === node.id)) {
                      onSelectAccount(node.id);
                    }
                  }}
                  className={isAccount ? 'cursor-pointer' : undefined}
                >
                  <rect
                    width={boxW}
                    height={boxH}
                    rx={8}
                    className={
                      isAccount
                        ? 'fill-white dark:fill-slate-900 stroke-indigo-500'
                        : isOwner
                          ? 'fill-emerald-50/90 dark:fill-emerald-950/60 stroke-emerald-500/70'
                          : 'fill-white dark:fill-slate-900 stroke-amber-500/70'
                    }
                    strokeWidth={isAccount ? 1.6 : 1.1}
                  />
                  <text
                    x={10}
                    y={21}
                    className="fill-slate-900 dark:fill-white text-[11px] font-semibold"
                  >
                    {node.label.length > 26 ? `${node.label.slice(0, 25)}…` : node.label}
                  </text>
                  <text
                    x={10}
                    y={38}
                    className="fill-slate-500 dark:fill-slate-400 text-[9.5px] font-mono"
                  >
                    {node.sublabel.length > 28 ? `${node.sublabel.slice(0, 27)}…` : node.sublabel}
                  </text>
                  {typeof node.healthScore === 'number' && (
                    <text
                      x={boxW - 10}
                      y={21}
                      textAnchor="end"
                      className={`text-[10px] font-mono font-semibold ${
                        node.healthScore >= 75
                          ? 'fill-emerald-600'
                          : node.healthScore >= 55
                            ? 'fill-amber-600'
                            : 'fill-rose-600'
                      }`}
                    >
                      {node.healthScore}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Relationship Mapping Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleCreateRelationship}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-indigo-600" /> Map Account Relationship Connection
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="space-y-1 text-xs">
              <span className="text-slate-500 block">Source Account</span>
              <select
                value={linkForm.sourceAccountId || accounts[0]?.id || ''}
                onChange={(e) => setLinkForm((p) => ({ ...p, sourceAccountId: e.target.value }))}
                className="w-full px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.accountCode} · {a.companyName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-500 block">Relationship Type</span>
              <select
                value={linkForm.relationType}
                onChange={(e) =>
                  setLinkForm((p) => ({ ...p, relationType: e.target.value as CrmRelationshipType }))
                }
                className="w-full px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              >
                <option value="parent_of">Parent Organization Of</option>
                <option value="subsidiary_of">Subsidiary Of</option>
                <option value="partner_of">Strategic Partner Of</option>
                <option value="referred_by">Referred By</option>
                <option value="executive_sponsor">Executive Sponsor</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-500 block">Target CRM Account (optional)</span>
              <select
                value={linkForm.targetAccountId}
                onChange={(e) => setLinkForm((p) => ({ ...p, targetAccountId: e.target.value }))}
                className="w-full px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              >
                <option value="">External Organization (enter label →)</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.accountCode} · {a.companyName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-500 block">External Organization Label</span>
              <input
                type="text"
                placeholder="e.g. Apex Holding Group"
                value={linkForm.targetLabel}
                onChange={(e) => setLinkForm((p) => ({ ...p, targetLabel: e.target.value }))}
                className="w-full px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <select
              value={linkForm.strength}
              onChange={(e) =>
                setLinkForm((p) => ({
                  ...p,
                  strength: e.target.value as 'strong' | 'moderate' | 'emerging',
                }))
              }
              className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            >
              <option value="strong">Strength: Strong</option>
              <option value="moderate">Strength: Moderate</option>
              <option value="emerging">Strength: Emerging</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="px-3.5 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Relationship Link
            </button>
          </div>
        </form>

        {/* Active Relationship Links Table */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5" /> Mapped Organization Links
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
            {accounts.flatMap((acc) =>
              (acc.relationships || []).map((rel) => (
                <div key={rel.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-slate-900 dark:text-white font-medium truncate">
                      {acc.companyName}{' '}
                      <span className="font-mono text-indigo-600">
                        [{rel.relationType.replace('_', ' ')}]
                      </span>{' '}
                      {rel.targetLabel}
                    </div>
                    {rel.notes && <div className="text-[11px] text-slate-500 truncate">{rel.notes}</div>}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteRelationship(acc.id, rel.id)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                    title="Delete link"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
            {accounts.every((a) => (a.relationships || []).length === 0) && (
              <div className="py-6 text-center text-xs text-slate-500">
                No inter-account relationships mapped yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
