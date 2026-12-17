import express from 'express';
import {
  CAPABILITY_REGISTRY,
  executeGovernedCapability,
  getEffectiveCapabilityAllowedRoles,
} from '../capabilities';
import { persistence } from '../persistence';
import type { ServerUserRole } from '../security';
import {
  createBackupSnapshot,
  deleteCustomDomain,
  deleteStoredObject,
  enqueueAdaptiveJob,
  getDeploymentProfile,
  isDomainAllowedForTls,
  listBackupSnapshots,
  listCustomDomains,
  listPlatformJobs,
  listStoredObjects,
  putStoredObject,
  readBackupSnapshotBuffer,
  readStoredObjectBuffer,
  registerCustomDomain,
  saveDeploymentProfile,
  streamBufferWithBpsLimit,
  subscribeTenantSse,
  verifyBackupSnapshot,
  verifyCustomDomainDns,
} from '../platformEngine';
import {
  answerSupportQueryWithPgVector,
  classifySupportTicketWithGemini,
  deleteKnowledgeDocument,
  exportVectorIndexedKnowledgeBase,
  indexKnowledgeDocument,
  listAgentApprovals,
  listKnowledgeDocuments,
  listRagFeedback,
  recordRagFeedback,
  resolveAgentApproval,
  runGovernedAiAgent,
  searchKnowledgeBase,
  syncBusinessKnowledgeDocsToRag,
  syncWorkspaceModulesToRag,
} from '../ragAndAgentEngine';

export const universalPlatformRouter = express.Router();

// ============================================================================
// 1. Live Server-Sent Events (SSE) Stream
// ============================================================================

universalPlatformRouter.get('/events/stream', (req, res) => {
  const tenantId = req.tenantId || String(req.query.tenantId || 'default-workspace');
  const unsubscribe = subscribeTenantSse(tenantId, res);
  req.on('close', unsubscribe);
});

// ============================================================================
// 2. Installation Profile & Environment-Adaptive Guardrails
// ============================================================================

universalPlatformRouter.get('/platform/deployment/profile', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const profile = await getDeploymentProfile(tenantId);
    const jobs = listPlatformJobs(tenantId);
    return res.json({ success: true, profile, recentJobs: jobs.slice(0, 15) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Unable to inspect deployment profile.' });
  }
});

universalPlatformRouter.put('/platform/deployment/profile', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const governed = await executeGovernedCapability(
    'platform.deployment.manage',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    async () => {
      return await saveDeploymentProfile(tenantId, req.body || {}, auth.email);
    }
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  return res.json({ success: true, profile: governed.data });
});

universalPlatformRouter.get('/platform/jobs', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({ success: true, jobs: listPlatformJobs(tenantId) });
});

// ============================================================================
// 3. Dual-Mode RAG Knowledge Base (SQL FTS + PostgreSQL pgvector)
// ============================================================================

universalPlatformRouter.get('/rag/documents', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const profile = await getDeploymentProfile(tenantId);
  const documents = listKnowledgeDocuments(tenantId);
  return res.json({ success: true, activeEngine: profile.ragEngine, documents });
});

universalPlatformRouter.get('/rag/export', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const includeVectors = req.query.includeVectors !== 'false';
  const governed = await executeGovernedCapability(
    'rag.knowledge.manage',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    async () =>
      await exportVectorIndexedKnowledgeBase({
        tenantId,
        createdBy: auth.email,
        includeVectors,
      })
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  const backup = governed.data;
  res.setHeader('X-Backup-SHA256', backup.backupSha256);
  if (req.query.download === '1') {
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="succezo-knowledge-base-${stamp}.json"`
    );
    return res.send(JSON.stringify(backup, null, 2));
  }
  return res.json({ success: true, backup });
});

universalPlatformRouter.post('/rag/export', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const { knowledgeDocs, includeVectors } = req.body || {};
  const governed = await executeGovernedCapability(
    'rag.knowledge.manage',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    async () =>
      await exportVectorIndexedKnowledgeBase({
        tenantId,
        knowledgeDocs: Array.isArray(knowledgeDocs) ? knowledgeDocs : undefined,
        createdBy: auth.email,
        includeVectors: includeVectors !== false,
      })
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  const backup = governed.data;
  res.setHeader('X-Backup-SHA256', backup.backupSha256);
  return res.json({ success: true, backup });
});

universalPlatformRouter.post('/rag/documents', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const { title, content, sourceModule, mimeType } = req.body || {};

  const governed = await executeGovernedCapability(
    'rag.knowledge.manage',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    async () => {
      const { result } = await enqueueAdaptiveJob({
        tenantId,
        jobType: 'rag.index.document',
        payloadSummary: `Index "${String(title || 'Document').slice(0, 48)}"`,
        handler: () =>
          indexKnowledgeDocument({
            tenantId,
            title: String(title || 'Operational SOP'),
            content: String(content || ''),
            sourceModule: sourceModule || 'sop',
            mimeType: mimeType || 'text/plain',
            createdBy: auth.email,
          }),
      });
      return result;
    }
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  return res.status(201).json({ success: true, document: governed.data });
});

universalPlatformRouter.post('/rag/sync-workspace', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const governed = await executeGovernedCapability(
    'rag.knowledge.manage',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    async () => {
      const { result } = await enqueueAdaptiveJob({
        tenantId,
        jobType: 'rag.sync.workspace',
        payloadSummary: 'Sync Catalog, CRM & Invoices into RAG index',
        handler: () => syncWorkspaceModulesToRag({ tenantId, createdBy: auth.email }),
      });
      return result;
    }
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  return res.json({ success: true, ...governed.data });
});

universalPlatformRouter.post('/rag/search', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const { query, limit, overrideEngine } = req.body || {};
    const result = await searchKnowledgeBase({
      tenantId,
      query: String(query || ''),
      limit: Number(limit || 5),
      overrideEngine:
        overrideEngine === 'pgvector' || overrideEngine === 'sql_fts'
          ? overrideEngine
          : undefined,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'RAG search failed.' });
  }
});

universalPlatformRouter.post('/rag/sync-knowledge-docs', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const { docs, forceReindex } = req.body || {};
  if (!Array.isArray(docs)) {
    return res.status(400).json({ error: 'docs array is required.' });
  }
  const governed = await executeGovernedCapability(
    'rag.knowledge.manage',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    async () =>
      await syncBusinessKnowledgeDocsToRag({
        tenantId,
        docs,
        createdBy: auth.email,
        forceReindex: Boolean(forceReindex),
      })
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  return res.json({ success: true, ...governed.data });
});

universalPlatformRouter.post('/rag/support-answer', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const auth = req.auth!;
    const {
      query,
      ticketSubject,
      ticketCustomerName,
      ticketLatestMessage,
      ticketUrgency,
      ticketTopic,
      ticketTags,
      preferredTone,
      knowledgeDocs,
      limit,
    } = req.body || {};

    const effectiveQuery = String(query || ticketSubject || '').trim();
    if (!effectiveQuery) {
      return res.status(400).json({ error: 'Search query or ticket subject is required.' });
    }

    const result = await answerSupportQueryWithPgVector({
      tenantId,
      query: effectiveQuery,
      ticketSubject: ticketSubject ? String(ticketSubject) : undefined,
      ticketCustomerName: ticketCustomerName ? String(ticketCustomerName) : undefined,
      ticketLatestMessage: ticketLatestMessage ? String(ticketLatestMessage) : undefined,
      ticketUrgency: ticketUrgency ? String(ticketUrgency) : undefined,
      ticketTopic: ticketTopic ? String(ticketTopic) : undefined,
      ticketTags: Array.isArray(ticketTags) ? ticketTags.map((t) => String(t)) : undefined,
      preferredTone:
        preferredTone === 'formal' ||
        preferredTone === 'concise' ||
        preferredTone === 'professional' ||
        preferredTone === 'technical'
          ? preferredTone
          : 'empathetic',
      knowledgeDocs: Array.isArray(knowledgeDocs) ? knowledgeDocs : undefined,
      limit: Number(limit || 4),
      createdBy: auth.email,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Support RAG Q&A failed.' });
  }
});

universalPlatformRouter.post('/support/tickets/classify', async (req, res) => {
  try {
    const { subject, message, channel, requestedPriority } = req.body || {};
    const effectiveSubject = String(subject || '').trim();
    if (!effectiveSubject) {
      return res.status(400).json({ error: 'Ticket subject is required for classification.' });
    }
    const classification = await classifySupportTicketWithGemini({
      subject: effectiveSubject,
      message: message ? String(message) : undefined,
      channel: channel ? String(channel) : undefined,
      requestedPriority: requestedPriority ? String(requestedPriority) : undefined,
    });
    return res.json({ success: true, classification });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Ticket classification failed.' });
  }
});

universalPlatformRouter.get('/rag/feedback', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({ success: true, feedback: listRagFeedback(tenantId) });
});

universalPlatformRouter.post('/rag/feedback', (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const auth = req.auth!;
    const {
      id,
      responseId,
      ticketId,
      ticketSubject,
      query,
      answerText,
      sourceDocumentTitle,
      confidenceScore,
      vote,
      comment,
      citations,
      engineUsed,
    } = req.body || {};

    if (vote !== 'up' && vote !== 'down') {
      return res.status(400).json({ error: "Feedback vote must be 'up' or 'down'." });
    }
    const entry = recordRagFeedback({
      tenantId,
      id: id ? String(id) : undefined,
      responseId: responseId ? String(responseId) : undefined,
      ticketId: ticketId ? String(ticketId) : undefined,
      ticketSubject: ticketSubject ? String(ticketSubject) : undefined,
      query: String(query || ''),
      answerText: String(answerText || ''),
      sourceDocumentTitle: String(sourceDocumentTitle || 'Business Knowledge Base'),
      confidenceScore: Number(confidenceScore || 0),
      vote,
      comment: comment ? String(comment) : undefined,
      citations: Array.isArray(citations) ? citations : [],
      engineUsed: engineUsed === 'sql_fts' ? 'sql_fts' : 'pgvector',
      createdByUid: auth.uid,
      createdByEmail: auth.email,
    });
    return res.status(201).json({ success: true, feedback: entry });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Unable to record RAG feedback.' });
  }
});

universalPlatformRouter.delete('/rag/documents/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const deleted = deleteKnowledgeDocument(tenantId, req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Knowledge document not found.' });
  }
  return res.json({ success: true, deletedId: req.params.id });
});

// ============================================================================
// 4. Governed AI Agent Runtime & Tier 3/4 Human Approval Queue
// ============================================================================

universalPlatformRouter.post('/ai/agent/run', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const auth = req.auth!;
    const { prompt, overrideRagEngine } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Agent prompt is required.' });
    }
    const result = await runGovernedAiAgent({
      tenantId,
      prompt: prompt.trim(),
      actorUid: auth.uid,
      actorRole: auth.role,
      overrideRagEngine:
        overrideRagEngine === 'pgvector' || overrideRagEngine === 'sql_fts'
          ? overrideRagEngine
          : undefined,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'AI agent run failed.' });
  }
});

universalPlatformRouter.get('/ai/approvals', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const approvals = listAgentApprovals(tenantId);
  return res.json({ success: true, approvals });
});

universalPlatformRouter.post('/ai/approvals/:id/resolve', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const decision = req.body?.decision === 'reject' ? 'reject' : 'approve';
  const rejectionReason =
    typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason : undefined;

  const governed = await executeGovernedCapability(
    'ai.agent.approve_action',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    async () => {
      return await resolveAgentApproval({
        tenantId,
        approvalId: req.params.id,
        decision,
        reviewerUid: auth.email,
        reviewerRole: auth.role,
        rejectionReason,
      });
    }
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  return res.json({ success: true, approval: governed.data });
});

// ============================================================================
// 5. Object Storage & Backup Snapshot Engine (BPS-Bounded Streaming)
// ============================================================================

universalPlatformRouter.get('/platform/storage/objects', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const profile = await getDeploymentProfile(tenantId);
  const { objects, usedBytes } = listStoredObjects(tenantId);
  return res.json({
    success: true,
    storageEngine: profile.storageEngine,
    quotaMb: profile.storageQuotaMb,
    usedBytes,
    objects,
  });
});

universalPlatformRouter.post('/platform/storage/objects', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const auth = req.auth!;
    const { fileName, mimeType, base64Content, textContent, linkedEntityType, linkedEntityId } =
      req.body || {};

    const contentBuffer = base64Content
      ? Buffer.from(String(base64Content), 'base64')
      : Buffer.from(String(textContent || ''), 'utf8');

    if (contentBuffer.length === 0) {
      return res.status(400).json({ error: 'Non-empty file content is required.' });
    }

    const record = await putStoredObject({
      tenantId,
      fileName: String(fileName || 'document.txt'),
      mimeType: String(mimeType || 'text/plain'),
      contentBuffer,
      linkedEntityType: String(linkedEntityType || 'general'),
      linkedEntityId: linkedEntityId ? String(linkedEntityId) : undefined,
      createdBy: auth.email,
    });
    return res.status(201).json({ success: true, object: record });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Object upload failed.' });
  }
});

universalPlatformRouter.get('/platform/storage/objects/:id/download', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const loaded = readStoredObjectBuffer(tenantId, req.params.id);
  if (!loaded) {
    return res.status(404).json({ error: 'Stored object not found.' });
  }
  const profile = await getDeploymentProfile(tenantId);
  res.setHeader('Content-Type', loaded.record.mimeType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${loaded.record.fileName}"`
  );
  res.setHeader('X-Content-SHA256', loaded.record.sha256);
  return await streamBufferWithBpsLimit(
    res,
    loaded.buffer,
    profile.sharedMaxBpsKbps,
    profile.hostingProfile
  );
});

universalPlatformRouter.delete('/platform/storage/objects/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const deleted = deleteStoredObject(tenantId, req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Object not found.' });
  }
  return res.json({ success: true, deletedId: req.params.id });
});

universalPlatformRouter.get('/platform/backups', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({ success: true, snapshots: listBackupSnapshots(tenantId) });
});

universalPlatformRouter.post('/platform/backups', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const governed = await executeGovernedCapability(
    'platform.backup.manage',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    async () => {
      const { result } = await enqueueAdaptiveJob({
        tenantId,
        jobType: 'platform.backup.snapshot',
        payloadSummary: `Backup snapshot for tenant ${tenantId}`,
        handler: () => createBackupSnapshot({ tenantId, createdBy: auth.email }),
      });
      return result;
    }
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  return res.status(201).json({ success: true, snapshot: governed.data });
});

universalPlatformRouter.post('/platform/backups/:id/verify', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const verified = verifyBackupSnapshot(tenantId, req.params.id);
  if (!verified) {
    return res.status(404).json({ error: 'Backup snapshot not found.' });
  }
  return res.json({ success: true, ...verified });
});

universalPlatformRouter.get('/platform/backups/:id/download', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const loaded = readBackupSnapshotBuffer(tenantId, req.params.id);
  if (!loaded) {
    return res.status(404).json({ error: 'Backup snapshot not found.' });
  }
  const profile = await getDeploymentProfile(tenantId);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${loaded.snapshot.id}.json"`
  );
  res.setHeader('X-Backup-SHA256', loaded.snapshot.sha256);
  return await streamBufferWithBpsLimit(
    res,
    loaded.buffer,
    profile.sharedMaxBpsKbps,
    profile.hostingProfile
  );
});

// ============================================================================
// 6. Custom Domain Routing & Caddy On-Demand TLS Ask Endpoint
// ============================================================================

universalPlatformRouter.get('/platform/domains', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({ success: true, domains: listCustomDomains(tenantId) });
});

universalPlatformRouter.post('/platform/domains', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const governed = await executeGovernedCapability(
    'platform.domain.manage',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    () =>
      registerCustomDomain({
        tenantId,
        hostname: String(req.body?.hostname || ''),
        isPrimary: Boolean(req.body?.isPrimary),
      })
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  return res.status(201).json({ success: true, domain: governed.data });
});

universalPlatformRouter.post('/platform/domains/:id/verify', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const simulateSandbox = Boolean(req.body?.simulateSandbox);
  const governed = await executeGovernedCapability(
    'platform.domain.manage',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    () => verifyCustomDomainDns(tenantId, req.params.id, simulateSandbox)
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  return res.json({ success: true, domain: governed.data });
});

universalPlatformRouter.delete('/platform/domains/:id', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const ok = deleteCustomDomain(tenantId, req.params.id);
  if (!ok) {
    return res.status(404).json({ error: 'Custom domain not found.' });
  }
  return res.json({ success: true, deletedId: req.params.id });
});

// Public Caddy On-Demand TLS Ask Endpoint (200 = issue TLS cert, 404 = deny)
universalPlatformRouter.get('/domains/tls-ask', (req, res) => {
  const domain = String(req.query.domain || '').trim();
  if (isDomainAllowedForTls(domain)) {
    return res.status(200).send('OK');
  }
  return res.status(404).send('Domain not verified');
});

// ============================================================================
// 7. RBAC Capability Matrix & Immutable Audit Log Viewer
// ============================================================================

universalPlatformRouter.get('/platform/audit-logs', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const actorType = req.query.actorType ? String(req.query.actorType) : null;
  const riskTier = req.query.riskTier ? String(req.query.riskTier) : null;
  const outcome = req.query.outcome ? String(req.query.outcome) : null;

  let logs = persistence.listByTenant<any>('auditLogs', tenantId);
  if (actorType) logs = logs.filter((l) => l.actorType === actorType);
  if (riskTier) logs = logs.filter((l) => l.riskTier === riskTier);
  if (outcome) logs = logs.filter((l) => l.outcome === outcome);

  logs.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return res.json({ success: true, logs: logs.slice(0, 150) });
});

universalPlatformRouter.get('/platform/rbac-matrix', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const matrix = Object.values(CAPABILITY_REGISTRY).map((cap) => ({
    ...cap,
    effectiveAllowedRoles: getEffectiveCapabilityAllowedRoles(tenantId, cap.id),
  }));
  return res.json({ success: true, capabilities: matrix });
});

universalPlatformRouter.put('/platform/rbac-matrix', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const auth = req.auth!;
  const { capabilityId, allowedRoles } = req.body || {};

  const governed = await executeGovernedCapability(
    'platform.rbac.manage',
    {
      tenantId,
      actorUid: auth.uid,
      actorRole: auth.role,
      actorType: 'human',
      humanConfirmed: true,
    },
    () => {
      if (!capabilityId || !CAPABILITY_REGISTRY[String(capabilityId)]) {
        throw new Error('Valid capabilityId is required.');
      }
      const validRoles: ServerUserRole[] = ['superadmin', 'admin', 'staff', 'agency', 'client'];
      const cleanedRoles = Array.isArray(allowedRoles)
        ? allowedRoles.filter((r): r is ServerUserRole => validRoles.includes(r))
        : [];
      const saved = persistence.upsertInTenant('rbacPolicies', {
        id: String(capabilityId),
        tenantId,
        allowedRoles: Array.from(new Set<ServerUserRole>(['superadmin', ...cleanedRoles])),
        updatedBy: auth.email,
      });
      return saved;
    }
  );
  if (!governed.ok) {
    return res.status(governed.httpStatus).json({ error: governed.error });
  }
  return res.json({ success: true, policy: governed.data });
});
