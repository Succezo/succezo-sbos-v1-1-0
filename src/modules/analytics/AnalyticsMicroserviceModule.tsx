import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Filter,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';

type AnalyticsTabId = 'cockpit' | 'catalogue' | 'quality_alerts' | 'reports_export';

interface AnalyticsMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const AnalyticsMicroserviceModule: React.FC<AnalyticsMicroserviceModuleProps> = ({
  enabledSubmodules,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AnalyticsTabId>('cockpit');

  // Interactive Filters & Drill-Through
  const [roleScope, setRoleScope] = useState('executive');
  const [domainFilter, setDomainFilter] = useState('all');
  const [segmentFilter, setSegmentFilter] = useState('All');
  const [drillRows, setDrillRows] = useState<any[]>([]);

  // New Certified Metric form
  const [metricCode, setMetricCode] = useState('');
  const [metricName, setMetricName] = useState('');
  const [metricDomain, setMetricDomain] = useState('financial');
  const [metricFormula, setMetricFormula] = useState('SUM(net_revenue) / NULLIF(COUNT(active_accounts), 0)');

  // Anomaly trigger & Scheduled Report & Export state
  const [anomalyCode, setAnomalyCode] = useState('FIN_NET_REVENUE_MRR');
  const [anomalyObserved, setAnomalyObserved] = useState('520000');
  const [reportName, setReportName] = useState('');
  const [reportCadence, setReportCadence] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [exportPreview, setExportPreview] = useState<any>(null);

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch('/api/services/analytics/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Analytics overview.');
      setData(json);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Analytics microservice.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDrillThrough = useCallback(async (dom: string, seg: string) => {
    try {
      const params = new URLSearchParams({ domain: dom, segment: seg, redactPii: 'true' });
      const res = await authorizedFetch(`/api/services/analytics/drill-through?${params.toString()}`);
      const json = await res.json();
      if (res.ok) setDrillRows(json.rows || []);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    void loadDrillThrough(domainFilter, segmentFilter);
  }, [domainFilter, segmentFilter, loadDrillThrough]);

  const handleCreateMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metricCode.trim() || !metricName.trim()) return;
    setError(null);
    const res = await authorizedFetch('/api/services/analytics/metrics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: metricCode.trim().toUpperCase(),
        name: metricName.trim(),
        domain: metricDomain,
        formula: metricFormula.trim(),
        certified: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to register metric.');
    setMetricCode('');
    setMetricName('');
    notify(`Registered certified semantic KPI "${json.metric.code}".`);
    void loadOverview();
  };

  const handleIncrementalRefresh = async (domain: string) => {
    setError(null);
    const res = await authorizedFetch('/api/services/analytics/ingestion/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain, mode: 'incremental', recordsIngested: 1480, rejectedRecords: 2 }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Incremental refresh failed.');
    notify(`Incremental refresh & ledger reconciliation completed for ${domain} (${json.batch?.reconciliationStatus}).`);
    void loadOverview();
  };

  const handleEvaluateAnomaly = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await authorizedFetch('/api/services/analytics/alerts/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        metricCode: anomalyCode,
        observedValue: Number(anomalyObserved),
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Anomaly check failed.');
    if (json.triggered) {
      notify(`Triggered ${json.alert.severity.toUpperCase()} alert -> linked incident ${json.alert.linkedIncidentId}.`);
    } else {
      notify(`Observed value within normal seasonality baseline (${json.evaluation?.deviationPct}%).`);
    }
    void loadOverview();
  };

  const handleControlledExport = async (format: 'csv' | 'json') => {
    setError(null);
    const res = await authorizedFetch('/api/services/analytics/exports/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format, domain: domainFilter, maxRows: 100, redactPii: true }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Export failed.');
    setExportPreview(json);
    notify(`Generated PII-redacted ${format.toUpperCase()} export (${json.rowCount} rows).`);
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportName.trim()) return;
    setError(null);
    const res = await authorizedFetch('/api/services/analytics/scheduled-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: reportName.trim(),
        cadence: reportCadence,
        format: 'csv',
        parameters: { domain: domainFilter, segment: segmentFilter },
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Schedule failed.');
    setReportName('');
    notify(`Scheduled parameterized report "${json.report.name}" (${json.report.cadence}).`);
    void loadOverview();
  };

  if (loading && !data) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Loading Analytics & Semantic BI engine...
      </div>
    );
  }

  const s = data?.summary || {};
  const tabs: Array<{ id: AnalyticsTabId; label: string; subId: string }> = [
    { id: 'cockpit', label: 'Interactive BI Dashboards & Cohorts', subId: 'analytics.cockpit' },
    { id: 'catalogue', label: 'Semantic Metric Catalogue & Lineage', subId: 'analytics.catalogue' },
    { id: 'quality_alerts', label: '5 Quality Gates, Refresh & Alerts', subId: 'analytics.industry' },
    { id: 'reports_export', label: 'Scheduled Reports & Export Controls', subId: 'analytics.executive' },
  ];

  const domainSummaries = data?.domainSummaries || [];
  const forecastSeries = data?.forecastSeries || [];
  const funnel = data?.funnel || [];
  const cohorts = data?.cohorts || [];
  const drivers = data?.driverDecomposition || [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
            Analytics, Semantic BI & Data Governance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Certified semantic KPIs, 7 enterprise domains, interactive Recharts forecasting/cohorts/funnel/drivers, drill-through, 5 data-quality gates & incident-linked alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* KPI Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Certified Semantic KPIs</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.certifiedMetrics ?? 0}/{s.totalMetrics ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">7 enterprise domains covered</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Data-Quality Gates</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.passingQualityGates ?? 0}/{s.totalQualityGates ?? 5}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Completeness · Uniqueness · SLA · Recon</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Open Anomaly Alerts</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.openAlerts ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Seasonality-aware baseline + incidents</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Scheduled Reports</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.scheduledReports ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Reconciled batches: {s.reconciledBatches ?? 0}</div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}

      {/* Submodule Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 pb-2">
        {tabs.map((tab) => {
          const disabled = !isSubEnabled(tab.subId);
          return (
            <button
              key={tab.id}
              type="button"
              disabled={disabled}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Interactive Recharts Dashboards, Cohorts, Funnel, Forecast, Drivers & Drill-Through */}
      {activeTab === 'cockpit' && (
        <div className="space-y-5">
          {/* Role & Domain Filter Bar */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                <Filter className="w-3.5 h-3.5" /> Role View:
              </span>
              <select
                value={roleScope}
                onChange={(e) => setRoleScope(e.target.value)}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="executive">Executive Board</option>
                <option value="operations">Operations & Supply Chain</option>
                <option value="finance">Finance & CFO</option>
                <option value="sales">Revenue & Sales</option>
                <option value="service">Customer Service</option>
              </select>
              <select
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="all">All 7 Domains</option>
                <option value="operational">Operational</option>
                <option value="customer">Customer</option>
                <option value="financial">Financial</option>
                <option value="inventory">Inventory</option>
                <option value="sales">Sales</option>
                <option value="workforce">Workforce</option>
                <option value="service">Service</option>
              </select>
              <select
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value)}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="All">All Segments</option>
                <option value="Enterprise">Enterprise</option>
                <option value="Mid-Market">Mid-Market</option>
                <option value="Retail">Retail</option>
              </select>
            </div>
            <div className="font-mono text-[11px] text-slate-500">
              7 Domain Coverage: {domainSummaries.map((d: any) => d.domain).join(' · ')}
            </div>
          </div>

          {/* Primary Recharts Visualizations Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4" /> Revenue Trajectory, Seasonality Baseline & 3-Month Forecast
                </div>
                <span className="font-mono text-[11px] text-slate-500">certified.finance_mrr_daily</span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={forecastSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                    <Tooltip formatter={(val: any) => `$${Number(val).toLocaleString()}`} />
                    <Area type="monotone" dataKey="upperBound" stroke="none" fill="#93c5fd" fillOpacity={0.2} name="Upper Band" />
                    <Area type="monotone" dataKey="lowerBound" stroke="none" fill="#ffffff" fillOpacity={0.05} name="Lower Band" />
                    <Line type="monotone" dataKey="forecast" stroke="#64748b" strokeDasharray="4 4" strokeWidth={2} name="Forecast / Baseline" dot={false} />
                    <Line type="monotone" dataKey="actual" stroke="#2563eb" strokeWidth={2.5} name="Actual MRR" dot={{ r: 3 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Revenue Variance Driver Decomposition
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={drivers} layout="vertical" margin={{ top: 5, right: 16, left: 12, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.35} />
                    <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                    <YAxis type="category" dataKey="driver" width={125} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(val: any) => `$${Number(val).toLocaleString()}`} />
                    <Bar dataKey="impactAmount" radius={[0, 4, 4, 0]}>
                      {drivers.map((entry: any, index: number) => (
                        <Cell key={index} fill={entry.direction === 'positive' ? '#0d9488' : '#e11d48'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Cohorts & Conversion Funnel Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 overflow-x-auto">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Customer Cohort Retention & Net Dollar Retention (NRR) Matrix
              </div>
              <table className="w-full text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                    <th className="py-1.5 pr-2">Cohort</th>
                    <th className="py-1.5 px-2">Size</th>
                    <th className="py-1.5 px-2">M0</th>
                    <th className="py-1.5 px-2">M1</th>
                    <th className="py-1.5 px-2">M2</th>
                    <th className="py-1.5 px-2">M3</th>
                    <th className="py-1.5 px-2">M4</th>
                    <th className="py-1.5 px-2">M5</th>
                    <th className="py-1.5 pl-2">NRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {cohorts.map((c: any) => (
                    <tr key={c.cohort}>
                      <td className="py-1.5 pr-2 font-semibold text-slate-900 dark:text-white">{c.cohort}</td>
                      <td className="py-1.5 px-2 text-slate-600 dark:text-slate-300">{c.size}</td>
                      {[c.m0, c.m1, c.m2, c.m3, c.m4, c.m5].map((pct, i) => (
                        <td
                          key={i}
                          className={`py-1.5 px-2 text-center ${
                            pct >= 90
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                              : pct >= 84
                                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {pct}%
                        </td>
                      ))}
                      <td className="py-1.5 pl-2 font-semibold text-emerald-700 dark:text-emerald-400">{c.nrrPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Revenue Acquisition & Conversion Funnel
              </div>
              <div className="space-y-2 pt-1 text-xs">
                {funnel.map((st: any) => {
                  const maxVal = funnel[0]?.count || 1;
                  const widthPct = Math.max(12, Math.round((st.count / maxVal) * 100));
                  return (
                    <div key={st.stage} className="space-y-1">
                      <div className="flex justify-between font-mono tabular-nums text-[11px]">
                        <span className="font-sans font-medium text-slate-800 dark:text-slate-100">{st.stage}</span>
                        <span className="text-slate-500">
                          {st.count.toLocaleString()} ({st.conversionPct}% conv · {st.avgDaysInStage}d)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-blue-600 dark:bg-blue-500" style={{ width: `${widthPct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Interactive Drill-Through Records Table */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 overflow-x-auto">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Governed Drill-Through Records ({drillRows.length})
              </div>
              <span className="font-mono text-[11px] text-slate-500">PII auto-redacted · filter: {domainFilter}/{segmentFilter}</span>
            </div>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-1.5 pr-3">Entity</th>
                  <th className="py-1.5 px-2">Domain</th>
                  <th className="py-1.5 px-2">Segment</th>
                  <th className="py-1.5 px-2">Primary Value</th>
                  <th className="py-1.5 px-2">Status</th>
                  <th className="py-1.5 pl-2">Owner (Redacted)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {drillRows.map((row) => (
                  <tr key={row.id}>
                    <td className="py-1.5 pr-3 font-medium text-slate-900 dark:text-white">{row.entityName}</td>
                    <td className="py-1.5 px-2 font-mono uppercase text-[11px] text-slate-600 dark:text-slate-300">{row.domain}</td>
                    <td className="py-1.5 px-2 text-slate-600 dark:text-slate-300">{row.segment} ({row.region})</td>
                    <td className="py-1.5 px-2 font-mono tabular-nums text-slate-900 dark:text-white">
                      {Number(row.primaryAmount).toLocaleString()}
                    </td>
                    <td className="py-1.5 px-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">{row.status}</td>
                    <td className="py-1.5 pl-2 font-mono text-[11px] text-slate-500">{row.ownerEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Certified Semantic Metric Catalogue & Lineage */}
      {activeTab === 'catalogue' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4">
            <form
              onSubmit={handleCreateMetric}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Register Certified KPI Definition
              </div>
              <input
                value={metricCode}
                onChange={(e) => setMetricCode(e.target.value)}
                placeholder="Metric code (e.g. FIN_ARPU_USD)"
                className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                value={metricName}
                onChange={(e) => setMetricName(e.target.value)}
                placeholder="Display Name"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <select
                value={metricDomain}
                onChange={(e) => setMetricDomain(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="financial">Financial</option>
                <option value="operational">Operational</option>
                <option value="customer">Customer</option>
                <option value="inventory">Inventory</option>
                <option value="sales">Sales</option>
                <option value="workforce">Workforce</option>
                <option value="service">Service</option>
              </select>
              <textarea
                value={metricFormula}
                onChange={(e) => setMetricFormula(e.target.value)}
                rows={3}
                className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
              >
                Certify & Publish KPI
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 space-y-3">
            {(data?.metrics || []).map((m: any) => (
              <div
                key={m.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" /> {m.name}{' '}
                      <span className="font-mono text-[11px] text-slate-500">({m.code})</span>
                    </div>
                    <div className="text-slate-500">
                      Domain: <span className="uppercase font-mono">{m.domain}</span> · Owner: {m.owner} · Freshness SLA: {m.freshnessSlaMinutes}m
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-base font-semibold text-slate-900 dark:text-white">
                      {m.unit === 'currency' ? `$${m.currentValue.toLocaleString()}` : `${m.currentValue}${m.unit === 'percent' ? '%' : ''}`}
                    </div>
                    <div className="text-[11px] text-slate-500">Target: {m.targetValue} · Baseline: {m.seasonalBaseline}</div>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] space-y-1 text-slate-600 dark:text-slate-300">
                  <div>Formula: {m.formula}</div>
                  <div>Grain: {m.grain} · Exclusions: {(m.exclusions || []).join(', ')}</div>
                  <div>
                    Lineage: {(m.lineage?.sourceSystems || []).join(' + ')} → {(m.lineage?.transformations || []).join(' → ')} → {m.lineage?.certifiedDataset}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: 5 Data-Quality Gates, Incremental Refresh & Incident-Linked Alerts */}
      {activeTab === 'quality_alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" /> 5 Enterprise Data-Quality Gates
                </div>
                <button
                  type="button"
                  onClick={() => void handleIncrementalRefresh('financial')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
                >
                  <Database className="w-3 h-3" /> Run Incremental Refresh & Reconcile
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.qualityGates || []).map((g: any) => (
                  <div key={g.gateKey} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">{g.label}</div>
                      <div className="text-slate-500">{g.detail}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className={`font-semibold uppercase ${g.status === 'pass' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600'}`}>
                        {g.status} · {g.scorePct}%
                      </div>
                      <div className="text-[11px] text-slate-500">Min {g.thresholdPct}%</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleEvaluateAnomaly}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Bell className="w-4 h-4" /> Seasonality-Aware Anomaly & Incident Probe
              </div>
              <select
                value={anomalyCode}
                onChange={(e) => setAnomalyCode(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {(data?.metrics || []).map((m: any) => (
                  <option key={m.code} value={m.code}>
                    {m.code} (baseline {m.seasonalBaseline})
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={anomalyObserved}
                onChange={(e) => setAnomalyObserved(e.target.value)}
                placeholder="Observed value to test"
                className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
              >
                Evaluate Against Baseline
              </button>
            </form>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Incident-Linked Metric Alerts ({data?.alerts?.length || 0})
              </div>
              {(data?.alerts || []).length === 0 ? (
                <div className="text-slate-500">All certified KPIs within seasonality thresholds.</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(data?.alerts || []).map((a: any) => (
                    <div key={a.id} className="py-2">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        [{a.severity.toUpperCase()}] {a.metricCode} ({a.deviationPct}% · z={a.deviationZScore})
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Linked Incident: {a.linkedIncidentId} · Status: {a.status}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Parameterized Scheduled Reports & Governed Exports */}
      {activeTab === 'reports_export' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleCreateSchedule}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4" /> Schedule Parameterized Executive Report
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={reportName}
                  onChange={(e) => setReportName(e.target.value)}
                  placeholder="Report pack name"
                  className="col-span-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <select
                  value={reportCadence}
                  onChange={(e) => setReportCadence(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
              >
                Create Scheduled Report
              </button>
            </form>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Active Scheduled Reports ({data?.scheduledReports?.length || 0})
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.scheduledReports || []).map((r: any) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">{r.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {r.cadence} · {r.format.toUpperCase()} · Recipients: {(r.recipients || []).join(', ')}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">ACTIVE</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                Governed Export Controls (PII Redaction & Row Caps)
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleControlledExport('csv')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => void handleControlledExport('json')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 cursor-pointer"
                >
                  <Download className="w-3 h-3" /> Export JSON
                </button>
              </div>
            </div>
            {exportPreview ? (
              <div className="space-y-1.5">
                <div className="font-mono text-[11px] text-slate-500">
                  {exportPreview.contentType} · {exportPreview.rowCount} rows · PII Redacted: {String(exportPreview.piiRedacted)}
                </div>
                <pre className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-x-auto max-h-60 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  {exportPreview.body}
                </pre>
              </div>
            ) : (
              <div className="text-slate-500">
                Run a governed CSV or JSON export to verify PII masking and row limits on certified datasets.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
