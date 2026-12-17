import React, { useState } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  Database,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  X,
} from 'lucide-react';
import { useOfflineSyncStatus } from '../utils/offlineCacheStrategy';
import { useOfflineOutboxStatus } from '../utils/offlineOutbox';
import { formatByteSize } from '../utils/imageConverter';

interface OfflineIndicatorProps {
  tenantId?: string;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ tenantId }) => {
  const { isOnline } = useOfflineSyncStatus();
  const {
    items,
    pendingCount,
    failedCount,
    totalCount,
    isFlushing,
    ugcSummary,
    flushNow,
  } = useOfflineOutboxStatus(tenantId);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  const totalQueued = pendingCount + failedCount;
  const formattedLastSync = ugcSummary.lastSyncedAt
    ? new Date(ugcSummary.lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Session ready';

  return (
    <div className="relative inline-flex items-center shrink-0">
      <button
        type="button"
        onClick={() => setIsDetailsOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          !isOnline || totalQueued > 0
            ? 'border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300'
            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 text-emerald-700 dark:text-emerald-400 hover:border-neutral-300 dark:hover:border-neutral-700'
        }`}
        title="Inspect IndexedDB UGC & Offline Outbox Sync Parity"
      >
        {!isOnline ? (
          <WifiOff className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
        ) : (
          <Wifi className="w-3 h-3 shrink-0" />
        )}
        <span>
          {!isOnline
            ? `Offline · ${totalQueued} queued`
            : totalQueued > 0
            ? `Sync Pending · ${totalQueued}`
            : `IDB Parity · ${ugcSummary.totalRecordsPersisted}`}
        </span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {isDetailsOpen && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl p-4 z-50 text-xs space-y-3 text-neutral-900 dark:text-neutral-100">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
            <div className="flex items-center gap-1.5 font-semibold">
              <Database className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>IndexedDB UGC &amp; Sync Parity</span>
            </div>
            <button
              type="button"
              onClick={() => setIsDetailsOpen(false)}
              className="p-0.5 text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
            <div className="p-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="text-[10px] text-neutral-500">NETWORK</div>
              <div className={isOnline ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-rose-600 dark:text-rose-400 font-bold'}>
                {isOnline ? 'Online' : 'Offline Mode'}
              </div>
            </div>
            <div className="p-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="text-[10px] text-neutral-500">LAST REPLAY</div>
              <div className="font-bold text-neutral-900 dark:text-neutral-100">{formattedLastSync}</div>
            </div>
            <div className="p-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="text-[10px] text-neutral-500">LOCAL UGC</div>
              <div className="font-bold tabular-nums">{ugcSummary.totalRecordsPersisted} records</div>
            </div>
            <div className="p-2 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="text-[10px] text-neutral-500">MEDIA SAVED</div>
              <div className="font-bold tabular-nums">
                {ugcSummary.mediaAssetsCount} ({formatByteSize(ugcSummary.mediaBytesSaved)})
              </div>
            </div>
          </div>

          {/* Per-Collection IndexedDB Snapshot Counts */}
          {Object.keys(ugcSummary.breakdown).length > 0 && (
            <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                Persisted IndexedDB Stores
              </div>
              <div className="grid grid-cols-2 gap-1 text-[11px]">
                {Object.entries(ugcSummary.breakdown).map(([col, cnt]) => (
                  <div
                    key={col}
                    className="flex items-center justify-between px-2 py-1 rounded bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800/70"
                  >
                    <span className="truncate text-neutral-600 dark:text-neutral-400">{col}</span>
                    <span className="font-mono font-semibold tabular-nums">{cnt}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Outbox Queue Details */}
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold flex items-center gap-1">
                {totalCount === 0 ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>All UGC synced cleanly</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{totalCount} queued outbox mutation{totalCount > 1 ? 's' : ''}</span>
                  </>
                )}
              </span>

              {isOnline && totalCount > 0 && (
                <button
                  type="button"
                  onClick={() => flushNow()}
                  disabled={isFlushing}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-[11px] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${isFlushing ? 'animate-spin' : ''}`} />
                  <span>{isFlushing ? 'Replaying' : 'Sync Now'}</span>
                </button>
              )}
            </div>

            {items.length > 0 && (
              <div className="space-y-1 max-h-28 overflow-y-auto font-mono text-[10px]">
                {items.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-2 py-1 rounded bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300"
                  >
                    <span className="truncate max-w-[175px]">
                      {item.opType.toUpperCase()} {item.collectionPath}/{item.docId}
                    </span>
                    <span
                      className={
                        item.status === 'failed'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
