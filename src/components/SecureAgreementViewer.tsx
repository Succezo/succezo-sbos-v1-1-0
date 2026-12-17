import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileSignature,
  Lock,
  ShieldCheck,
  ShieldAlert,
  Unlock,
  X,
} from 'lucide-react';
import {
  AgreementSignatureRecord,
  ProposalContractItem,
} from '../types';
import {
  canonicalizeAgreementSealPayload,
  computeSha256Hex,
  isAgreementImmutable,
} from '../utils/enterpriseOpsEngine';

export type DualSignRole = 'management' | 'counterparty';

export interface SecureAgreementViewerProps {
  document: ProposalContractItem;
  defaultRole?: DualSignRole;
  accentColor?: string;
  onAuthorizeSign: (params: {
    docItem: ProposalContractItem;
    role: DualSignRole;
    signerName: string;
    signerEmail: string;
  }) => Promise<void> | void;
  onLogSecurityEvent?: (
    docItem: ProposalContractItem,
    event: 'copy' | 'print' | 'context_menu'
  ) => Promise<void> | void;
  onClose: () => void;
}

const formatINR = (val: number) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const formatSigShort = (sig?: AgreementSignatureRecord) =>
  sig ? `${sig.signatureHash.slice(0, 18)}...` : '';

export const SecureAgreementViewer: React.FC<SecureAgreementViewerProps> = ({
  document,
  defaultRole = 'management',
  accentColor = '#d97706',
  onAuthorizeSign,
  onLogSecurityEvent,
  onClose,
}) => {
  const [passcodeInput, setPasscodeInput] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(() => !document.drmPolicy?.requirePasscode);

  // Dynamic watermark controls
  const [viewerPersona, setViewerPersona] = useState<'Admin' | 'Client'>(
    defaultRole === 'management' ? 'Admin' : 'Client'
  );
  const [watermarkDensity, setWatermarkDensity] = useState<'subtle' | 'standard' | 'strong'>('standard');
  const [drmAlert, setDrmAlert] = useState<string | null>(null);

  // Dual-Signature Workflow state (Admin + Client)
  const [activeSignRole, setActiveSignRole] = useState<DualSignRole>(() => {
    if (!document.managementSignature) return 'management';
    if (!document.counterpartySignature) return 'counterparty';
    return defaultRole;
  });
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('legal@succezo.internal');
  const [adminConsent, setAdminConsent] = useState(false);

  const [clientName, setClientName] = useState(document.clientName || '');
  const [clientEmail, setClientEmail] = useState(document.clientEmail || '');
  const [clientConsent, setClientConsent] = useState(false);

  const [isSubmittingSign, setIsSubmittingSign] = useState(false);
  const [sealCheck, setSealCheck] = useState<{ intact: boolean; digest: string } | null>(null);

  const locked = isAgreementImmutable(document);
  const mgmtSig = document.managementSignature;
  const clientSig = document.counterpartySignature;

  const watermarkEnabled = document.drmPolicy?.watermarkEnabled !== false;
  const disableCopy = document.drmPolicy?.disableCopySelection !== false;
  const disablePrint = document.drmPolicy?.disablePrintExport !== false;

  const watermarkStampText = useMemo(() => {
    const base =
      document.drmPolicy?.watermarkText ||
      `CONFIDENTIAL · ${document.clientName.toUpperCase()}`;
    const personaTag =
      viewerPersona === 'Admin'
        ? 'ADMIN PREVIEW'
        : `CLIENT · ${(document.clientName || 'COUNTERPARTY').toUpperCase()}`;
    return `${base} · ${document.docNumber} v${document.version} · ${personaTag}`;
  }, [document, viewerPersona]);

  const watermarkOpacityClass =
    watermarkDensity === 'subtle'
      ? 'opacity-10'
      : watermarkDensity === 'strong'
        ? 'opacity-25'
        : 'opacity-15';

  const triggerBlockedEvent = (kind: 'copy' | 'print' | 'context_menu', message: string) => {
    setDrmAlert(message);
    if (onLogSecurityEvent) {
      void onLogSecurityEvent(document, kind);
    }
  };

  const handleSignSubmit = async (e: React.FormEvent, role: DualSignRole) => {
    e.preventDefault();
    if (locked) {
      setDrmAlert('Agreement is dual-signed and sealed. Further modifications are locked.');
      return;
    }

    const name = role === 'management' ? adminName.trim() : clientName.trim();
    const email = role === 'management' ? adminEmail.trim() : clientEmail.trim();
    const consented = role === 'management' ? adminConsent : clientConsent;

    if (!name) {
      setDrmAlert(
        `Please enter the authorized ${role === 'management' ? 'Admin' : 'Client'} signatory full name.`
      );
      return;
    }
    if (!consented) {
      setDrmAlert(
        `Please confirm the legal authorization attestation checkbox for ${
          role === 'management' ? 'Admin' : 'Client'
        } signature.`
      );
      return;
    }

    setIsSubmittingSign(true);
    setDrmAlert(null);
    try {
      await onAuthorizeSign({
        docItem: document,
        role,
        signerName: name,
        signerEmail: email,
      });
      if (role === 'management') {
        setAdminConsent(false);
        if (!clientSig) setActiveSignRole('counterparty');
      } else {
        setClientConsent(false);
        if (!mgmtSig) setActiveSignRole('management');
      }
    } finally {
      setIsSubmittingSign(false);
    }
  };

  const handleVerifyExecutionSeal = async () => {
    const recomputed = `sha256:${await computeSha256Hex(canonicalizeAgreementSealPayload(document))}`;
    const intact = Boolean(
      document.drmExecutionSealHash && document.drmExecutionSealHash === recomputed
    );
    setSealCheck({ intact, digest: recomputed });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Secure Agreement Viewer — ${document.docNumber}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm"
    >
      <div className="hidden drm-print-blocked-notice">
        DRM PROTECTED AGREEMENT · PRINTING AND EXPORT ARE RESTRICTED
      </div>

      <div
        onCopy={(e) => {
          if (disableCopy) {
            e.preventDefault();
            triggerBlockedEvent(
              'copy',
              'Clipboard copy blocked by DRM policy on protected contract clauses.'
            );
          }
        }}
        onCut={(e) => {
          if (disableCopy) {
            e.preventDefault();
            triggerBlockedEvent('copy', 'Cut operation blocked by DRM policy.');
          }
        }}
        onContextMenu={(e) => {
          if (disableCopy) {
            e.preventDefault();
            triggerBlockedEvent(
              'context_menu',
              'Context menu disabled to protect confidential agreement terms.'
            );
          }
        }}
        className={`relative w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100 shadow-2xl ${
          disablePrint ? 'drm-protected-reader' : ''
        } ${disableCopy ? 'select-none' : ''}`}
      >
        {/* Top Bar Contract */}
        <header className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <h2 className="text-sm font-bold tracking-tight whitespace-nowrap truncate">
              Secure Agreement Viewer · {document.docNumber} v{document.version}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {/* Dynamic Watermark Viewer Switch */}
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-neutral-200/70 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setViewerPersona('Admin')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  viewerPersona === 'Admin'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                Admin Stamp
              </button>
              <button
                type="button"
                onClick={() => setViewerPersona('Client')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  viewerPersona === 'Client'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                Client Stamp
              </button>
            </div>

            <select
              aria-label="Watermark Opacity"
              value={watermarkDensity}
              onChange={(e) => setWatermarkDensity(e.target.value as 'subtle' | 'standard' | 'strong')}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-[11px] font-mono cursor-pointer"
            >
              <option value="subtle">Watermark: Subtle</option>
              <option value="standard">Watermark: Standard</option>
              <option value="strong">Watermark: High</option>
            </select>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Secure Agreement Viewer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        </header>

        {drmAlert && (
          <div className="px-5 py-2.5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{drmAlert}</span>
            </div>
            <button
              type="button"
              onClick={() => setDrmAlert(null)}
              className="text-rose-700 dark:text-rose-300 underline text-[11px] cursor-pointer whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Passcode Gate or Split Document + Dual-Sign Workspace */}
        {document.drmPolicy?.requirePasscode && !isUnlocked ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="w-full max-w-md p-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 text-center space-y-4">
              <Lock className="w-7 h-7 mx-auto text-amber-600 dark:text-amber-400" />
              <div className="space-y-1">
                <h3 className="text-base font-bold">Passcode Required to Open Contract</h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  Enter the viewer PIN configured for {document.docNumber} to decrypt and watermark this session.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Enter Viewer PIN"
                  className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (passcodeInput === (document.drmPolicy?.passcode || '')) {
                      setIsUnlocked(true);
                      setDrmAlert(null);
                    } else {
                      setDrmAlert('Incorrect viewer PIN.');
                    }
                  }}
                  style={{ backgroundColor: accentColor }}
                  className="px-4 py-2 rounded-lg font-semibold text-neutral-950 text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  Unlock Viewer
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 dark:divide-neutral-800">
            {/* Left 7 Cols: Watermarked Contract Sheet */}
            <div className="lg:col-span-7 relative p-6 sm:p-8 overflow-y-auto bg-neutral-50/70 dark:bg-neutral-950">
              {/* Dynamic Tiled Watermark Layer */}
              {watermarkEnabled && (
                <div
                  aria-hidden="true"
                  data-testid="dynamic-document-watermark"
                  className={`pointer-events-none absolute inset-0 z-10 overflow-hidden grid grid-cols-2 gap-y-16 gap-x-10 p-6 -rotate-12 ${watermarkOpacityClass}`}
                >
                  {Array.from({ length: 10 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col items-center justify-center text-center font-mono text-[11px] font-semibold tracking-wider uppercase text-neutral-700 dark:text-neutral-300 leading-snug"
                    >
                      <span>{watermarkStampText}</span>
                      <span className="text-[9px] tabular-nums">
                        {new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Contract Document Content */}
              <article className="relative z-20 max-w-2xl mx-auto space-y-6 text-xs sm:text-sm">
                <div className="pb-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-neutral-500">
                      {document.docNumber} · Version {document.version} · {document.docType.toUpperCase()}
                    </div>
                    <h1 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
                      {document.title}
                    </h1>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      Between Workspace Management and{' '}
                      <strong className="text-neutral-900 dark:text-neutral-100">{document.clientName}</strong>
                      {document.clientEmail ? ` · ${document.clientEmail}` : ''}
                    </p>
                  </div>

                  <div className="text-right font-mono tabular-nums space-y-0.5">
                    <div className="text-lg font-bold text-neutral-950 dark:text-white">
                      {formatINR(document.totalINR)}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      Subtotal {formatINR(document.subtotalINR)} + {document.gstRatePercent}% GST
                    </div>
                    <div className="text-[11px] text-neutral-500">Valid until {document.validUntil}</div>
                  </div>
                </div>

                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    01. Scope &amp; Deliverables
                  </h3>
                  <div className="py-3 border-y border-neutral-200 dark:border-neutral-800 text-xs leading-relaxed whitespace-pre-wrap text-neutral-800 dark:text-neutral-200">
                    {document.deliverables && document.deliverables.length > 0
                      ? document.deliverables.map((d, i) => `${i + 1}. ${d}`).join('\n')
                      : document.scopeSummary}
                  </div>
                </section>

                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    02. Commercial Covenants &amp; Legal Clauses
                  </h3>
                  <div className="font-mono text-xs leading-relaxed whitespace-pre-wrap text-neutral-800 dark:text-neutral-200 py-2">
                    {document.clausesText || document.scopeSummary}
                  </div>
                </section>

                {/* Embedded Execution Signature Block inside Document */}
                <section className="pt-4 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold text-neutral-500">Admin Authorization Signatory</div>
                    {mgmtSig ? (
                      <div className="font-mono text-[11px] space-y-0.5 text-emerald-700 dark:text-emerald-400">
                        <div className="font-bold text-neutral-950 dark:text-white">{mgmtSig.signerName}</div>
                        <div>{mgmtSig.signerEmail}</div>
                        <div className="tabular-nums">Signed {mgmtSig.signedAt.slice(0, 16).replace('T', ' ')}</div>
                        <div>Digest {formatSigShort(mgmtSig)}</div>
                      </div>
                    ) : (
                      <div className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                        Awaiting Admin Signature
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-neutral-500">Client Counterparty Signatory</div>
                    {clientSig ? (
                      <div className="font-mono text-[11px] space-y-0.5 text-emerald-700 dark:text-emerald-400">
                        <div className="font-bold text-neutral-950 dark:text-white">{clientSig.signerName}</div>
                        <div>{clientSig.signerEmail}</div>
                        <div className="tabular-nums">Signed {clientSig.signedAt.slice(0, 16).replace('T', ' ')}</div>
                        <div>Digest {formatSigShort(clientSig)}</div>
                      </div>
                    ) : (
                      <div className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                        Awaiting Client Signature
                      </div>
                    )}
                  </div>
                </section>

                <footer className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap justify-between gap-2 font-mono text-[10px] text-neutral-500 tabular-nums">
                  <span>
                    Controls: {disableCopy ? 'Copy Disabled' : 'Copy Allowed'} ·{' '}
                    {disablePrint ? 'Print Redacted' : 'Print Allowed'}
                  </span>
                  <span>
                    <Eye className="w-3 h-3 inline mr-1" />
                    Views recorded: {document.drmPolicy?.viewCount || 1}
                  </span>
                </footer>
              </article>
            </div>

            {/* Right 5 Cols: Dual-Signature Authorization Workflow & Integrity Panel */}
            <aside className="lg:col-span-5 p-6 space-y-6 overflow-y-auto bg-white dark:bg-neutral-950 text-xs">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <FileSignature className="w-4 h-4" style={{ color: accentColor }} />
                    <span>Dual-Signature Authorization</span>
                  </h3>
                  <span
                    className={`font-mono text-[11px] font-semibold flex items-center gap-1 ${
                      locked
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    <span>{locked ? 'Sealed & Immutable' : 'Awaiting Dual Sign'}</span>
                  </span>
                </div>
                <p className="text-neutral-600 dark:text-neutral-400">
                  Requires both Admin authorization and Client execution before sealing with SHA-256 tamper protection.
                </p>
              </div>

              {/* 2-Step Workflow Progress Bar */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setActiveSignRole('management')}
                  className={`px-3 py-2 rounded-md text-left cursor-pointer transition-colors ${
                    activeSignRole === 'management'
                      ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  <div className="text-[11px] font-mono">Step 1 · Admin</div>
                  <div className="text-xs font-semibold truncate">
                    {mgmtSig ? `Signed (${mgmtSig.signerName})` : 'Pending Review'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSignRole('counterparty')}
                  className={`px-3 py-2 rounded-md text-left cursor-pointer transition-colors ${
                    activeSignRole === 'counterparty'
                      ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  <div className="text-[11px] font-mono">Step 2 · Client</div>
                  <div className="text-xs font-semibold truncate">
                    {clientSig ? `Signed (${clientSig.signerName})` : 'Pending Execution'}
                  </div>
                </button>
              </div>

              {/* Active Signer Form or Completed Summary */}
              {!locked && activeSignRole === 'management' && (
                mgmtSig ? (
                  <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-1.5 font-mono">
                    <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-bold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Admin Authorization Recorded</span>
                    </div>
                    <div>Signer: {mgmtSig.signerName} ({mgmtSig.signerEmail})</div>
                    <div className="tabular-nums">Timestamp: {mgmtSig.signedAt}</div>
                    <div>Hash: {mgmtSig.signatureHash}</div>
                    {!clientSig && (
                      <button
                        type="button"
                        onClick={() => setActiveSignRole('counterparty')}
                        className="mt-2 inline-block underline font-sans font-semibold text-neutral-900 dark:text-white cursor-pointer"
                      >
                        Proceed to Step 2 · Client Counter-Signature →
                      </button>
                    )}
                  </div>
                ) : (
                  <form onSubmit={(e) => handleSignSubmit(e, 'management')} className="space-y-3">
                    <div className="font-semibold text-xs">Admin / Management Authorization</div>
                    <input
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="Authorized Admin Full Name *"
                      className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
                    />
                    <input
                      type="email"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="Admin Work Email"
                      className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
                    />
                    <label className="flex items-start gap-2 cursor-pointer text-[11px] text-neutral-700 dark:text-neutral-300">
                      <input
                        type="checkbox"
                        checked={adminConsent}
                        onChange={(e) => setAdminConsent(e.target.checked)}
                        className="mt-0.5 accent-amber-500"
                      />
                      <span>
                        I authorize commercial pricing ({formatINR(document.totalINR)}) and legal terms on behalf of Administration for v{document.version}.
                      </span>
                    </label>
                    <button
                      type="submit"
                      disabled={isSubmittingSign}
                      className="w-full py-2 px-4 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {isSubmittingSign ? 'Recording Signature...' : 'Sign & Authorize as Admin'}
                    </button>
                  </form>
                )
              )}

              {!locked && activeSignRole === 'counterparty' && (
                clientSig ? (
                  <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-1.5 font-mono">
                    <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-bold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Client Counter-Signature Recorded</span>
                    </div>
                    <div>Signer: {clientSig.signerName} ({clientSig.signerEmail})</div>
                    <div className="tabular-nums">Timestamp: {clientSig.signedAt}</div>
                    <div>Hash: {clientSig.signatureHash}</div>
                    {!mgmtSig && (
                      <button
                        type="button"
                        onClick={() => setActiveSignRole('management')}
                        className="mt-2 inline-block underline font-sans font-semibold text-neutral-900 dark:text-white cursor-pointer"
                      >
                        Switch to Step 1 · Admin Authorization →
                      </button>
                    )}
                  </div>
                ) : (
                  <form onSubmit={(e) => handleSignSubmit(e, 'counterparty')} className="space-y-3">
                    <div className="font-semibold text-xs">Client Counterparty Execution</div>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Client Authorized Signatory Name *"
                      className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
                    />
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="Client Signer Email"
                      className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
                    />
                    <label className="flex items-start gap-2 cursor-pointer text-[11px] text-neutral-700 dark:text-neutral-300">
                      <input
                        type="checkbox"
                        checked={clientConsent}
                        onChange={(e) => setClientConsent(e.target.checked)}
                        className="mt-0.5 accent-amber-500"
                      />
                      <span>
                        As authorized Client representative, I execute agreement {document.docNumber} v{document.version} and accept all clauses and DRM terms.
                      </span>
                    </label>
                    <button
                      type="submit"
                      disabled={isSubmittingSign}
                      style={{ backgroundColor: accentColor }}
                      className="w-full py-2 px-4 rounded-lg text-neutral-950 font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {isSubmittingSign ? 'Applying Execution Seal...' : 'Execute Client Signature'}
                    </button>
                  </form>
                )
              )}

              {/* Execution Seal & Integrity Verifier */}
              {locked && (
                <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 space-y-2.5">
                  <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Dual-Signed &amp; Cryptographically Sealed</span>
                  </div>
                  <div className="font-mono text-[11px] break-all text-neutral-700 dark:text-neutral-300">
                    Seal Hash: {document.drmExecutionSealHash}
                  </div>
                  <button
                    type="button"
                    onClick={handleVerifyExecutionSeal}
                    className="px-3 py-1.5 rounded-lg border border-emerald-400 dark:border-emerald-700 font-semibold text-[11px] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Verify SHA-256 Seal Integrity
                  </button>
                  {sealCheck && (
                    <div
                      className={`font-mono text-[11px] ${
                        sealCheck.intact
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {sealCheck.intact
                        ? `VERIFIED INTACT · Canonical payload matches seal digest.`
                        : `TAMPER ALERT · Computed digest differs from stored seal.`}
                    </div>
                  )}
                </div>
              )}

              {/* DRM Access & Security Attempt Audit Trail */}
              <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                <div className="font-semibold text-neutral-600 dark:text-neutral-400">
                  DRM Access &amp; Security Log ({document.drmAccessLogs?.length || 0})
                </div>
                {!document.drmAccessLogs || document.drmAccessLogs.length === 0 ? (
                  <div className="text-neutral-500 text-[11px]">No viewer sessions logged yet.</div>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto font-mono text-[10px]">
                    {document.drmAccessLogs.slice(0, 8).map((log) => (
                      <div
                        key={log.id}
                        className="py-1.5 border-b border-neutral-100 dark:border-neutral-900 flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          {log.blockedActionAttempt
                            ? `BLOCKED ${log.blockedActionAttempt.toUpperCase()} · ${log.viewerLabel}`
                            : `VIEW · ${log.viewerLabel}`}
                        </span>
                        <span className="text-neutral-500 tabular-nums shrink-0">
                          {log.viewedAt.slice(11, 19)} UTC
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
