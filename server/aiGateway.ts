import { GoogleGenAI } from '@google/genai';
import { persistence } from './persistence';

export type AiPrivacyPolicy = 'local_only' | 'hybrid_anonymized' | 'cloud_allowed' | 'disabled';
export type AiTaskType = 'copilot_chat' | 'copy_drafting' | 'classification' | 'translation' | 'sentiment' | 'forecast' | 'lms_assist';

export interface GroundingSourceLink {
  title: string;
  uri: string;
}

export interface AiGatewayRequest {
  tenantId: string;
  taskType: AiTaskType;
  prompt: string;
  systemInstruction?: string;
  privacyPolicy?: AiPrivacyPolicy;
  preferredProvider?: 'auto' | 'gemini' | 'ollama';
  jsonMimeType?: boolean;
  temperature?: number;
  enableSearchGrounding?: boolean;
}

export interface AiGatewayResponse {
  text: string;
  provider: 'gemini' | 'ollama' | 'deterministic_fallback';
  modelId: string;
  latencyMs: number;
  estimatedTokens: number;
  fallbackUsed: boolean;
  citations?: string[];
  groundingSources?: GroundingSourceLink[];
}

export interface AiGatewayStatus {
  geminiConfigured: boolean;
  geminiModel: string;
  ollamaConfigured: boolean;
  ollamaBaseUrl: string;
  ollamaModel: string;
  circuitState: {
    geminiOpen: boolean;
    ollamaOpen: boolean;
  };
  defaultRouting: string;
}

const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const DEFAULT_OLLAMA_URL = (process.env.OLLAMA_BASE_URL || '').replace(/\/+$/, '');
const DEFAULT_OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2';

let geminiFailures = 0;
let geminiCircuitUntil = 0;
let ollamaFailures = 0;
let ollamaCircuitUntil = 0;

let cachedGeminiClient: GoogleGenAI | null | undefined;
function getGeminiClient(): GoogleGenAI | null {
  if (cachedGeminiClient !== undefined) return cachedGeminiClient;
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    cachedGeminiClient = null;
    return null;
  }
  cachedGeminiClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return cachedGeminiClient;
}

export function getAiGatewayStatus(): AiGatewayStatus {
  const now = Date.now();
  return {
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    geminiModel: DEFAULT_GEMINI_MODEL,
    ollamaConfigured: Boolean(DEFAULT_OLLAMA_URL),
    ollamaBaseUrl: DEFAULT_OLLAMA_URL || 'not-configured (set OLLAMA_BASE_URL)',
    ollamaModel: DEFAULT_OLLAMA_MODEL,
    circuitState: {
      geminiOpen: geminiCircuitUntil > now,
      ollamaOpen: ollamaCircuitUntil > now,
    },
    defaultRouting:
      process.env.AI_ROUTING_POLICY ||
      'local_first_when_ollama_up_else_gemini_with_deterministic_fallback',
  };
}

async function callOllama(req: AiGatewayRequest): Promise<AiGatewayResponse> {
  if (!DEFAULT_OLLAMA_URL) {
    throw new Error('OLLAMA_BASE_URL is not configured');
  }
  if (ollamaCircuitUntil > Date.now()) {
    throw new Error('Ollama circuit breaker open due to recent timeouts');
  }

  const start = Date.now();
  const messages: Array<{ role: string; content: string }> = [];
  if (req.systemInstruction) {
    messages.push({ role: 'system', content: req.systemInstruction });
  }
  messages.push({ role: 'user', content: req.prompt });

  const resp = await fetch(`${DEFAULT_OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(Number(process.env.OLLAMA_TIMEOUT_MS || 12_000)),
    body: JSON.stringify({
      model: DEFAULT_OLLAMA_MODEL,
      messages,
      stream: false,
      format: req.jsonMimeType ? 'json' : undefined,
      options: {
        temperature: req.temperature ?? 0.3,
      },
    }),
  });

  if (!resp.ok) {
    ollamaFailures++;
    if (ollamaFailures >= 3) ollamaCircuitUntil = Date.now() + 60_000;
    throw new Error(`Ollama responded HTTP ${resp.status}`);
  }

  const data = (await resp.json()) as {
    message?: { content?: string };
    eval_count?: number;
    prompt_eval_count?: number;
  };
  ollamaFailures = 0;
  const text = String(data?.message?.content || '').trim();
  if (!text) {
    throw new Error('Empty response from Ollama');
  }

  const latencyMs = Date.now() - start;
  const estimatedTokens = Number(data.eval_count || 0) + Number(data.prompt_eval_count || 0) || Math.ceil((req.prompt.length + text.length) / 4);
  return {
    text,
    provider: 'ollama',
    modelId: DEFAULT_OLLAMA_MODEL,
    latencyMs,
    estimatedTokens,
    fallbackUsed: false,
  };
}

async function callGemini(req: AiGatewayRequest): Promise<AiGatewayResponse> {
  const client = getGeminiClient();
  if (!client) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  if (geminiCircuitUntil > Date.now()) {
    throw new Error('Gemini circuit breaker open');
  }

  const start = Date.now();
  try {
    const useSearchGrounding = Boolean(req.enableSearchGrounding && !req.jsonMimeType);
    const response = await client.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: req.prompt,
      config: {
        systemInstruction: req.systemInstruction,
        responseMimeType: req.jsonMimeType ? 'application/json' : undefined,
        tools: useSearchGrounding ? [{ googleSearch: {} }] : undefined,
      },
    });
    geminiFailures = 0;
    const text = (response.text || '').trim();

    const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    const groundingSources: GroundingSourceLink[] = [];
    const seenUris = new Set<string>();
    if (Array.isArray(rawChunks)) {
      for (const chunk of rawChunks) {
        const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : '';
        if (!uri || seenUris.has(uri)) continue;
        seenUris.add(uri);
        const title =
          typeof chunk?.web?.title === 'string' && chunk.web.title.trim().length > 0
            ? chunk.web.title.trim()
            : uri;
        groundingSources.push({ title, uri });
      }
    }

    const latencyMs = Date.now() - start;
    const estimatedTokens = Math.ceil((req.prompt.length + text.length) / 4);
    return {
      text,
      provider: 'gemini',
      modelId: DEFAULT_GEMINI_MODEL,
      latencyMs,
      estimatedTokens,
      fallbackUsed: false,
      citations: groundingSources.map((s) => s.uri),
      groundingSources,
    };
  } catch (err) {
    geminiFailures++;
    if (geminiFailures >= 3) geminiCircuitUntil = Date.now() + 60_000;
    throw err;
  }
}

export function selectProviderChain(req: AiGatewayRequest): Array<'ollama' | 'gemini'> {
  const policy: AiPrivacyPolicy =
    req.privacyPolicy ||
    (process.env.AI_LOCAL_ONLY === 'true' ? 'local_only' : 'hybrid_anonymized');

  if (policy === 'disabled') return [];
  if (policy === 'local_only') {
    return DEFAULT_OLLAMA_URL ? ['ollama'] : [];
  }

  if (req.preferredProvider === 'ollama' && !req.enableSearchGrounding) {
    return DEFAULT_OLLAMA_URL ? ['ollama', 'gemini'] : ['gemini'];
  }
  if (req.preferredProvider === 'gemini' || req.enableSearchGrounding) {
    return DEFAULT_OLLAMA_URL ? ['gemini', 'ollama'] : ['gemini'];
  }

  // Hybrid routing: use local Ollama first for routine drafting/classification/translation if configured
  const localPreferredTasks: AiTaskType[] = ['classification', 'translation', 'copy_drafting'];
  if (DEFAULT_OLLAMA_URL && localPreferredTasks.includes(req.taskType)) {
    return ['ollama', 'gemini'];
  }

  const chain: Array<'ollama' | 'gemini'> = [];
  if (process.env.GEMINI_API_KEY) chain.push('gemini');
  if (DEFAULT_OLLAMA_URL) chain.push('ollama');
  return chain;
}

export async function invokeHybridAiGateway(
  req: AiGatewayRequest,
  deterministicFallback: () => string
): Promise<AiGatewayResponse> {
  const chain = selectProviderChain(req);
  for (const provider of chain) {
    try {
      const res = provider === 'ollama' ? await callOllama(req) : await callGemini(req);
      persistence.recordAiUsage({
        tenantId: req.tenantId,
        provider: res.provider,
        modelId: res.modelId,
        taskType: req.taskType,
        estimatedTokens: res.estimatedTokens,
        latencyMs: res.latencyMs,
        status: 'success',
      });
      return res;
    } catch {
      // Fall through cleanly to next provider or deterministic fallback
    }
  }

  const fallbackText = deterministicFallback();
  persistence.recordAiUsage({
    tenantId: req.tenantId,
    provider: 'deterministic_fallback',
    modelId: 'rule-engine-v1',
    taskType: req.taskType,
    estimatedTokens: 0,
    latencyMs: 1,
    status: 'fallback',
  });

  return {
    text: fallbackText,
    provider: 'deterministic_fallback',
    modelId: 'rule-engine-v1',
    latencyMs: 1,
    estimatedTokens: 0,
    fallbackUsed: true,
  };
}
