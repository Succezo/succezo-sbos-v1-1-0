import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  DatabaseBackup,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { getAuthHeaders as resolveApiAuthHeaders } from '../utils/apiClient';

interface SnapshotEntry {
  snapshotId: string;
  sequence: number;
  objectKey: string;
  sha256: string;
  sizeBytes: number;
  trigger: 'scheduled' | 'manual' | 'shutdown';
  capturedAt: string;
  recordCount: number;
  bucketCount: number;
  storageProvider: string;
  redactedSecrets: boolean;
}

interface SnapshotServiceStatus {
  running: boolean;
  intervalMs: number;
  maxRetention: number;
  storageProvider: string;
  totalSnapshots: number;
  lastSnapshotAt: string | null;
  lastSnapshotId: string | null;
  nextScheduledAt: string | null;
}

interface SnapshotVerificationState {
  ok: boolean;
  checksumMatch: boolean;
  secretsStripped: boolean;
  verifiedAt: string;
  error?: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const SnapshotSafetyPanel: React.FC = () => {
  const [status, setStatus] = useState<SnapshotServiceStatus | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, SnapshotVerificationState>>({});
  const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'warning'; text: string } | null>(
    null
  );

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const base = await resolveApiAuthHeaders();
    return {
      'Content-Type': 'application/json',
      ...base,
    };
  }, []);

  const loadSnapshots = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/v1/persistence/snapshots?limit=10', {
        headers,
        signal: AbortSignal.timeout(8000),
      });
      if (resp.status === 401 || resp.status === 403) {
        // Fallback to public /api/v1/ready for read-only service status telemetry
        const readyResp = await fetch('/api/v1/ready', { signal: AbortSignal.timeout(5000) });
        if (readyResp.ok) {
          const readyJson = await readyResp.json();
          if (readyJson?.snapshots) {
            setStatus(readyJson.snapshots);
          }
        }
        setNotice({
          tone: 'info',
          text: 'Sign in with an Admin account to inspect indexed snapshots, trigger manual captures, or run SHA-256 verification.',
        });
        return;
      }
      if (!resp.ok) {
        throw new Error(`Unable to fetch snapshot index (${resp.status})`);
      }
      const json = await resp.json();
      setStatus(json.status || null);
      setSnapshots(Array.isArray(json.snapshots) ? json.snapshots : []);
      setNotice(null);
    } catch (err: any) {
      setNotice({
        tone: 'warning',
        text: err?.message || 'Unable to reach snapshot safety service.',
      });
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    void loadSnapshots();
  }, [loadSnapshots]);

  const handleManualSnapshot = async () => {
    setTriggering(true);
    setNotice(null);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/v1/persistence/snapshots/trigger', {
        method: 'POST',
        headers,
        body: JSON.stringify({ reason: 'workspace-diagnostics-manual-capture' }),
        signal: AbortSignal.timeout(12_000),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(json?.error || `Snapshot capture rejected (${resp.status})`);
      }
      setNotice({
        tone: 'success',
        text: `Safety snapshot ${json.snapshot?.snapshotId} captured and indexed (${formatBytes(
          json.snapshot?.sizeBytes || 0
        )}).`,
      });
      await loadSnapshots();
    } catch (err: any) {
      setNotice({
        tone: 'warning',
        text: err?.message || 'Unable to trigger manual snapshot.',
      });
    } finally {
      setTriggering(false);
    }
  };

  const handleVerifySnapshot = async (snapshotId: string) => {
    setVerifyingId(snapshotId);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch(
        `/api/v1/persistence/snapshots/${encodeURIComponent(snapshotId)}/verify`,
        {
          headers,
          signal: AbortSignal.timeout(10_000),
        }
      );
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(json?.error || `Verification failed (${resp.status})`);
      }
      setVerifiedMap((prev) => ({
        ...prev,
        [snapshotId]: {
          ok: Boolean(json.ok),
          checksumMatch: Boolean(json.checksumMatch),
          secretsStripped: Boolean(json.secretsStripped),
          verifiedAt: json.verifiedAt || new Date().toISOString(),
          error: json.error,
        },
      }));
    } catch (err: any) {
      setVerifiedMap((prev) => ({
        ...prev,
        [snapshotId]: {
          ok: false,
          checksumMatch: false,
          secretsStripped: false,
          verifiedAt: new Date().toISOString(),
          error: err?.message || 'Verification failed',
        },
      }));
    } finally {
      setVerifyingId(null);
    }
  };

  const intervalMinutes = status ? Math.max(1, Math.round(status.intervalMs / 60_000)) : 5;

  return (
    <section
      data-testid="snapshot-safety-panel"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center shrink-0">
            <DatabaseBackup className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight">
              State Snapshot Safety Vault
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Periodic secret-redacted state snapshots indexed in confined storage with SHA-256
              integrity checks.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadSnapshots()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            data-testid="trigger-safety-snapshot-btn"
            onClick={() => void handleManualSnapshot()}
            disabled={triggering}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FF6B1A] hover:bg-[#e85d10] text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <Camera className="w-3.5 h-3.5" />
            {triggering ? 'Capturing…' : 'Capture Snapshot'}
          </button>
        </div>
      </div>

      {status && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Scheduler</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {status.running ? `Active · Every ${intervalMinutes}m` : 'On-Demand'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Indexed Retention</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {status.totalSnapshots} / {status.maxRetention} snapshots
            </div>
          </div>
          <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Storage Adapter</div>
            <div className="font-mono text-[11px] font-medium text-slate-900 dark:text-white mt-0.5 truncate">
              {status.storageProvider}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Last Capture</div>
            <div className="font-medium text-slate-900 dark:text-white mt-0.5 truncate">
              {formatTimestamp(status.lastSnapshotAt)}
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            notice.tone === 'success'
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
              : notice.tone === 'warning'
                ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-slate-600 dark:text-slate-400'
          }`}
        >
          {notice.text}
        </div>
      )}

      {snapshots.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-3 py-2 font-medium">Snapshot ID</th>
                <th className="px-3 py-2 font-medium">Trigger</th>
                <th className="px-3 py-2 font-medium">Records</th>
                <th className="px-3 py-2 font-medium">Size</th>
                <th className="px-3 py-2 font-medium">SHA-256</th>
                <th className="px-3 py-2 font-medium">Captured</th>
                <th className="px-3 py-2 font-medium text-right">Integrity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {snapshots.map((snap) => {
                const verifyState = verifiedMap[snap.snapshotId];
                return (
                  <tr
                    key={snap.snapshotId}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-900 dark:text-slate-100">
                      #{snap.sequence} · {snap.snapshotId}
                    </td>
                    <td className="px-3 py-2 capitalize text-slate-700 dark:text-slate-300">
                      {snap.trigger}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-slate-700 dark:text-slate-300">
                      {snap.recordCount}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-slate-700 dark:text-slate-300">
                      {formatBytes(snap.sizeBytes)}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {snap.sha256.slice(0, 12)}…
                    </td>
                    <td className="px-3 py-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatTimestamp(snap.capturedAt)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {verifyState ? (
                        verifyState.ok ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        ) : (
                          <span
                            title={verifyState.error}
                            className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-medium"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Mismatch
                          </span>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={verifyingId === snap.snapshotId}
                          onClick={() => void handleVerifySnapshot(snap.snapshotId)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          {verifyingId === snap.snapshotId ? 'Checking…' : 'Verify'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
