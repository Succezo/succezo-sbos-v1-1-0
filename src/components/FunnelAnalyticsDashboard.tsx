import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cell,
  Funnel,
  FunnelChart,
  LabelList,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { AlertCircle, RefreshCw, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { authorizedFetch } from '../utils/apiClient';
import type { CrmLead } from '../modules/crm/crmTypes';

export interface FunnelAnalyticsDashboardProps {
  tenantId?: string;
  title?: string;
  subtitle?: string;
  onNavigateToLeads?: () => void;
}

type LeadSourceFilter =
  | 'all'
  | 'inbound_web'
  | 'vcard_qr'
  | 'partner_referral'
  | 'event'
  | 'support_inquiry';

interface FunnelStageDatum {
  key: string;
  name: string;
  value: number;
  origin: 'Simulated' | 'CRM Live';
  conversionFromVisitsPct: number;
  conversionFromPreviousPct: number;
  dropOffCount: number;
  dropOffPct: number;
  fill: string;
}

interface SourceBreakdownRow {
  sourceKey: CrmLead['source'];
  label: string;
  simulatedVisits: number;
  submissions: number;
  qualifiedCount: number;
  avgScore: number;
  conversionRatePct: number;
}

const SOURCE_LABELS: Record<CrmLead['source'], string> = {
  inbound_web: 'Inbound Web',
  vcard_qr: 'vCard / QR Scan',
  partner_referral: 'Partner Referral',
  event: 'Events & Webinars',
  support_inquiry: 'Support Inquiry',
};

// Realistic baseline visit-to-lead multipliers per acquisition channel
const SOURCE_VISIT_MULTIPLIERS: Record<CrmLead['source'], number> = {
  inbound_web: 26,
  vcard_qr: 14,
  partner_referral: 11,
  event: 16,
  support_inquiry: 19,
};

const FUNNEL_PALETTE = [
  '#1e293b', // Slate 800 — Landing Page Visits (simulated)
  '#334155', // Slate 700 — Engaged Visitors (simulated)
  '#4f46e5', // Indigo 600 — CTA / Form Starts (simulated)
  '#2563eb', // Blue 600 — CRM Lead Submissions (live)
  '#0d9488', // Teal 600 — Consent-Verified Leads (live)
  '#16a34a', // Green 600 — Qualified Sales Handoffs (live)
];

function roundPct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function CustomFunnelTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: FunnelStageDatum }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const stage = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-sm text-xs space-y-1">
      <div className="font-semibold text-slate-900 dark:text-slate-100">{stage.name}</div>
      <div className="text-slate-500 dark:text-slate-400">Source: {stage.origin}</div>
      <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-0.5 tabular-nums">
        <div className="flex items-center justify-between gap-6">
          <span className="text-slate-600 dark:text-slate-300">Volume</span>
          <span className="font-semibold text-slate-900 dark:text-white">
            {stage.value.toLocaleString()}
          </span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-slate-600 dark:text-slate-300">Of Landing Visits</span>
          <span className="font-semibold text-indigo-700 dark:text-indigo-400">
            {stage.conversionFromVisitsPct.toFixed(1)}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-slate-600 dark:text-slate-300">From Prior Stage</span>
          <span className="font-medium text-slate-800 dark:text-slate-200">
            {stage.conversionFromPreviousPct.toFixed(1)}%
          </span>
        </div>
        {stage.dropOffCount > 0 && (
          <div className="flex items-center justify-between gap-6">
            <span className="text-slate-600 dark:text-slate-300">Stage Drop-off</span>
            <span className="font-medium text-amber-700 dark:text-amber-400">
              -{stage.dropOffCount.toLocaleString()} ({stage.dropOffPct.toFixed(1)}%)
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export const FunnelAnalyticsDashboard: React.FC<FunnelAnalyticsDashboardProps> = ({
  tenantId,
  title = 'Landing Page to CRM Lead Funnel',
  subtitle = 'Live lead records fetched from the CRM service measured against simulated landing page traffic.',
  onNavigateToLeads,
}) => {
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  // Interactive modeling & filter controls
  const [sourceFilter, setSourceFilter] = useState<LeadSourceFilter>('all');
  const [trafficScalePct, setTrafficScalePct] = useState<number>(100);
  const [excludeMerged, setExcludeMerged] = useState<boolean>(true);

  const fetchCrmLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = {};
      if (tenantId) {
        headers['x-tenant-id'] = tenantId;
      }
      const res = await authorizedFetch('/api/services/crm/leads', { headers });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          payload?.error || `CRM service returned HTTP ${res.status} while loading lead data.`
        );
      }
      const fetchedLeads: CrmLead[] = Array.isArray(payload?.leads) ? payload.leads : [];
      setLeads(fetchedLeads);
      setLastSyncedAt(new Date().toISOString());
    } catch (err: any) {
      setError(err?.message || 'Unable to load lead records from the CRM service.');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void fetchCrmLeads();
  }, [fetchCrmLeads]);

  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (excludeMerged && lead.status === 'merged') return false;
      if (sourceFilter !== 'all' && lead.source !== sourceFilter) return false;
      return true;
    });
  }, [leads, sourceFilter, excludeMerged]);

  const analytics = useMemo(() => {
    const scaleFactor = trafficScalePct / 100;
    const leadCount = filteredLeads.length;

    // Deterministic simulated landing page visits derived from real CRM leads & channel multipliers
    const baseSimulatedVisits =
      leadCount > 0
        ? filteredLeads.reduce((sum, lead) => {
            const mult = SOURCE_VISIT_MULTIPLIERS[lead.source] ?? 20;
            const scoreFactor = Math.max(0.75, Math.min(1.25, 1.15 - (lead.score || 50) / 250));
            return sum + Math.round(mult * scoreFactor);
          }, 0)
        : 0;

    const simulatedVisits = Math.max(leadCount, Math.round(baseSimulatedVisits * scaleFactor));
    const engagedVisitors =
      simulatedVisits > 0
        ? Math.min(simulatedVisits, Math.max(leadCount, Math.round(simulatedVisits * 0.61)))
        : 0;
    const formStarts =
      engagedVisitors > 0
        ? Math.min(engagedVisitors, Math.max(leadCount, Math.round(engagedVisitors * 0.31)))
        : 0;

    const crmSubmissions = leadCount;
    const consentVerifiedLeads = filteredLeads.filter((l) => Boolean(l.consentVerified)).length;
    const qualifiedHandoffs = filteredLeads.filter(
      (l) => l.status === 'qualified_handed_off'
    ).length;

    const rawStages: Array<{
      key: string;
      name: string;
      value: number;
      origin: 'Simulated' | 'CRM Live';
    }> = [
      { key: 'visits', name: 'Landing Page Visits', value: simulatedVisits, origin: 'Simulated' },
      { key: 'engaged', name: 'Engaged Visitors', value: engagedVisitors, origin: 'Simulated' },
      { key: 'form_starts', name: 'Form & CTA Starts', value: formStarts, origin: 'Simulated' },
      {
        key: 'crm_leads',
        name: 'CRM Lead Submissions',
        value: crmSubmissions,
        origin: 'CRM Live',
      },
      {
        key: 'consent_verified',
        name: 'Consent-Verified Leads',
        value: consentVerifiedLeads,
        origin: 'CRM Live',
      },
      {
        key: 'qualified_handoffs',
        name: 'Qualified Sales Handoffs',
        value: qualifiedHandoffs,
        origin: 'CRM Live',
      },
    ];

    const stages: FunnelStageDatum[] = rawStages.map((stage, idx) => {
      const prevValue = idx === 0 ? stage.value : rawStages[idx - 1].value;
      const dropOffCount = idx === 0 ? 0 : Math.max(0, prevValue - stage.value);
      return {
        ...stage,
        conversionFromVisitsPct: idx === 0 ? (stage.value > 0 ? 100 : 0) : roundPct(stage.value, simulatedVisits),
        conversionFromPreviousPct: idx === 0 ? (stage.value > 0 ? 100 : 0) : roundPct(stage.value, prevValue),
        dropOffCount,
        dropOffPct: idx === 0 ? 0 : roundPct(dropOffCount, prevValue),
        fill: FUNNEL_PALETTE[idx] || '#4f46e5',
      };
    });

    // Channel breakdown across all active (non-merged if toggled) CRM leads
    const activeAllLeads = leads.filter((l) => !(excludeMerged && l.status === 'merged'));
    const sourceKeys: CrmLead['source'][] = [
      'inbound_web',
      'vcard_qr',
      'partner_referral',
      'event',
      'support_inquiry',
    ];
    const bySource: SourceBreakdownRow[] = sourceKeys
      .map((sourceKey) => {
        const group = activeAllLeads.filter((l) => l.source === sourceKey);
        const submissions = group.length;
        const rawVisits = group.reduce((sum, l) => {
          const mult = SOURCE_VISIT_MULTIPLIERS[l.source] ?? 20;
          const scoreFactor = Math.max(0.75, Math.min(1.25, 1.15 - (l.score || 50) / 250));
          return sum + Math.round(mult * scoreFactor);
        }, 0);
        const srcVisits = Math.max(submissions, Math.round(rawVisits * scaleFactor));
        const qualifiedCount = group.filter((l) => l.status === 'qualified_handed_off').length;
        const avgScore =
          submissions > 0
            ? Math.round(group.reduce((s, l) => s + (l.score || 0), 0) / submissions)
            : 0;
        return {
          sourceKey,
          label: SOURCE_LABELS[sourceKey],
          simulatedVisits: srcVisits,
          submissions,
          qualifiedCount,
          avgScore,
          conversionRatePct: roundPct(submissions, srcVisits),
        };
      })
      .filter((row) => row.submissions > 0)
      .sort((a, b) => b.submissions - a.submissions);

    return {
      simulatedVisits,
      engagedVisitors,
      formStarts,
      crmSubmissions,
      consentVerifiedLeads,
      qualifiedHandoffs,
      visitToLeadPct: roundPct(crmSubmissions, simulatedVisits),
      formToLeadPct: roundPct(crmSubmissions, formStarts),
      leadToQualifiedPct: roundPct(qualifiedHandoffs, crmSubmissions),
      stages,
      bySource,
    };
  }, [filteredLeads, leads, trafficScalePct, excludeMerged]);

  return (
    <section
      data-testid="funnel-analytics-dashboard"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
    >
      {/* Header & Controls */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{subtitle}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">
            <span>CRM Source: /api/services/crm/leads</span>
            <span aria-hidden="true">·</span>
            <span>Visits Model: Simulated ({trafficScalePct}% baseline)</span>
            {lastSyncedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>Synced {new Date(lastSyncedAt).toLocaleTimeString()}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="sr-only" htmlFor="funnel-source-filter">
            Filter by acquisition channel
          </label>
          <select
            id="funnel-source-filter"
            data-testid="funnel-source-select"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as LeadSourceFilter)}
            className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <option value="all">All Channels ({leads.length} leads)</option>
            {Object.entries(SOURCE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setExcludeMerged((prev) => !prev)}
            className={`h-9 px-3 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              excludeMerged
                ? 'border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {excludeMerged ? 'Merged Leads Excluded' : 'Including Merged Leads'}
          </button>

          <button
            type="button"
            onClick={() => void fetchCrmLeads()}
            disabled={loading}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh CRM Data</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="px-5 py-4 bg-red-50/70 dark:bg-red-950/30 border-b border-red-200 dark:border-red-900 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchCrmLeads()}
            className="px-3 py-1.5 rounded-md bg-red-700 text-white font-medium hover:bg-red-800 transition-colors whitespace-nowrap"
          >
            Retry Fetch
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && leads.length === 0 ? (
        <div className="p-5 space-y-5 animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800"
              />
            ))}
          </div>
          <div className="h-72 rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800" />
        </div>
      ) : filteredLeads.length === 0 ? (
        /* Empty State */
        <div className="px-6 py-12 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No CRM leads match the current channel filter
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Capture or import leads in the CRM Leads workspace, or switch the channel filter back to
            All Channels to visualize the landing-page-to-CRM conversion funnel.
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            {sourceFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setSourceFilter('all')}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Show All Channels
              </button>
            )}
            {onNavigateToLeads && (
              <button
                type="button"
                onClick={onNavigateToLeads}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700"
              >
                Open CRM Leads
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Simulated Landing Visits
              </div>
              <div className="text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {analytics.simulatedVisits.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {analytics.engagedVisitors.toLocaleString()} engaged visitors
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                CRM Lead Submissions
              </div>
              <div className="text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {analytics.crmSubmissions.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {analytics.consentVerifiedLeads.toLocaleString()} consent-verified
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Visit to CRM Conversion Rate
              </div>
              <div
                data-testid="funnel-visit-to-crm-rate"
                className="text-2xl font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums"
              >
                {analytics.visitToLeadPct.toFixed(1)}%
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Form completion: {analytics.formToLeadPct.toFixed(1)}%
              </div>
            </div>

            <div className="p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Lead to Qualified Handoff
              </div>
              <div className="text-2xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {analytics.leadToQualifiedPct.toFixed(1)}%
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {analytics.qualifiedHandoffs.toLocaleString()} handed off to Sales
              </div>
            </div>
          </div>

          {/* Traffic Scenario Control Bar */}
          <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Simulated Landing Traffic Volume</span>
            </div>
            <div className="flex items-center gap-3 flex-1 max-w-md">
              <span className="text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                50%
              </span>
              <input
                type="range"
                aria-label="Simulated landing traffic volume scale"
                min={50}
                max={200}
                step={10}
                value={trafficScalePct}
                onChange={(e) => setTrafficScalePct(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <span className="text-slate-700 dark:text-slate-200 font-medium tabular-nums whitespace-nowrap w-12 text-right">
                {trafficScalePct}%
              </span>
            </div>
          </div>

          {/* Primary Recharts Funnel Visualization + Stage Conversion Table */}
          <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="xl:col-span-7 p-5 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Conversion Funnel Chart
                </h4>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Hover any stage for retention and drop-off metrics
                </span>
              </div>

              <div className="w-full h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <FunnelChart margin={{ top: 10, right: 170, bottom: 10, left: 16 }}>
                    <Tooltip content={<CustomFunnelTooltip />} />
                    <Funnel
                      dataKey="value"
                      data={analytics.stages}
                      isAnimationActive={false}
                      lastShapeType="rectangle"
                    >
                      {analytics.stages.map((entry) => (
                        <Cell key={entry.key} fill={entry.fill} />
                      ))}
                      <LabelList
                        position="right"
                        dataKey="name"
                        fill="#475569"
                        stroke="none"
                        fontSize={12}
                      />
                      <LabelList
                        position="center"
                        dataKey="value"
                        fill="#ffffff"
                        stroke="none"
                        fontSize={12}
                        formatter={(val: unknown) =>
                          typeof val === 'number' ? val.toLocaleString() : String(val ?? '')
                        }
                      />
                    </Funnel>
                  </FunnelChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Stage-by-Stage Conversion Metrics Table */}
            <div className="xl:col-span-5 p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Stage-by-Stage Conversion Breakdown
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-2 font-medium">Stage</th>
                      <th className="py-2 px-2 font-medium text-right">Count</th>
                      <th className="py-2 px-2 font-medium text-right">Step Conv.</th>
                      <th className="py-2 pl-2 font-medium text-right">Of Visits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                    {analytics.stages.map((stage) => (
                      <tr
                        key={stage.key}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 pr-2">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {stage.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {stage.origin}
                            {stage.dropOffCount > 0
                              ? ` · -${stage.dropOffCount.toLocaleString()} drop-off`
                              : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold text-slate-900 dark:text-white">
                          {stage.value.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-700 dark:text-slate-300">
                          {stage.conversionFromPreviousPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 pl-2 text-right font-medium text-indigo-700 dark:text-indigo-400">
                          {stage.conversionFromVisitsPct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Acquisition Channel Breakdown */}
          {analytics.bySource.length > 0 && (
            <div className="p-5 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Conversion by CRM Acquisition Channel
                </h4>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Click any channel row to isolate its funnel above
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">Channel</th>
                      <th className="py-2 px-3 font-medium text-right">Simulated Visits</th>
                      <th className="py-2 px-3 font-medium text-right">CRM Leads</th>
                      <th className="py-2 px-3 font-medium text-right">Visit → Lead %</th>
                      <th className="py-2 px-3 font-medium text-right">Qualified</th>
                      <th className="py-2 pl-3 font-medium text-right">Avg Lead Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                    {analytics.bySource.map((row) => {
                      const isSelected = sourceFilter === row.sourceKey;
                      return (
                        <tr
                          key={row.sourceKey}
                          onClick={() =>
                            setSourceFilter(isSelected ? 'all' : row.sourceKey)
                          }
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                            {row.label}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-300">
                            {row.simulatedVisits.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-white">
                            {row.submissions.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-indigo-700 dark:text-indigo-400">
                            {row.conversionRatePct.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-700 dark:text-emerald-400">
                            {row.qualifiedCount.toLocaleString()}
                          </td>
                          <td className="py-2.5 pl-3 text-right text-slate-700 dark:text-slate-300">
                            {row.avgScore} / 100
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default FunnelAnalyticsDashboard;
