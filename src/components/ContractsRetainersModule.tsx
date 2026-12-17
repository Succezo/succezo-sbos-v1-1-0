import React, { useMemo, useState } from 'react';
import {
  FileSignature,
  Plus,
  Repeat,
  CheckCircle2,
  ArrowRight,
  GitBranch,
  AlertTriangle,
  Shield,
  Lock,
  Unlock,
  Eye,
  Edit3,
  History,
  CopyPlus,
  X,
  FileDiff,
} from 'lucide-react';
import {
  AgreementDrmPolicy,
  AgreementSignatureRecord,
  ProposalContractItem,
  ProposalDocType,
  RetainerSchedule,
} from '../types';
import { DataPortabilityBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson } from '../utils/dataPortability';
import {
  canonicalizeAgreementSealPayload,
  computeAgreementLineDiff,
  computeSha256Hex,
  createAgreementVersionSnapshot,
  isAgreementImmutable,
} from '../utils/enterpriseOpsEngine';
import { authorizedFetch } from '../utils/apiClient';
import { DualSignRole, SecureAgreementViewer } from './SecureAgreementViewer';
import { dispatchWorkspaceHandoff } from '../utils/workspaceFlowEngine';

interface ContractsRetainersModuleProps {
  tenantId: string;
  documents: ProposalContractItem[];
  retainers: RetainerSchedule[];
  onSaveDocument: (doc: ProposalContractItem) => Promise<void> | void;
  onSaveRetainer: (retainer: RetainerSchedule) => Promise<void> | void;
  onConvertToTaskOrInvoice?: (doc: ProposalContractItem, target: 'task' | 'invoice') => Promise<void> | void;
  onOpenConvertedTarget?: (targetTab: 'tasks' | 'billing') => void;
  accentColor?: string;
}

const formatINR = (val: number) => `₹${(Number(val) || 0).toLocaleString('en-IN')}`;

const DEFAULT_CLAUSES_TEMPLATE = `1. CONFIDENTIALITY & NON-DISCLOSURE: Recipient shall keep all commercial terms, pricing, source deliverables, and credentials strictly confidential.\n2. DELIVERABLES & ACCEPTANCE: Deliverables listed in Schedule A are subject to a 7-business-day written acceptance review.\n3. PAYMENT TERMS: Invoicing follows milestone acceptance, payable within 14 calendar days via NEFT/RTGS/UPI.\n4. INTELLECTUAL PROPERTY & DRM: Pre-execution drafts remain licensed strictly for internal evaluation and may not be redistributed.`;

const createDefaultDrmPolicy = (clientName: string): AgreementDrmPolicy => ({
  watermarkEnabled: true,
  watermarkText: `CONFIDENTIAL · ${clientName || 'COUNTERPARTY'} · DRM PROTECTED`,
  disableCopySelection: true,
  disablePrintExport: true,
  requirePasscode: false,
  passcode: '',
  expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
  maxViews: 25,
  viewCount: 0,
});

export const ContractsRetainersModule: React.FC<ContractsRetainersModuleProps> = ({
  tenantId,
  documents,
  retainers,
  onSaveDocument,
  onSaveRetainer,
  onConvertToTaskOrInvoice,
  onOpenConvertedTarget,
  accentColor = '#d97706',
}) => {
  const [subTab, setSubTab] = useState<'contracts' | 'retainers'>('contracts');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Dual Signing Modal / Inline State
  const [signingDocId, setSigningDocId] = useState<string | null>(null);
  const [signingRole, setSigningRole] = useState<'management' | 'counterparty'>('management');
  const [signerNameInput, setSignerNameInput] = useState('');
  const [signerEmailInput, setSignerEmailInput] = useState('');

  // Editable Pre-Sign Drawer / Inline Editor State
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editScope, setEditScope] = useState('');
  const [editClauses, setEditClauses] = useState('');
  const [editSubtotal, setEditSubtotal] = useState('');
  const [editGstRate, setEditGstRate] = useState(18);
  const [editChangeNote, setEditChangeNote] = useState('');
  const [editDrm, setEditDrm] = useState<AgreementDrmPolicy>(createDefaultDrmPolicy('Client'));

  // Version History & Diff Modal State
  const [diffDoc, setDiffDoc] = useState<ProposalContractItem | null>(null);
  const [compareVersionA, setCompareVersionA] = useState<number>(1);
  const [compareVersionB, setCompareVersionB] = useState<number>(1);

  // Secure Agreement Viewer Modal State (reactive via documents list)
  const [drmViewerDocId, setDrmViewerDocId] = useState<string | null>(null);
  const [drmViewerDefaultRole, setDrmViewerDefaultRole] = useState<DualSignRole>('management');
  const [sealVerificationResult, setSealVerificationResult] = useState<{
    docId: string;
    intact: boolean;
    digest: string;
  } | null>(null);

  const drmViewerDoc = useMemo(
    () => documents.find((d) => d.id === drmViewerDocId) || null,
    [documents, drmViewerDocId]
  );

  // New Document State
  const [docType, setDocType] = useState<ProposalDocType>('sow');
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [scopeSummary, setScopeSummary] = useState('');
  const [clausesText, setClausesText] = useState(DEFAULT_CLAUSES_TEMPLATE);
  const [subtotalINR, setSubtotalINR] = useState('');
  const [gstRatePercent, setGstRatePercent] = useState(18);
  const [validUntil, setValidUntil] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [draftDrmWatermark, setDraftDrmWatermark] = useState(true);
  const [draftDrmDisableCopyPrint, setDraftDrmDisableCopyPrint] = useState(true);
  const [draftDrmPasscode, setDraftDrmPasscode] = useState('');

  // New Retainer State
  const [retTitle, setRetTitle] = useState('');
  const [retClientName, setRetClientName] = useState('');
  const [retClientEmail, setRetClientEmail] = useState('');
  const [retAmountINR, setRetAmountINR] = useState('');
  const [retFrequency, setRetFrequency] = useState<RetainerSchedule['frequency']>('monthly');
  const [retNextDate, setRetNextDate] = useState(() => new Date().toISOString().slice(0, 10));

  const persistAgreementRecord = async (docItem: ProposalContractItem) => {
    await onSaveDocument(docItem);
    try {
      await authorizedFetch('/api/agreements', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify({ agreement: docItem }),
      });
    } catch {
      // Offline outbox in parent App.tsx handles durable local + Firestore sync
    }
  };

  const handleCreateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    const sub = Number(subtotalINR || 0);
    if (!title.trim() || !clientName.trim() || sub < 0) {
      setNotice({ type: 'err', text: 'Title, client name, and non-negative value are required.' });
      return;
    }
    const totalINR = Math.round(sub * (1 + gstRatePercent / 100));
    const now = new Date().toISOString();
    const deliverables = scopeSummary
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const drmPolicy: AgreementDrmPolicy = {
      watermarkEnabled: draftDrmWatermark,
      watermarkText: `CONFIDENTIAL · ${clientName.trim().toUpperCase()} · NO REDISTRIBUTION`,
      disableCopySelection: draftDrmDisableCopyPrint,
      disablePrintExport: draftDrmDisableCopyPrint,
      requirePasscode: Boolean(draftDrmPasscode.trim()),
      passcode: draftDrmPasscode.trim() || undefined,
      expiresAt: validUntil,
      maxViews: 50,
      viewCount: 0,
    };

    const docItem: ProposalContractItem = {
      id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      tenantId,
      docNumber: `${docType.toUpperCase().slice(0, 3)}-${String(documents.length + 1).padStart(4, '0')}`,
      docType,
      title: title.trim(),
      version: 1,
      clientName: clientName.trim(),
      clientEmail: clientEmail.trim(),
      scopeSummary: scopeSummary.trim() || 'Deliverables per agreed scope',
      deliverables,
      clausesText: clausesText.trim() || DEFAULT_CLAUSES_TEMPLATE,
      subtotalINR: sub,
      gstRatePercent,
      totalINR,
      billingCadence: 'one_time',
      validUntil,
      status: 'draft',
      signingStage: 'draft',
      drmPolicy,
      versionHistory: [],
      drmAccessLogs: [],
      createdAt: now,
      updatedAt: now,
    };
    docItem.versionHistory = [createAgreementVersionSnapshot(docItem, 'Workspace Admin', 'Initial v1 baseline draft')];

    await persistAgreementRecord(docItem);
    setTitle('');
    setClientName('');
    setClientEmail('');
    setScopeSummary('');
    setSubtotalINR('');
    setDraftDrmPasscode('');
    setNotice({
      type: 'ok',
      text: `Created DRM agreement ${docItem.docNumber} v1 (${formatINR(totalINR)} incl. GST).`,
    });
  };

  const openEditor = (docItem: ProposalContractItem) => {
    if (isAgreementImmutable(docItem)) {
      setNotice({
        type: 'err',
        text: `${docItem.docNumber} is dual-signed and cryptographically locked. Clone an Amendment copy to revise terms.`,
      });
      return;
    }
    setEditingDocId(docItem.id);
    setEditTitle(docItem.title);
    setEditScope(docItem.scopeSummary);
    setEditClauses(docItem.clausesText || docItem.scopeSummary || DEFAULT_CLAUSES_TEMPLATE);
    setEditSubtotal(String(docItem.subtotalINR));
    setEditGstRate(docItem.gstRatePercent);
    setEditChangeNote('');
    setEditDrm(docItem.drmPolicy || createDefaultDrmPolicy(docItem.clientName));
  };

  const handleSaveEditedRevision = async (docItem: ProposalContractItem) => {
    if (isAgreementImmutable(docItem)) {
      setNotice({ type: 'err', text: 'Cannot modify a sealed dual-signed agreement.' });
      return;
    }
    const nextSub = Math.max(0, Number(editSubtotal || 0));
    const nextTotal = Math.round(nextSub * (1 + editGstRate / 100));
    const nextVersion = (docItem.version || 1) + 1;
    const now = new Date().toISOString();

    const priorHistory =
      docItem.versionHistory && docItem.versionHistory.length > 0
        ? docItem.versionHistory
        : [createAgreementVersionSnapshot(docItem, 'Admin', `Baseline v${docItem.version}`)];

    const updatedDoc: ProposalContractItem = {
      ...docItem,
      title: editTitle.trim() || docItem.title,
      scopeSummary: editScope.trim() || docItem.scopeSummary,
      deliverables: editScope
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      clausesText: editClauses.trim() || docItem.clausesText,
      subtotalINR: nextSub,
      gstRatePercent: editGstRate,
      totalINR: nextTotal,
      version: nextVersion,
      drmPolicy: editDrm,
      // Any revision invalidates prior partial draft signatures until re-executed
      managementSignature: undefined,
      counterpartySignature: undefined,
      signingStage: 'draft',
      status: 'draft',
      updatedAt: now,
    };

    const newSnapshot = createAgreementVersionSnapshot(
      updatedDoc,
      'Workspace Admin',
      editChangeNote.trim() || `Pre-signature clause & commercial revision (v${nextVersion})`
    );
    updatedDoc.versionHistory = [...priorHistory, newSnapshot];

    await persistAgreementRecord(updatedDoc);
    setEditingDocId(null);
    setNotice({
      type: 'ok',
      text: `Saved ${updatedDoc.docNumber} v${nextVersion} with full revision snapshot.`,
    });
  };

  const handleRollbackVersion = async (docItem: ProposalContractItem, targetVersion: number) => {
    if (isAgreementImmutable(docItem)) {
      setNotice({ type: 'err', text: 'Locked contracts cannot roll back directly. Create an amendment.' });
      return;
    }
    const snap = docItem.versionHistory?.find((v) => v.version === targetVersion);
    if (!snap) return;
    const nextVersion = docItem.version + 1;
    const rolled: ProposalContractItem = {
      ...docItem,
      title: snap.title,
      scopeSummary: snap.scopeSummary,
      deliverables: [...snap.deliverables],
      clausesText: snap.clausesText,
      subtotalINR: snap.subtotalINR,
      gstRatePercent: snap.gstRatePercent,
      totalINR: snap.totalINR,
      version: nextVersion,
      managementSignature: undefined,
      counterpartySignature: undefined,
      signingStage: 'draft',
      status: 'draft',
      updatedAt: new Date().toISOString(),
    };
    rolled.versionHistory = [
      ...(docItem.versionHistory || []),
      createAgreementVersionSnapshot(rolled, 'Workspace Admin', `Rolled back terms to v${targetVersion} snapshot`),
    ];
    await persistAgreementRecord(rolled);
    setDiffDoc(rolled);
    setNotice({ type: 'ok', text: `Restored v${targetVersion} text into ${rolled.docNumber} v${nextVersion}.` });
  };

  const executeDualSignature = async (params: {
    docItem: ProposalContractItem;
    role: DualSignRole;
    signerName: string;
    signerEmail: string;
  }) => {
    const { docItem, role, signerName, signerEmail } = params;
    if (!signerName.trim()) {
      setNotice({ type: 'err', text: 'Authorized signer full name is required.' });
      return;
    }
    if (isAgreementImmutable(docItem)) {
      setNotice({ type: 'err', text: 'Agreement is already dual-signed and cryptographically sealed.' });
      return;
    }

    const signedAt = new Date().toISOString();
    const rawSigMaterial = `${docItem.id}:${docItem.docNumber}:v${docItem.version}:${role}:${signerName.trim()}:${signedAt}`;
    const sigDigest = await computeSha256Hex(rawSigMaterial);

    const signatureRecord: AgreementSignatureRecord = {
      signerName: signerName.trim(),
      signerEmail:
        signerEmail.trim() ||
        (role === 'counterparty' ? docItem.clientEmail : 'legal@succezo.internal'),
      signerRole: role,
      signedAt,
      deviceFingerprint:
        typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 64) : 'Verified-Browser',
      signatureHash: `sha256:${sigDigest.slice(0, 32)}`,
    };

    const nextDoc: ProposalContractItem = {
      ...docItem,
      managementSignature: role === 'management' ? signatureRecord : docItem.managementSignature,
      counterpartySignature: role === 'counterparty' ? signatureRecord : docItem.counterpartySignature,
      updatedAt: signedAt,
    };

    const hasMgmt = Boolean(nextDoc.managementSignature);
    const hasCp = Boolean(nextDoc.counterpartySignature);
    if (hasMgmt && hasCp) {
      const fullSeal = await computeSha256Hex(canonicalizeAgreementSealPayload(nextDoc));
      nextDoc.signingStage = 'dual_signed';
      nextDoc.status = 'signed';
      nextDoc.signedAt = signedAt;
      nextDoc.lockedAt = signedAt;
      nextDoc.signerName = `${nextDoc.managementSignature!.signerName} + ${nextDoc.counterpartySignature!.signerName}`;
      nextDoc.signatureVerificationHash = `sha256:${fullSeal.slice(0, 24)}`;
      nextDoc.drmExecutionSealHash = `sha256:${fullSeal}`;
    } else if (hasMgmt) {
      nextDoc.signingStage = 'management_signed';
      nextDoc.status = 'accepted';
    } else {
      nextDoc.signingStage = 'drm_locked';
      nextDoc.status = 'sent';
    }

    await onSaveDocument(nextDoc);
    try {
      await authorizedFetch(`/api/agreements/${docItem.id}/sign`, {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify({
          signerRole: role,
          signerName: signatureRecord.signerName,
          signerEmail: signatureRecord.signerEmail,
          deviceFingerprint: signatureRecord.deviceFingerprint,
          agreement: docItem,
        }),
      });
    } catch {
      // Offline outbox handles durable replay
    }

    setSigningDocId(null);
    setSignerNameInput('');
    setSignerEmailInput('');
    setNotice({
      type: 'ok',
      text:
        hasMgmt && hasCp
          ? `${docItem.docNumber} v${docItem.version} DUAL-SIGNED & DRM SEALED (${nextDoc.signatureVerificationHash}). Editing locked.`
          : `${role === 'management' ? 'Admin / Management' : 'Client Counterparty'} signature recorded for ${docItem.docNumber}. Awaiting second signature.`,
    });
  };

  const handleSignDocument = async (docItem: ProposalContractItem) => {
    await executeDualSignature({
      docItem,
      role: signingRole,
      signerName: signerNameInput,
      signerEmail: signerEmailInput,
    });
  };

  const handleCloneAmendment = async (lockedDoc: ProposalContractItem) => {
    const now = new Date().toISOString();
    const amended: ProposalContractItem = {
      ...lockedDoc,
      id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      docNumber: `${lockedDoc.docNumber}-AMD-${(lockedDoc.version || 1) + 1}`,
      title: `${lockedDoc.title} (Amendment)`,
      version: (lockedDoc.version || 1) + 1,
      status: 'draft',
      signingStage: 'draft',
      parentAgreementId: lockedDoc.id,
      managementSignature: undefined,
      counterpartySignature: undefined,
      signedAt: undefined,
      signerName: undefined,
      signatureVerificationHash: undefined,
      drmExecutionSealHash: undefined,
      lockedAt: undefined,
      createdAt: now,
      updatedAt: now,
    };
    amended.versionHistory = [
      createAgreementVersionSnapshot(amended, 'Workspace Admin', `Amendment cloned from locked ${lockedDoc.docNumber} v${lockedDoc.version}`),
    ];
    await persistAgreementRecord(amended);
    setNotice({ type: 'ok', text: `Created editable Amendment ${amended.docNumber} from sealed contract.` });
  };

  const handleVerifyIntegritySeal = async (docItem: ProposalContractItem) => {
    const expected = `sha256:${await computeSha256Hex(canonicalizeAgreementSealPayload(docItem))}`;
    const intact = Boolean(docItem.drmExecutionSealHash && docItem.drmExecutionSealHash === expected);
    setSealVerificationResult({
      docId: docItem.id,
      intact,
      digest: expected.slice(0, 32),
    });
  };

  const handleOpenDrmReader = async (docItem: ProposalContractItem, defaultRole: DualSignRole = 'management') => {
    const nextCount = (docItem.drmPolicy?.viewCount || 0) + 1;
    const accessLog = {
      id: `drm-${Date.now().toString(36)}`,
      viewerLabel: defaultRole === 'management' ? 'Admin Reviewer' : docItem.clientName || 'Client Viewer',
      ipAddress: 'Session-Verified',
      viewedAt: new Date().toISOString(),
      watermarkStamp: docItem.drmPolicy?.watermarkText || `CONFIDENTIAL · ${docItem.docNumber}`,
    };
    const updated: ProposalContractItem = {
      ...docItem,
      drmPolicy: docItem.drmPolicy
        ? { ...docItem.drmPolicy, viewCount: nextCount }
        : { ...createDefaultDrmPolicy(docItem.clientName), viewCount: nextCount },
      drmAccessLogs: [accessLog, ...(docItem.drmAccessLogs || [])].slice(0, 20),
    };
    if (!isAgreementImmutable(docItem)) {
      await persistAgreementRecord(updated);
    }
    setDrmViewerDefaultRole(defaultRole);
    setDrmViewerDocId(docItem.id);
  };

  const handleLogBlockedSecurityEvent = async (
    docItem: ProposalContractItem,
    event: 'copy' | 'print' | 'context_menu'
  ) => {
    if (isAgreementImmutable(docItem)) return;
    const securityLog = {
      id: `drm-sec-${Date.now().toString(36)}`,
      viewerLabel: docItem.clientName || 'Session Viewer',
      ipAddress: 'Session-Verified',
      viewedAt: new Date().toISOString(),
      watermarkStamp: docItem.drmPolicy?.watermarkText || docItem.docNumber,
      blockedActionAttempt: event,
    };
    const updated: ProposalContractItem = {
      ...docItem,
      drmAccessLogs: [securityLog, ...(docItem.drmAccessLogs || [])].slice(0, 20),
    };
    await persistAgreementRecord(updated);
  };

  const handleCreateRetainer = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(retAmountINR || 0);
    if (!retTitle.trim() || !retClientName.trim() || amt <= 0) {
      setNotice({ type: 'err', text: 'Retainer title, client, and positive amount are required.' });
      return;
    }
    const item: RetainerSchedule = {
      id: `ret-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      tenantId,
      title: retTitle.trim(),
      clientName: retClientName.trim(),
      clientEmail: retClientEmail.trim(),
      amountINR: amt,
      gstRatePercent: 18,
      frequency: retFrequency,
      nextBillingDate: retNextDate,
      autoGenerateInvoice: true,
      status: 'active',
      renewalReminderDays: 7,
    };
    await onSaveRetainer(item);
    setRetTitle('');
    setRetClientName('');
    setRetClientEmail('');
    setRetAmountINR('');
    setNotice({
      type: 'ok',
      text: `Activated recurring retainer "${item.title}" (${formatINR(item.amountINR)} / ${item.frequency}).`,
    });
  };

  const diffLines = useMemo(() => {
    if (!diffDoc?.versionHistory || diffDoc.versionHistory.length === 0) return [];
    const snapA = diffDoc.versionHistory.find((v) => v.version === compareVersionA);
    const snapB = diffDoc.versionHistory.find((v) => v.version === compareVersionB);
    const textA = snapA ? `${snapA.clausesText}\n\n[Total INR: ${snapA.totalINR}]` : '';
    const textB = snapB
      ? `${snapB.clausesText}\n\n[Total INR: ${snapB.totalINR}]`
      : `${diffDoc.clausesText || diffDoc.scopeSummary}\n\n[Total INR: ${diffDoc.totalINR}]`;
    return computeAgreementLineDiff(textA, textB);
  }, [diffDoc, compareVersionA, compareVersionB]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <FileSignature className="w-5 h-5" style={{ color: accentColor }} />
            <h2 className="text-lg font-bold text-neutral-950 dark:text-neutral-100">
              DRM Agreements, Version Control, Dual Signing &amp; Retainers
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Draft editable clauses with version snapshots &amp; redline diffing, enforce dynamic DRM watermark + anti-copy/print controls, and lock agreements with sequential Management + Counterparty SHA-256 execution seals.
          </p>
        </div>

        <DataPortabilityBar
          label="Contracts & Retainers"
          count={documents.length + retainers.length}
          onExportCsv={() =>
            exportToCsv('succezo-proposals-contracts', documents, [
              { key: 'docNumber', label: 'Doc #' },
              { key: 'docType', label: 'Type' },
              { key: 'title', label: 'Title' },
              { key: 'version', label: 'Version' },
              { key: 'clientName', label: 'Client' },
              { key: 'totalINR', label: 'Total INR' },
              { key: 'status', label: 'Status' },
              { key: 'drmExecutionSealHash', label: 'DRM Seal Hash' },
            ])
          }
          onExportJson={() => exportToJson('succezo-contracts-retainers', { documents, retainers })}
          compact
        />
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg text-xs border flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-2 text-xs">
        <button
          type="button"
          onClick={() => setSubTab('contracts')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer whitespace-nowrap shrink-0 ${
            subTab === 'contracts'
              ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <FileSignature className="w-3.5 h-3.5" />
          <span>DRM Agreements &amp; Proposals ({documents.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('retainers')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer whitespace-nowrap shrink-0 ${
            subTab === 'retainers'
              ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <Repeat className="w-3.5 h-3.5" />
          <span>Recurring Retainers ({retainers.length})</span>
        </button>
      </div>

      {subTab === 'contracts' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateDocument}
            className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                <span>Create DRM-Protected Agreement / SOW / NDA</span>
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftDrmWatermark}
                    onChange={(e) => setDraftDrmWatermark(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Dynamic Watermark</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftDrmDisableCopyPrint}
                    onChange={(e) => setDraftDrmDisableCopyPrint(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Anti-Copy &amp; Print Block</span>
                </label>
                <input
                  type="text"
                  value={draftDrmPasscode}
                  onChange={(e) => setDraftDrmPasscode(e.target.value)}
                  placeholder="Optional Viewer PIN"
                  className="w-36 px-2 py-1 rounded bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as ProposalDocType)}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
              >
                <option value="sow">Statement of Work (SOW)</option>
                <option value="nda">Mutual NDA</option>
                <option value="retainer_agreement">Retainer Agreement</option>
                <option value="proposal">Proposal</option>
                <option value="quotation">Formal Quotation</option>
              </select>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Agreement Title *"
                className="md:col-span-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
              />
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Counterparty Legal Name *"
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
              />
              <input
                type="email"
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="Counterparty Signer Email"
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min="0"
                  value={subtotalINR}
                  onChange={(e) => setSubtotalINR(e.target.value)}
                  placeholder="Value ₹"
                  className="col-span-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums"
                />
                <select
                  value={gstRatePercent}
                  onChange={(e) => setGstRatePercent(Number(e.target.value))}
                  className="px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono"
                >
                  {[0, 5, 12, 18].map((r) => (
                    <option key={r} value={r}>
                      {r}% GST
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={scopeSummary}
                onChange={(e) => setScopeSummary(e.target.value)}
                placeholder="Key deliverables / milestones (one per line)"
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
              />
              <textarea
                rows={2}
                value={clausesText}
                onChange={(e) => setClausesText(e.target.value)}
                placeholder="Editable Agreement Legal Clauses & Covenants"
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono text-[11px]"
              />
              <div className="flex flex-col justify-between gap-2">
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono"
                />
                <button
                  type="submit"
                  style={{ backgroundColor: accentColor }}
                  className="px-4 py-2 rounded-lg font-semibold text-neutral-950 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Create DRM Agreement v1
                </button>
              </div>
            </div>
          </form>

          <div className="space-y-3">
            {documents.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 text-xs text-neutral-500">
                No agreements yet. Create your first DRM-protected NDA, SOW, or Retainer Agreement above.
              </div>
            ) : (
              documents.map((docItem) => {
                const locked = isAgreementImmutable(docItem);
                const mgmtSigned = Boolean(docItem.managementSignature);
                const cpSigned = Boolean(docItem.counterpartySignature);
                const versionsCount = docItem.versionHistory?.length || 1;
                const verifyInfo = sealVerificationResult?.docId === docItem.id ? sealVerificationResult : null;

                return (
                  <div
                    key={docItem.id}
                    className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-neutral-950 dark:text-white">{docItem.docNumber}</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                          v{docItem.version} · {versionsCount} rev
                        </span>
                        <span className="font-semibold text-sm text-neutral-950 dark:text-neutral-100">{docItem.title}</span>
                        {locked ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-mono text-[10px]">
                            <Lock className="w-3 h-3" /> Dual-Signed DRM Locked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-mono text-[10px]">
                            <Unlock className="w-3 h-3" /> Editable Pre-Sign
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 font-mono">
                        <span className="font-bold tabular-nums text-neutral-950 dark:text-white">
                          {formatINR(docItem.totalINR)}
                        </span>
                        <span className="text-[10px] uppercase text-neutral-500">
                          {docItem.signingStage || docItem.status}
                        </span>
                      </div>
                    </div>

                    <div className="text-neutral-600 dark:text-neutral-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>
                        Counterparty: <strong className="text-neutral-900 dark:text-neutral-200">{docItem.clientName}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Valid Until: <span className="font-mono tabular-nums">{docItem.validUntil}</span>
                      </span>
                      <span>·</span>
                      <span className="font-mono text-[11px]">
                        DRM: {docItem.drmPolicy?.watermarkEnabled !== false ? 'Watermarked' : 'Standard'}
                        {docItem.drmPolicy?.disableCopySelection ? ' / No-Copy' : ''}
                        {docItem.drmPolicy?.disablePrintExport ? ' / No-Print' : ''}
                        {docItem.drmPolicy?.requirePasscode ? ' / PIN-Gated' : ''}
                      </span>
                      {docItem.drmPolicy && (
                        <>
                          <span>·</span>
                          <span className="font-mono tabular-nums">{docItem.drmPolicy.viewCount || 0} DRM views</span>
                        </>
                      )}
                    </div>

                    {/* Dual Signature Matrix */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 font-mono text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-neutral-600 dark:text-neutral-400">1. Management Sign:</span>
                        {mgmtSigned ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold truncate">
                            {docItem.managementSignature!.signerName} ({docItem.managementSignature!.signatureHash.slice(0, 14)}...)
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400">Pending</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-neutral-600 dark:text-neutral-400">2. Counterparty Sign:</span>
                        {cpSigned ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold truncate">
                            {docItem.counterpartySignature!.signerName} ({docItem.counterpartySignature!.signatureHash.slice(0, 14)}...)
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400">Pending</span>
                        )}
                      </div>
                    </div>

                    {docItem.drmExecutionSealHash && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 font-mono text-[10px] text-emerald-800 dark:text-emerald-300">
                        <span>Execution Seal: {docItem.drmExecutionSealHash}</span>
                        <button
                          type="button"
                          onClick={() => handleVerifyIntegritySeal(docItem)}
                          className="underline font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Verify Seal Integrity
                        </button>
                      </div>
                    )}

                    {verifyInfo && (
                      <div
                        className={`px-2.5 py-1.5 rounded border font-mono text-[11px] ${
                          verifyInfo.intact
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 text-rose-800 dark:text-rose-300'
                        }`}
                      >
                        {verifyInfo.intact
                          ? `SEAL VERIFIED INTACT · SHA-256 Digest ${verifyInfo.digest}... matches immutable payload.`
                          : `SEAL MISMATCH · Canonical payload modified after sealing!`}
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenDrmReader(docItem, 'management')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Secure Agreement Viewer</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDiffDoc(docItem);
                          const hist = docItem.versionHistory || [];
                          setCompareVersionA(hist[0]?.version || 1);
                          setCompareVersionB(docItem.version);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Versions &amp; Diff ({versionsCount})</span>
                      </button>

                      {!locked && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditor(docItem)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Clauses &amp; DRM</span>
                          </button>

                          {!mgmtSigned && (
                            <button
                              type="button"
                              onClick={() => {
                                setSigningDocId(docItem.id);
                                setSigningRole('management');
                                setSignerNameInput('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Shield className="w-3.5 h-3.5" />
                              <span>Management Countersign</span>
                            </button>
                          )}

                          {!cpSigned && (
                            <button
                              type="button"
                              onClick={() => {
                                setSigningDocId(docItem.id);
                                setSigningRole('counterparty');
                                setSignerNameInput(docItem.clientName);
                                setSignerEmailInput(docItem.clientEmail);
                              }}
                              style={{ backgroundColor: accentColor }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-neutral-950 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <FileSignature className="w-3.5 h-3.5" />
                              <span>Counterparty Sign-Off</span>
                            </button>
                          )}
                        </>
                      )}

                      {locked && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCloneAmendment(docItem)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-400 text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                            <span>Clone v{docItem.version + 1} Amendment</span>
                          </button>
                          {onConvertToTaskOrInvoice && (
                            <>
                              <button
                                type="button"
                                data-testid="contract-convert-task-btn"
                                onClick={async () => {
                                  await onConvertToTaskOrInvoice(docItem, 'task');
                                  dispatchWorkspaceHandoff({
                                    kind: 'task_from_proposal',
                                    sourceTab: 'contracts',
                                    targetTab: 'tasks',
                                    customerName: docItem.clientName,
                                    customerEmail: docItem.clientEmail,
                                    customerCompany: docItem.clientName,
                                    title: docItem.title,
                                    description: docItem.scopeSummary,
                                    amountINR: docItem.subtotalINR,
                                  });
                                  onOpenConvertedTarget?.('tasks');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                                <span>Convert to Task</span>
                              </button>
                              <button
                                type="button"
                                data-testid="contract-convert-invoice-btn"
                                onClick={async () => {
                                  await onConvertToTaskOrInvoice(docItem, 'invoice');
                                  dispatchWorkspaceHandoff({
                                    kind: 'invoice_from_proposal',
                                    sourceTab: 'contracts',
                                    targetTab: 'billing',
                                    customerName: docItem.clientName,
                                    customerEmail: docItem.clientEmail,
                                    customerCompany: docItem.clientName,
                                    title: docItem.title,
                                    amountINR: docItem.subtotalINR,
                                  });
                                  onOpenConvertedTarget?.('billing');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-400 text-emerald-700 dark:text-emerald-400 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <ArrowRight className="w-3.5 h-3.5" />
                                <span>Post Receivable &amp; Invoice</span>
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>

                    {/* Inline Dual-Signing Capture */}
                    {signingDocId === docItem.id && !locked && (
                      <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold uppercase text-[11px]">
                            Record {signingRole === 'management' ? 'Management Countersignature' : 'Counterparty Execution Signature'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSigningDocId(null)}
                            className="text-neutral-500 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={signerNameInput}
                            onChange={(e) => setSignerNameInput(e.target.value)}
                            placeholder="Authorized Signatory Full Name *"
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
                          />
                          <input
                            type="email"
                            value={signerEmailInput}
                            onChange={(e) => setSignerEmailInput(e.target.value)}
                            placeholder="Signatory Email"
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
                          />
                          <button
                            type="button"
                            onClick={() => handleSignDocument(docItem)}
                            style={{ backgroundColor: accentColor }}
                            className="px-3 py-1.5 rounded-lg font-semibold text-neutral-950 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Verify &amp; Apply SHA-256 Seal
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Pre-Signature Editor & DRM Policy Config */}
                    {editingDocId === docItem.id && !locked && (
                      <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold uppercase text-[11px]">
                            Edit Agreement Terms (Creates New Revision Snapshot v{docItem.version + 1})
                          </span>
                          <button type="button" onClick={() => setEditingDocId(null)} className="text-neutral-500 cursor-pointer">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            placeholder="Agreement Title"
                            className="md:col-span-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
                          />
                          <div className="flex gap-2">
                            <input
                              type="number"
                              value={editSubtotal}
                              onChange={(e) => setEditSubtotal(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono"
                            />
                            <select
                              value={editGstRate}
                              onChange={(e) => setEditGstRate(Number(e.target.value))}
                              className="px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono"
                            >
                              {[0, 5, 12, 18].map((r) => (
                                <option key={r} value={r}>
                                  {r}%
                                </option>
                              ))}
                            </select>
                          </div>
                          <textarea
                            rows={2}
                            value={editScope}
                            onChange={(e) => setEditScope(e.target.value)}
                            placeholder="Deliverables"
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
                          />
                          <textarea
                            rows={3}
                            value={editClauses}
                            onChange={(e) => setEditClauses(e.target.value)}
                            placeholder="Full Legal Clauses"
                            className="md:col-span-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono text-[11px]"
                          />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 items-center pt-1 border-t border-neutral-200 dark:border-neutral-800">
                          <input
                            type="text"
                            value={editDrm.watermarkText}
                            onChange={(e) => setEditDrm({ ...editDrm, watermarkText: e.target.value })}
                            placeholder="Watermark overlay text"
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono text-[11px]"
                          />
                          <input
                            type="text"
                            value={editChangeNote}
                            onChange={(e) => setEditChangeNote(e.target.value)}
                            placeholder="Revision summary note (e.g. Updated payment schedule)"
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
                          />
                          <div className="flex items-center justify-end gap-3">
                            <label className="flex items-center gap-1 font-mono text-[11px] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editDrm.disablePrintExport}
                                onChange={(e) =>
                                  setEditDrm({
                                    ...editDrm,
                                    disablePrintExport: e.target.checked,
                                    disableCopySelection: e.target.checked,
                                  })
                                }
                              />
                              <span>Strict DRM</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => handleSaveEditedRevision(docItem)}
                              style={{ backgroundColor: accentColor }}
                              className="px-3 py-1.5 rounded-lg font-semibold text-neutral-950 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Save v{docItem.version + 1} Snapshot
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateRetainer}
            className="grid grid-cols-1 md:grid-cols-6 gap-3 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 text-xs"
          >
            <input
              type="text"
              required
              value={retTitle}
              onChange={(e) => setRetTitle(e.target.value)}
              placeholder="Retainer Title *"
              className="md:col-span-2 px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
            />
            <input
              type="text"
              required
              value={retClientName}
              onChange={(e) => setRetClientName(e.target.value)}
              placeholder="Client Name *"
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
            />
            <input
              type="number"
              required
              min="1"
              value={retAmountINR}
              onChange={(e) => setRetAmountINR(e.target.value)}
              placeholder="Amount ₹"
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums"
            />
            <select
              value={retFrequency}
              onChange={(e) => setRetFrequency(e.target.value as any)}
              className="px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
            >
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="annual">Annual</option>
            </select>
            <div className="flex gap-2">
              <input
                type="date"
                value={retNextDate}
                onChange={(e) => setRetNextDate(e.target.value)}
                className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono"
              />
              <button
                type="submit"
                style={{ backgroundColor: accentColor }}
                className="px-3 py-1.5 rounded-lg font-semibold text-neutral-950 cursor-pointer whitespace-nowrap shrink-0"
              >
                Add
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {retainers.length === 0 ? (
              <div className="md:col-span-2 p-8 text-center rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 text-xs text-neutral-500">
                No recurring retainer schedules configured yet.
              </div>
            ) : (
              retainers.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm">{r.title}</div>
                    <div className="text-neutral-600 dark:text-neutral-400">
                      {r.clientName} · <span className="font-mono uppercase">{r.frequency}</span> · Next:{' '}
                      <span className="font-mono">{r.nextBillingDate}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold tabular-nums">{formatINR(r.amountINR)}</div>
                    <button
                      type="button"
                      onClick={() => onSaveRetainer({ ...r, status: r.status === 'active' ? 'paused' : 'active' })}
                      className="text-[11px] underline text-neutral-600 dark:text-neutral-400 cursor-pointer"
                    >
                      {r.status === 'active' ? 'Pause' : 'Resume'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Modal: Version History & Side-by-Side Redline Diff */}
      {diffDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <FileDiff className="w-4 h-4" style={{ color: accentColor }} />
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                  Version History &amp; Redline Diff · {diffDoc.docNumber}
                </h3>
              </div>
              <button type="button" onClick={() => setDiffDoc(null)} className="text-neutral-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="font-mono text-[11px]">
                  Base Version:
                  <select
                    value={compareVersionA}
                    onChange={(e) => setCompareVersionA(Number(e.target.value))}
                    className="ml-2 px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
                  >
                    {(diffDoc.versionHistory || []).map((v) => (
                      <option key={v.version} value={v.version}>
                        v{v.version} ({v.savedAt.slice(0, 10)})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="font-mono text-[11px]">
                  Target Version:
                  <select
                    value={compareVersionB}
                    onChange={(e) => setCompareVersionB(Number(e.target.value))}
                    className="ml-2 px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
                  >
                    {(diffDoc.versionHistory || []).map((v) => (
                      <option key={v.version} value={v.version}>
                        v{v.version} ({v.savedAt.slice(0, 10)})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 overflow-hidden font-mono text-[11px]">
                {diffLines.map((line, i) => (
                  <div
                    key={i}
                    className={`px-3 py-1 border-b border-neutral-100 dark:border-neutral-900 flex gap-3 ${
                      line.kind === 'added'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                        : line.kind === 'removed'
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 line-through'
                          : 'text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    <span className="w-6 shrink-0 text-neutral-400 select-none">
                      {line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' '}
                    </span>
                    <span className="whitespace-pre-wrap">{line.text}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="font-mono text-[11px] uppercase font-bold text-neutral-500">Revision Timeline</div>
                {(diffDoc.versionHistory || []).map((snap) => (
                  <div
                    key={snap.version}
                    className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-bold">v{snap.version}</span> · {snap.changeNote} ·{' '}
                      <span className="font-mono tabular-nums">{formatINR(snap.totalINR)}</span>
                    </div>
                    {!isAgreementImmutable(diffDoc) && snap.version !== diffDoc.version && (
                      <button
                        type="button"
                        onClick={() => handleRollbackVersion(diffDoc, snap.version)}
                        className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 font-mono text-[10px] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Rollback to v{snap.version}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Standalone Secure Agreement Viewer (Dynamic Watermark + Admin & Client Dual Sign-Off) */}
      {drmViewerDoc && (
        <SecureAgreementViewer
          document={drmViewerDoc}
          defaultRole={drmViewerDefaultRole}
          accentColor={accentColor}
          onAuthorizeSign={executeDualSignature}
          onLogSecurityEvent={handleLogBlockedSecurityEvent}
          onClose={() => setDrmViewerDocId(null)}
        />
      )}
    </div>
  );
};
