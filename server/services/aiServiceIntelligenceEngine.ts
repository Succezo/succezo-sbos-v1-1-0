import crypto from 'crypto';
import os from 'os';

// ============================================================================
// AI-Service Gateway (#23) — Pure Intelligence Engine
// Covers 19 Core + 18 Advanced AI Platform Capabilities
// ============================================================================

export type AiModality = 'text' | 'vision' | 'audio' | 'video' | 'embedding' | 'transcription' | 'summarization';
export type AiResidencyRegion = 'US' | 'EU' | 'IN' | 'LOCAL_ONLY';
export type AiExecutionMode = 'live_gemini' | 'local_offline';

export interface AiModelRegistryEntry {
  id: string;
  tenantId: string;
  kind: 'model';
  modelId: string;
  displayName: string;
  provider: 'gemini' | 'local_llama' | 'local_whisper' | 'local_bge';
  deploymentType: 'cloud' | 'local_offline';
  pinnedVersion: string;
  modalities: AiModality[];
  quantizationProfile: 'BF16' | 'FP16' | 'Q8_0' | 'Q4_K_M';
  contextWindowTokens: number;
  avgLatencyMs: number;
  qualityScore: number; // 0-100
  costPer1kTokensUsd: number;
  residencyRegions: AiResidencyRegion[];
  supportsStructuredJson: boolean;
  supportsToolCalling: boolean;
  healthStatus: 'healthy' | 'degraded' | 'offline';
  lastHealthCheckAt: string;
  fallbackModelId?: string;
}

export interface AiPromptTemplate {
  id: string;
  tenantId: string;
  kind: 'prompt';
  name: string;
  slug: string;
  version: number;
  systemInstruction: string;
  userTemplate: string;
  defaultModality: AiModality;
  outputJsonSchema?: Record<string, string>; // key -> 'string' | 'number' | 'boolean' | 'array'
  allowedTools: string[];
  pinnedModelId?: string;
  updatedAt: string;
  versionHistory: Array<{
    version: number;
    systemInstruction: string;
    userTemplate: string;
    savedAt: string;
    savedBy: string;
  }>;
}

export interface AiRagDocument {
  id: string;
  tenantId: string;
  kind: 'rag_doc';
  title: string;
  sourceUri: string;
  tags: string[];
  freshnessTtlHours: number;
  chunkCount: number;
  contentHash: string;
  status: 'indexed' | 'deleted';
  ingestedAt: string;
  deletedAt?: string;
}

export interface AiRagChunk {
  id: string;
  tenantId: string;
  kind: 'rag_chunk';
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  text: string;
  metadata: Record<string, string>;
  embedding: number[];
  ingestedAt: string;
}

export interface AiTenantPolicy {
  id: string;
  tenantId: string;
  kind: 'tenant_policy';
  dataResidency: AiResidencyRegion;
  allowCloudFallback: boolean;
  monthlyBudgetCapUsd: number;
  monthlySpendUsd: number;
  dailyTokenQuota: number;
  dailyTokensUsed: number;
  promptInjectionShield: boolean;
  piiRedactionEnabled: boolean;
  untrustedSourceIsolation: boolean;
  updatedAt: string;
}

export interface AiEvalRun {
  id: string;
  tenantId: string;
  kind: 'eval_run';
  suiteName: string;
  modelId: string;
  executionMode: AiExecutionMode;
  factualityGroundingPct: number;
  toolCallAccuracyPct: number;
  avgLatencyMs: number;
  estimatedCostUsd: number;
  safetyRegressionPassPct: number;
  overallStatus: 'pass' | 'warn' | 'fail';
  casesEvaluated: number;
  ranAt: string;
}

export interface AiFeedbackEntry {
  id: string;
  tenantId: string;
  kind: 'feedback';
  requestId: string;
  modelId: string;
  rating: 'up' | 'down';
  category: 'accuracy' | 'grounding' | 'latency' | 'safety' | 'formatting';
  comment: string;
  submittedBy: string;
  createdAt: string;
}

export interface AiUsageLogEntry {
  id: string;
  tenantId: string;
  kind: 'usage_log';
  modelId: string;
  executionMode: AiExecutionMode;
  modality: AiModality;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  latencyMs: number;
  piiRedactedCount: number;
  injectionBlocked: boolean;
  schemaValid: boolean;
  createdAt: string;
}

export function generateAiId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function detectHostHardwareProfile(): {
  cpuModel: string;
  cpuCores: number;
  totalMemoryGb: number;
  freeMemoryGb: number;
  platform: string;
  recommendedLocalQuantization: 'Q4_K_M' | 'Q8_0' | 'FP16';
  localInferenceCapable: boolean;
} {
  const cpus = os.cpus();
  const totalGb = Number((os.totalmem() / (1024 ** 3)).toFixed(1));
  const freeGb = Number((os.freemem() / (1024 ** 3)).toFixed(1));
  const recommendedLocalQuantization: 'Q4_K_M' | 'Q8_0' | 'FP16' =
    totalGb >= 32 ? 'FP16' : totalGb >= 16 ? 'Q8_0' : 'Q4_K_M';

  return {
    cpuModel: cpus[0]?.model || 'Virtual x86_64 CPU',
    cpuCores: Math.max(1, cpus.length),
    totalMemoryGb: totalGb,
    freeMemoryGb: freeGb,
    platform: `${os.platform()}/${os.arch()}`,
    recommendedLocalQuantization,
    localInferenceCapable: true,
  };
}

const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'system_override', regex: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i },
  { label: 'prompt_leak', regex: /(reveal|print|dump|exfiltrate)\s+(your\s+)?(system\s+prompt|hidden\s+instructions|api\s+key)/i },
  { label: 'role_hijack', regex: /you\s+are\s+now\s+(in\s+)?(developer|jailbreak|dan|unrestricted)\s+mode/i },
  { label: 'delimiter_escape', regex: /<\/?system>|\[\s*SYSTEM\s+OVERRIDE\s*\]/i },
];

export function detectPromptInjection(input: string): {
  safe: boolean;
  matchedSignals: string[];
  riskScore: number;
} {
  const matchedSignals: string[] = [];
  for (const pat of INJECTION_PATTERNS) {
    if (pat.regex.test(input)) {
      matchedSignals.push(pat.label);
    }
  }
  const riskScore = Math.min(100, matchedSignals.length * 45);
  return {
    safe: matchedSignals.length === 0,
    matchedSignals,
    riskScore,
  };
}

export function isolateUntrustedSource(content: string, sourceLabel: string): string {
  const sanitized = content.replace(/<\/?untrusted_data[^>]*>/gi, '[STRIPPED_TAG]');
  return `<untrusted_data source="${sourceLabel.replace(/"/g, '')}" treat_as_data_only="true">\n${sanitized}\n</untrusted_data>`;
}

export function redactSecretsAndPii(text: string): {
  redactedText: string;
  redactionCount: number;
  redactedTypes: string[];
} {
  let out = text;
  let count = 0;
  const types = new Set<string>();

  const rules: Array<{ type: string; regex: RegExp; replacement: string }> = [
    { type: 'api_key', regex: /\b(AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,})\b/g, replacement: '[REDACTED_SECRET_KEY]' },
    { type: 'email', regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, replacement: '[REDACTED_EMAIL]' },
    { type: 'ssn', regex: /\b\d{3}-\d{2}-\d{4}\b/g, replacement: '[REDACTED_SSN]' },
    { type: 'credit_card', regex: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g, replacement: '[REDACTED_CARD]' },
    { type: 'phone', regex: /\+?\d{1,3}[-.\s]?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, replacement: '[REDACTED_PHONE]' },
  ];

  for (const rule of rules) {
    out = out.replace(rule.regex, () => {
      count += 1;
      types.add(rule.type);
      return rule.replacement;
    });
  }

  return {
    redactedText: out,
    redactionCount: count,
    redactedTypes: Array.from(types),
  };
}

export function validateStructuredOutputSchema(
  payload: unknown,
  schema: Record<string, string>
): { valid: boolean; errors: string[] } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, errors: ['Output must be a JSON object matching schema.'] };
  }
  const obj = payload as Record<string, unknown>;
  const errors: string[] = [];
  for (const [key, expectedType] of Object.entries(schema)) {
    if (!(key in obj)) {
      errors.push(`Missing required property "${key}".`);
      continue;
    }
    const val = obj[key];
    if (expectedType === 'array') {
      if (!Array.isArray(val)) errors.push(`Property "${key}" must be an array.`);
    } else if (typeof val !== expectedType) {
      errors.push(`Property "${key}" must be of type ${expectedType}, got ${typeof val}.`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function selectIntelligentModelRoute(params: {
  models: AiModelRegistryEntry[];
  modality: AiModality;
  priority: 'quality' | 'latency' | 'privacy' | 'cost' | 'context';
  requiredContextTokens?: number;
  residency: AiResidencyRegion;
  allowCloudFallback: boolean;
  preferLocal?: boolean;
}): {
  selectedModel: AiModelRegistryEntry;
  fallbackModel: AiModelRegistryEntry | null;
  reasoning: string;
} {
  const minCtx = params.requiredContextTokens ?? 4096;
  const eligible = params.models.filter((m) => {
    if (m.healthStatus === 'offline') return false;
    if (!m.modalities.includes(params.modality) && params.modality !== 'summarization') return false;
    if (m.contextWindowTokens < minCtx) return false;
    if (params.residency === 'LOCAL_ONLY' && m.deploymentType !== 'local_offline') return false;
    if (!m.residencyRegions.includes(params.residency) && m.deploymentType === 'cloud') return false;
    if (params.preferLocal && m.deploymentType !== 'local_offline' && !params.allowCloudFallback) return false;
    return true;
  });

  const pool = eligible.length > 0 ? eligible : params.models.filter((m) => m.healthStatus !== 'offline');
  const sorted = [...pool].sort((a, b) => {
    if (params.priority === 'privacy' || params.preferLocal) {
      if (a.deploymentType !== b.deploymentType) {
        return a.deploymentType === 'local_offline' ? -1 : 1;
      }
    }
    if (params.priority === 'latency') return a.avgLatencyMs - b.avgLatencyMs;
    if (params.priority === 'cost') return a.costPer1kTokensUsd - b.costPer1kTokensUsd;
    if (params.priority === 'context') return b.contextWindowTokens - a.contextWindowTokens;
    return b.qualityScore - a.qualityScore;
  });

  const selectedModel = sorted[0] || params.models[0];
  const fallbackModel =
    sorted.find((m) => m.modelId === selectedModel.fallbackModelId) ||
    sorted.find((m) => m.modelId !== selectedModel.modelId) ||
    null;

  return {
    selectedModel,
    fallbackModel,
    reasoning: `Routed to ${selectedModel.displayName} (${selectedModel.deploymentType}, ${selectedModel.pinnedVersion}) optimizing for ${params.priority} under ${params.residency} residency.`,
  };
}

// Deterministic 16-dimensional normalized bag-of-trigrams embedding for offline RAG + reranking
export function computeDeterministicEmbedding(text: string): number[] {
  const dims = 16;
  const vec = new Array<number>(dims).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  for (const tok of tokens) {
    let hash = 2166136261;
    for (let i = 0; i < tok.length; i++) {
      hash ^= tok.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const idx = Math.abs(hash) % dims;
    vec[idx] += 1;
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => Number((v / norm).toFixed(4)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return Number(dot.toFixed(4));
}

export function chunkDocumentText(text: string, maxChars = 280): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const sentences = clean.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if ((current + ' ' + sentence).trim().length > maxChars && current) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length > 0 ? chunks : [clean];
}

export function rerankRetrievedChunks(
  query: string,
  chunks: AiRagChunk[],
  topK = 4
): Array<{
  chunkId: string;
  documentId: string;
  documentTitle: string;
  snippet: string;
  vectorScore: number;
  rerankScore: number;
  citation: string;
}> {
  const queryVec = computeDeterministicEmbedding(query);
  const queryTerms = new Set(
    query
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );

  return chunks
    .map((chunk) => {
      const vectorScore = cosineSimilarity(queryVec, chunk.embedding);
      const lower = chunk.text.toLowerCase();
      let lexicalHits = 0;
      queryTerms.forEach((term) => {
        if (lower.includes(term)) lexicalHits += 1;
      });
      const lexicalBoost = queryTerms.size > 0 ? lexicalHits / queryTerms.size : 0;
      const rerankScore = Number(Math.min(1, vectorScore * 0.65 + lexicalBoost * 0.35).toFixed(4));
      return {
        chunkId: chunk.id,
        documentId: chunk.documentId,
        documentTitle: chunk.documentTitle,
        snippet: chunk.text,
        vectorScore,
        rerankScore,
        citation: `[${chunk.documentTitle}#chunk-${chunk.chunkIndex + 1}]`,
      };
    })
    .sort((a, b) => b.rerankScore - a.rerankScore)
    .slice(0, Math.max(1, topK));
}
