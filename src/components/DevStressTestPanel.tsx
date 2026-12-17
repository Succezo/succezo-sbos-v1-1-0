import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Cpu,
  Database,
  Flame,
  Gauge,
  GitBranch,
  Layers,
  Package,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { JournalEntry, LedgerAccount, ProductItem } from '../types';
import { formatByteSize } from '../utils/imageConverter';
import {
  estimateUtf8JsonBytes,
  ExtremeAuditSuiteResult,
  generateStressTestAccounts,
  generateStressTestLedgerEntries,
  generateStressTestProducts,
  isStressTestAccountId,
  isStressTestLedgerId,
  isStressTestProductId,
  MemoryGcSample,
  runExtremeStressAuditSuite,
  runStateSyncMicroBenchmark,
  StressTestBenchmarkResult,
} from '../utils/stressTestGenerator';
import { computeFinancialStatements } from '../utils/accountingEngine';
import { listOfflineOutbox } from '../utils/offlineOutbox';

export interface DevStressTestInjectPayload {
  entries: JournalEntry[];
  products: ProductItem[];
  accounts?: LedgerAccount[];
  queueOutbox: boolean;
  generationMs: number;
  mode: 'full_seed' | 'ledger_only' | 'products_only' | 'thundering_herd' | 'account_overflow';
  onMemorySample?: (sample: MemoryGcSample) => void;
  thunderingHerdConfig?: {
    concurrentWorkers: number;
    wavesPerWorker: number;
    sharedDocPoolSize: number;
  };
}

interface DevStressTestPanelProps {
  tenantId: string;
  userEmail?: string | null;
  journalEntries: JournalEntry[];
  ledgerAccounts: LedgerAccount[];
  products: ProductItem[];
  onInjectStressData?: (payload: DevStressTestInjectPayload) => Promise<StressTestBenchmarkResult>;
  onPurgeStressData?: () => Promise<StressTestBenchmarkResult>;
  onSyncToFirestore: () => Promise<void>;
  isFirestoreSyncing: boolean;
}

const SCALE_PRESETS = [
  { id: 'standard', label: 'Standard (100 / 50)', ledger: 100, products: 50 },
  { id: 'heavy', label: 'Heavy (500 / 250)', ledger: 500, products: 250 },
  { id: 'extreme', label: 'Extreme (1,500 / 750)', ledger: 1500, products: 750 },
];

export const DevStressTestPanel: React.FC<DevStressTestPanelProps> = ({
  tenantId,
  userEmail,
  journalEntries,
  ledgerAccounts,
  products,
  onInjectStressData,
  onPurgeStressData,
  onSyncToFirestore,
  isFirestoreSyncing,
}) => {
  const [ledgerCountInput, setLedgerCountInput] = useState<number>(100);
  const [productCountInput, setProductCountInput] = useState<number>(50);
  const [accountOverflowInput, setAccountOverflowInput] = useState<number>(2000);
  const [herdWorkersInput, setHerdWorkersInput] = useState<number>(24);
  const [queueOutbox, setQueueOutbox] = useState<boolean>(true);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [confirmPurge, setConfirmPurge] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<StressTestBenchmarkResult | null>(null);
  const [extremeSuiteResult, setExtremeSuiteResult] = useState<ExtremeAuditSuiteResult | null>(null);
  const [liveMemSamples, setLiveMemSamples] = useState<MemoryGcSample[]>([]);
  const [history, setHistory] = useState<StressTestBenchmarkResult[]>([]);

  const stressLedgerCount = useMemo(
    () => journalEntries.filter((e) => isStressTestLedgerId(e.id)).length,
    [journalEntries]
  );
  const stressProductCount = useMemo(
    () => products.filter((p) => isStressTestProductId(p.id)).length,
    [products]
  );
  const stressAccountCount = useMemo(
    () => ledgerAccounts.filter((a) => isStressTestAccountId(a.id)).length,
    [ledgerAccounts]
  );
  const totalStressRecords = stressLedgerCount + stressProductCount + stressAccountCount;

  const liveStatements = useMemo(
    () => computeFinancialStatements(ledgerAccounts, journalEntries),
    [ledgerAccounts, journalEntries]
  );

  const livePayloadBytes = useMemo(
    () =>
      estimateUtf8JsonBytes({
        ledgerEntries: journalEntries,
        products,
        ledgerAccounts,
      }),
    [journalEntries, products, ledgerAccounts]
  );

  const activeSamples = useMemo(() => {
    if (isRunning && liveMemSamples.length > 0) return liveMemSamples;
    if (latestResult?.memoryGcSummary?.samples?.length) {
      return latestResult.memoryGcSummary.samples;
    }
    return liveMemSamples;
  }, [isRunning, liveMemSamples, latestResult]);

  const latestMemSample =
    activeSamples.length > 0 ? activeSamples[activeSamples.length - 1] : null;

  const pushBenchmarkResult = (result: StressTestBenchmarkResult) => {
    setLatestResult(result);
    setHistory((prev) => [result, ...prev].slice(0, 12));
  };

  const handleMemorySample = (sample: MemoryGcSample) => {
    setLiveMemSamples((prev) => [...prev.slice(-49), sample]);
  };

  const executeGeneration = async (mode: 'full_seed' | 'ledger_only' | 'products_only') => {
    if (!onInjectStressData || isRunning) return;
    setErrorMessage(null);
    setConfirmPurge(false);
    setLiveMemSamples([]);
    setIsRunning(true);

    try {
      const targetLedgerCount =
        mode === 'products_only'
          ? 0
          : Math.max(1, Math.min(5000, Math.round(ledgerCountInput || 100)));
      const targetProductCount =
        mode === 'ledger_only'
          ? 0
          : Math.max(1, Math.min(2000, Math.round(productCountInput || 50)));

      const tGenStart = performance.now();
      const generatedEntries = generateStressTestLedgerEntries({
        count: targetLedgerCount,
        tenantId,
        accounts: ledgerAccounts,
        createdBy: userEmail || 'dev-stress-test@succezo.local',
      });
      const generatedProducts = generateStressTestProducts({
        count: targetProductCount,
        tenantId,
      });
      const generationMs = Math.round(Math.max(0, performance.now() - tGenStart) * 100) / 100;

      const result = await onInjectStressData({
        entries: generatedEntries,
        products: generatedProducts,
        queueOutbox,
        generationMs,
        mode,
        onMemorySample: handleMemorySample,
      });
      pushBenchmarkResult(result);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Stress test execution failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const executeAccountOverflow = async () => {
    if (!onInjectStressData || isRunning) return;
    setErrorMessage(null);
    setConfirmPurge(false);
    setLiveMemSamples([]);
    setIsRunning(true);

    try {
      const targetAccounts = Math.max(500, Math.min(10000, Math.round(accountOverflowInput || 2000)));
      const targetMultiVouchers = Math.max(100, Math.min(1000, Math.round(ledgerCountInput || 100)));

      const tGenStart = performance.now();
      const generatedAccounts = generateStressTestAccounts({
        count: targetAccounts,
        tenantId,
        maxDepth: 5,
      });
      const combinedPool = [...ledgerAccounts, ...generatedAccounts];
      const generatedEntries = generateStressTestLedgerEntries({
        count: targetMultiVouchers,
        tenantId,
        accounts: combinedPool,
        createdBy: userEmail || 'dev-stress-test@succezo.local',
        enableMultiAccountSplit: true,
      });
      const generationMs = Math.round(Math.max(0, performance.now() - tGenStart) * 100) / 100;

      const result = await onInjectStressData({
        entries: generatedEntries,
        products: [],
        accounts: generatedAccounts,
        queueOutbox,
        generationMs,
        mode: 'account_overflow',
        onMemorySample: handleMemorySample,
      });
      pushBenchmarkResult(result);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Account overflow benchmark failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const executeThunderingHerd = async () => {
    if (!onInjectStressData || isRunning) return;
    setErrorMessage(null);
    setConfirmPurge(false);
    setLiveMemSamples([]);
    setIsRunning(true);

    try {
      const workers = Math.max(8, Math.min(64, Math.round(herdWorkersInput || 24)));
      const tGenStart = performance.now();
      const batchEntries = generateStressTestLedgerEntries({
        count: 100,
        tenantId,
        accounts: ledgerAccounts,
        createdBy: userEmail || 'dev-stress-test@succezo.local',
      });
      const generationMs = Math.round(Math.max(0, performance.now() - tGenStart) * 100) / 100;

      const result = await onInjectStressData({
        entries: batchEntries,
        products: [],
        queueOutbox,
        generationMs,
        mode: 'thundering_herd',
        onMemorySample: handleMemorySample,
        thunderingHerdConfig: {
          concurrentWorkers: workers,
          wavesPerWorker: 8,
          sharedDocPoolSize: 32,
        },
      });
      pushBenchmarkResult(result);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Thundering herd stress simulation failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const executeExtremeAuditSuite = () => {
    if (isRunning) return;
    setErrorMessage(null);
    setIsRunning(true);
    try {
      const suiteRes = runExtremeStressAuditSuite({
        tenantId,
        accounts: ledgerAccounts,
        ledgerScaleCount: Math.max(1000, Math.min(3000, ledgerCountInput || 1000)),
        productScaleCount: Math.max(500, Math.min(1500, productCountInput || 500)),
      });
      setExtremeSuiteResult(suiteRes);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Extreme chaos audit suite encountered an error.');
    } finally {
      setIsRunning(false);
    }
  };

  const executeRebenchmark = async () => {
    if (isRunning) return;
    setErrorMessage(null);
    setIsRunning(true);
    try {
      const outbox = await listOfflineOutbox();
      const micro = runStateSyncMicroBenchmark({
        ledgerEntries: journalEntries,
        products,
        accounts: ledgerAccounts,
        outboxItems: outbox,
        jitterChunkSize: 25,
      });
      let storageUsedBytes: number | undefined;
      let storageQuotaBytes: number | undefined;
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        try {
          const est = await navigator.storage.estimate();
          storageUsedBytes = est.usage;
          storageQuotaBytes = est.quota;
        } catch {}
      }

      const result: StressTestBenchmarkResult = {
        id: `bench-${Date.now().toString(36)}`,
        runAt: new Date().toLocaleTimeString(),
        mode: 'rebenchmark',
        injectedLedgerCount: 0,
        injectedProductCount: 0,
        injectedAccountCount: 0,
        totalLedgerCount: micro.reconciledLedgerCount,
        totalProductCount: micro.reconciledProductCount,
        totalAccountCount: micro.reconciledAccountCount,
        outboxQueuedCount: outbox.length,
        generationMs: 0,
        reconcileMs: micro.reconcileMs,
        financialStatementMs: micro.financialStatementMs,
        idbSnapshotMs: 0,
        outboxEnqueueMs: 0,
        localStorageMs: 0,
        totalPipelineMs:
          Math.round(
            (micro.reconcileMs +
              micro.financialStatementMs +
              micro.deepRollupMs +
              micro.multiAccountReconcileMs) *
              100
          ) / 100,
        payloadBytes: micro.payloadBytes,
        isTrialBalanced:
          micro.snapshot.isTrialBalanced && micro.deepNestedReport.isDeepRollupBalanced,
        isBalanceSheetBalanced: micro.snapshot.isBalanceSheetBalanced,
        storageUsedBytes,
        storageQuotaBytes,
        multiAccountReport: micro.multiAccountReport,
        deepNestedReport: micro.deepNestedReport,
        networkJitterReport: micro.networkJitterReport,
        note: `Audited ${outbox.length} outbox items, ${micro.reconciledAccountCount} accounts (depth ${micro.deepNestedReport.maxDepth}), & network jitter profile.`,
      };
      pushBenchmarkResult(result);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Re-benchmark failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const executeCloudSyncBenchmark = async () => {
    if (isRunning || isFirestoreSyncing) return;
    setErrorMessage(null);
    setIsRunning(true);
    try {
      const t0 = performance.now();
      await onSyncToFirestore();
      const cloudSyncMs = Math.round(Math.max(0, performance.now() - t0) * 100) / 100;
      const outbox = await listOfflineOutbox();
      const micro = runStateSyncMicroBenchmark({
        ledgerEntries: journalEntries,
        products,
        accounts: ledgerAccounts,
        outboxItems: outbox,
      });
      pushBenchmarkResult({
        id: `cloud-${Date.now().toString(36)}`,
        runAt: new Date().toLocaleTimeString(),
        mode: 'cloud_sync',
        injectedLedgerCount: 0,
        injectedProductCount: 0,
        injectedAccountCount: 0,
        totalLedgerCount: journalEntries.length,
        totalProductCount: products.length,
        totalAccountCount: ledgerAccounts.length,
        outboxQueuedCount: outbox.length,
        generationMs: 0,
        reconcileMs: micro.reconcileMs,
        financialStatementMs: micro.financialStatementMs,
        idbSnapshotMs: 0,
        outboxEnqueueMs: 0,
        localStorageMs: 0,
        cloudSyncMs,
        totalPipelineMs: cloudSyncMs,
        payloadBytes: micro.payloadBytes,
        isTrialBalanced: micro.snapshot.isTrialBalanced,
        isBalanceSheetBalanced: micro.snapshot.isBalanceSheetBalanced,
        multiAccountReport: micro.multiAccountReport,
        deepNestedReport: micro.deepNestedReport,
        networkJitterReport: micro.networkJitterReport,
        note: `Firestore flush finished (${outbox.length} outbox remaining).`,
      });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Cloud sync benchmark recorded an error.');
    } finally {
      setIsRunning(false);
    }
  };

  const executePurge = async () => {
    if (!onPurgeStressData || isRunning) return;
    setErrorMessage(null);
    setIsRunning(true);
    try {
      const result = await onPurgeStressData();
      setConfirmPurge(false);
      setLiveMemSamples([]);
      pushBenchmarkResult(result);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to purge synthetic stress-test records.');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Development-Only Notice */}
      <div className="pb-4 border-b border-neutral-200 dark:border-neutral-800 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
            <Activity className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>State-Sync Scaling &amp; Extreme Stress Audit Utility</span>
          </h3>
          <span className="text-[11px] font-mono text-amber-700 dark:text-amber-300">
            DEV ONLY · import.meta.env.DEV
          </span>
        </div>
        <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
          Profiles Thundering Herd state churn, Account Overflow deep hierarchies (up to 10,000 nested accounts),
          multi-account reconciliation, large-batch outbox network jitter, and real-time memory pressure &amp; GC frequency.
        </p>
      </div>

      {/* 5-Column Live Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Ledger Entries</div>
          <div className="mt-1 text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-neutral-100">
            {journalEntries.length}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            {stressLedgerCount} synthetic
          </div>
        </div>

        <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Ledger Accounts</div>
          <div className="mt-1 text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-neutral-100">
            {ledgerAccounts.length}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            {stressAccountCount} overflow
          </div>
        </div>

        <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Catalog Products</div>
          <div className="mt-1 text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-neutral-100">
            {products.length}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            {stressProductCount} synthetic
          </div>
        </div>

        <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Sync Payload</div>
          <div className="mt-1 text-base font-semibold font-mono tabular-nums text-neutral-950 dark:text-neutral-100">
            {formatByteSize(livePayloadBytes)}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            UTF-8 serialized
          </div>
        </div>

        <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 col-span-2 sm:col-span-1">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Double-Entry Audit</div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold">
            {liveStatements.isTrialBalanced && liveStatements.isBalanceSheetBalanced ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-emerald-700 dark:text-emerald-300">Balanced</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span className="text-rose-700 dark:text-rose-300">Out of Balance</span>
              </>
            )}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            Dr = Cr verified
          </div>
        </div>
      </div>

      {/* Real-Time Memory Pressure & GC Frequency Telemetry Monitor */}
      {(isRunning || latestMemSample || latestResult?.memoryGcSummary) && (
        <div className="p-4 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-950 dark:text-neutral-100">
              <Cpu className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Real-Time Memory Pressure &amp; Garbage Collection Telemetry</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
              <span>
                Source:{' '}
                {latestMemSample?.telemetrySource ||
                  latestResult?.memoryGcSummary?.telemetrySource ||
                  'runtime'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isRunning
                  ? `Streaming ${latestMemSample?.progressPercent ?? 0}%`
                  : `${latestResult?.memoryGcSummary?.sampleCount ?? activeSamples.length} checkpoints`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Live Used Heap</div>
              <div className="font-mono tabular-nums font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
                {formatByteSize(
                  latestMemSample?.usedHeapBytes ??
                    latestResult?.memoryGcSummary?.finalHeapBytes ??
                    0
                )}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Heap Pressure</div>
              <div className="font-mono tabular-nums font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
                {(
                  latestMemSample?.pressurePercent ??
                  latestResult?.memoryGcSummary?.peakPressurePercent ??
                  0
                ).toFixed(2)}
                %
                <span className="ml-1.5 text-[11px] font-normal text-neutral-500 dark:text-neutral-400">
                  ({latestResult?.memoryGcSummary?.pressureLevel || 'sampling'})
                </span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">GC Cycles Detected</div>
              <div className="font-mono tabular-nums font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
                {latestMemSample?.cumulativeGcEvents ??
                  latestResult?.memoryGcSummary?.gcEventsDetected ??
                  0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">GC Frequency</div>
              <div className="font-mono tabular-nums font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
                {latestResult?.memoryGcSummary
                  ? `${latestResult.memoryGcSummary.gcFrequencyHz.toFixed(2)} Hz`
                  : latestMemSample && latestMemSample.elapsedMs > 0
                    ? `${(latestMemSample.cumulativeGcEvents / (latestMemSample.elapsedMs / 1000)).toFixed(2)} Hz`
                    : '0.00 Hz'}
              </div>
            </div>
          </div>

          {/* Pressure Bar + Sample Sparkline */}
          <div className="space-y-2">
            <div className="h-1.5 w-full rounded bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-all duration-150"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(
                      4,
                      latestMemSample?.pressurePercent ??
                        latestResult?.memoryGcSummary?.peakPressurePercent ??
                        0
                    )
                  )}%`,
                }}
              />
            </div>

            {activeSamples.length > 0 && (
              <div className="flex items-end gap-1 h-8 pt-1" aria-label="Memory sample timeline">
                {activeSamples.slice(-24).map((s, idx) => {
                  const maxHeap = Math.max(...activeSamples.map((a) => a.usedHeapBytes), 1);
                  const heightPct = Math.max(12, Math.round((s.usedHeapBytes / maxHeap) * 100));
                  const hadGc = s.gcEventDeltaCount > 0;
                  return (
                    <div
                      key={`${s.stepIndex}-${idx}`}
                      title={`Step ${s.stepIndex}/${s.totalSteps}: ${formatByteSize(s.usedHeapBytes)} (${s.pressurePercent.toFixed(1)}%) · GC +${s.gcEventDeltaCount}`}
                      className={`flex-1 rounded-t transition-all ${
                        hadGc ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-neutral-400 dark:bg-neutral-600'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Error Notice */}
      {errorMessage && (
        <div className="p-3 rounded-md border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Batch Configuration, Tier Presets & Load Scenario Controls */}
      <div className="p-4 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Scaling Tier Presets
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {SCALE_PRESETS.map((preset) => {
              const isSelected =
                ledgerCountInput === preset.ledger && productCountInput === preset.products;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setLedgerCountInput(preset.ledger);
                    setProductCountInput(preset.products);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 border-neutral-900 dark:border-amber-400 font-semibold'
                      : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Ledger Entries (1 - 5,000)
            </span>
            <input
              type="number"
              min={1}
              max={5000}
              value={ledgerCountInput}
              onChange={(e) =>
                setLedgerCountInput(Math.max(1, Math.min(5000, Number(e.target.value) || 100)))
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Catalog Products (1 - 2,000)
            </span>
            <input
              type="number"
              min={1}
              max={2000}
              value={productCountInput}
              onChange={(e) =>
                setProductCountInput(Math.max(1, Math.min(2000, Number(e.target.value) || 50)))
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Overflow Accounts (500 - 10k)
            </span>
            <input
              type="number"
              min={500}
              max={10000}
              step={250}
              value={accountOverflowInput}
              onChange={(e) =>
                setAccountOverflowInput(
                  Math.max(500, Math.min(10000, Number(e.target.value) || 2000))
                )
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Herd Workers (8 - 64)
            </span>
            <input
              type="number"
              min={8}
              max={64}
              value={herdWorkersInput}
              onChange={(e) =>
                setHerdWorkersInput(Math.max(8, Math.min(64, Number(e.target.value) || 24)))
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
            />
          </label>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={queueOutbox}
            onChange={(e) => setQueueOutbox(e.target.checked)}
            className="w-4 h-4 rounded border-neutral-300 dark:border-neutral-700 accent-amber-600"
          />
          <span>
            Also enqueue IndexedDB offline outbox mutations for synthetic records (collects p50/p95/p99 latencies &amp; jitter telemetry)
          </span>
        </label>

        {/* Primary & Adversarial Load Scenario Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={isRunning || !onInjectStressData}
            onClick={() => executeGeneration('full_seed')}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-neutral-950 dark:bg-amber-500 text-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-50 cursor-pointer transition-opacity whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>
              {isRunning
                ? 'Running Benchmark...'
                : `Inject ${ledgerCountInput} Entries + ${productCountInput} Products`}
            </span>
          </button>

          <button
            type="button"
            disabled={isRunning || !onInjectStressData}
            onClick={executeThunderingHerd}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Thundering Herd ({herdWorkersInput * 8} Bursts)</span>
          </button>

          <button
            type="button"
            disabled={isRunning || !onInjectStressData}
            onClick={executeAccountOverflow}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Account Overflow (+{accountOverflowInput.toLocaleString()})</span>
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={executeExtremeAuditSuite}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Run Extreme Chaos Suite (8 Checks)</span>
          </button>

          <button
            type="button"
            disabled={isRunning || !onInjectStressData}
            onClick={() => executeGeneration('ledger_only')}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-white dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{ledgerCountInput} Entries Only</span>
          </button>

          <button
            type="button"
            disabled={isRunning || !onInjectStressData}
            onClick={() => executeGeneration('products_only')}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-white dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Package className="w-3.5 h-3.5" />
            <span>{productCountInput} Products Only</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRunning}
              onClick={executeRebenchmark}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Re-Benchmark Deep Ledger &amp; Quota</span>
            </button>

            <button
              type="button"
              disabled={isRunning || isFirestoreSyncing}
              onClick={executeCloudSyncBenchmark}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{isFirestoreSyncing ? 'Flushing...' : 'Benchmark Cloud Flush'}</span>
            </button>
          </div>

          {totalStressRecords > 0 &&
            (confirmPurge ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={executePurge}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  Confirm Purge ({totalStressRecords})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPurge(false)}
                  className="px-2.5 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 bg-neutral-200 dark:bg-neutral-800 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmPurge(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-300 dark:border-rose-800 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Purge Stress Data ({totalStressRecords})</span>
              </button>
            ))}
        </div>
      </div>

      {/* Extreme Chaos & Edge Audit Suite Results */}
      {extremeSuiteResult && (
        <div className="rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
          <div className="px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-semibold text-neutral-950 dark:text-neutral-100">
                Extreme Chaos &amp; Adversarial Edge Audit ({extremeSuiteResult.passedCount}/
                {extremeSuiteResult.checks.length} Passed)
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
              <span>{extremeSuiteResult.runAt}</span>
              <span aria-hidden="true">·</span>
              <span>{extremeSuiteResult.totalDurationMs.toFixed(2)} ms total</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                  <th className="py-2.5 px-4 text-left font-medium">Audit Check</th>
                  <th className="py-2.5 px-4 text-left font-medium">Result</th>
                  <th className="py-2.5 px-4 text-left font-medium">Measured Metric</th>
                  <th className="py-2.5 px-4 text-right font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {extremeSuiteResult.checks.map((chk) => (
                  <tr key={chk.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-neutral-900 dark:text-neutral-100">{chk.name}</div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                        {chk.detail}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {chk.passed ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Passed</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Failed</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[11px] text-neutral-700 dark:text-neutral-300">
                      {chk.metricLabel}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                      {chk.durationMs.toFixed(2)} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Latest Benchmark Breakdown */}
      {latestResult ? (
        <div className="rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
          <div className="px-4 py-3 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span className="text-xs font-semibold text-neutral-950 dark:text-neutral-100">
                Latest Pipeline Telemetry ({latestResult.mode})
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
              <span>{latestResult.runAt}</span>
              <span aria-hidden="true">·</span>
              <span>
                {latestResult.totalLedgerCount} ledger / {latestResult.totalAccountCount ?? ledgerAccounts.length} acc /{' '}
                {latestResult.totalProductCount} products
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatByteSize(latestResult.payloadBytes)}</span>
            </div>
          </div>

          {latestResult.localStorageQuotaWarning && (
            <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{latestResult.localStorageQuotaWarning}</span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                  <th className="py-2.5 px-4 text-left font-medium">Pipeline Stage</th>
                  <th className="py-2.5 px-4 text-left font-medium">Detail</th>
                  <th className="py-2.5 px-4 text-right font-medium">Duration / Metric</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                  <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                    Synthetic Generation
                  </td>
                  <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400 font-mono tabular-nums">
                    +{latestResult.injectedLedgerCount} entries / +{latestResult.injectedProductCount} products
                    {latestResult.injectedAccountCount ? ` / +${latestResult.injectedAccountCount} accounts` : ''}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                    {latestResult.generationMs.toFixed(2)} ms
                  </td>
                </tr>

                {latestResult.thunderingHerdReport && (
                  <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                    <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                      Thundering Herd Concurrent Churn
                    </td>
                    <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400 font-mono tabular-nums">
                      {latestResult.thunderingHerdReport.concurrentWorkers} workers ·{' '}
                      {latestResult.thunderingHerdReport.totalDispatchedMutations} bursts ·{' '}
                      {latestResult.thunderingHerdReport.idempotentKeysDeduplicated} keys deduped ·{' '}
                      {latestResult.thunderingHerdReport.zeroDataLossVerified ? 'Zero data loss' : 'Loss detected'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                      {latestResult.thunderingHerdReport.throughputMutationsPerSec.toFixed(0)} ops/s
                    </td>
                  </tr>
                )}

                <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                  <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                    Outbox Reconciliation
                  </td>
                  <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400 font-mono tabular-nums">
                    {latestResult.outboxQueuedCount} outbox items merged across entries, products &amp; accounts
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                    {latestResult.reconcileMs.toFixed(2)} ms
                  </td>
                </tr>

                {latestResult.multiAccountReport && (
                  <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                    <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                      Multi-Account Reconciliation
                    </td>
                    <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400 font-mono tabular-nums">
                      {latestResult.multiAccountReport.accountsTouchedCount}/
                      {latestResult.multiAccountReport.totalAccountsAvailable} accounts ·{' '}
                      {latestResult.multiAccountReport.multiLegVoucherCount} multi-leg vouchers ·{' '}
                      {latestResult.multiAccountReport.orphanAccountLineCount} orphan lines
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                      {latestResult.multiAccountReport.reconciliationMs.toFixed(2)} ms
                    </td>
                  </tr>
                )}

                {latestResult.deepNestedReport && (
                  <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                    <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      <span>Deep-Nested Trial Balance Rollup</span>
                    </td>
                    <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400 font-mono tabular-nums">
                      Max depth {latestResult.deepNestedReport.maxDepth} ·{' '}
                      {latestResult.deepNestedReport.rootAccountCount} roots ·{' '}
                      {latestResult.deepNestedReport.isDeepRollupBalanced
                        ? 'Root Dr = Root Cr verified'
                        : 'Rollup imbalance'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                      {latestResult.deepNestedReport.computationMs.toFixed(2)} ms
                    </td>
                  </tr>
                )}

                {latestResult.networkJitterReport && (
                  <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                    <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                      Simulated Batch Outbox Jitter Flush
                    </td>
                    <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400 font-mono tabular-nums">
                      {latestResult.networkJitterReport.batchCount} batches (chunk{' '}
                      {latestResult.networkJitterReport.chunkSize}) · p95{' '}
                      {latestResult.networkJitterReport.p95ChunkMs.toFixed(1)}ms · max spike{' '}
                      {latestResult.networkJitterReport.maxSpikeMs.toFixed(1)}ms · retries{' '}
                      {latestResult.networkJitterReport.recoveredAfterRetry}/
                      {latestResult.networkJitterReport.transientRetriesTriggered}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                      {latestResult.networkJitterReport.effectiveThroughputItemsPerSec.toFixed(0)} items/s
                    </td>
                  </tr>
                )}

                <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                  <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                    Financial Statement Recomputation
                  </td>
                  <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400">
                    {latestResult.isTrialBalanced && latestResult.isBalanceSheetBalanced
                      ? 'Trial Balance & Balance Sheet verified'
                      : 'Balance mismatch detected'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                    {latestResult.financialStatementMs.toFixed(2)} ms
                  </td>
                </tr>

                <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                  <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                    IndexedDB Snapshot Persistence
                  </td>
                  <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400">
                    saveUgcSnapshot (ledger_entries + products + ledger_accounts)
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                    {latestResult.idbSnapshotMs.toFixed(2)} ms
                  </td>
                </tr>

                <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                  <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                    IndexedDB Outbox Enqueue
                  </td>
                  <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400 font-mono tabular-nums">
                    {typeof latestResult.outboxP95Ms === 'number'
                      ? `p50 ${latestResult.outboxP50Ms?.toFixed(2)}ms · p95 ${latestResult.outboxP95Ms?.toFixed(2)}ms · p99 ${latestResult.outboxP99Ms?.toFixed(2)}ms`
                      : 'enqueueOfflineMutation idempotent batch'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                    {latestResult.outboxEnqueueMs.toFixed(2)} ms
                  </td>
                </tr>

                <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                  <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                    localStorage Serialization
                  </td>
                  <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400 font-mono tabular-nums">
                    {latestResult.localStorageQuotaWarning
                      ? '5MB cap exceeded (IndexedDB retained primary copy)'
                      : 'JSON stringify + synchronous write'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                    {latestResult.localStorageMs.toFixed(2)} ms
                  </td>
                </tr>

                {typeof latestResult.frameJitterMaxMs === 'number' && (
                  <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                    <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                      Main-Thread Frame Jitter (rAF)
                    </td>
                    <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400">
                      Post-commit animation frame settlement delta (target &lt; 50ms)
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                      {latestResult.frameJitterMaxMs.toFixed(2)} ms
                    </td>
                  </tr>
                )}

                {typeof latestResult.storageUsedBytes === 'number' && (
                  <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                    <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                      Browser Origin Storage Quota
                    </td>
                    <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400 font-mono tabular-nums">
                      Quota: {formatByteSize(latestResult.storageQuotaBytes || 0)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                      {formatByteSize(latestResult.storageUsedBytes)} used
                    </td>
                  </tr>
                )}

                {typeof latestResult.cloudSyncMs === 'number' && (
                  <tr className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                    <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100">
                      Firestore Outbox Flush
                    </td>
                    <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400">
                      Remote cloud replay roundtrip
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                      {latestResult.cloudSyncMs.toFixed(2)} ms
                    </td>
                  </tr>
                )}

                <tr className="bg-neutral-50 dark:bg-neutral-900 font-semibold">
                  <td className="py-2.5 px-4 text-neutral-950 dark:text-neutral-100">
                    Total Pipeline Time
                  </td>
                  <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-400 font-normal">
                    {latestResult.note || 'End-to-end state-sync cycle completed'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-300">
                    {latestResult.totalPipelineMs.toFixed(2)} ms
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="p-6 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 text-center space-y-2">
          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            No Stress Benchmark Run Yet
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-lg mx-auto">
            Trigger <span className="font-semibold">Inject 100 Entries</span> for real-time Memory Pressure &amp; GC telemetry,
            launch <span className="font-semibold">Thundering Herd</span> concurrent churn, run{' '}
            <span className="font-semibold">Account Overflow</span> for deep-nested trial balance testing, or execute the 8-check Extreme Chaos Suite.
          </p>
        </div>
      )}

      {/* Session Benchmark History */}
      {history.length > 0 && (
        <div className="rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
          <div className="px-4 py-2.5 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            Session Scaling Log ({history.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                  <th className="py-2 px-3 text-left font-medium">Time</th>
                  <th className="py-2 px-3 text-left font-medium">Scenario</th>
                  <th className="py-2 px-3 text-right font-medium">Ledger</th>
                  <th className="py-2 px-3 text-right font-medium">Accounts</th>
                  <th className="py-2 px-3 text-right font-medium">Payload</th>
                  <th className="py-2 px-3 text-right font-medium">Total ms</th>
                  <th className="py-2 px-3 text-left font-medium">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 font-mono tabular-nums">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                    <td className="py-2 px-3 text-neutral-500 dark:text-neutral-400">{item.runAt}</td>
                    <td className="py-2 px-3 font-sans text-neutral-900 dark:text-neutral-100">{item.mode}</td>
                    <td className="py-2 px-3 text-right text-neutral-800 dark:text-neutral-200">
                      {item.totalLedgerCount}
                    </td>
                    <td className="py-2 px-3 text-right text-neutral-800 dark:text-neutral-200">
                      {item.totalAccountCount ?? ledgerAccounts.length}
                    </td>
                    <td className="py-2 px-3 text-right text-neutral-600 dark:text-neutral-400">
                      {formatByteSize(item.payloadBytes)}
                    </td>
                    <td className="py-2 px-3 text-right text-amber-700 dark:text-amber-300">
                      {item.totalPipelineMs.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 font-sans">
                      {item.isTrialBalanced && item.isBalanceSheetBalanced ? (
                        <span className="text-emerald-700 dark:text-emerald-300">Balanced</span>
                      ) : (
                        <span className="text-rose-700 dark:text-rose-300">Mismatch</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
