import crypto from 'crypto';
import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';
import { persistence } from './persistence';
import { CAPABILITY_REGISTRY, executeGovernedCapability } from './capabilities';
import type { ServerUserRole } from './security';
import { emitTenantEvent, getDeploymentProfile, type RagEngineMode } from './platformEngine';

export interface KnowledgeDocumentRecord {
  id: string;
  tenantId: string;
  title: string;
  sourceModule: 'sop' | 'catalog' | 'crm' | 'compliance' | 'custom';
  mimeType: string;
  byteSize: number;
  chunkCount: number;
  ragEngine: RagEngineMode;
  sha256: string;
  createdBy: string;
  createdAt: string;
}

export interface KnowledgeChunkRecord {
  id: string;
  tenantId: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  content: string;
  tokens: string[];
  embeddingVector: number[] | null;
  sourceModule: string;
  createdAt: string;
}

export interface RagSearchHit {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  sourceModule: string;
  snippet: string;
  score: number;
  lexicalScore: number;
  vectorScore: number;
  engineUsed: RagEngineMode;
}

export interface AgentApprovalRequest {
  id: string;
  tenantId: string;
  capabilityId: string;
  riskTier: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
  impactSummary: string;
  requestedByUid: string;
  status: 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';
  reviewerUid?: string;
  rejectionReason?: string;
  executionResult?: Record<string, unknown> | null;
  createdAt: string;
  resolvedAt?: string;
}

export interface AgentRunResult {
  replyText: string;
  provider: 'gemini' | 'deterministic_fallback';
  ragEngineUsed: RagEngineMode;
  citations: RagSearchHit[];
  executedTools: Array<{
    toolName: string;
    capabilityId: string;
    riskTier: string;
    summary: string;
  }>;
  pendingApprovals: AgentApprovalRequest[];
}

// ============================================================================
// 1. Tokenization, Chunking & Vector Embeddings (SQL FTS + PostgreSQL pgvector)
// ============================================================================

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'of', 'to', 'in', 'for', 'with',
  'by', 'from', 'as', 'are', 'was', 'were', 'be', 'been', 'this', 'that', 'it', 'or',
]);

export function tokenizeForSqlFts(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok))
    .slice(0, 400);
}

export function chunkDocumentText(text: string, maxChars = 480, overlap = 80): string[] {
  const normalized = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < normalized.length) {
    let end = Math.min(normalized.length, cursor + maxChars);
    if (end < normalized.length) {
      const lastPeriod = normalized.lastIndexOf('.', end);
      const lastNewline = normalized.lastIndexOf('\n', end);
      const breakAt = Math.max(lastPeriod, lastNewline);
      if (breakAt > cursor + Math.floor(maxChars * 0.45)) {
        end = breakAt + 1;
      }
    }
    const piece = normalized.slice(cursor, end).trim();
    if (piece) chunks.push(piece);
    if (end >= normalized.length) break;
    cursor = Math.max(cursor + 1, end - overlap);
  }
  return chunks;
}

let cachedGeminiEmbedClient: GoogleGenAI | null | undefined;
function getGeminiClient(): GoogleGenAI | null {
  if (cachedGeminiEmbedClient !== undefined) return cachedGeminiEmbedClient;
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    cachedGeminiEmbedClient = null;
    return null;
  }
  cachedGeminiEmbedClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return cachedGeminiEmbedClient;
}

/**
 * Generates semantic embeddings for pgvector mode via Gemini Embedding 2
 * or local Ollama, with a clean deterministic feature-hash fallback if offline.
 */
async function computeEmbeddingVector(text: string): Promise<number[] | null> {
  const client = getGeminiClient();
  if (client) {
    try {
      const result = await client.models.embedContent({
        model: 'gemini-embedding-2',
        contents: text.slice(0, 2000),
      });
      const values = result.embeddings?.[0]?.values;
      if (Array.isArray(values) && values.length > 0) {
        return values;
      }
    } catch {
      // Fall through to Ollama or deterministic local vector
    }
  }

  const ollamaUrl = (process.env.OLLAMA_BASE_URL || '').replace(/\/+$/, '');
  if (ollamaUrl) {
    try {
      const resp = await fetch(`${ollamaUrl}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(4000),
        body: JSON.stringify({
          model: process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text',
          prompt: text.slice(0, 2000),
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { embedding?: number[] };
        if (Array.isArray(data.embedding) && data.embedding.length > 0) {
          return data.embedding;
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  // Deterministic 64-dim hashed projection so pgvector testing/eval works offline too
  const vec = new Array<number>(64).fill(0);
  const tokens = tokenizeForSqlFts(text);
  for (const tok of tokens) {
    const h = crypto.createHash('md5').update(tok).digest();
    const idx = h[0] % 64;
    const sign = h[1] % 2 === 0 ? 1 : -1;
    vec[idx] += sign;
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? Math.max(0, dot / denom) : 0;
}

/**
 * Ensures pgvector extension + vector table DDL when PostgreSQL pgvector profile is chosen.
 */
export async function ensurePgVectorSchemaIfConnected(): Promise<boolean> {
  const pool = persistence.getPool();
  const health = await persistence.getHealth();
  if (!pool || !health.postgresConnected) return false;
  try {
    await pool.query('CREATE EXTENSION IF NOT EXISTS vector;');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS knowledge_vectors_pgvector (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        document_id TEXT NOT NULL,
        document_title TEXT NOT NULL,
        source_module TEXT NOT NULL DEFAULT 'sop',
        chunk_index INTEGER NOT NULL DEFAULT 0,
        content TEXT NOT NULL,
        embedding vector,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await pool.query(
      'CREATE INDEX IF NOT EXISTS kv_pgvec_tenant_idx ON knowledge_vectors_pgvector (tenant_id, source_module);'
    );
    return true;
  } catch {
    return false;
  }
}

async function upsertPgVectorChunkSql(params: {
  id: string;
  tenantId: string;
  documentId: string;
  documentTitle: string;
  sourceModule: string;
  chunkIndex: number;
  content: string;
  embeddingVector: number[] | null;
}): Promise<boolean> {
  if (!params.embeddingVector || params.embeddingVector.length === 0) return false;
  const pool = persistence.getPool();
  if (!pool) return false;
  try {
    const vectorLiteral = `[${params.embeddingVector.map((n) => Number(n) || 0).join(',')}]`;
    await pool.query(
      `INSERT INTO knowledge_vectors_pgvector
        (id, tenant_id, document_id, document_title, source_module, chunk_index, content, embedding)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::vector)
       ON CONFLICT (id) DO UPDATE SET
         content = EXCLUDED.content,
         document_title = EXCLUDED.document_title,
         embedding = EXCLUDED.embedding;`,
      [
        params.id,
        params.tenantId,
        params.documentId,
        params.documentTitle,
        params.sourceModule,
        params.chunkIndex,
        params.content,
        vectorLiteral,
      ]
    );
    return true;
  } catch {
    return false;
  }
}

async function queryPgVectorChunksSql(params: {
  tenantId: string;
  queryVec: number[];
  limit: number;
}): Promise<Array<{
  id: string;
  documentId: string;
  documentTitle: string;
  sourceModule: string;
  content: string;
  vectorScore: number;
}> | null> {
  const pool = persistence.getPool();
  if (!pool || params.queryVec.length === 0) return null;
  try {
    const vectorLiteral = `[${params.queryVec.map((n) => Number(n) || 0).join(',')}]`;
    const res = await pool.query(
      `SELECT id, document_id, document_title, source_module, content,
              GREATEST(0, 1 - (embedding <=> $2::vector)) AS vector_score
       FROM knowledge_vectors_pgvector
       WHERE tenant_id = $1 AND embedding IS NOT NULL AND vector_dims(embedding) = $3
       ORDER BY embedding <=> $2::vector ASC
       LIMIT $4;`,
      [params.tenantId, vectorLiteral, params.queryVec.length, params.limit]
    );
    return (res.rows || []).map((row: any) => ({
      id: String(row.id),
      documentId: String(row.document_id),
      documentTitle: String(row.document_title),
      sourceModule: String(row.source_module),
      content: String(row.content),
      vectorScore: Number(Number(row.vector_score || 0).toFixed(4)),
    }));
  } catch {
    return null;
  }
}

export async function indexKnowledgeDocument(params: {
  tenantId: string;
  title: string;
  content: string;
  sourceModule?: 'sop' | 'catalog' | 'crm' | 'compliance' | 'custom';
  mimeType?: string;
  createdBy: string;
  forceEngine?: RagEngineMode;
  externalKey?: string;
}): Promise<KnowledgeDocumentRecord> {
  const profile = await getDeploymentProfile(params.tenantId);
  const ragEngine: RagEngineMode = params.forceEngine || profile.ragEngine;
  const rawText = String(params.content || '').trim();
  if (!rawText) {
    throw new Error('Document content cannot be empty.');
  }

  const docId = params.externalKey
    ? `kdoc-${params.externalKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`
    : `kdoc-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
  const chunks = chunkDocumentText(rawText);
  const sha256 = crypto.createHash('sha256').update(rawText, 'utf8').digest('hex');

  const pgVectorReady = ragEngine === 'pgvector' ? await ensurePgVectorSchemaIfConnected() : false;

  for (let i = 0; i < chunks.length; i++) {
    const chunkText = chunks[i];
    const tokens = tokenizeForSqlFts(chunkText);
    const embeddingVector =
      ragEngine === 'pgvector' ? await computeEmbeddingVector(chunkText) : null;

    const chunkRecord: KnowledgeChunkRecord = {
      id: `${docId}-c${i}`,
      tenantId: params.tenantId,
      documentId: docId,
      documentTitle: params.title,
      chunkIndex: i,
      content: chunkText,
      tokens,
      embeddingVector,
      sourceModule: params.sourceModule || 'sop',
      createdAt: new Date().toISOString(),
    };
    persistence.upsertInTenant('knowledgeChunks', chunkRecord);

    if (pgVectorReady && embeddingVector) {
      await upsertPgVectorChunkSql({
        id: chunkRecord.id,
        tenantId: params.tenantId,
        documentId: docId,
        documentTitle: params.title,
        sourceModule: chunkRecord.sourceModule,
        chunkIndex: i,
        content: chunkText,
        embeddingVector,
      });
    }
  }

  const doc: KnowledgeDocumentRecord = {
    id: docId,
    tenantId: params.tenantId,
    title: params.title.trim() || 'Untitled Knowledge Document',
    sourceModule: params.sourceModule || 'sop',
    mimeType: params.mimeType || 'text/plain',
    byteSize: Buffer.byteLength(rawText, 'utf8'),
    chunkCount: chunks.length,
    ragEngine,
    sha256,
    createdBy: params.createdBy,
    createdAt: new Date().toISOString(),
  };

  persistence.upsertInTenant('knowledgeDocuments', doc);
  emitTenantEvent(params.tenantId, 'rag.document.indexed', {
    documentId: doc.id,
    title: doc.title,
    chunkCount: doc.chunkCount,
    ragEngine: doc.ragEngine,
  });
  return doc;
}

export async function syncWorkspaceModulesToRag(params: {
  tenantId: string;
  createdBy: string;
}): Promise<{ documentsIndexed: number; chunksCreated: number; ragEngine: RagEngineMode }> {
  const profile = await getDeploymentProfile(params.tenantId);
  const catalog = persistence.listCatalogItems(params.tenantId);
  const customers = persistence.listByTenant<any>('customers', params.tenantId);
  const invoices = persistence.listByTenant<any>('invoices', params.tenantId);

  let docsIndexed = 0;
  let chunksCreated = 0;

  if (catalog.length > 0) {
    const catalogSummary = catalog
      .map(
        (item) =>
          `SKU ${item.sku}: ${item.title} | Price INR ${item.unitPriceINR} | Stock ${item.stock} | GST ${item.gstRatePercent}%`
      )
      .join('\n');
    const doc = await indexKnowledgeDocument({
      tenantId: params.tenantId,
      title: `Live Product & Inventory Catalog (${catalog.length} SKUs)`,
      content: catalogSummary,
      sourceModule: 'catalog',
      createdBy: params.createdBy,
    });
    docsIndexed++;
    chunksCreated += doc.chunkCount;
  }

  if (customers.length > 0) {
    const crmSummary = customers
      .slice(0, 60)
      .map(
        (c) =>
          `Client ${c.name} (${c.company || 'Independent'}) · Email: ${c.email} · Stage: ${c.stage} · LTV: ${c.lifetimeValue || 0}`
      )
      .join('\n');
    const doc = await indexKnowledgeDocument({
      tenantId: params.tenantId,
      title: `CRM Customer Directory Summary (${customers.length} records)`,
      content: crmSummary,
      sourceModule: 'crm',
      createdBy: params.createdBy,
    });
    docsIndexed++;
    chunksCreated += doc.chunkCount;
  }

  if (invoices.length > 0) {
    const invSummary = invoices
      .slice(0, 40)
      .map(
        (inv) =>
          `Invoice ${inv.invoiceNumber}: Client ${inv.clientName} · Total INR ${inv.totalINR} · Status ${inv.status}`
      )
      .join('\n');
    const doc = await indexKnowledgeDocument({
      tenantId: params.tenantId,
      title: `Billing & Tax Invoices Ledger (${invoices.length} entries)`,
      content: invSummary,
      sourceModule: 'compliance',
      createdBy: params.createdBy,
    });
    docsIndexed++;
    chunksCreated += doc.chunkCount;
  }

  return { documentsIndexed: docsIndexed, chunksCreated, ragEngine: profile.ragEngine };
}

export async function searchKnowledgeBase(params: {
  tenantId: string;
  query: string;
  limit?: number;
  overrideEngine?: RagEngineMode;
}): Promise<{ engineUsed: RagEngineMode; hits: RagSearchHit[]; sqlPgVectorQueried?: boolean }> {
  const profile = await getDeploymentProfile(params.tenantId);
  const engineUsed: RagEngineMode = params.overrideEngine || profile.ragEngine;
  const chunks = persistence.listByTenant<KnowledgeChunkRecord>('knowledgeChunks', params.tenantId);
  const queryTokens = tokenizeForSqlFts(params.query);
  const limit = Math.max(1, Math.min(12, params.limit || 5));

  if (chunks.length === 0 || (!params.query.trim() && queryTokens.length === 0)) {
    return { engineUsed, hits: [] };
  }

  const queryVec = engineUsed === 'pgvector' ? await computeEmbeddingVector(params.query) : null;
  const qLower = params.query.trim().toLowerCase();

  // If connected to PostgreSQL with pgvector extension, run native <=> cosine vector search first
  let sqlPgVectorQueried = false;
  const sqlVectorScoreMap = new Map<string, number>();
  if (engineUsed === 'pgvector' && queryVec) {
    const pgRows = await queryPgVectorChunksSql({
      tenantId: params.tenantId,
      queryVec,
      limit: limit * 3,
    });
    if (pgRows && pgRows.length > 0) {
      sqlPgVectorQueried = true;
      for (const row of pgRows) {
        sqlVectorScoreMap.set(row.id, row.vectorScore);
      }
    }
  }

  const scored: RagSearchHit[] = [];
  for (const chunk of chunks) {
    const contentLower = `${chunk.documentTitle} ${chunk.content}`.toLowerCase();
    const tokenSet = new Set(chunk.tokens || tokenizeForSqlFts(contentLower));
    let matched = 0;
    for (const qt of queryTokens) {
      if (tokenSet.has(qt) || contentLower.includes(qt)) {
        matched++;
      }
    }
    const phraseBoost = qLower && contentLower.includes(qLower) ? 0.35 : 0;
    const lexicalScore =
      queryTokens.length > 0
        ? Math.min(1, matched / queryTokens.length + phraseBoost)
        : phraseBoost;

    let vectorScore = 0;
    if (engineUsed === 'pgvector') {
      if (sqlVectorScoreMap.has(chunk.id)) {
        vectorScore = sqlVectorScoreMap.get(chunk.id)!;
      } else if (queryVec && Array.isArray(chunk.embeddingVector)) {
        vectorScore = cosineSimilarity(queryVec, chunk.embeddingVector);
      } else if (queryVec) {
        // Compute embedding on-the-fly for chunks previously indexed in sql_fts mode
        const lazyVec = await computeEmbeddingVector(chunk.content);
        if (lazyVec) {
          vectorScore = cosineSimilarity(queryVec, lazyVec);
        }
      }
    }

    const combinedScore =
      engineUsed === 'pgvector' && queryVec
        ? Number((0.65 * vectorScore + 0.35 * lexicalScore).toFixed(4))
        : Number(lexicalScore.toFixed(4));

    if (combinedScore > 0.04) {
      scored.push({
        chunkId: chunk.id,
        documentId: chunk.documentId,
        documentTitle: chunk.documentTitle,
        sourceModule: chunk.sourceModule,
        snippet: chunk.content.slice(0, 280),
        score: combinedScore,
        lexicalScore: Number(lexicalScore.toFixed(4)),
        vectorScore: Number(vectorScore.toFixed(4)),
        engineUsed,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return { engineUsed, hits: scored.slice(0, limit), sqlPgVectorQueried };
}

export interface BusinessKnowledgeDocInput {
  id: string;
  category?: string;
  title: string;
  summary?: string;
  content: string;
  keywords?: string[];
  updatedAt?: string;
}

export async function syncBusinessKnowledgeDocsToRag(params: {
  tenantId: string;
  docs: BusinessKnowledgeDocInput[];
  createdBy: string;
  forceReindex?: boolean;
}): Promise<{ documentsIndexed: number; chunksCreated: number; pgvectorConnected: boolean }> {
  const existingDocs = listKnowledgeDocuments(params.tenantId);
  const existingById = new Map(existingDocs.map((d) => [d.id, d]));
  const pgvectorConnected = await ensurePgVectorSchemaIfConnected();

  let documentsIndexed = 0;
  let chunksCreated = 0;

  for (const doc of params.docs) {
    if (!doc || !doc.title || !doc.content) continue;
    const fullText = [
      doc.title,
      doc.summary ? `Summary: ${doc.summary}` : '',
      doc.category ? `Category: ${doc.category}` : '',
      doc.keywords?.length ? `Keywords: ${doc.keywords.join(', ')}` : '',
      doc.content,
    ]
      .filter(Boolean)
      .join('\n');

    const nextHash = crypto.createHash('sha256').update(fullText, 'utf8').digest('hex');
    const externalId = `kdoc-bk_${doc.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const existing = existingById.get(externalId);

    if (
      !params.forceReindex &&
      existing &&
      existing.sha256 === nextHash &&
      existing.ragEngine === 'pgvector'
    ) {
      continue;
    }

    const mappedModule: 'sop' | 'catalog' | 'crm' | 'compliance' | 'custom' =
      doc.category === 'catalog'
        ? 'catalog'
        : doc.category === 'technical_specs'
        ? 'compliance'
        : 'sop';

    const indexed = await indexKnowledgeDocument({
      tenantId: params.tenantId,
      title: doc.title,
      content: fullText,
      sourceModule: mappedModule,
      createdBy: params.createdBy,
      forceEngine: 'pgvector',
      externalKey: `bk_${doc.id}`,
    });
    documentsIndexed++;
    chunksCreated += indexed.chunkCount;
  }

  return { documentsIndexed, chunksCreated, pgvectorConnected };
}

export interface SupportRagAnswerResult {
  responseId: string;
  query: string;
  answerText: string;
  suggestedReplyDraft: string;
  primarySourceTitle: string;
  confidenceScore: number;
  engineUsed: 'pgvector';
  pgvectorConnected: boolean;
  sqlPgVectorQueried: boolean;
  provider: 'gemini' | 'deterministic_fallback';
  syncedDocsCount: number;
  citations: RagSearchHit[];
}

export async function answerSupportQueryWithPgVector(params: {
  tenantId: string;
  query: string;
  ticketSubject?: string;
  ticketCustomerName?: string;
  ticketLatestMessage?: string;
  ticketUrgency?: string;
  ticketTopic?: string;
  ticketTags?: string[];
  preferredTone?: 'formal' | 'empathetic' | 'concise' | 'professional' | 'technical';
  knowledgeDocs?: BusinessKnowledgeDocInput[];
  limit?: number;
  createdBy: string;
}): Promise<SupportRagAnswerResult> {
  let syncedDocsCount = 0;
  let pgvectorConnected = false;

  if (Array.isArray(params.knowledgeDocs) && params.knowledgeDocs.length > 0) {
    const syncRes = await syncBusinessKnowledgeDocsToRag({
      tenantId: params.tenantId,
      docs: params.knowledgeDocs,
      createdBy: params.createdBy,
    });
    syncedDocsCount = syncRes.documentsIndexed;
    pgvectorConnected = syncRes.pgvectorConnected;
  } else {
    pgvectorConnected = await ensurePgVectorSchemaIfConnected();
  }

  const responseId = `rag-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const cleanUrgency = String(params.ticketUrgency || '').trim() || 'Medium';
  const cleanTopic = String(params.ticketTopic || '').trim() || 'General Inquiry';
  const cleanTags = Array.isArray(params.ticketTags)
    ? params.ticketTags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
    : [];
  const preferredTone: 'formal' | 'empathetic' | 'concise' | 'professional' | 'technical' =
    params.preferredTone === 'formal' ||
    params.preferredTone === 'concise' ||
    params.preferredTone === 'professional' ||
    params.preferredTone === 'technical'
      ? params.preferredTone
      : 'empathetic';

  const toneDirective =
    preferredTone === 'technical'
      ? 'use precise technical terminology, cite exact verification steps, batch/IRN/API identifiers, and structured diagnostic bullets'
      : preferredTone === 'professional'
      ? 'use crisp, authoritative executive business communication with clear SLA accountability and next steps'
      : preferredTone === 'formal'
      ? 'use polished formal correspondence with structured policy references'
      : preferredTone === 'concise'
      ? 'keep the response brief, scannable, and direct under 90 words'
      : 'lead with warm empathy, reassurance, and collaborative resolution';

  const combinedSearchQuery = [
    params.query.trim(),
    params.ticketSubject ? params.ticketSubject.trim() : '',
    cleanTopic !== 'General Inquiry' ? cleanTopic : '',
    cleanTags.join(' '),
    params.ticketLatestMessage ? params.ticketLatestMessage.trim().slice(0, 180) : '',
  ]
    .filter(Boolean)
    .join(' ');

  const searchRes = await searchKnowledgeBase({
    tenantId: params.tenantId,
    query: combinedSearchQuery,
    limit: Math.max(1, Math.min(8, params.limit || 4)),
    overrideEngine: 'pgvector',
  });

  const hits = searchRes.hits;
  const primarySourceTitle =
    hits[0]?.documentTitle || 'Business Knowledge Base (No Direct Document Match)';
  const confidenceScore =
    hits.length > 0
      ? Math.min(99, Math.max(15, Math.round(Math.max(hits[0].score, hits[0].vectorScore) * 100)))
      : 0;

  const citationBlock =
    hits.length > 0
      ? hits
          .map(
            (h, idx) =>
              `[${idx + 1}] ${h.documentTitle} (Vector ${Math.round(h.vectorScore * 100)}% / Score ${Math.round(h.score * 100)}%): ${h.snippet}`
          )
          .join('\n\n')
      : 'No matching passages were found in the indexed Business Knowledge documents.';

  const client = getGeminiClient();
  if (client && hits.length > 0) {
    try {
      const prompt = [
        'You are a Senior Support Desk Knowledge Specialist drafting an accurate customer reply.',
        `Support Staff Question / Context: "${params.query}"`,
        params.ticketSubject ? `Active Ticket Subject: "${params.ticketSubject}"` : '',
        params.ticketCustomerName ? `Customer Name: "${params.ticketCustomerName}"` : '',
        `Ticket Classification -> Urgency: ${cleanUrgency} | Topic: ${cleanTopic}${cleanTags.length ? ` | Tags: ${cleanTags.join(', ')}` : ''}`,
        `Requested Reply Tone: ${preferredTone} (${toneDirective}; ${cleanUrgency === 'Critical' || cleanUrgency === 'High' ? 'prioritize immediate reassurance, SLA ownership, and crisp action steps' : 'provide warm, clear policy guidance'})`,
        params.ticketLatestMessage ? `Customer Latest Message: "${params.ticketLatestMessage}"` : '',
        `Retrieved Business Knowledge Context (PostgreSQL pgvector):\n${citationBlock}`,
        'Craft "answerText" (concise internal briefing for support staff citing [1], [2]) and "suggestedReplyDraft" (complete, ready-to-send customer response grounded strictly in the retrieved snippets and tailored to the ticket urgency, topic, and requested tone).',
      ]
        .filter(Boolean)
        .join('\n\n');

      const resp = await client.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answerText: {
                type: Type.STRING,
                description: 'Concise internal knowledge briefing for support staff citing [1], [2].',
              },
              suggestedReplyDraft: {
                type: Type.STRING,
                description: 'Professional, ready-to-send customer reply tailored to classification, tone, and knowledge snippets.',
              },
            },
            required: ['answerText', 'suggestedReplyDraft'],
          },
        },
      });
      const parsed = JSON.parse(resp.text || '{}') as {
        answerText?: string;
        suggestedReplyDraft?: string;
      };
      if (parsed.answerText && parsed.suggestedReplyDraft) {
        return {
          responseId,
          query: params.query,
          answerText: parsed.answerText,
          suggestedReplyDraft: parsed.suggestedReplyDraft,
          primarySourceTitle,
          confidenceScore,
          engineUsed: 'pgvector',
          pgvectorConnected,
          sqlPgVectorQueried: Boolean(searchRes.sqlPgVectorQueried),
          provider: 'gemini',
          syncedDocsCount,
          citations: hits,
        };
      }
    } catch {
      // Fall back cleanly to deterministic grounded answer
    }
  }

  const recipient = params.ticketCustomerName?.trim() || 'Valued Customer';
  const urgencyLead =
    preferredTone === 'technical'
      ? `Ticket Diagnostics (${cleanTopic} · ${cleanUrgency} Priority): We have mapped your case${cleanTags.length ? ` [${cleanTags.join(', ')}]` : ''} against our verified ${hits[0]?.documentTitle || 'Business Knowledge'} technical specifications.`
      : preferredTone === 'professional'
      ? `Thank you for reaching out regarding your ${cleanTopic} request. Your ticket has been assigned ${cleanUrgency}-priority ownership with our specialist desk.`
      : cleanUrgency === 'Critical'
      ? `We have escalated your ${cleanTopic} request to our Critical Response Desk for immediate resolution.`
      : cleanUrgency === 'High'
      ? `We have prioritized your ${cleanTopic} request under our High-Priority SLA track.`
      : `Thank you for contacting us regarding your ${cleanTopic} inquiry.`;

  if (hits.length === 0) {
    return {
      responseId,
      query: params.query,
      answerText: `No Business Knowledge chunks closely matched "${params.query}" under PostgreSQL pgvector similarity scoring. Try syncing Business Knowledge documents or broadening search keywords.`,
      suggestedReplyDraft:
        preferredTone === 'technical'
          ? `Hello ${recipient},\n\n${urgencyLead}\n\nDiagnostic Status: Pending knowledge verification for "${params.ticketSubject || params.query}". Please share exact reference IDs, payload logs, or invoice numbers so our engineers can complete root-cause validation.\n\nRegards,\nSuccezo Technical Support`
          : `Dear ${recipient},\n\n${urgencyLead}\n\nOur ${cleanTopic} specialists are currently reviewing "${params.ticketSubject || params.query}" and will follow up with a verified update shortly.\n\nRegards,\nSuccezo Support Desk`,
      primarySourceTitle,
      confidenceScore: 0,
      engineUsed: 'pgvector',
      pgvectorConnected,
      sqlPgVectorQueried: Boolean(searchRes.sqlPgVectorQueried),
      provider: 'deterministic_fallback',
      syncedDocsCount,
      citations: [],
    };
  }

  const topHit = hits[0];
  const secondaryHit = hits[1];
  const answerSummary = hits
    .slice(0, 3)
    .map(
      (h, idx) =>
        `[${idx + 1}] ${h.documentTitle} (${Math.round(h.score * 100)}% relevance): ${h.snippet.replace(/\s+/g, ' ').trim()}`
    )
    .join('\n\n');

  const topPolicyText = topHit.snippet.replace(/\s+/g, ' ').trim();
  const secondaryClause =
    secondaryHit && preferredTone !== 'concise'
      ? `\n\nAdditionally, per our ${secondaryHit.documentTitle} reference:\n${secondaryHit.snippet.replace(/\s+/g, ' ').trim()}`
      : '';

  const draftClosing =
    preferredTone === 'concise'
      ? 'Please reply here if you need further assistance.\n\nRegards,\nSuccezo Support Desk'
      : preferredTone === 'technical'
      ? 'Verification Action: Confirm the referenced configuration/document identifiers and reply with any trace logs or batch numbers for immediate validation.\n\nRegards,\nSuccezo Technical Engineering Desk'
      : preferredTone === 'professional'
      ? 'Our team remains committed to your SLA timeline. Please let us know if you require formal documentation or further coordination.\n\nSincerely,\nSuccezo Client Operations'
      : cleanUrgency === 'Critical' || cleanUrgency === 'High'
      ? 'Our specialist team is actively monitoring this ticket against your SLA target—please reply directly if you have additional batch or order references.\n\nWarm regards,\nSuccezo Priority Support Desk'
      : 'Please let us know if you need any further clarification or documentation.\n\nBest regards,\nSuccezo Support Desk';

  const draftIntroLine =
    preferredTone === 'technical'
      ? `Technical Specification & Resolution Procedure ("${params.ticketSubject || params.query}" — Source: ${topHit.documentTitle}):`
      : preferredTone === 'professional'
      ? `Regarding "${params.ticketSubject || params.query}", please find the confirmed guidance from our ${topHit.documentTitle} policy:`
      : `Regarding "${params.ticketSubject || params.query}", here are the verified details from our ${topHit.documentTitle} policy:`;

  const draftBody = `${preferredTone === 'technical' ? 'Hello' : 'Dear'} ${recipient},\n\n${urgencyLead}\n\n${draftIntroLine}\n\n${topPolicyText}${secondaryClause}\n\n${draftClosing}`;

  return {
    responseId,
    query: params.query,
    answerText: `Context-aware briefing (${cleanTopic} · ${cleanUrgency} Urgency · Tone: ${preferredTone}) synthesized via PostgreSQL pgvector across ${hits.length} matched passage(s):\n\n${answerSummary}`,
    suggestedReplyDraft: draftBody,
    primarySourceTitle,
    confidenceScore,
    engineUsed: 'pgvector',
    pgvectorConnected,
    sqlPgVectorQueried: Boolean(searchRes.sqlPgVectorQueried),
    provider: 'deterministic_fallback',
    syncedDocsCount,
    citations: hits,
  };
}

export type ClassifiedUrgency = 'Critical' | 'High' | 'Medium' | 'Low';
export type ClassifiedTopic =
  | 'Billing & GST'
  | 'Logistics & Shipping'
  | 'Technical & Warranty'
  | 'Account & Access'
  | 'Orders & Returns'
  | 'General Inquiry';

export interface SupportTicketClassificationResult {
  urgency: ClassifiedUrgency;
  topic: ClassifiedTopic;
  tags: string[];
  rationale: string;
  confidenceScore: number;
  provider: 'gemini' | 'deterministic_fallback';
}

const VALID_URGENCY_SET = new Set<ClassifiedUrgency>(['Critical', 'High', 'Medium', 'Low']);
const VALID_TOPIC_SET = new Set<ClassifiedTopic>([
  'Billing & GST',
  'Logistics & Shipping',
  'Technical & Warranty',
  'Account & Access',
  'Orders & Returns',
  'General Inquiry',
]);

function deterministicClassifyTicket(params: {
  subject: string;
  message?: string;
  requestedPriority?: string;
}): SupportTicketClassificationResult {
  const combined = `${params.subject || ''} ${params.message || ''}`.toLowerCase();

  let urgency: ClassifiedUrgency = 'Medium';
  if (
    /\b(outage|down|breach|fraud|urgent|critical|blocked|cannot login|system crash|double charge|immediate|production down|emergency)\b/.test(
      combined
    )
  ) {
    urgency = 'Critical';
  } else if (
    /\b(gst|credit note|irn|delay|sla|escalate|refund|damaged|missing|broken|failed payment|overdue|high)\b/.test(
      combined
    )
  ) {
    urgency = 'High';
  } else if (/\b(question|how to|general|brochure|catalog|pricing|feature|info)\b/.test(combined)) {
    urgency = 'Low';
  } else if (VALID_URGENCY_SET.has(params.requestedPriority as ClassifiedUrgency)) {
    urgency = params.requestedPriority as ClassifiedUrgency;
  }

  let topic: ClassifiedTopic = 'General Inquiry';
  const tags: string[] = [];

  if (/\b(gst|invoice|irn|credit note|tds|ledger|billing|payment|reconciliation|tax|refund)\b/.test(combined)) {
    topic = 'Billing & GST';
    tags.push('gst-compliance', 'billing');
  } else if (/\b(ship|dispatch|delivery|courier|awb|blue dart|dhl|tracking|transit|delay|logistics)\b/.test(combined)) {
    topic = 'Logistics & Shipping';
    tags.push('logistics', 'shipment-tracking');
  } else if (/\b(warranty|bug|crash|offline|sync|error|technical|barcode|scanner|hardware|caliber|defect)\b/.test(combined)) {
    topic = 'Technical & Warranty';
    tags.push('technical-support', 'warranty');
  } else if (/\b(login|password|access|permission|role|rbac|sso|oauth|locked|account)\b/.test(combined)) {
    topic = 'Account & Access';
    tags.push('access-control', 'auth');
  } else if (/\b(return|rma|exchange|cancel|order|damaged|replacement|stock)\b/.test(combined)) {
    topic = 'Orders & Returns';
    tags.push('orders', 'rma');
  } else {
    tags.push('general-support');
  }

  tags.push(`urgency:${urgency.toLowerCase()}`);

  return {
    urgency,
    topic,
    tags: Array.from(new Set(tags)).slice(0, 6),
    rationale: `Classified topic "${topic}" with ${urgency} urgency based on ticket subject and message signals.`,
    confidenceScore: 84,
    provider: 'deterministic_fallback',
  };
}

export async function classifySupportTicketWithGemini(params: {
  subject: string;
  message?: string;
  channel?: string;
  requestedPriority?: string;
}): Promise<SupportTicketClassificationResult> {
  const subject = String(params.subject || '').trim();
  const message = String(params.message || '').trim();
  const fallback = deterministicClassifyTicket({
    subject,
    message,
    requestedPriority: params.requestedPriority,
  });

  const client = getGeminiClient();
  if (!client || !subject) {
    return fallback;
  }

  try {
    const prompt = [
      'Analyze the incoming customer support ticket and classify both its urgency level and primary operational topic.',
      `Ticket Subject: ${subject}`,
      message ? `Initial Customer Message: ${message}` : '',
      params.channel ? `Channel: ${params.channel}` : '',
      params.requestedPriority ? `Requester Suggested Priority: ${params.requestedPriority}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const response = await client.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        systemInstruction:
          'You are an automated enterprise Helpdesk Triage Classifier. Classify incoming tickets accurately into urgency (Critical, High, Medium, Low), topic (Billing & GST, Logistics & Shipping, Technical & Warranty, Account & Access, Orders & Returns, General Inquiry), 2 to 5 lowercase kebab-case tags, a short rationale, and a 0-100 confidenceScore.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            urgency: {
              type: Type.STRING,
              description: 'One of: Critical, High, Medium, Low',
            },
            topic: {
              type: Type.STRING,
              description:
                'One of: Billing & GST, Logistics & Shipping, Technical & Warranty, Account & Access, Orders & Returns, General Inquiry',
            },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 5 concise kebab-case topic/routing tags.',
            },
            rationale: {
              type: Type.STRING,
              description: 'One sentence justification for the urgency and topic.',
            },
            confidenceScore: {
              type: Type.INTEGER,
              description: 'Integer confidence score from 50 to 99.',
            },
          },
          required: ['urgency', 'topic', 'tags', 'rationale', 'confidenceScore'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as Partial<SupportTicketClassificationResult>;
    const urgency: ClassifiedUrgency = VALID_URGENCY_SET.has(parsed.urgency as ClassifiedUrgency)
      ? (parsed.urgency as ClassifiedUrgency)
      : fallback.urgency;
    const topic: ClassifiedTopic = VALID_TOPIC_SET.has(parsed.topic as ClassifiedTopic)
      ? (parsed.topic as ClassifiedTopic)
      : fallback.topic;
    const tags = Array.isArray(parsed.tags)
      ? parsed.tags
          .map((t) => String(t).trim().toLowerCase().replace(/\s+/g, '-'))
          .filter(Boolean)
          .slice(0, 6)
      : fallback.tags;

    return {
      urgency,
      topic,
      tags: tags.length > 0 ? tags : fallback.tags,
      rationale: String(parsed.rationale || fallback.rationale).slice(0, 240),
      confidenceScore: Math.max(
        50,
        Math.min(99, Math.round(Number(parsed.confidenceScore) || 90))
      ),
      provider: 'gemini',
    };
  } catch {
    return fallback;
  }
}

export interface RagFeedbackEntry {
  id: string;
  tenantId: string;
  responseId?: string;
  ticketId?: string;
  ticketSubject?: string;
  query: string;
  answerText: string;
  sourceDocumentTitle: string;
  confidenceScore: number;
  vote: 'up' | 'down';
  comment?: string;
  citations?: Array<{
    chunkId: string;
    documentId: string;
    documentTitle: string;
    score: number;
  }>;
  engineUsed: 'pgvector' | 'sql_fts';
  createdByUid: string;
  createdByEmail: string;
  createdAt: string;
}

export function recordRagFeedback(params: {
  tenantId: string;
  id?: string;
  responseId?: string;
  ticketId?: string;
  ticketSubject?: string;
  query: string;
  answerText: string;
  sourceDocumentTitle: string;
  confidenceScore: number;
  vote: 'up' | 'down';
  comment?: string;
  citations?: Array<{
    chunkId: string;
    documentId: string;
    documentTitle: string;
    score: number;
  }>;
  engineUsed?: 'pgvector' | 'sql_fts';
  createdByUid: string;
  createdByEmail: string;
}): RagFeedbackEntry {
  const cleanId =
    params.id && /^[a-zA-Z0-9_-]{3,120}$/.test(params.id)
      ? params.id
      : `ragfb-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

  const record: RagFeedbackEntry = {
    id: cleanId,
    tenantId: params.tenantId,
    responseId: params.responseId ? String(params.responseId).slice(0, 128) : undefined,
    ticketId: params.ticketId ? String(params.ticketId).slice(0, 128) : undefined,
    ticketSubject: params.ticketSubject ? String(params.ticketSubject).slice(0, 240) : undefined,
    query: String(params.query || '').slice(0, 500),
    answerText: String(params.answerText || '').slice(0, 4000),
    sourceDocumentTitle: String(params.sourceDocumentTitle || 'Business Knowledge Base').slice(0, 200),
    confidenceScore: Math.max(0, Math.min(100, Math.round(Number(params.confidenceScore) || 0))),
    vote: params.vote === 'down' ? 'down' : 'up',
    comment: params.comment ? String(params.comment).slice(0, 500) : undefined,
    citations: Array.isArray(params.citations)
      ? params.citations.slice(0, 6).map((c) => ({
          chunkId: String(c.chunkId || '').slice(0, 128),
          documentId: String(c.documentId || '').slice(0, 128),
          documentTitle: String(c.documentTitle || '').slice(0, 200),
          score: Number(c.score || 0),
        }))
      : [],
    engineUsed: params.engineUsed === 'sql_fts' ? 'sql_fts' : 'pgvector',
    createdByUid: params.createdByUid,
    createdByEmail: params.createdByEmail,
    createdAt: new Date().toISOString(),
  };

  persistence.upsertInTenant('ragFeedback', record);
  emitTenantEvent(params.tenantId, 'rag.feedback.recorded', {
    feedbackId: record.id,
    vote: record.vote,
    sourceDocumentTitle: record.sourceDocumentTitle,
    confidenceScore: record.confidenceScore,
  });
  return record;
}

export function listRagFeedback(tenantId: string): RagFeedbackEntry[] {
  return persistence
    .listByTenant<RagFeedbackEntry>('ragFeedback', tenantId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function listKnowledgeDocuments(tenantId: string): KnowledgeDocumentRecord[] {
  return persistence
    .listByTenant<KnowledgeDocumentRecord>('knowledgeDocuments', tenantId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export interface KnowledgeBaseBackupExport {
  schemaVersion: 'succezo.rag.kb.backup.v1';
  exportedAt: string;
  tenantId: string;
  ragEngine: RagEngineMode;
  pgvectorConnected: boolean;
  backupSha256: string;
  summary: {
    totalDocuments: number;
    totalChunks: number;
    vectorIndexedChunks: number;
    embeddingDimensions: number;
  };
  documents: Array<{
    id: string;
    title: string;
    sourceModule: string;
    mimeType: string;
    byteSize: number;
    chunkCount: number;
    ragEngine: RagEngineMode;
    sha256: string;
    createdBy: string;
    createdAt: string;
    chunks: Array<{
      id: string;
      chunkIndex: number;
      content: string;
      tokens: string[];
      embeddingDimensions: number;
      embeddingVector: number[] | null;
      createdAt: string;
    }>;
  }>;
}

export async function exportVectorIndexedKnowledgeBase(params: {
  tenantId: string;
  knowledgeDocs?: BusinessKnowledgeDocInput[];
  createdBy?: string;
  includeVectors?: boolean;
}): Promise<KnowledgeBaseBackupExport> {
  const profile = await getDeploymentProfile(params.tenantId);
  const pgvectorConnected = await ensurePgVectorSchemaIfConnected();

  let docs = listKnowledgeDocuments(params.tenantId);
  if (
    docs.length === 0 &&
    Array.isArray(params.knowledgeDocs) &&
    params.knowledgeDocs.length > 0
  ) {
    await syncBusinessKnowledgeDocsToRag({
      tenantId: params.tenantId,
      docs: params.knowledgeDocs,
      createdBy: params.createdBy || 'support-manager@succezo.local',
    });
    docs = listKnowledgeDocuments(params.tenantId);
  }

  const allChunks = persistence.listByTenant<KnowledgeChunkRecord>(
    'knowledgeChunks',
    params.tenantId
  );
  const chunksByDocId = new Map<string, KnowledgeChunkRecord[]>();
  for (const chunk of allChunks) {
    const arr = chunksByDocId.get(chunk.documentId) || [];
    arr.push(chunk);
    chunksByDocId.set(chunk.documentId, arr);
  }

  const includeVectors = params.includeVectors !== false;
  let totalChunks = 0;
  let vectorIndexedChunks = 0;
  let embeddingDimensions = 0;

  const exportedDocuments = docs.map((doc) => {
    const docChunks = (chunksByDocId.get(doc.id) || [])
      .slice()
      .sort((a, b) => a.chunkIndex - b.chunkIndex)
      .map((chunk) => {
        const dims = Array.isArray(chunk.embeddingVector)
          ? chunk.embeddingVector.length
          : 0;
        totalChunks++;
        if (dims > 0) {
          vectorIndexedChunks++;
          if (embeddingDimensions === 0) {
            embeddingDimensions = dims;
          }
        }
        return {
          id: chunk.id,
          chunkIndex: chunk.chunkIndex,
          content: chunk.content,
          tokens: chunk.tokens || [],
          embeddingDimensions: dims,
          embeddingVector: includeVectors ? chunk.embeddingVector || null : null,
          createdAt: chunk.createdAt,
        };
      });

    return {
      id: doc.id,
      title: doc.title,
      sourceModule: doc.sourceModule,
      mimeType: doc.mimeType,
      byteSize: doc.byteSize,
      chunkCount: docChunks.length || doc.chunkCount,
      ragEngine: doc.ragEngine,
      sha256: doc.sha256,
      createdBy: doc.createdBy,
      createdAt: doc.createdAt,
      chunks: docChunks,
    };
  });

  const backupSha256 = crypto
    .createHash('sha256')
    .update(JSON.stringify(exportedDocuments), 'utf8')
    .digest('hex');

  const backup: KnowledgeBaseBackupExport = {
    schemaVersion: 'succezo.rag.kb.backup.v1',
    exportedAt: new Date().toISOString(),
    tenantId: params.tenantId,
    ragEngine: exportedDocuments.some((d) => d.ragEngine === 'pgvector')
      ? 'pgvector'
      : profile.ragEngine,
    pgvectorConnected,
    backupSha256,
    summary: {
      totalDocuments: exportedDocuments.length,
      totalChunks,
      vectorIndexedChunks,
      embeddingDimensions,
    },
    documents: exportedDocuments,
  };

  emitTenantEvent(params.tenantId, 'rag.knowledge.exported', {
    totalDocuments: backup.summary.totalDocuments,
    totalChunks: backup.summary.totalChunks,
    vectorIndexedChunks: backup.summary.vectorIndexedChunks,
    backupSha256: backup.backupSha256,
  });

  return backup;
}

export function deleteKnowledgeDocument(tenantId: string, documentId: string): boolean {
  const chunks = persistence.listByTenant<KnowledgeChunkRecord>('knowledgeChunks', tenantId);
  for (const c of chunks) {
    if (c.documentId === documentId) {
      persistence.deleteInTenant('knowledgeChunks', tenantId, c.id);
    }
  }
  return persistence.deleteInTenant('knowledgeDocuments', tenantId, documentId);
}

// ============================================================================
// 2. Governed AI Agent Runtime & Tier 3/4 Human Approval Queue
// ============================================================================

const TOOL_CAPABILITY_MAP: Record<string, string> = {
  search_knowledge_base: 'rag.knowledge.manage',
  lookup_crm_customer: 'crm.customer.read',
  inspect_inventory_stock: 'platform.health.inspect',
  create_project_task: 'tasks.workitem.manage',
  create_support_ticket: 'support.ticket.manage',
  adjust_inventory_stock: 'inventory.stock.adjust',
  issue_gst_invoice: 'billing.invoice.issue',
  dispatch_marketing_campaign: 'comms.campaign.dispatch',
};

const AGENT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'search_knowledge_base',
    description: 'Search indexed company SOPs, compliance docs, catalog, and CRM knowledge base.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Search query keywords or question.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'lookup_crm_customer',
    description: 'Find customer records in CRM 360 by name, company, or email.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        search: { type: Type.STRING, description: 'Customer name, company, or email fragment.' },
      },
      required: ['search'],
    },
  },
  {
    name: 'inspect_inventory_stock',
    description: 'Check current catalog inventory stock quantities and prices by SKU or title.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'SKU code or product name.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'create_project_task',
    description: 'Tier 2 reversible action: create a follow-up deliverable task in Projects & Tasks.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Concise task title.' },
        assigneeName: { type: Type.STRING, description: 'Assignee name.' },
        priority: { type: Type.STRING, description: 'low | medium | high' },
      },
      required: ['title'],
    },
  },
  {
    name: 'adjust_inventory_stock',
    description: 'Tier 3 business-impacting action (requires human approval): adjust SKU stock count.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sku: { type: Type.STRING, description: 'Catalog SKU identifier.' },
        deltaQuantity: { type: Type.NUMBER, description: 'Signed integer delta (+restock or -writeoff).' },
        reason: { type: Type.STRING, description: 'Reason for stock adjustment.' },
      },
      required: ['sku', 'deltaQuantity', 'reason'],
    },
  },
  {
    name: 'issue_gst_invoice',
    description: 'Tier 3 business-impacting action (requires human approval): draft/issue a GST invoice.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        clientName: { type: Type.STRING, description: 'Customer legal name.' },
        clientEmail: { type: Type.STRING, description: 'Customer email.' },
        description: { type: Type.STRING, description: 'Invoice item description.' },
        amountINR: { type: Type.NUMBER, description: 'Subtotal amount in INR.' },
      },
      required: ['clientName', 'description', 'amountINR'],
    },
  },
];

async function executeResolvedTool(params: {
  tenantId: string;
  actorUid: string;
  actorRole: ServerUserRole;
  actorType: 'ai' | 'human';
  humanConfirmed: boolean;
  toolName: string;
  args: Record<string, unknown>;
}): Promise<{ ok: true; data: unknown } | { ok: false; pendingApproval?: boolean; error: string }> {
  const capabilityId = TOOL_CAPABILITY_MAP[params.toolName];
  if (!capabilityId) {
    return { ok: false, error: `Unsupported tool '${params.toolName}'.` };
  }

  const def = CAPABILITY_REGISTRY[capabilityId];
  if (!def) {
    return { ok: false, error: `Capability '${capabilityId}' not registered.` };
  }

  if (params.actorType === 'ai' && def.requiresHumanConfirmationForAi && !params.humanConfirmed) {
    return {
      ok: false,
      pendingApproval: true,
      error: `Capability '${capabilityId}' requires human sign-off.`,
    };
  }

  const governed = await executeGovernedCapability(
    capabilityId,
    {
      tenantId: params.tenantId,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      actorType: params.actorType,
      humanConfirmed: params.humanConfirmed,
    },
    async () => {
      switch (params.toolName) {
        case 'search_knowledge_base': {
          const res = await searchKnowledgeBase({
            tenantId: params.tenantId,
            query: String(params.args.query || ''),
            limit: 4,
          });
          return res;
        }
        case 'lookup_crm_customer': {
          const q = String(params.args.search || '').toLowerCase();
          const all = persistence.listByTenant<any>('customers', params.tenantId);
          return all
            .filter(
              (c) =>
                !q ||
                String(c.name || '').toLowerCase().includes(q) ||
                String(c.company || '').toLowerCase().includes(q) ||
                String(c.email || '').toLowerCase().includes(q)
            )
            .slice(0, 6);
        }
        case 'inspect_inventory_stock': {
          const q = String(params.args.query || '').toLowerCase();
          const items = persistence.listCatalogItems(params.tenantId);
          return items
            .filter(
              (p) =>
                !q ||
                p.sku.toLowerCase().includes(q) ||
                p.title.toLowerCase().includes(q)
            )
            .slice(0, 8);
        }
        case 'create_project_task': {
          const task = persistence.upsertInTenant('tasks', {
            id: `tsk-ai-${Date.now().toString(36)}`,
            tenantId: params.tenantId,
            title: String(params.args.title || 'AI Follow-up Deliverable'),
            description: String(params.args.description || 'Created by Central AI Agent (Tier 2).'),
            assigneeName: String(params.args.assigneeName || 'Operations Lead'),
            priority: String(params.args.priority || 'medium'),
            status: 'todo',
            projectName: 'AI Operations',
          });
          return task;
        }
        case 'adjust_inventory_stock': {
          const sku = String(params.args.sku || '').trim();
          const delta = Math.round(Number(params.args.deltaQuantity || 0));
          const updated = persistence.adjustCatalogStock({
            tenantId: params.tenantId,
            itemIdOrSku: sku,
            deltaQuantity: delta,
            movementType: delta >= 0 ? 'manual_in' : 'manual_out',
            sourceRefId: `ai-approval-${Date.now().toString(36)}`,
            actorUid: params.actorUid,
            notes: String(params.args.reason || 'AI Agent approved adjustment'),
          });
          if (!updated.ok) {
            throw new Error(updated.error || `Unable to adjust stock for '${sku}'.`);
          }
          return updated;
        }
        case 'issue_gst_invoice': {
          const amount = Math.max(100, Number(params.args.amountINR || 1000));
          const gstRate = 18;
          const taxAmount = Math.round(amount * (gstRate / 100));
          const inv = persistence.upsertInTenant('invoices', {
            id: `inv-ai-${Date.now().toString(36)}`,
            tenantId: params.tenantId,
            invoiceNumber: `INV-AI-${Date.now().toString().slice(-5)}`,
            clientName: String(params.args.clientName || 'Valued Client'),
            clientEmail: String(params.args.clientEmail || 'billing@client.local'),
            issueDate: new Date().toISOString().slice(0, 10),
            dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
            subtotalINR: amount,
            cgstINR: Math.round(taxAmount / 2),
            sgstINR: taxAmount - Math.round(taxAmount / 2),
            igstINR: 0,
            totalINR: amount + taxAmount,
            paidINR: 0,
            status: 'issued',
            items: [
              {
                description: String(params.args.description || 'Advisory / Supply'),
                hsnSac: '998314',
                quantity: 1,
                unitPriceINR: amount,
                taxRatePercent: gstRate,
              },
            ],
          });
          return inv;
        }
        default:
          return { status: 'queued' };
      }
    }
  );

  if (!governed.ok) {
    return { ok: false, error: (governed as { error: string }).error };
  }
  return { ok: true, data: governed.data };
}

function buildImpactSummary(toolName: string, args: Record<string, unknown>): string {
  if (toolName === 'adjust_inventory_stock') {
    return `Adjust stock for SKU ${String(args.sku || 'UNKNOWN')} by ${Number(args.deltaQuantity || 0)} units (${String(args.reason || 'Adjustment')})`;
  }
  if (toolName === 'issue_gst_invoice') {
    return `Issue GST Invoice to ${String(args.clientName || 'Client')} for INR ${Number(args.amountINR || 0).toLocaleString('en-IN')} (${String(args.description || 'Service')})`;
  }
  return `Execute ${toolName} with ${JSON.stringify(args)}`;
}

function queueAgentApproval(params: {
  tenantId: string;
  toolName: string;
  args: Record<string, unknown>;
  requestedByUid: string;
}): AgentApprovalRequest {
  const capabilityId = TOOL_CAPABILITY_MAP[params.toolName] || 'ai.agent.approve_action';
  const def = CAPABILITY_REGISTRY[capabilityId];
  const approval: AgentApprovalRequest = {
    id: `apr-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    tenantId: params.tenantId,
    capabilityId,
    riskTier: def?.riskTier || 'tier_3_business_impacting',
    toolName: params.toolName,
    toolArgs: params.args,
    impactSummary: buildImpactSummary(params.toolName, params.args),
    requestedByUid: params.requestedByUid,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  persistence.upsertInTenant('agentApprovals', approval);
  persistence.appendAuditLog({
    tenantId: params.tenantId,
    actorUid: params.requestedByUid,
    actorRole: 'staff',
    actorType: 'ai',
    capabilityId,
    riskTier: approval.riskTier,
    resourceType: def?.domain || 'AI Governance',
    resourceId: approval.id,
    outcome: 'pending_approval',
    detail: { toolName: params.toolName, toolArgs: params.args },
  });
  emitTenantEvent(params.tenantId, 'agent.approval.created', {
    approvalId: approval.id,
    capabilityId: approval.capabilityId,
    riskTier: approval.riskTier,
    impactSummary: approval.impactSummary,
  });
  return approval;
}

export async function runGovernedAiAgent(params: {
  tenantId: string;
  prompt: string;
  actorUid: string;
  actorRole: ServerUserRole;
  overrideRagEngine?: RagEngineMode;
}): Promise<AgentRunResult> {
  const ragResult = await searchKnowledgeBase({
    tenantId: params.tenantId,
    query: params.prompt,
    limit: 4,
    overrideEngine: params.overrideRagEngine,
  });

  const executedTools: AgentRunResult['executedTools'] = [];
  const pendingApprovals: AgentApprovalRequest[] = [];

  const ragContext =
    ragResult.hits.length > 0
      ? ragResult.hits
          .map((h, idx) => `[${idx + 1}] (${h.documentTitle} · score ${h.score}): ${h.snippet}`)
          .join('\n')
      : 'No indexed knowledge documents matched directly.';

  const client = getGeminiClient();
  if (client) {
    try {
      const systemInstruction = [
        'You are the Universal Business OS Central AI Agent.',
        'Always ground answers in retrieved RAG context and tool lookups before claiming facts.',
        'Use tools whenever inspecting inventory, searching docs, creating tasks, adjusting stock, or drafting invoices.',
        `Retrieved RAG Context (${ragResult.engineUsed}):\n${ragContext}`,
      ].join('\n\n');

      const response1 = await client.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: params.prompt }] }],
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: AGENT_FUNCTION_DECLARATIONS }],
        },
      });

      const functionCalls = response1.functionCalls || [];
      if (functionCalls.length > 0) {
        const previousContent = response1.candidates?.[0]?.content;
        const toolResponseParts: Array<{ functionResponse: { id?: string; name: string; response: Record<string, unknown> } }> = [];

        for (const fc of functionCalls) {
          const toolName = String(fc.name || '');
          const args = (fc.args || {}) as Record<string, unknown>;
          const capabilityId = TOOL_CAPABILITY_MAP[toolName] || 'ai.copilot.assist';
          const def = CAPABILITY_REGISTRY[capabilityId];

          if (def?.requiresHumanConfirmationForAi) {
            const approval = queueAgentApproval({
              tenantId: params.tenantId,
              toolName,
              args,
              requestedByUid: params.actorUid,
            });
            pendingApprovals.push(approval);
            toolResponseParts.push({
              functionResponse: {
                id: fc.id,
                name: toolName,
                response: {
                  status: 'pending_human_approval',
                  approvalId: approval.id,
                  message: `Action paused in Human Approval Queue (${approval.riskTier}): ${approval.impactSummary}`,
                },
              },
            });
          } else {
            const res = await executeResolvedTool({
              tenantId: params.tenantId,
              actorUid: params.actorUid,
              actorRole: params.actorRole,
              actorType: 'ai',
              humanConfirmed: false,
              toolName,
              args,
            });
            if (res.ok) {
              executedTools.push({
                toolName,
                capabilityId,
                riskTier: def?.riskTier || 'tier_1_read_only',
                summary: `Executed ${toolName}`,
              });
            }
            toolResponseParts.push({
              functionResponse: {
                id: fc.id,
                name: toolName,
                response: res.ok ? { result: res.data } : { error: (res as { error: string }).error },
              },
            });
          }
        }

        if (previousContent) {
          const response2 = await client.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: [
              { role: 'user', parts: [{ text: params.prompt }] },
              previousContent,
              { role: 'user', parts: toolResponseParts },
            ],
            config: {
              systemInstruction,
              tools: [{ functionDeclarations: AGENT_FUNCTION_DECLARATIONS }],
            },
          });

          return {
            replyText: (response2.text || '').trim() || 'Completed tool analysis.',
            provider: 'gemini',
            ragEngineUsed: ragResult.engineUsed,
            citations: ragResult.hits,
            executedTools,
            pendingApprovals,
          };
        }
      }

      if (response1.text && response1.text.trim()) {
        return {
          replyText: response1.text.trim(),
          provider: 'gemini',
          ragEngineUsed: ragResult.engineUsed,
          citations: ragResult.hits,
          executedTools,
          pendingApprovals,
        };
      }
    } catch {
      // Fall through cleanly to deterministic governed agent router
    }
  }

  // Deterministic Local Governed Agent Router (ensures offline / shared-hosting reliability)
  const lower = params.prompt.toLowerCase();

  if (lower.includes('invoice') && (lower.includes('issue') || lower.includes('create') || lower.includes('bill'))) {
    const amountMatch = params.prompt.match(/(\d[\d,]{2,})/);
    const amountINR = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : 15000;
    const approval = queueAgentApproval({
      tenantId: params.tenantId,
      toolName: 'issue_gst_invoice',
      args: {
        clientName: 'Priority Client',
        clientEmail: 'billing@client.local',
        description: params.prompt.slice(0, 80),
        amountINR,
      },
      requestedByUid: params.actorUid,
    });
    pendingApprovals.push(approval);
  } else if (lower.includes('stock') && (lower.includes('adjust') || lower.includes('write off') || lower.includes('add ') || lower.includes('deduct'))) {
    const items = persistence.listCatalogItems(params.tenantId);
    const matchedItem = items.find((i) => lower.includes(i.sku.toLowerCase())) || items[0];
    const deltaMatch = params.prompt.match(/(-?\d+)/);
    const deltaQuantity = deltaMatch ? Number(deltaMatch[1]) : 5;
    const approval = queueAgentApproval({
      tenantId: params.tenantId,
      toolName: 'adjust_inventory_stock',
      args: {
        sku: matchedItem?.sku || 'SKU-001',
        deltaQuantity,
        reason: `Requested via AI Copilot: ${params.prompt.slice(0, 80)}`,
      },
      requestedByUid: params.actorUid,
    });
    pendingApprovals.push(approval);
  } else if (lower.includes('task') && (lower.includes('create') || lower.includes('follow'))) {
    const res = await executeResolvedTool({
      tenantId: params.tenantId,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      actorType: 'ai',
      humanConfirmed: false,
      toolName: 'create_project_task',
      args: {
        title: params.prompt.replace(/create\s+(a\s+)?task\s*(to|for)?/i, '').trim() || 'AI Follow-up Task',
        priority: 'medium',
      },
    });
    if (res.ok) {
      executedTools.push({
        toolName: 'create_project_task',
        capabilityId: 'tasks.workitem.manage',
        riskTier: 'tier_2_low_risk_reversible',
        summary: 'Created Tier 2 reversible task in Projects & Tasks',
      });
    }
  } else if (lower.includes('stock') || lower.includes('inventory') || lower.includes('sku')) {
    const res = await executeResolvedTool({
      tenantId: params.tenantId,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      actorType: 'ai',
      humanConfirmed: false,
      toolName: 'inspect_inventory_stock',
      args: { query: '' },
    });
    if (res.ok) {
      executedTools.push({
        toolName: 'inspect_inventory_stock',
        capabilityId: 'platform.health.inspect',
        riskTier: 'tier_1_read_only',
        summary: `Inspected ${Array.isArray(res.data) ? res.data.length : 0} live catalog SKUs`,
      });
    }
  }

  const lines: string[] = [];
  if (pendingApprovals.length > 0) {
    lines.push(
      `Queued ${pendingApprovals.length} Tier 3/4 action(s) in the Human Approval Queue: ${pendingApprovals
        .map((a) => a.impactSummary)
        .join('; ')}. Review and click "Approve & Execute" to apply.`
    );
  }
  if (executedTools.length > 0) {
    lines.push(`Completed ${executedTools.map((t) => t.summary).join(' · ')}.`);
  }
  if (ragResult.hits.length > 0) {
    lines.push(
      `Grounded via ${ragResult.engineUsed === 'pgvector' ? 'PostgreSQL pgvector' : 'SQL Full-Text'} across ${ragResult.hits.length} knowledge chunk(s):\n${ragResult.hits
        .map((h) => `• ${h.documentTitle} (${Math.round(h.score * 100)}%): ${h.snippet}`)
        .join('\n')}`
    );
  } else if (lines.length === 0) {
    lines.push(
      `Active RAG Engine: ${ragResult.engineUsed}. No indexed documents matched "${params.prompt}" yet — click "Sync Workspace to RAG" or add an SOP document to ground AI responses.`
    );
  }

  return {
    replyText: lines.join('\n\n'),
    provider: 'deterministic_fallback',
    ragEngineUsed: ragResult.engineUsed,
    citations: ragResult.hits,
    executedTools,
    pendingApprovals,
  };
}

export function listAgentApprovals(tenantId: string): AgentApprovalRequest[] {
  return persistence
    .listByTenant<AgentApprovalRequest>('agentApprovals', tenantId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function resolveAgentApproval(params: {
  tenantId: string;
  approvalId: string;
  decision: 'approve' | 'reject';
  reviewerUid: string;
  reviewerRole: ServerUserRole;
  rejectionReason?: string;
}): Promise<AgentApprovalRequest> {
  const existing = persistence.getInTenant<AgentApprovalRequest>(
    'agentApprovals',
    params.tenantId,
    params.approvalId
  );
  if (!existing) {
    throw new Error('Agent approval request not found.');
  }
  if (existing.status !== 'pending') {
    throw new Error(`Approval '${params.approvalId}' is already '${existing.status}'.`);
  }

  if (params.decision === 'reject') {
    const rejected: AgentApprovalRequest = {
      ...existing,
      status: 'rejected',
      reviewerUid: params.reviewerUid,
      rejectionReason: params.rejectionReason || 'Rejected by administrator',
      resolvedAt: new Date().toISOString(),
    };
    persistence.upsertInTenant('agentApprovals', rejected);
    persistence.appendAuditLog({
      tenantId: params.tenantId,
      actorUid: params.reviewerUid,
      actorRole: params.reviewerRole,
      actorType: 'human',
      capabilityId: existing.capabilityId,
      riskTier: existing.riskTier,
      resourceType: 'AI Governance',
      resourceId: existing.id,
      outcome: 'denied',
      detail: { rejectionReason: rejected.rejectionReason },
    });
    emitTenantEvent(params.tenantId, 'agent.approval.resolved', {
      approvalId: rejected.id,
      status: rejected.status,
    });
    return rejected;
  }

  const execRes = await executeResolvedTool({
    tenantId: params.tenantId,
    actorUid: params.reviewerUid,
    actorRole: params.reviewerRole,
    actorType: 'human',
    humanConfirmed: true,
    toolName: existing.toolName,
    args: existing.toolArgs,
  });

  const resolved: AgentApprovalRequest = {
    ...existing,
    status: execRes.ok ? 'executed' : 'failed',
    reviewerUid: params.reviewerUid,
    executionResult: execRes.ok
      ? { result: execRes.data }
      : { error: (execRes as { error: string }).error },
    resolvedAt: new Date().toISOString(),
  };

  persistence.upsertInTenant('agentApprovals', resolved);
  emitTenantEvent(params.tenantId, 'agent.approval.resolved', {
    approvalId: resolved.id,
    status: resolved.status,
  });
  return resolved;
}
