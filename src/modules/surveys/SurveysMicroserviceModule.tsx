import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Download,
  GitBranch,
  Link2,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Send,
  Shield,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';

type SurveyTabId = 'builder' | 'distribution' | 'analytics' | 'closed_loop';

interface SurveysMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const SurveysMicroserviceModule: React.FC<SurveysMicroserviceModuleProps> = ({
  enabledSubmodules,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SurveyTabId>('builder');
  const [selectedSurveyId, setSelectedSurveyId] = useState('');

  // Survey creation
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<'customer' | 'employee' | 'event' | 'product' | 'education' | 'service'>('customer');
  const [newAnon, setNewAnon] = useState(false);
  const [newRandomize, setNewRandomize] = useState(false);
  const [newCap, setNewCap] = useState('250');

  // Branching preview
  const [branchNpsScore, setBranchNpsScore] = useState('5');
  const [branchPreview, setBranchPreview] = useState<any>(null);

  // Distribution & Response Simulator
  const [invChannel, setInvChannel] = useState<'email' | 'sms' | 'web_link' | 'qr_code' | 'in_app'>('email');
  const [invEmail, setInvEmail] = useState('');
  const [respEmail, setRespEmail] = useState('');
  const [respNps, setRespNps] = useState('5');
  const [respCsat, setRespCsat] = useState('2');
  const [respCes, setRespCes] = useState('3');
  const [respComment, setRespComment] = useState('Support response was slow — contact me at client@acme.io');
  const [respSeconds, setRespSeconds] = useState('35');

  // Closed-loop case creation
  const [caseTargetDomain, setCaseTargetDomain] = useState<'crm_case' | 'hr_task' | 'product_issue' | 'service_recovery'>('crm_case');

  // Export preview
  const [csvPreview, setCsvPreview] = useState<string | null>(null);

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch('/api/services/surveys/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Surveys module.');
      setData(json);
      if (!selectedSurveyId && json.surveys?.length > 0) {
        setSelectedSurveyId(json.surveys[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Surveys microservice.');
    } finally {
      setLoading(false);
    }
  }, [selectedSurveyId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const surveys: any[] = data?.surveys || [];
  const selectedSurvey = surveys.find((s) => s.id === selectedSurveyId) || surveys[0];
  const analytics = data?.primaryAnalytics;

  const handleCreateSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await authorizedFetch('/api/services/surveys/definitions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTitle,
        category: newCategory,
        anonymous: newAnon,
        randomizeQuestions: newRandomize,
        responseCap: Number(newCap) || 250,
        supportedLocales: ['en', 'es', 'hi'],
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to create survey.');
    setNewTitle('');
    setSelectedSurveyId(json.survey.id);
    notify(`Created ${newAnon ? 'anonymous' : 'identified'} survey "${json.survey.title}".`);
    void loadOverview();
  };

  const handlePreviewBranching = async () => {
    if (!selectedSurvey) return;
    const res = await authorizedFetch(`/api/services/surveys/definitions/${selectedSurvey.id}/preview-flow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answers: { 'q-nps': Number(branchNpsScore) },
        locale: 'en',
      }),
    });
    const json = await res.json();
    if (res.ok) setBranchPreview(json);
  };

  const handleCreateInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSurvey) return;
    const res = await authorizedFetch('/api/services/surveys/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        surveyId: selectedSurvey.id,
        channel: invChannel,
        recipientEmail: invEmail || undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Failed to generate invitation link.');
    setInvEmail('');
    notify(`Generated ${invChannel} invitation link: ${json.shareUrl}`);
    void loadOverview();
  };

  const handleDispatchReminders = async () => {
    if (!selectedSurvey) return;
    const res = await authorizedFetch(`/api/services/surveys/invitations/${selectedSurvey.id}/send-reminders`, {
      method: 'POST',
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Reminder dispatch failed.');
    notify(`Dispatched ${json.remindersDispatched} survey reminder(s).`);
    void loadOverview();
  };

  const handleSubmitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSurvey) return;
    const res = await authorizedFetch(`/api/services/surveys/invitations/${selectedSurvey.id}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        respondentEmail: respEmail || undefined,
        respondentSegment: 'enterprise',
        completionSeconds: Number(respSeconds) || 30,
        answers: {
          'q-nps': Number(respNps),
          'q-csat': Number(respCsat),
          'q-ces': Number(respCes),
          'q-detractor-reason': respComment,
        },
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Response submission rejected.');
    notify(
      json.autoFollowUpCase
        ? `Response recorded (privacy masked, flags: ${json.response.qualityFlags.join(',')}) & auto-created detractor recovery case.`
        : `Response recorded (sentiment: ${json.response.sentiment.label}, confidence ${json.response.sentiment.confidencePercent}%).`
    );
    void loadOverview();
  };

  const handleValidateSentiment = async (responseId: string, label: 'positive' | 'neutral' | 'negative') => {
    const res = await authorizedFetch(`/api/services/surveys/analytics/responses/${responseId}/validate-sentiment`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, overrideNote: 'Human analyst verified sentiment classification' }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Validation failed.');
    notify(`Human-validated sentiment (${json.response.sentiment.label}) at 100% analyst confidence.`);
    void loadOverview();
  };

  const handleExportCsv = async () => {
    if (!selectedSurvey) return;
    const res = await authorizedFetch(`/api/services/surveys/analytics/${selectedSurvey.id}/export?format=csv`);
    const text = await res.text();
    if (!res.ok) return setError('CSV export failed.');
    setCsvPreview(text);
    notify('Generated privacy-masked RFC-4180 CSV response export.');
  };

  const handleCreateClosedLoopCase = async (responseId: string) => {
    const res = await authorizedFetch('/api/services/surveys/actions/cases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        responseId,
        targetDomain: caseTargetDomain,
        title: `Closed-Loop Follow-Up (${caseTargetDomain})`,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to create case.');
    notify(`Created ${json.caseRecord.targetDomain} and dispatched event bus alert.`);
    void loadOverview();
  };

  const handleUpdateCaseStatus = async (caseId: string, status: string) => {
    const res = await authorizedFetch(`/api/services/surveys/actions/cases/${caseId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to update case.');
    notify(`Closed-loop case transitioned to "${json.caseRecord.status}".`);
    void loadOverview();
  };

  if (loading && !data) {
    return <div className="p-6 text-sm text-slate-600 dark:text-slate-300">Loading Surveys & Feedback Intelligence...</div>;
  }

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Surveys, Feedback Intelligence & Closed-Loop Recovery
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Branching builder & question bank · Anonymous/identified distribution · NPS/CSAT/CES & sentiment validation · Closed-loop cases
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline ml-3">Dismiss</button>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Active Surveys', value: summary?.activeSurveys ?? 0 },
          { label: 'Responses', value: summary?.totalResponses ?? 0 },
          { label: 'NPS (Weighted)', value: `${summary?.nps ?? 0} (${summary?.weightedNps ?? 0})` },
          { label: 'CSAT Score', value: `${summary?.csatPercent ?? 0}%` },
          { label: 'CES Average', value: `${summary?.cesAverage ?? 0}/7` },
          { label: 'Open Cases', value: summary?.openCases ?? 0 },
        ].map((kpi) => (
          <div key={kpi.label} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Submodule Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'builder' as const, sub: 'surveys.builder', label: 'Builder, Bank & Branching', icon: ClipboardList },
          { id: 'distribution' as const, sub: 'surveys.distribution', label: 'Distribution, Caps & Intake', icon: Link2 },
          { id: 'analytics' as const, sub: 'surveys.analytics', label: 'NPS/CSAT, Sentiment & Export', icon: BarChart3 },
          { id: 'closed_loop' as const, sub: 'surveys.closed_loop', label: 'Closed-Loop Cases', icon: MessageSquareWarning },
        ].map((tab) => {
          const Icon = tab.icon;
          const enabled = isSubEnabled(tab.sub);
          return (
            <button
              key={tab.id}
              type="button"
              disabled={!enabled}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              } ${!enabled ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Survey Builder, Question Bank, Branching & Randomization */}
      {activeTab === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            <form onSubmit={handleCreateSurvey} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Create Governed Survey</div>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Survey title (e.g. Post-Event Attendee CSAT)"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                required
              />
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select value={newCategory} onChange={(e) => setNewCategory(e.target.value as any)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white">
                  <option value="customer">Customer</option>
                  <option value="employee">Employee</option>
                  <option value="event">Event</option>
                  <option value="product">Product</option>
                  <option value="education">Education</option>
                  <option value="service">Service</option>
                </select>
                <input type="number" value={newCap} onChange={(e) => setNewCap(e.target.value)} placeholder="Response cap" className="px-2.5 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={newAnon} onChange={(e) => setNewAnon(e.target.checked)} /> Anonymous Survey</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={newRandomize} onChange={(e) => setNewRandomize(e.target.checked)} /> Randomize Questions</label>
              </div>
              <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900">
                <Plus className="w-3.5 h-3.5" /> Create Survey
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
              {surveys.map((s) => (
                <div
                  key={s.id}
                  onClick={() => setSelectedSurveyId(s.id)}
                  className={`p-3.5 cursor-pointer ${selectedSurvey?.id === s.id ? 'bg-slate-50 dark:bg-slate-800/60' : ''}`}
                >
                  <div className="text-sm font-medium text-slate-900 dark:text-white">{s.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5 font-mono">
                    {s.category} · {s.anonymous ? 'Anonymous' : 'Identified'} · locales: {(s.supportedLocales || []).join(',')} · cap: {s.responseCap || '∞'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            {/* Branching & Skip Logic Simulator */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <GitBranch className="w-4 h-4" /> Branching & Skip Logic Tester
              </div>
              <div className="flex items-center gap-2">
                <label className="text-slate-500">Simulate NPS Answer (0–10):</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={branchNpsScore}
                  onChange={(e) => setBranchNpsScore(e.target.value)}
                  className="w-20 px-2.5 py-1 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <button type="button" onClick={() => void handlePreviewBranching()} className="px-3 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium">
                  Simulate Flow
                </button>
              </div>
              {branchPreview && (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono space-y-1">
                  <div>Path: {branchPreview.branching?.orderedQuestionIds?.join(' -> ')}</div>
                  <div>Skipped: {branchPreview.branching?.skippedQuestionIds?.join(', ') || 'None'}</div>
                </div>
              )}
            </div>

            {/* Question Bank */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Reusable Question Bank ({data?.questionBank?.length || 0})
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(data?.questionBank || []).map((qb: any) => (
                  <div key={qb.id} className="py-2">
                    <div className="font-medium text-slate-900 dark:text-white">{qb.question.prompt}</div>
                    <div className="text-slate-500 font-mono">{qb.category} · {qb.question.type} · v{qb.question.version} · used {qb.usageCount}×</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Distribution, Invitations, Reminders, Privacy Masking & Response Intake */}
      {activeTab === 'distribution' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <form onSubmit={handleCreateInvitation} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Generate Invitation Link</div>
              <div className="flex gap-2">
                <select value={invChannel} onChange={(e) => setInvChannel(e.target.value as any)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white">
                  <option value="email">Email</option>
                  <option value="sms">SMS</option>
                  <option value="web_link">Web Link</option>
                  <option value="qr_code">QR Code</option>
                  <option value="in_app">In-App</option>
                </select>
                <input value={invEmail} onChange={(e) => setInvEmail(e.target.value)} placeholder="Recipient email (optional)" className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
              </div>
              <div className="flex gap-2">
                <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium">
                  Generate Link
                </button>
                <button type="button" onClick={() => void handleDispatchReminders()} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">
                  <Send className="w-3 h-3" /> Send Reminders
                </button>
              </div>
              <div className="text-slate-500 pt-1">
                Active links: {data?.invitations?.length || 0} · Reminders dispatched: {selectedSurvey?.reminderSchedule?.totalSent ?? 0}
              </div>
            </form>

            {/* Response Intake Simulator */}
            <form onSubmit={handleSubmitResponse} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Shield className="w-4 h-4" /> Submit Test Response (Anti-Bot · Masking · Quality Flags)
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-slate-500 block mb-0.5">NPS (0–10)</label>
                  <input type="number" min={0} max={10} value={respNps} onChange={(e) => setRespNps(e.target.value)} className="w-full px-2 py-1 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="text-slate-500 block mb-0.5">CSAT (1–5)</label>
                  <input type="number" min={1} max={5} value={respCsat} onChange={(e) => setRespCsat(e.target.value)} className="w-full px-2 py-1 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="text-slate-500 block mb-0.5">Time (sec)</label>
                  <input type="number" min={1} value={respSeconds} onChange={(e) => setRespSeconds(e.target.value)} className="w-full px-2 py-1 font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
                </div>
              </div>
              <input value={respEmail} onChange={(e) => setRespEmail(e.target.value)} placeholder="Respondent email (masked when enabled)" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
              <textarea value={respComment} onChange={(e) => setRespComment(e.target.value)} rows={2} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white" />
              <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium">
                Record Response
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
              Recorded Responses with Privacy Masking & Quality Flags ({data?.responses?.length || 0})
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {(data?.responses || []).map((r: any) => (
                <div key={r.id} className="p-3.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-medium text-slate-900 dark:text-white">
                      NPS {r.npsScore ?? '—'} · CSAT {r.csatScore ?? '—'} · CES {r.cesScore ?? '—'} · {r.completionSeconds}s
                    </span>
                    <span className="font-mono text-slate-500">
                      flags: {(r.qualityFlags || []).join(', ')} · {r.anonymous ? 'ANONYMOUS' : r.respondentEmail || 'Masked'}
                    </span>
                  </div>
                  <div className="text-slate-700 dark:text-slate-300">{r.verbatimComment || r.maskedComment}</div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                    <span>
                      Sentiment: <strong className="text-slate-800 dark:text-slate-200">{r.sentiment?.label}</strong> ({r.sentiment?.confidencePercent}% conf{r.sentiment?.humanValidated ? ' · human verified' : ''}) · Themes: {(r.sentiment?.themes || []).join(', ')}
                    </span>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => void handleValidateSentiment(r.id, r.sentiment?.label || 'neutral')} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">
                        Verify Sentiment
                      </button>
                      <button type="button" onClick={() => void handleCreateClosedLoopCase(r.id)} className="px-2 py-0.5 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900">
                        Create Case
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Analytics, Sampling Methodology, Longitudinal Trends, Theme Traceability & Export */}
      {activeTab === 'analytics' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Longitudinal Trends & Sampling Documentation
                </span>
                <button type="button" onClick={() => void handleExportCsv()} className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">
                  <Download className="w-3 h-3" /> Export Masked CSV
                </button>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 text-slate-600 dark:text-slate-300">
                <div>Target Population: {selectedSurvey?.samplingMethodology?.targetPopulation}</div>
                <div>Sampling Frame: {selectedSurvey?.samplingMethodology?.samplingFrame}</div>
                <div className="font-mono">Margin of Error: ±{selectedSurvey?.samplingMethodology?.marginOfErrorPercent}% · Unweighted NPS: {analytics?.nps} · Weighted NPS: {analytics?.weightedNps}</div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(analytics?.longitudinalTrends || []).map((t: any) => (
                  <div key={t.period} className="py-1.5 flex justify-between font-mono tabular-nums">
                    <span>{t.period}</span>
                    <span>{t.responses} resp · NPS {t.nps} · CSAT {t.csatPercent}%</span>
                  </div>
                ))}
              </div>
            </div>

            {csvPreview && (
              <pre className="p-3 rounded-xl bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-44">
                {csvPreview}
              </pre>
            )}
          </div>

          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Traceable Text Themes & Human Validation Status
            </div>
            {(analytics?.themes || []).map((t: any) => (
              <div key={t.theme} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex justify-between font-medium text-slate-900 dark:text-white">
                  <span>{t.theme} ({t.count} mentions)</span>
                  <span className="font-mono text-slate-500">+{t.positive} / ~{t.neutral} / -{t.negative} · {t.avgConfidence}% conf</span>
                </div>
                {(t.sourceComments || []).slice(0, 2).map((sc: any) => (
                  <div key={sc.responseId} className="text-slate-600 dark:text-slate-300 pl-2 border-l border-slate-300 dark:border-slate-700">
                    “{sc.excerpt}” <span className="font-mono text-[10px] text-slate-400">({sc.responseId} · {sc.humanValidated ? 'validated' : 'auto'})</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Closed-Loop Follow-Up Actions & Case Management */}
      {activeTab === 'closed_loop' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Default Escalation Target Domain:</span>
              <select
                value={caseTargetDomain}
                onChange={(e) => setCaseTargetDomain(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="crm_case">CRM Support Case</option>
                <option value="hr_task">HR People Operations Task</option>
                <option value="product_issue">Product Engineering Issue</option>
                <option value="service_recovery">Service Recovery Action</option>
              </select>
            </div>
            <span className="font-mono text-slate-500">Total Closed-Loop Cases: {data?.cases?.length || 0}</span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            {(data?.cases || []).map((c: any) => (
              <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{c.title}</div>
                  <div className="text-slate-500 font-mono">
                    {c.targetDomain} · severity: {c.severity} · status: {c.status} · owner: {c.owner} · source: {c.responseId}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">Excerpt: “{c.sourceExcerpt}”</div>
                </div>
                <div className="flex items-center gap-1.5">
                  {['in_progress', 'resolved', 'verified'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => void handleUpdateCaseStatus(c.id, st)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 ${
                        c.status === st ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium' : ''
                      }`}
                    >
                      {st === 'verified' && <CheckCircle2 className="w-3 h-3" />} {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
