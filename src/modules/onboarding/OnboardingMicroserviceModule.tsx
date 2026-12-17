import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  GitBranch,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type { ModuleServiceId } from '../moduleRegistry';

type OnboardingTabId = 'templates' | 'cases_queue' | 'evidence_portal' | 'approvals_handoff';

interface OnboardingMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const OnboardingMicroserviceModule: React.FC<OnboardingMicroserviceModuleProps> = ({
  tenantId = 'default-workspace',
  enabledSubmodules,
  onNavigateModule,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OnboardingTabId>('cases_queue');
  const [busy, setBusy] = useState(false);

  // Template form
  const [tplName, setTplName] = useState('');
  const [tplCode, setTplCode] = useState('ONB-EMP');
  const [tplEntity, setTplEntity] = useState('employee');
  const [tplSla, setTplSla] = useState(72);

  // Single & Bulk Launch forms
  const [launchTplId, setLaunchTplId] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [subjectEmail, setSubjectEmail] = useState('');
  const [ruleTags, setRuleTags] = useState('standard');
  const [bulkText, setBulkText] = useState('');

  // Evidence submission form
  const [evCaseId, setEvCaseId] = useState('');
  const [evTitle, setEvTitle] = useState('');
  const [evSizeKb, setEvSizeKb] = useState(320);
  const [evESign, setEvESign] = useState('docusign');
  const [evKycStatus, setEvKycStatus] = useState('verified');

  // Exception / Override forms
  const [excCaseId, setExcCaseId] = useState('');
  const [excReason, setExcReason] = useState('');
  const [overrideNote, setOverrideNote] = useState('Verified compensating security attestation with 30-day expiry.');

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
      const res = await authorizedFetch('/api/services/onboarding/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Onboarding engine.');
      setData(json);
      if (!launchTplId && json.templates?.[0]?.id) setLaunchTplId(json.templates[0].id);
      if (!evCaseId && json.cases?.[0]?.id) setEvCaseId(json.cases[0].id);
      if (!excCaseId && json.cases?.[0]?.id) setExcCaseId(json.cases[0].id);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Onboarding service.');
    } finally {
      setLoading(false);
    }
  }, [launchTplId, evCaseId, excCaseId]);

  useEffect(() => {
    void loadOverview();
  }, [tenantId]);

  const mutate = async (url: string, method: string, body?: unknown, successMsg?: string) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Onboarding operation failed.');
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

  const tabs: Array<{ id: OnboardingTabId; label: string; sub: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'cases_queue', label: 'Cases, Dependencies & Bulk Launch', sub: 'onboarding.tasks_sla', icon: ClipboardCheck },
    { id: 'templates', label: 'Templates & Rules Studio', sub: 'onboarding.templates', icon: GitBranch },
    { id: 'evidence_portal', label: 'Evidence, KYC & Secure Portal', sub: 'onboarding.evidence', icon: FileCheck2 },
    { id: 'approvals_handoff', label: 'Approvals, Overrides & Handoff', sub: 'onboarding.handoff', icon: ShieldAlert },
  ];
  const visibleTabs = tabs.filter((t) => isSubEnabled(t.sub));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Module 13 · Reusable Multi-Entity Onboarding Orchestration · {tenantId}
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Onboarding Orchestration, Evidence &amp; Master Handoff
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
            Rules-driven onboarding workflows for employees, customers, vendors, partners, and tenants — featuring dependency-aware task queues, SLA timers, document quality checks, e-signature &amp; KYC verification, accountable overrides, and canonical downstream master activation.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onNavigateModule && (
            <button
              type="button"
              onClick={() => onNavigateModule('hr-hcm')}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              HR/HCM Master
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
      {data?.kpis && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Cases</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">{data.kpis.activeCases}</div>
            <div className="text-[11px] text-slate-500">{data.kpis.completedCases} completed</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Overdue SLA Tasks</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-1">{data.kpis.overdueSlaTasks}</div>
            <div className="text-[11px] text-slate-500">Escalation eligible</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Open Exceptions</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">{data.kpis.openExceptions}</div>
            <div className="text-[11px] text-slate-500">Needs review/override</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Expiry / Recert Alerts</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">{data.kpis.expiryAndRecertAlerts}</div>
            <div className="text-[11px] text-slate-500">Evidence governance</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Versioned Templates</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">{data.kpis.templateCount}</div>
            <div className="text-[11px] text-slate-500">5 entity types</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Cross-Tenant SLA</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {data.crossTenantMetrics.slaCompliancePercent}%
            </div>
            <div className="text-[11px] text-slate-500">Anonymized aggregate</div>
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

      {/* Tab 1: Active Cases, Dependency-Aware Task Queues, Pause/Reopen & Bulk Launch */}
      {activeTab === 'cases_queue' && data && (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Active Onboarding Cases &amp; Dependency-Aware Task Queues ({data.cases.length})
              </h3>
              <div className="space-y-4">
                {data.cases.map((c: any) => (
                  <div key={c.id} className="pb-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-[#FF6B1A]">{c.caseNumber}</span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{c.subjectName}</span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span className="text-slate-500">{c.entityType} · v{c.templateVersion} · Risk {c.riskTier} ({c.riskScore})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-700 dark:text-slate-300">{c.status}</span>
                        {c.status === 'paused' ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void mutate(`/api/services/onboarding/cases/${c.id}/pause-reopen`, 'POST', { action: 'reopen' }, `Reopened ${c.caseNumber}.`)}
                            className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                          >
                            <PlayCircle className="w-3.5 h-3.5" /> Reopen
                          </button>
                        ) : c.status !== 'completed' ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void mutate(`/api/services/onboarding/cases/${c.id}/pause-reopen`, 'POST', { action: 'pause', reason: 'Operator pause requested' }, `Paused ${c.caseNumber}.`)}
                            className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                          >
                            <PauseCircle className="w-3.5 h-3.5" /> Pause
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {c.tasks.map((t: any) => (
                        <div key={t.taskKey} className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div>
                            <span className="font-medium text-slate-900 dark:text-slate-100">{t.title}</span>
                            <span className="text-slate-500"> · {t.assigneeName}</span>
                            {t.dependsOnTaskKeys.length > 0 && (
                              <span className="text-slate-500"> · Prereq: <span className="font-mono">{t.dependsOnTaskKeys.join(', ')}</span></span>
                            )}
                            {t.slaBreached && <span className="ml-1.5 text-rose-700 dark:text-rose-400 font-semibold">SLA Overdue</span>}
                            {t.escalated && <span className="ml-1.5 text-amber-700 dark:text-amber-400 font-semibold">Escalated</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500 font-mono">{t.status}</span>
                            {t.status !== 'completed' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void mutate(`/api/services/onboarding/cases/${c.id}/tasks/${t.taskKey}/remind`, 'POST', { escalate: t.slaBreached }, t.slaBreached ? `Escalated overdue task "${t.title}".` : `Sent reminder for "${t.title}".`)}
                                  className="inline-flex items-center gap-0.5 text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                                >
                                  <Bell className="w-3 h-3" /> {t.slaBreached ? 'Escalate' : `Remind (${t.reminderCount})`}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void mutate(`/api/services/onboarding/cases/${c.id}/tasks/${t.taskKey}/complete`, 'POST', {}, `Completed task "${t.title}".`)}
                                  className="font-semibold text-[#FF6B1A] hover:underline cursor-pointer"
                                >
                                  Complete
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Launch Single or Bulk Onboarding */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Launch Single or Bulk Onboarding
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void mutate(
                    '/api/services/onboarding/cases',
                    'POST',
                    { templateId: launchTplId, subjectName, subjectEmail, ruleTags },
                    `Launched onboarding case for ${subjectName}.`
                  ).then((ok) => {
                    if (ok) {
                      setSubjectName('');
                      setSubjectEmail('');
                    }
                  });
                }}
                className="space-y-2.5"
              >
                <select value={launchTplId} onChange={(e) => setLaunchTplId(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {data.templates.map((t: any) => (
                    <option key={t.id} value={t.id}>{t.name} ({t.entityType} v{t.version})</option>
                  ))}
                </select>
                <input type="text" required placeholder="Subject Name (Person or Organization)" value={subjectName} onChange={(e) => setSubjectName(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="email" required placeholder="Subject Email (for secure invite)" value={subjectEmail} onChange={(e) => setSubjectEmail(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="text" placeholder="Rule tags (e.g. standard, cross_border, high_risk)" value={ruleTags} onChange={(e) => setRuleTags(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="submit" disabled={busy} className="w-full px-3 py-2 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer">
                  Launch Onboarding Case
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-slate-800 dark:text-slate-200">Bulk Onboarding (Name, Email per line)</div>
                <textarea
                  rows={3}
                  placeholder={'Riya Sen, riya.sen@partner.co\nDev Patel, dev.patel@partner.co'}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]"
                />
                <button
                  type="button"
                  disabled={busy || !bulkText.trim()}
                  onClick={() => {
                    const bulkSubjects = bulkText
                      .split('\n')
                      .map((line) => line.split(',').map((s) => s.trim()))
                      .filter((parts) => parts[0] && parts[1])
                      .map(([name, email]) => ({ name, email }));
                    if (bulkSubjects.length === 0) return;
                    void mutate(
                      '/api/services/onboarding/cases',
                      'POST',
                      { templateId: launchTplId, bulkSubjects, ruleTags },
                      `Bulk-launched ${bulkSubjects.length} onboarding cases.`
                    ).then((ok) => ok && setBulkText(''));
                  }}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer disabled:opacity-40"
                >
                  Launch Bulk Batch
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Tab 2: Versioned Onboarding Templates & Conditional Rules */}
      {activeTab === 'templates' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
          <section className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Version-Controlled Multi-Entity Templates ({data.templates.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.templates.map((t: any) => (
                <div key={t.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      <span className="font-mono text-[#FF6B1A]">{t.code} v{t.version}</span> · {t.name}
                    </span>
                    <span className="text-slate-500 font-mono tabular-nums">
                      {t.entityType} · SLA {t.slaTotalHours}h → {t.targetMasterModule}
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">{t.rulesDescription}</div>
                  <div className="text-[11px] text-slate-500">
                    Tasks: {t.tasks.map((tk: any) => `${tk.title}${tk.conditionTag ? ` [${tk.conditionTag}]` : ''}`).join(' → ')}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Create / Bump Template Version</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!tplName.trim()) return;
                void mutate(
                  '/api/services/onboarding/templates',
                  'POST',
                  { name: tplName, code: tplCode, entityType: tplEntity, slaTotalHours: tplSla },
                  `Published versioned template "${tplName}".`
                ).then((ok) => ok && setTplName(''));
              }}
              className="space-y-2.5"
            >
              <input type="text" required placeholder="Template Name" value={tplName} onChange={(e) => setTplName(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <div className="grid grid-cols-2 gap-2">
                <input type="text" placeholder="Code (e.g. ONB-EMP)" value={tplCode} onChange={(e) => setTplCode(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <select value={tplEntity} onChange={(e) => setTplEntity(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="employee">Employee</option>
                  <option value="customer">Customer</option>
                  <option value="vendor">Vendor</option>
                  <option value="partner">Partner</option>
                  <option value="tenant">Tenant</option>
                </select>
              </div>
              <input type="number" min={8} max={360} value={tplSla} onChange={(e) => setTplSla(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Publish Template Version
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Tab 3: Document Evidence Quality Checks, E-Signature, KYC & Secure Portal */}
      {activeTab === 'evidence_portal' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Evidence Collection, Quality Checks, E-Signature &amp; Secure Portal
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!evCaseId || !evTitle.trim()) return;
                void mutate(
                  `/api/services/onboarding/cases/${evCaseId}/evidence`,
                  'POST',
                  { title: evTitle, fileSizeKb: evSizeKb, mimeType: 'application/pdf', eSignatureProvider: evESign, identityVerificationStatus: evKycStatus },
                  `Uploaded & verified evidence "${evTitle}".`
                ).then((ok) => ok && setEvTitle(''));
              }}
              className="space-y-2.5"
            >
              <select value={evCaseId} onChange={(e) => setEvCaseId(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {data.cases.map((c: any) => <option key={c.id} value={c.id}>{c.caseNumber} · {c.subjectName}</option>)}
              </select>
              <input type="text" required placeholder="Document Title (e.g. Signed_MSA_2026.pdf)" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <div className="grid grid-cols-3 gap-2">
                <input type="number" min={1} value={evSizeKb} onChange={(e) => setEvSizeKb(Number(e.target.value))} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" title="File size KB (<12KB triggers quality warning)" />
                <select value={evESign} onChange={(e) => setEvESign(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="docusign">DocuSign</option>
                  <option value="aadhaar_esign">Aadhaar eSign</option>
                  <option value="adobe_sign">Adobe Sign</option>
                </select>
                <select value={evKycStatus} onChange={(e) => setEvKycStatus(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="verified">KYC Verified</option>
                  <option value="pending">KYC Pending</option>
                  <option value="failed">KYC Failed</option>
                </select>
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className="flex-1 px-3 py-2 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer">
                  Submit &amp; Quality-Check Evidence
                </button>
                <button
                  type="button"
                  disabled={busy || !evCaseId}
                  onClick={() => void mutate(`/api/services/onboarding/cases/${evCaseId}/invite`, 'POST', {}, 'Dispatched fresh secure external portal invitation token.')}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer whitespace-nowrap"
                >
                  Send Portal Invite
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2 border-t border-slate-200 dark:border-slate-800">
              {data.cases.map((c: any) => (
                <div key={c.id} className="py-2 space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {c.caseNumber} · Identity KYC: <span className="font-mono">{c.identityVerificationStatus}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    Portal Token: /portal/onboarding/{c.externalPortalToken}
                  </div>
                  {c.evidence.map((ev: any) => (
                    <div key={ev.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                      {ev.title} · Quality <span className="font-mono tabular-nums">{ev.qualityScore}/100</span> ({ev.qualityStatus})
                      {ev.eSignatureRef ? ` · eSign ${ev.eSignatureRef.envelopeId} (${ev.eSignatureRef.status})` : ''}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Evidence Expiry &amp; Periodic Recertification Alerts ({data.expiryAlerts.length})</span>
            </h3>
            {data.expiryAlerts.length === 0 ? (
              <div className="text-slate-500">All collected onboarding evidence is within validity and recertification windows.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.expiryAlerts.map((a: any, i: number) => (
                  <div key={i} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {a.caseNumber} · {a.subjectName}
                      </div>
                      <div className="text-slate-500">
                        {a.title} · {a.alertType.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400 font-semibold">
                      {a.daysRemaining}d ({a.dueDate})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tab 4: Risk-Based Approvals, Accountable Overrides, Downstream Handoff & Cross-Tenant Metrics */}
      {activeTab === 'approvals_handoff' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Risk-Based Review, Exceptions, Accountable Overrides &amp; Downstream Handoff
            </h3>
            <div className="space-y-4">
              {data.cases.map((c: any) => (
                <div key={c.id} className="pb-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {c.caseNumber} · {c.subjectName} · Risk <span className="font-mono">{c.riskTier} ({c.riskScore})</span>
                    </span>
                    {c.status !== 'completed' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void mutate(`/api/services/onboarding/cases/${c.id}/approve-and-handoff`, 'POST', {}, `Approved ${c.caseNumber} and published downstream handoff event.`)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-3 h-3" /> Approve &amp; Handoff
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Completed ({c.completionSummary?.cycleTimeHours}h)
                      </span>
                    )}
                  </div>
                  {c.downstreamHandoff && (
                    <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                      Handoff → {c.downstreamHandoff.targetModule} ({c.downstreamHandoff.masterRecordRef} · {c.downstreamHandoff.correlationId})
                    </div>
                  )}
                  {c.exceptions.map((exc: any) => (
                    <div key={exc.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <span>Exception ({exc.riskLevel}): {exc.reason}</span>
                      {exc.status === 'open' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void mutate(`/api/services/onboarding/cases/${c.id}/exceptions/${exc.id}/override`, 'POST', { rationale: overrideNote }, `Applied accountable manual override on ${c.caseNumber}.`)}
                          className="text-amber-700 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                        >
                          Manual Override
                        </button>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Overridden by {exc.overrideAccountability?.reviewer}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!excCaseId || !excReason.trim()) return;
                void mutate(`/api/services/onboarding/cases/${excCaseId}/exceptions`, 'POST', { reason: excReason, riskLevel: 'high' }, 'Logged onboarding exception for risk review.').then((ok) => ok && setExcReason(''));
              }}
              className="flex flex-wrap gap-2 pt-2"
            >
              <select value={excCaseId} onChange={(e) => setExcCaseId(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {data.cases.map((c: any) => <option key={c.id} value={c.id}>{c.caseNumber}</option>)}
              </select>
              <input type="text" placeholder="Log exception reason" value={excReason} onChange={(e) => setExcReason(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer whitespace-nowrap">Raise Exception</button>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Anonymized Cross-Tenant Onboarding Metrics
            </h3>
            <p className="text-slate-500 dark:text-slate-400">{data.crossTenantMetrics.privacyGuarantee}</p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">Completion Rate</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {data.crossTenantMetrics.completionRatePercent}%
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">Avg Cycle Time</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {data.crossTenantMetrics.avgCycleTimeHours}h
                </div>
              </div>
            </div>
            <div className="pt-2 space-y-1">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Cases by Entity Relationship</div>
              {Object.entries(data.crossTenantMetrics.byEntityType).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between text-[11px]">
                  <span className="capitalize text-slate-600 dark:text-slate-300">{k}</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">{String(v)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
