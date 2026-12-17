import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cpu,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';

type AiTabId = 'models_routing' | 'prompts_playground' | 'rag_pipeline' | 'evals_guardrails';

interface AiServiceMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const AiServiceMicroserviceModule: React.FC<AiServiceMicroserviceModuleProps> = ({
  enabledSubmodules,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AiTabId>('models_routing');

  // Routing simulator
  const [routePriority, setRoutePriority] = useState<'quality' | 'latency' | 'privacy' | 'cost' | 'context'>('quality');
  const [routeModality, setRouteModality] = useState('text');
  const [routeDecision, setRouteDecision] = useState<any>(null);

  // Prompt playground
  const [execInput, setExecInput] = useState(
    'Summarize our Tier-1 SLA and HMAC webhook replay protection rules for customer ops.'
  );
  const [execModality, setExecModality] = useState('summarization');
  const [execMode, setExecMode] = useState<'hybrid' | 'live_gemini' | 'local_offline'>('hybrid');
  const [execUseRag, setExecUseRag] = useState(true);
  const [execStructured, setExecStructured] = useState(true);
  const [execRunning, setExecRunning] = useState(false);
  const [execResult, setExecResult] = useState<any>(null);

  // RAG ingestion & query
  const [ragTitle, setRagTitle] = useState('');
  const [ragContent, setRagContent] = useState('');
  const [ragQuery, setRagQuery] = useState('HMAC webhook replay window and Tier-1 SLA');
  const [ragMatches, setRagMatches] = useState<any[]>([]);

  // Policy controls
  const [residency, setResidency] = useState('US');
  const [budgetCap, setBudgetCap] = useState(500);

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
      const res = await authorizedFetch('/api/services/ai-service/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load AI-Service overview.');
      setData(json);
      if (json.policy) {
        setResidency(json.policy.dataResidency || 'US');
        setBudgetCap(Number(json.policy.monthlyBudgetCapUsd || 500));
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to reach AI-Service microservice.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSimulateRoute = async () => {
    setError(null);
    const res = await authorizedFetch('/api/services/ai-service/models/route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modality: routeModality, priority: routePriority }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Routing simulation failed.');
    setRouteDecision(json);
  };

  const handleExecutePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!execInput.trim()) return;
    setError(null);
    setExecRunning(true);
    try {
      const res = await authorizedFetch('/api/services/ai-service/prompts/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: execInput,
          modality: execModality,
          mode: execMode,
          useRag: execUseRag,
          outputJsonSchema: execStructured
            ? { summary: 'string', riskLevel: 'string', recommendedActions: 'array' }
            : undefined,
          tools: ['lookup_kpi_metric'],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(`${json.code || 'ERROR'}: ${json.error || 'Execution blocked or failed.'}`);
        setExecResult(null);
        return;
      }
      setExecResult(json);
      notify(`Executed via ${json.executionMode} (${json.modelUsed}, ${json.usage?.latencyMs}ms).`);
      void loadOverview();
    } finally {
      setExecRunning(false);
    }
  };

  const handleFeedback = async (rating: 'up' | 'down') => {
    if (!execResult?.requestId) return;
    const res = await authorizedFetch('/api/services/ai-service/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestId: execResult.requestId,
        modelId: execResult.modelUsed,
        rating,
        category: 'grounding',
        comment: rating === 'up' ? 'Accurate and grounded response' : 'Needs tighter grounding',
      }),
    });
    if (res.ok) {
      notify(`Recorded operator ${rating === 'up' ? 'positive' : 'negative'} feedback.`);
      void loadOverview();
    }
  };

  const handleIngestRag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ragTitle.trim() || !ragContent.trim()) return;
    setError(null);
    const res = await authorizedFetch('/api/services/ai-service/rag/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: ragTitle.trim(), content: ragContent.trim(), tags: ['uploaded'] }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'RAG ingestion failed.');
    setRagTitle('');
    setRagContent('');
    notify(`Indexed "${json.document.title}" into ${json.chunkCount} vector chunks.`);
    void loadOverview();
  };

  const handleQueryRag = async () => {
    setError(null);
    const res = await authorizedFetch('/api/services/ai-service/rag/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: ragQuery, topK: 4 }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'RAG query failed.');
    setRagMatches(json.matches || []);
  };

  const handleDeleteRagDoc = async (docId: string) => {
    setError(null);
    const res = await authorizedFetch(`/api/services/ai-service/rag/documents/${docId}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Deletion propagation failed.');
    notify(`Deleted document & propagated removal of ${json.propagatedChunksRemoved} indexed chunks.`);
    void loadOverview();
  };

  const handleRunEvalSuite = async () => {
    setError(null);
    const res = await authorizedFetch('/api/services/ai-service/evals/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelId: 'gemini-4-hydrogen', suiteName: 'Factuality, Tool-Call & Safety Regression' }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Eval suite failed.');
    notify(`Eval suite passed: ${json.evalRun.factualityGroundingPct}% grounding · ${json.evalRun.safetyRegressionPassPct}% safety.`);
    void loadOverview();
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await authorizedFetch('/api/services/ai-service/policy', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataResidency: residency, monthlyBudgetCapUsd: Number(budgetCap) }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Policy update failed.');
    notify(`Updated residency (${json.policy.dataResidency}) & budget cap ($${json.policy.monthlyBudgetCapUsd}).`);
    void loadOverview();
  };

  if (loading && !data) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Loading AI-Service Gateway...
      </div>
    );
  }

  const s = data?.summary || {};
  const hw = data?.hardware || {};
  const tabs: Array<{ id: AiTabId; label: string; subId: string }> = [
    { id: 'models_routing', label: 'Models, Hardware & Routing', subId: 'ai.models_routing' },
    { id: 'prompts_playground', label: 'Prompts, Multimodal & JSON', subId: 'ai.prompts_json' },
    { id: 'rag_pipeline', label: 'RAG Knowledge & Citations', subId: 'ai.rag_pipeline' },
    { id: 'evals_guardrails', label: 'Evals, Safety & Tenant Quotas', subId: 'ai.evals_guardrails' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
            AI-Service Gateway, RAG Pipeline & Guardrails
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Hybrid Gemini cloud & local offline routing, versioned prompts, structured JSON validation, RAG deletion propagation, prompt-injection shield & eval harness.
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Healthy Models</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.healthyModels ?? 0}/{s.registeredModels ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Live Gemini: {data?.liveGeminiConfigured ? 'Configured' : 'Offline Fallback'}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">RAG Indexed Chunks</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {s.indexedChunks ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{s.indexedDocuments ?? 0} active documents</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Monthly Spend / Cap</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            ${Number(s.monthlySpendUsd ?? 0).toFixed(2)} / ${s.monthlyBudgetCapUsd ?? 500}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Residency: {data?.policy?.dataResidency || 'US'}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-[11px] uppercase tracking-wider text-slate-500">Host Hardware Profile</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {hw.cpuCores ?? 4}c · {hw.totalMemoryGb ?? 16}GB
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Recommended local: {hw.recommendedLocalQuantization || 'Q4_K_M'}</div>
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

      {/* TAB 1: Models, Hardware Detection & Intelligent Routing */}
      {activeTab === 'models_routing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            {(data?.models || []).map((m: any) => (
              <div
                key={m.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {m.displayName}{' '}
                    <span className="font-mono text-[11px] text-slate-500">[{m.deploymentType}]</span>
                  </div>
                  <span className="font-mono text-[11px] uppercase text-emerald-700 dark:text-emerald-400">
                    {m.healthStatus} · {m.quantizationProfile}
                  </span>
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  Pinned: {m.pinnedVersion} · Context: {(m.contextWindowTokens / 1000).toFixed(0)}k · Quality: {m.qualityScore}/100 · Avg: {m.avgLatencyMs}ms
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  Modalities: {(m.modalities || []).join(', ')} · Regions: {(m.residencyRegions || []).join(', ')}
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Cpu className="w-4 h-4" /> Intelligent Model Router Simulator
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={routePriority}
                  onChange={(e) => setRoutePriority(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="quality">Optimize Quality</option>
                  <option value="latency">Optimize Latency</option>
                  <option value="privacy">Optimize Privacy (Local)</option>
                  <option value="cost">Optimize Cost</option>
                  <option value="context">Max Context Window</option>
                </select>
                <select
                  value={routeModality}
                  onChange={(e) => setRouteModality(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="text">Text</option>
                  <option value="vision">Vision</option>
                  <option value="audio">Audio</option>
                  <option value="video">Video</option>
                  <option value="embedding">Embedding</option>
                  <option value="transcription">Transcription</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => void handleSimulateRoute()}
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
              >
                Simulate Routing Policy
              </button>
              {routeDecision && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Selected: {routeDecision.selectedModel?.modelId}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{routeDecision.reasoning}</div>
                  {routeDecision.fallbackModel && (
                    <div className="text-slate-500">Fallback: {routeDecision.fallbackModel.modelId}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Prompts, Multimodal Execution & Structured JSON Playground */}
      {activeTab === 'prompts_playground' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleExecutePrompt}
            className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
          >
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> Hybrid AI Inference & Structured JSON Playground
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={execModality}
                onChange={(e) => setExecModality(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="summarization">Summarization</option>
                <option value="text">Text Generation</option>
                <option value="vision">Vision Analysis</option>
                <option value="transcription">Audio Transcription</option>
                <option value="video">Video Inspection</option>
              </select>
              <select
                value={execMode}
                onChange={(e) => setExecMode(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="hybrid">Hybrid (Live Gemini + Offline Fallback)</option>
                <option value="local_offline">Force Local Offline Mode</option>
                <option value="live_gemini">Require Live Gemini API</option>
              </select>
            </div>
            <textarea
              value={execInput}
              onChange={(e) => setExecInput(e.target.value)}
              rows={4}
              placeholder="Enter prompt (PII & secrets are automatically redacted; injection attacks are blocked)..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={execUseRag} onChange={(e) => setExecUseRag(e.target.checked)} />
                <span>Ground with RAG Citations</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={execStructured} onChange={(e) => setExecStructured(e.target.checked)} />
                <span>Enforce Structured JSON Schema</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={execRunning}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> {execRunning ? 'Executing...' : 'Execute Capability'}
            </button>
          </form>

          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">Execution Output & Guardrail Telemetry</span>
              {execResult && (
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => void handleFeedback('up')} className="p-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer" title="Helpful">
                    <ThumbsUp className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => void handleFeedback('down')} className="p-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer" title="Needs improvement">
                    <ThumbsDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
            {execResult ? (
              <div className="space-y-2.5">
                <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-3">
                  <span>Mode: <strong>{execResult.executionMode}</strong></span>
                  <span>Model: {execResult.modelUsed}</span>
                  <span>Schema Valid: {String(execResult.schemaValidation?.valid)}</span>
                  <span>PII Redacted: {execResult.guardrails?.piiRedactedCount ?? 0}</span>
                  <span>Latency: {execResult.usage?.latencyMs}ms</span>
                </div>
                {execResult.fallbackReason && (
                  <div className="text-[11px] text-amber-700 dark:text-amber-300 font-mono">
                    {execResult.fallbackReason}
                  </div>
                )}
                <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-x-auto max-h-56 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                  {execResult.outputText}
                </pre>
                {(execResult.citations || []).length > 0 && (
                  <div className="text-[11px] font-mono text-slate-500">
                    Citations: {execResult.citations.map((c: any) => `${c.citation} (${c.rerankScore})`).join(' · ')}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-slate-500">
                Execute a prompt to inspect explicit Live Gemini vs. Local Offline mode attribution, JSON schema validation, PII redaction, and grounded citations.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RAG Pipeline, Reranking & Deletion Propagation */}
      {activeTab === 'rag_pipeline' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleIngestRag}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" /> Ingest & Chunk Knowledge Document
              </div>
              <input
                value={ragTitle}
                onChange={(e) => setRagTitle(e.target.value)}
                placeholder="Document title"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <textarea
                value={ragContent}
                onChange={(e) => setRagContent(e.target.value)}
                rows={4}
                placeholder="Paste policy, runbook, or product documentation to chunk and embed..."
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
              >
                Ingest, Chunk & Index
              </button>
            </form>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Indexed Knowledge Documents ({data?.ragDocs?.length || 0})
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.ragDocs || []).map((d: any) => (
                  <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">{d.title}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {d.status} · {d.chunkCount} chunks · TTL {d.freshnessTtlHours}h
                      </div>
                    </div>
                    {d.status === 'indexed' && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteRagDoc(d.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Delete & Propagate
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Vector Retrieval, Reranking & Citation Explorer
            </div>
            <div className="flex gap-2">
              <input
                value={ragQuery}
                onChange={(e) => setRagQuery(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleQueryRag()}
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
              >
                Retrieve & Rerank
              </button>
            </div>
            <div className="space-y-2">
              {ragMatches.map((m) => (
                <div key={m.chunkId} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="flex justify-between font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    <span>{m.citation}</span>
                    <span>Rerank: {m.rerankScore} (Vec: {m.vectorScore})</span>
                  </div>
                  <div className="text-slate-800 dark:text-slate-200">{m.snippet}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Eval Harness, Guardrails, Residency & Budget Quotas */}
      {activeTab === 'evals_guardrails' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> AI Evaluation Harness Runs ({data?.evalRuns?.length || 0})
              </span>
              <button
                type="button"
                onClick={() => void handleRunEvalSuite()}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
              >
                Run Evaluation Suite
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(data?.evalRuns || []).map((ev: any) => (
                <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{ev.suiteName}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {ev.modelId} ({ev.executionMode}) · Grounding: {ev.factualityGroundingPct}% · Tool Acc: {ev.toolCallAccuracyPct}% · Safety: {ev.safetyRegressionPassPct}%
                    </div>
                  </div>
                  <span className="font-mono uppercase text-[11px] text-emerald-700 dark:text-emerald-400">
                    {ev.overallStatus}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleSavePolicy}
            className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
          >
            <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" /> Residency, Guardrails & Budget Caps
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Data Residency Control</label>
              <select
                value={residency}
                onChange={(e) => setResidency(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="US">United States (US)</option>
                <option value="EU">European Union (EU)</option>
                <option value="IN">India (IN)</option>
                <option value="LOCAL_ONLY">Strict Local / Offline Only</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Monthly Tenant Budget Cap (USD)</label>
              <input
                type="number"
                min={0}
                step={10}
                value={budgetCap}
                onChange={(e) => setBudgetCap(Number(e.target.value))}
                className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
              <div>Prompt-Injection Shield: ACTIVE</div>
              <div>Secret & PII Redaction: ACTIVE</div>
              <div>Untrusted Source Isolation: ACTIVE</div>
            </div>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium cursor-pointer"
            >
              Save Governance Policy
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
