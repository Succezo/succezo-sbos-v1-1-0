import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Database,
  Download,
  FileText,
  Globe,
  HardDrive,
  Layers,
  Lock,
  Play,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { authorizedFetch } from '../utils/apiClient';
import { SuperAdminModuleControlMatrix } from './SuperAdminModuleControlMatrix';

interface UniversalPlatformConsoleProps {
  tenantId: string;
  accentColor?: string;
}

type PlatformSubTab = 'module_governance' | 'rag_agents' | 'deployment_infra' | 'storage_backups_domains' | 'rbac_audit';

interface DeploymentProfileState {
  hostingProfile: 'shared_edge' | 'vps_docker';
  ragEngine: 'sql_fts' | 'pgvector';
  queueEngine: 'bounded_inprocess' | 'redis_bullmq';
  storageEngine: 'local_quota_disk' | 's3_minio';
  apiIntegrationEnabled: boolean;
  sharedMaxBpsKbps: number;
  sharedMaxUploadMb: number;
  sharedMaxConcurrentJobs: number;
  storageQuotaMb: number;
  redisConfigured: boolean;
  s3Configured: boolean;
  postgresConnected: boolean;
  pgvectorExtensionAvailable: boolean;
}

interface AgentApprovalItem {
  id: string;
  capabilityId: string;
  riskTier: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
  impactSummary: string;
  requestedByUid: string;
  status: 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';
  reviewerUid?: string;
  rejectionReason?: string;
  createdAt: string;
  resolvedAt?: string;
}

interface KnowledgeDocumentItem {
  id: string;
  title: string;
  sourceModule: string;
  byteSize: number;
  chunkCount: number;
  ragEngine: string;
  createdBy: string;
  createdAt: string;
}

interface RagSearchHitItem {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  sourceModule: string;
  snippet: string;
  score: number;
  lexicalScore: number;
  vectorScore: number;
  engineUsed: string;
}

interface StoredObjectItem {
  id: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  storageEngine: string;
  createdAt: string;
}

interface BackupSnapshotItem {
  id: string;
  scope: string;
  storageEngine: string;
  byteSize: number;
  sha256: string;
  status: string;
  recordCounts: Record<string, number>;
  createdAt: string;
}

interface CustomDomainItem {
  id: string;
  hostname: string;
  verificationToken: string;
  cnameTarget: string;
  dnsStatus: 'pending' | 'verified' | 'failed';
  tlsStatus: 'awaiting_dns' | 'active' | 'self_signed';
  lastCheckDetail?: string;
}

interface AuditLogEntryItem {
  id: string;
  actorUid: string;
  actorRole: string;
  actorType: string;
  capabilityId: string;
  riskTier: string;
  resourceType: string;
  outcome: string;
  createdAt: string;
}

interface CapabilityMatrixItem {
  id: string;
  domain: string;
  description: string;
  riskTier: string;
  requiresHumanConfirmationForAi: boolean;
  effectiveAllowedRoles: string[];
}

interface PlatformJobItem {
  id: string;
  jobType: string;
  queueEngine: string;
  status: string;
  payloadSummary: string;
  durationMs: number;
  createdAt: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const UniversalPlatformConsole: React.FC<UniversalPlatformConsoleProps> = ({
  tenantId,
  accentColor = '#d97706',
}) => {
  const [subTab, setSubTab] = useState<PlatformSubTab>('rag_agents');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  // Deployment Profile
  const [profile, setProfile] = useState<DeploymentProfileState | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [jobs, setJobs] = useState<PlatformJobItem[]>([]);

  // RAG & Agents
  const [documents, setDocuments] = useState<KnowledgeDocumentItem[]>([]);
  const [approvals, setApprovals] = useState<AgentApprovalItem[]>([]);
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [docModule, setDocModule] = useState<'sop' | 'catalog' | 'crm' | 'compliance' | 'custom'>('sop');
  const [ragQuery, setRagQuery] = useState('');
  const [ragHits, setRagHits] = useState<RagSearchHitItem[]>([]);
  const [agentPrompt, setAgentPrompt] = useState('');
  const [agentReply, setAgentReply] = useState<string | null>(null);
  const [runningAgent, setRunningAgent] = useState(false);

  // Storage, Backups, Domains
  const [storedObjects, setStoredObjects] = useState<StoredObjectItem[]>([]);
  const [storageUsedBytes, setStorageUsedBytes] = useState(0);
  const [uploadName, setUploadName] = useState('');
  const [uploadText, setUploadText] = useState('');
  const [backups, setBackups] = useState<BackupSnapshotItem[]>([]);
  const [domains, setDomains] = useState<CustomDomainItem[]>([]);
  const [newDomainHost, setNewDomainHost] = useState('');

  // RBAC & Audit
  const [auditLogs, setAuditLogs] = useState<AuditLogEntryItem[]>([]);
  const [auditActorFilter, setAuditActorFilter] = useState<string>('all');
  const [auditOutcomeFilter, setAuditOutcomeFilter] = useState<string>('all');
  const [rbacMatrix, setRbacMatrix] = useState<CapabilityMatrixItem[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [profRes, docsRes, apprRes, objRes, bakRes, domRes, audRes, rbacRes] =
        await Promise.all([
          authorizedFetch('/api/platform/deployment/profile'),
          authorizedFetch('/api/rag/documents'),
          authorizedFetch('/api/ai/approvals'),
          authorizedFetch('/api/platform/storage/objects'),
          authorizedFetch('/api/platform/backups'),
          authorizedFetch('/api/platform/domains'),
          authorizedFetch('/api/platform/audit-logs'),
          authorizedFetch('/api/platform/rbac-matrix'),
        ]);

      if (profRes.ok) {
        const d = await profRes.json();
        setProfile(d.profile || null);
        setJobs(d.recentJobs || []);
      }
      if (docsRes.ok) {
        const d = await docsRes.json();
        setDocuments(d.documents || []);
      }
      if (apprRes.ok) {
        const d = await apprRes.json();
        setApprovals(d.approvals || []);
      }
      if (objRes.ok) {
        const d = await objRes.json();
        setStoredObjects(d.objects || []);
        setStorageUsedBytes(Number(d.usedBytes || 0));
      }
      if (bakRes.ok) {
        const d = await bakRes.json();
        setBackups(d.snapshots || []);
      }
      if (domRes.ok) {
        const d = await domRes.json();
        setDomains(d.domains || []);
      }
      if (audRes.ok) {
        const d = await audRes.json();
        setAuditLogs(d.logs || []);
      }
      if (rbacRes.ok) {
        const d = await rbacRes.json();
        setRbacMatrix(d.capabilities || []);
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load platform controls.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll, tenantId]);

  // Live SSE Event Stream Subscription
  useEffect(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    const es = new EventSource(`/api/events/stream?tenantId=${encodeURIComponent(tenantId)}`);
    es.addEventListener('connected', () => setSseConnected(true));
    const refreshOnEvent = () => {
      void loadAll();
    };
    es.addEventListener('agent.approval.created', refreshOnEvent);
    es.addEventListener('agent.approval.resolved', refreshOnEvent);
    es.addEventListener('rag.document.indexed', refreshOnEvent);
    es.addEventListener('backup.completed', refreshOnEvent);
    es.addEventListener('domain.verified', refreshOnEvent);
    es.addEventListener('platform.profile.updated', refreshOnEvent);
    es.onerror = () => setSseConnected(false);
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [tenantId, loadAll]);

  const handleSaveProfile = async (override?: Partial<DeploymentProfileState>) => {
    if (!profile) return;
    setSavingProfile(true);
    setNotice(null);
    const nextPayload = { ...profile, ...(override || {}) };
    try {
      const resp = await authorizedFetch('/api/platform/deployment/profile', {
        method: 'PUT',
        body: JSON.stringify(nextPayload),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Unable to update deployment profile.');
      setProfile(data.profile);
      setNotice({
        type: 'ok',
        text: `Applied ${data.profile.hostingProfile === 'shared_edge' ? 'Shared Hosting / Edge (BPS Bounded)' : 'Self-Hosted Docker VPS'} profile with ${data.profile.ragEngine.toUpperCase()} RAG engine.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Save failed.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleIndexDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docContent.trim()) return;
    setNotice(null);
    try {
      const resp = await authorizedFetch('/api/rag/documents', {
        method: 'POST',
        body: JSON.stringify({ title: docTitle, content: docContent, sourceModule: docModule }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Indexing failed.');
      setDocTitle('');
      setDocContent('');
      setNotice({
        type: 'ok',
        text: `Indexed "${data.document.title}" (${data.document.chunkCount} chunks via ${data.document.ragEngine}).`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to index document.' });
    }
  };

  const handleSyncWorkspaceToRag = async () => {
    setNotice(null);
    try {
      const resp = await authorizedFetch('/api/rag/sync-workspace', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Workspace sync failed.');
      setNotice({
        type: 'ok',
        text: `Synced ${data.documentsIndexed} workspace sources (${data.chunksCreated} chunks) using ${data.ragEngine}.`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Sync error.' });
    }
  };

  const handleSearchRag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ragQuery.trim()) return;
    try {
      const resp = await authorizedFetch('/api/rag/search', {
        method: 'POST',
        body: JSON.stringify({ query: ragQuery, limit: 5 }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Search failed.');
      setRagHits(data.hits || []);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Search failed.' });
    }
  };

  const handleRunAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentPrompt.trim() || runningAgent) return;
    setRunningAgent(true);
    setNotice(null);
    try {
      const resp = await authorizedFetch('/api/ai/agent/run', {
        method: 'POST',
        body: JSON.stringify({ prompt: agentPrompt }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Agent run failed.');
      setAgentReply(data.replyText);
      if (Array.isArray(data.pendingApprovals) && data.pendingApprovals.length > 0) {
        setNotice({
          type: 'ok',
          text: `${data.pendingApprovals.length} Tier 3/4 action queued for human review below.`,
        });
      }
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Agent request failed.' });
    } finally {
      setRunningAgent(false);
    }
  };

  const handleResolveApproval = async (approvalId: string, decision: 'approve' | 'reject') => {
    setNotice(null);
    try {
      const resp = await authorizedFetch(`/api/ai/approvals/${approvalId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Resolution failed.');
      setNotice({
        type: 'ok',
        text: `Action ${approvalId} marked as ${data.approval.status}.`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to resolve approval.' });
    }
  };

  const handleUploadObject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadName.trim() || !uploadText.trim()) return;
    try {
      const resp = await authorizedFetch('/api/platform/storage/objects', {
        method: 'POST',
        body: JSON.stringify({
          fileName: uploadName,
          mimeType: 'text/plain',
          textContent: uploadText,
          linkedEntityType: 'sop_asset',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Upload failed.');
      setUploadName('');
      setUploadText('');
      setNotice({ type: 'ok', text: `Stored ${data.object.fileName} (${formatBytes(data.object.byteSize)}).` });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Upload failed.' });
    }
  };

  const handleCreateBackup = async () => {
    setNotice(null);
    try {
      const resp = await authorizedFetch('/api/platform/backups', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Backup failed.');
      setNotice({
        type: 'ok',
        text: `Created backup ${data.snapshot.id} (${formatBytes(data.snapshot.byteSize)}).`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Backup failed.' });
    }
  };

  const handleVerifyBackup = async (id: string) => {
    try {
      const resp = await authorizedFetch(`/api/platform/backups/${id}/verify`, { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Verification failed.');
      setNotice({
        type: data.valid ? 'ok' : 'err',
        text: data.valid
          ? `Backup ${id} SHA-256 integrity verified.`
          : `Backup ${id} checksum mismatch detected.`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Verify error.' });
    }
  };

  const handleRegisterDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDomainHost.trim()) return;
    try {
      const resp = await authorizedFetch('/api/platform/domains', {
        method: 'POST',
        body: JSON.stringify({ hostname: newDomainHost }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Domain registration failed.');
      setNewDomainHost('');
      setNotice({ type: 'ok', text: `Registered ${data.domain.hostname}. Publish DNS records to verify.` });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Domain registration error.' });
    }
  };

  const handleVerifyDomain = async (id: string, simulateSandbox = false) => {
    try {
      const resp = await authorizedFetch(`/api/platform/domains/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ simulateSandbox }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Domain verification error.');
      setNotice({
        type: data.domain.dnsStatus === 'verified' ? 'ok' : 'err',
        text: `${data.domain.hostname}: ${data.domain.lastCheckDetail || data.domain.dnsStatus}`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Verification failed.' });
    }
  };

  const handleToggleRoleCapability = async (cap: CapabilityMatrixItem, role: string) => {
    if (role === 'superadmin') return;
    const has = cap.effectiveAllowedRoles.includes(role);
    const nextRoles = has
      ? cap.effectiveAllowedRoles.filter((r) => r !== role)
      : [...cap.effectiveAllowedRoles, role];
    try {
      const resp = await authorizedFetch('/api/platform/rbac-matrix', {
        method: 'PUT',
        body: JSON.stringify({ capabilityId: cap.id, allowedRoles: nextRoles }),
      });
      if (!resp.ok) {
        const d = await resp.json();
        throw new Error(d.error || 'Policy update failed.');
      }
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to update RBAC policy.' });
    }
  };

  const pendingApprovalsCount = approvals.filter((a) => a.status === 'pending').length;

  const filteredAuditLogs = auditLogs.filter((l) => {
    if (auditActorFilter !== 'all' && l.actorType !== auditActorFilter) return false;
    if (auditOutcomeFilter !== 'all' && l.outcome !== auditOutcomeFilter) return false;
    return true;
  });

  return (
    <div data-testid="universal-platform-console" className="space-y-6">
      {/* Header & Runtime Summary */}
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-neutral-950 dark:text-white tracking-tight">
            Central AI, RAG, Deployment &amp; Governance Control Plane
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
            <span>
              Profile: {profile?.hostingProfile === 'vps_docker' ? 'Self-Hosted Docker VPS' : 'Shared Hosting / Edge (BPS Bounded)'}
            </span>
            <span aria-hidden="true">·</span>
            <span>RAG: {profile?.ragEngine === 'pgvector' ? 'PostgreSQL pgvector' : 'SQL Full-Text'}</span>
            <span aria-hidden="true">·</span>
            <span>Queue: {profile?.queueEngine === 'redis_bullmq' ? 'Redis BullMQ' : 'Bounded In-Process'}</span>
            <span aria-hidden="true">·</span>
            <span>Live Events: {sseConnected ? 'SSE Connected' : 'Polling Ready'}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh State</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Segmented Control */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60">
        {(
          [
            {
              id: 'module_governance',
              label: 'Agency & Client Modules',
              icon: Layers,
            },
            {
              id: 'rag_agents',
              label: `AI Agent & RAG (${pendingApprovalsCount} pending)`,
              icon: Bot,
            },
            {
              id: 'deployment_infra',
              label: 'Install Profile & BPS Limits',
              icon: Server,
            },
            {
              id: 'storage_backups_domains',
              label: 'Storage, Backups & Domains',
              icon: HardDrive,
            },
            {
              id: 'rbac_audit',
              label: 'RBAC & Audit Trail',
              icon: ShieldCheck,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`platform-subtab-${tab.id}`}
              onClick={() => setSubTab(tab.id)}
              style={active ? { backgroundColor: accentColor, color: '#ffffff' } : undefined}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'font-semibold'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            notice.type === 'ok'
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-mono underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-TAB 1: AI AGENT APPROVALS & DUAL-MODE RAG KNOWLEDGE BASE         */}
      {/* ==================================================================== */}
      {subTab === 'rag_agents' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Left Column: Central AI Agent Runner & Tier 3/4 Approval Inbox */}
          <div className="space-y-6">
            <section className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    Governed AI Agent Console
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Tier 1–2 actions execute immediately · Tier 3–4 actions enter Human Approval Queue
                  </p>
                </div>
                <Sparkles className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
              </div>

              <form onSubmit={handleRunAgent} className="space-y-3">
                <textarea
                  data-testid="agent-runner-input"
                  value={agentPrompt}
                  onChange={(e) => setAgentPrompt(e.target.value)}
                  rows={3}
                  placeholder="Try: 'Search SOP for GST returns', 'Create task to audit supplier bill', or 'Issue GST invoice for INR 18000'..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Create task to reconcile Q3 GST',
                      'Adjust stock -2 units on SKU-001',
                      'Issue GST invoice for INR 24000',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAgentPrompt(preset)}
                        className="px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    data-testid="agent-runner-submit"
                    disabled={runningAgent || !agentPrompt.trim()}
                    style={{ backgroundColor: accentColor, color: '#ffffff' }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{runningAgent ? 'Running...' : 'Run Agent'}</span>
                  </button>
                </div>
              </form>

              {agentReply && (
                <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 text-xs text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap">
                  {agentReply}
                </div>
              )}
            </section>

            {/* Human Approval Queue */}
            <section
              data-testid="ai-approval-queue-panel"
              className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    Tier 3 &amp; 4 Human Approval Queue
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    High-impact financial, invoice, and stock adjustments await admin review
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                  {pendingApprovalsCount} Pending · {approvals.length} Total
                </span>
              </div>

              {approvals.length === 0 ? (
                <div className="p-6 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  No Tier 3 or Tier 4 agent actions queued yet. Run an invoice or stock-adjustment prompt above to trigger approval governance.
                </div>
              ) : (
                <div className="space-y-3">
                  {approvals.slice(0, 12).map((appr) => (
                    <div
                      key={appr.id}
                      data-testid={`agent-approval-row-${appr.id}`}
                      className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/50 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                            {appr.impactSummary}
                          </div>
                          <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                            {appr.capabilityId} · {appr.riskTier} · Status: {appr.status}
                          </div>
                        </div>
                        {appr.status === 'pending' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 shrink-0">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Pending Review
                          </span>
                        ) : appr.status === 'executed' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Executed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 dark:text-rose-400 shrink-0">
                            <XCircle className="w-3.5 h-3.5" />
                            {appr.status}
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 truncate">
                        Args: {JSON.stringify(appr.toolArgs)}
                      </div>

                      {appr.status === 'pending' && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            data-testid={`approve-agent-action-${appr.id}`}
                            onClick={() => void handleResolveApproval(appr.id, 'approve')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                          >
                            Approve &amp; Execute
                          </button>
                          <button
                            type="button"
                            data-testid={`reject-agent-action-${appr.id}`}
                            onClick={() => void handleResolveApproval(appr.id, 'reject')}
                            className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Dual-Mode RAG Knowledge Base */}
          <div className="space-y-6">
            <section className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    RAG Knowledge Base ({profile?.ragEngine === 'pgvector' ? 'PostgreSQL pgvector' : 'SQL Full-Text'})
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Index SOPs, compliance handbooks, or sync live ERP modules for citation-grounded replies
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="sync-workspace-rag-btn"
                  onClick={() => void handleSyncWorkspaceToRag()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-900 dark:text-neutral-100 cursor-pointer whitespace-nowrap"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Sync Workspace Modules</span>
                </button>
              </div>

              <form onSubmit={handleIndexDocument} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Document title (e.g., Return & RMA SOP)"
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                  />
                  <select
                    value={docModule}
                    onChange={(e) => setDocModule(e.target.value as any)}
                    className="px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                  >
                    <option value="sop">Operations SOP</option>
                    <option value="catalog">Catalog / SKU</option>
                    <option value="crm">CRM Playbook</option>
                    <option value="compliance">GST / Tax Compliance</option>
                    <option value="custom">Custom Reference</option>
                  </select>
                </div>
                <textarea
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  rows={3}
                  placeholder="Paste policy text, pricing rules, warranty SLAs, or GST procedures..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                />
                <button
                  type="submit"
                  disabled={!docTitle.trim() || !docContent.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Index Knowledge Document</span>
                </button>
              </form>

              {/* Semantic / Full-Text Search Query Tester */}
              <form onSubmit={handleSearchRag} className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ragQuery}
                    onChange={(e) => setRagQuery(e.target.value)}
                    placeholder="Test RAG retrieval across indexed chunks..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  Search
                </button>
              </form>

              {ragHits.length > 0 && (
                <div className="space-y-2">
                  {ragHits.map((hit) => (
                    <div
                      key={hit.chunkId}
                      className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500">
                        <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                          {hit.documentTitle} · {hit.sourceModule}
                        </span>
                        <span className="tabular-nums">
                          Score {(hit.score * 100).toFixed(0)}% ({hit.engineUsed})
                        </span>
                      </div>
                      <p className="text-xs text-neutral-700 dark:text-neutral-300">{hit.snippet}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Indexed Documents List */}
              <div className="space-y-2 pt-2">
                <div className="text-xs font-mono text-neutral-500">
                  Indexed Documents ({documents.length})
                </div>
                {documents.length === 0 ? (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    No knowledge documents indexed yet.
                  </p>
                ) : (
                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                    {documents.slice(0, 8).map((doc) => (
                      <div key={doc.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-neutral-900 dark:text-white truncate flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                            <span className="truncate">{doc.title}</span>
                          </div>
                          <div className="text-[11px] font-mono text-neutral-500 tabular-nums">
                            {doc.sourceModule} · {doc.chunkCount} chunks · {formatBytes(doc.byteSize)} · {doc.ragEngine}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await authorizedFetch(`/api/rag/documents/${doc.id}`, { method: 'DELETE' });
                            await loadAll();
                          }}
                          className="p-1.5 text-neutral-400 hover:text-rose-600 cursor-pointer"
                          title="Delete document"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-TAB 2: DEPLOYMENT PROFILE & SHARED HOSTING BPS RESOURCE GUARDS   */}
      {/* ==================================================================== */}
      {subTab === 'deployment_infra' && profile && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Shared Hosting Profile Card */}
            <button
              type="button"
              data-testid="select-hosting-shared-edge"
              onClick={() =>
                void handleSaveProfile({
                  hostingProfile: 'shared_edge',
                  ragEngine: 'sql_fts',
                  queueEngine: 'bounded_inprocess',
                  storageEngine: 'local_quota_disk',
                  sharedMaxBpsKbps: 512,
                  sharedMaxUploadMb: 2,
                  sharedMaxConcurrentJobs: 2,
                  storageQuotaMb: 100,
                })
              }
              className={`p-5 rounded-xl border text-left space-y-2 cursor-pointer transition-colors ${
                profile.hostingProfile === 'shared_edge'
                  ? 'border-neutral-900 dark:border-white bg-neutral-50 dark:bg-neutral-900'
                  : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-neutral-950 dark:text-white">
                  Profile A: Shared Hosting / Single-Container Edge
                </span>
                <span className="text-[11px] font-mono text-neutral-500">
                  {profile.hostingProfile === 'shared_edge' ? 'Active' : 'Select'}
                </span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Runs completely self-hosted inside tight RAM &amp; bandwidth (`bps`) limits with SQL Full-Text RAG, bounded in-process queue, and quota-capped local storage.
              </p>
              <div className="text-[11px] font-mono text-neutral-500 tabular-nums pt-1">
                512 kbps stream cap · 2 MB max upload · 2 concurrent jobs
              </div>
            </button>

            {/* Self-Hosted Docker VPS Card */}
            <button
              type="button"
              data-testid="select-hosting-vps-docker"
              onClick={() =>
                void handleSaveProfile({
                  hostingProfile: 'vps_docker',
                  ragEngine: 'pgvector',
                  queueEngine: profile.redisConfigured ? 'redis_bullmq' : 'bounded_inprocess',
                  storageEngine: profile.s3Configured ? 's3_minio' : 'local_quota_disk',
                  sharedMaxBpsKbps: 10240,
                  sharedMaxUploadMb: 50,
                  sharedMaxConcurrentJobs: 16,
                  storageQuotaMb: 10240,
                })
              }
              className={`p-5 rounded-xl border text-left space-y-2 cursor-pointer transition-colors ${
                profile.hostingProfile === 'vps_docker'
                  ? 'border-neutral-900 dark:border-white bg-neutral-50 dark:bg-neutral-900'
                  : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-neutral-950 dark:text-white">
                  Profile B: Self-Hosted Docker VPS Stack
                </span>
                <span className="text-[11px] font-mono text-neutral-500">
                  {profile.hostingProfile === 'vps_docker' ? 'Active' : 'Select'}
                </span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Full-throughput multi-service orchestration: PostgreSQL + pgvector semantic RAG, Redis BullMQ workers, MinIO S3 storage, Ollama local LLM, and Caddy TLS.
              </p>
              <div className="text-[11px] font-mono text-neutral-500 tabular-nums pt-1">
                10 Mbps+ stream · 50 MB upload · 16 concurrent workers
              </div>
            </button>
          </div>

          {/* Fine-Grained Install-Time & Runtime Parameter Controls */}
          <section className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Installation Engine &amp; BPS Resource Parameters
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="space-y-1 text-xs">
                <span className="text-neutral-600 dark:text-neutral-400 block">RAG Indexing Engine</span>
                <select
                  data-testid="select-rag-engine"
                  value={profile.ragEngine}
                  onChange={(e) => setProfile({ ...profile, ragEngine: e.target.value as any })}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                >
                  <option value="sql_fts">Normal SQL Full-Text (Zero Extension)</option>
                  <option value="pgvector">PostgreSQL pgvector (Semantic Hybrid)</option>
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="text-neutral-600 dark:text-neutral-400 block">Stream Cap (kbps)</span>
                <input
                  type="number"
                  min={64}
                  max={102400}
                  value={profile.sharedMaxBpsKbps}
                  onChange={(e) =>
                    setProfile({ ...profile, sharedMaxBpsKbps: Number(e.target.value) || 512 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 font-mono tabular-nums text-neutral-900 dark:text-neutral-100"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="text-neutral-600 dark:text-neutral-400 block">Max Upload Size (MB)</span>
                <input
                  type="number"
                  min={1}
                  max={250}
                  value={profile.sharedMaxUploadMb}
                  onChange={(e) =>
                    setProfile({ ...profile, sharedMaxUploadMb: Number(e.target.value) || 2 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 font-mono tabular-nums text-neutral-900 dark:text-neutral-100"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="text-neutral-600 dark:text-neutral-400 block">Queue Concurrency</span>
                <input
                  type="number"
                  min={1}
                  max={64}
                  value={profile.sharedMaxConcurrentJobs}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      sharedMaxConcurrentJobs: Number(e.target.value) || 2,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 font-mono tabular-nums text-neutral-900 dark:text-neutral-100"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="text-xs font-mono text-neutral-500">
                Postgres: {profile.postgresConnected ? 'Connected' : 'Local WAL Active'} · Redis:{' '}
                {profile.redisConfigured ? 'Configured' : 'Not Configured'} · S3/MinIO:{' '}
                {profile.s3Configured ? 'Configured' : 'Local Disk Fallback'}
              </div>
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => void handleSaveProfile()}
                style={{ backgroundColor: accentColor, color: '#ffffff' }}
                className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingProfile ? 'Saving...' : 'Apply Deployment Profile'}
              </button>
            </div>
          </section>

          {/* Adaptive Worker Job Queue Monitor */}
          <section className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Background Queue &amp; Worker Execution Log ({jobs.length})
            </h3>
            {jobs.length === 0 ? (
              <p className="text-xs text-neutral-500">
                No queued jobs executed yet. Index a document or trigger a backup to observe worker runs.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 text-left text-neutral-500 font-mono">
                      <th className="py-2 pr-4">Job Type</th>
                      <th className="py-2 pr-4">Summary</th>
                      <th className="py-2 pr-4">Queue Engine</th>
                      <th className="py-2 pr-4 text-right">Duration</th>
                      <th className="py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {jobs.slice(0, 12).map((j) => (
                      <tr key={j.id}>
                        <td className="py-2 pr-4 font-mono">{j.jobType}</td>
                        <td className="py-2 pr-4">{j.payloadSummary}</td>
                        <td className="py-2 pr-4 font-mono text-neutral-500">{j.queueEngine}</td>
                        <td className="py-2 pr-4 text-right font-mono tabular-nums">{j.durationMs} ms</td>
                        <td className="py-2 text-right font-mono">{j.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-TAB 3: OBJECT STORAGE, BACKUPS & CUSTOM DOMAINS                  */}
      {/* ==================================================================== */}
      {subTab === 'storage_backups_domains' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Storage & Backups Column */}
          <div className="space-y-6">
            <section className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    Object Storage Vault ({formatBytes(storageUsedBytes)} / {profile?.storageQuotaMb || 100} MB)
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Engine: {profile?.storageEngine === 's3_minio' ? 'S3 / MinIO' : 'Quota-Capped Disk'} · SHA-256 checksummed
                  </p>
                </div>
              </div>

              <form onSubmit={handleUploadObject} className="space-y-2">
                <input
                  type="text"
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  placeholder="File name (e.g., vendor-compliance-note.txt)"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                />
                <textarea
                  value={uploadText}
                  onChange={(e) => setUploadText(e.target.value)}
                  rows={2}
                  placeholder="Asset content or attachment text..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-medium cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Store Object</span>
                </button>
              </form>

              {storedObjects.length > 0 && (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  {storedObjects.slice(0, 6).map((obj) => (
                    <div key={obj.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{obj.fileName}</div>
                        <div className="text-[11px] font-mono text-neutral-500 tabular-nums">
                          {formatBytes(obj.byteSize)} · sha256:{obj.sha256.slice(0, 10)}
                        </div>
                      </div>
                      <a
                        href={`/api/platform/storage/objects/${obj.id}/download`}
                        className="p-1.5 text-neutral-600 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
                        title="Download (BPS-bounded on Shared Hosting)"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    Tenant Backups &amp; Integrity Verification
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Portable JSON snapshots covering CRM, Ledger, Orders &amp; Workflows
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="create-backup-snapshot-btn"
                  onClick={() => void handleCreateBackup()}
                  style={{ backgroundColor: accentColor, color: '#ffffff' }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Create Snapshot
                </button>
              </div>

              {backups.length === 0 ? (
                <p className="text-xs text-neutral-500">No backup snapshots created yet.</p>
              ) : (
                <div className="space-y-2">
                  {backups.slice(0, 6).map((bak) => (
                    <div
                      key={bak.id}
                      className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold">{bak.id}</div>
                        <div className="text-[11px] font-mono text-neutral-500 tabular-nums">
                          {formatBytes(bak.byteSize)} · Status: {bak.status} · sha256:{bak.sha256.slice(0, 10)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleVerifyBackup(bak.id)}
                          className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium cursor-pointer"
                        >
                          Verify SHA
                        </button>
                        <a
                          href={`/api/platform/backups/${bak.id}/download`}
                          className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium"
                        >
                          Download
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Custom Domains & Caddy On-Demand TLS */}
          <section className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
              <div>
                <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                  Custom Domains &amp; Automated TLS Routing
                </h3>
                <p className="text-xs text-neutral-500">
                  CNAME/TXT DNS verification synced directly with Caddy on-demand TLS ask endpoint
                </p>
              </div>
            </div>

            <form onSubmit={handleRegisterDomain} className="flex gap-2">
              <input
                type="text"
                data-testid="custom-domain-input"
                value={newDomainHost}
                onChange={(e) => setNewDomainHost(e.target.value)}
                placeholder="portal.yourcompany.com"
                className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Add Domain
              </button>
            </form>

            {domains.length === 0 ? (
              <div className="p-5 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 text-center text-xs text-neutral-500">
                No custom domains mapped yet. Add your storefront or client portal hostname above.
              </div>
            ) : (
              <div className="space-y-3">
                {domains.map((dom) => (
                  <div
                    key={dom.id}
                    className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-neutral-900 dark:text-white">
                        {dom.hostname}
                      </span>
                      <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-300">
                        DNS: {dom.dnsStatus} · TLS: {dom.tlsStatus}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500 space-y-0.5">
                      <div>CNAME: {dom.hostname} → {dom.cnameTarget}</div>
                      <div className="truncate">
                        TXT: _succezo-verify.{dom.hostname} → {dom.verificationToken}
                      </div>
                    </div>
                    {dom.lastCheckDetail && (
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        {dom.lastCheckDetail}
                      </div>
                    )}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleVerifyDomain(dom.id, false)}
                        className="px-2.5 py-1 rounded bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-medium cursor-pointer"
                      >
                        Verify Live DNS
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleVerifyDomain(dom.id, true)}
                        className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] font-medium cursor-pointer"
                      >
                        Sandbox Preflight
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-TAB 4: RBAC CAPABILITY MATRIX & IMMUTABLE AUDIT TRAIL CONSOLE    */}
      {/* ==================================================================== */}
      {subTab === 'rbac_audit' && (
        <div className="space-y-6">
          {/* Audit Trail Console */}
          <section className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                  Immutable Security &amp; AI Audit Trail ({filteredAuditLogs.length})
                </h3>
                <p className="text-xs text-neutral-500">
                  Tracks every human, AI agent, and workflow capability invocation across risk tiers
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <select
                  value={auditActorFilter}
                  onChange={(e) => setAuditActorFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900"
                >
                  <option value="all">All Actors</option>
                  <option value="human">Human</option>
                  <option value="ai">AI Agent</option>
                  <option value="workflow">Workflow</option>
                  <option value="system">System</option>
                </select>
                <select
                  value={auditOutcomeFilter}
                  onChange={(e) => setAuditOutcomeFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900"
                >
                  <option value="all">All Outcomes</option>
                  <option value="allowed">Allowed</option>
                  <option value="pending_approval">Pending Approval</option>
                  <option value="denied">Denied</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
            </div>

            {filteredAuditLogs.length === 0 ? (
              <p className="text-xs text-neutral-500">No matching audit entries recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 text-left text-neutral-500 font-mono">
                      <th className="py-2 pr-4">Actor</th>
                      <th className="py-2 pr-4">Capability</th>
                      <th className="py-2 pr-4">Risk Tier</th>
                      <th className="py-2 pr-4">Outcome</th>
                      <th className="py-2 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {filteredAuditLogs.slice(0, 25).map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 pr-4 font-mono">
                          {log.actorType} · {log.actorRole}
                        </td>
                        <td className="py-2 pr-4 font-mono">{log.capabilityId}</td>
                        <td className="py-2 pr-4 font-mono text-neutral-500">{log.riskTier}</td>
                        <td className="py-2 pr-4 font-mono">{log.outcome}</td>
                        <td className="py-2 text-right font-mono tabular-nums text-neutral-500">
                          {String(log.createdAt || '').slice(0, 19).replace('T', ' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Dynamic RBAC Capability Matrix */}
          <section className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-neutral-500" />
              <div>
                <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                  RBAC Role-Capability Matrix ({rbacMatrix.length} Capabilities)
                </h3>
                <p className="text-xs text-neutral-500">
                  Live server-enforced access control policy matrix per workspace role
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-left text-neutral-500 font-mono">
                    <th className="py-2 pr-4">Capability</th>
                    <th className="py-2 pr-4">Domain</th>
                    <th className="py-2 pr-4">AI Confirm</th>
                    <th className="py-2 px-2 text-center">Superadmin</th>
                    <th className="py-2 px-2 text-center">Admin</th>
                    <th className="py-2 px-2 text-center">Staff</th>
                    <th className="py-2 px-2 text-center">Agency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {rbacMatrix.map((cap) => (
                    <tr key={cap.id}>
                      <td className="py-2 pr-4 font-mono font-medium">{cap.id}</td>
                      <td className="py-2 pr-4 text-neutral-600 dark:text-neutral-400">{cap.domain}</td>
                      <td className="py-2 pr-4 font-mono text-[11px]">
                        {cap.requiresHumanConfirmationForAi ? 'Human Queue' : 'Auto Tier 1/2'}
                      </td>
                      {(['superadmin', 'admin', 'staff', 'agency'] as const).map((role) => {
                        const checked = cap.effectiveAllowedRoles.includes(role);
                        return (
                          <td key={role} className="py-2 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={role === 'superadmin'}
                              onChange={() => void handleToggleRoleCapability(cap, role)}
                              aria-label={`${cap.id} ${role}`}
                              className="cursor-pointer disabled:opacity-60"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'module_governance' && (
        <div data-testid="platform-module-governance-panel">
          <SuperAdminModuleControlMatrix accentColor={accentColor} />
        </div>
      )}
    </div>
  );
};
