import type { DevStressTestInjectPayload } from '../components/DevStressTestPanel';
import type { JournalEntry, LedgerAccount, ProductItem } from '../types';
import {
  computeLatencyPercentiles,
  createMemoryGcMonitor,
  estimateUtf8JsonBytes,
  isStressTestAccountId,
  isStressTestLedgerId,
  isStressTestProductId,
  isStressTestRecordId,
  runStateSyncMicroBenchmark,
  runThunderingHerdSimulation,
  type StressTestBenchmarkResult,
  type ThunderingHerdReport,
} from '../utils/stressTestGenerator';
import type { IPersistencePort, IStressTestService } from './contracts';

/**
 * Development-only Stress Test & Benchmarking Service Container.
 * Extracted out of App.tsx to keep UI components decoupled from synthetic load generation.
 */
export class StressTestService implements IStressTestService {
  readonly serviceId = 'stress-test' as const;

  constructor(private readonly persistence: IPersistencePort) {}

  async inject(params: {
    tenantId: string;
    payload: DevStressTestInjectPayload;
    currentEntries: JournalEntry[];
    currentProducts: ProductItem[];
    currentAccounts: LedgerAccount[];
    onLiveProductUpdate: (product: ProductItem) => void;
  }): Promise<{
    result: StressTestBenchmarkResult;
    nextEntries: JournalEntry[];
    nextProducts: ProductItem[];
    nextAccounts: LedgerAccount[];
  }> {
    const {
      tenantId: tid,
      payload,
      currentEntries,
      currentProducts,
      currentAccounts,
      onLiveProductUpdate,
    } = params;

    const tPipelineStart = performance.now();
    const baselineBytes = estimateUtf8JsonBytes({
      ledgerEntries: currentEntries,
      products: currentProducts,
      ledgerAccounts: currentAccounts,
    });
    const memMonitor = createMemoryGcMonitor(baselineBytes);

    const nextEntries =
      payload.entries.length > 0 ? [...payload.entries, ...currentEntries] : currentEntries;
    let nextProducts =
      payload.products.length > 0 ? [...payload.products, ...currentProducts] : currentProducts;
    const incomingAccounts = payload.accounts || [];
    const nextAccounts =
      incomingAccounts.length > 0 ? [...currentAccounts, ...incomingAccounts] : currentAccounts;

    let outboxEnqueueMs = 0;
    const outboxSamplesMs: number[] = [];
    let thunderingHerdReport: ThunderingHerdReport | undefined;

    const totalEntryCount = payload.entries.length;
    const totalProductCount = payload.products.length;
    const totalAccountCount = incomingAccounts.length;
    const totalWorkUnits = Math.max(1, totalEntryCount + totalProductCount + totalAccountCount);
    let processedUnits = 0;
    const sampleChunkSize = Math.max(10, Math.ceil(totalEntryCount / 10));

    payload.onMemorySample?.(
      memMonitor.recordStep(0, totalWorkUnits, baselineBytes, 'Baseline snapshot captured')
    );

    if (payload.mode === 'thundering_herd') {
      const herdCfg = payload.thunderingHerdConfig || {
        concurrentWorkers: 24,
        wavesPerWorker: 8,
        sharedDocPoolSize: 32,
      };
      let herdTicks = 0;
      const herdRes = await runThunderingHerdSimulation({
        tenantId: tid,
        concurrentWorkers: herdCfg.concurrentWorkers,
        wavesPerWorker: herdCfg.wavesPerWorker,
        sharedDocPoolSize: herdCfg.sharedDocPoolSize,
        dispatchMutation: async ({ product, wave }) => {
          herdTicks += 1;
          onLiveProductUpdate(product);
          if (payload.queueOutbox) {
            const s0 = performance.now();
            await this.persistence.enqueueMutation({
              opType: 'upsert',
              collectionPath: 'products',
              docId: product.id,
              tenantId: tid,
              payload: product,
            });
            outboxSamplesMs.push(performance.now() - s0);
          }
          if (herdTicks % 24 === 0) {
            payload.onMemorySample?.(
              memMonitor.recordStep(
                Math.min(totalWorkUnits, herdTicks),
                herdCfg.concurrentWorkers * herdCfg.wavesPerWorker,
                baselineBytes + herdTicks * 1024,
                `Herd wave ${wave + 1} concurrent write burst`
              )
            );
          }
        },
      });
      thunderingHerdReport = herdRes.report;
      const convergedIds = new Set(herdRes.convergedProducts.map((p) => p.id));
      nextProducts = [
        ...herdRes.convergedProducts,
        ...currentProducts.filter((p) => !convergedIds.has(p.id)),
      ];
    }

    if (payload.entries.length > 0 || payload.products.length > 0) {
      const tOutbox0 = performance.now();
      for (let i = 0; i < payload.entries.length; i++) {
        const je = payload.entries[i];
        if (payload.queueOutbox) {
          const s0 = performance.now();
          await this.persistence.enqueueMutation({
            opType: 'upsert',
            collectionPath: 'ledger_entries',
            docId: je.id,
            tenantId: tid,
            payload: je,
          });
          outboxSamplesMs.push(performance.now() - s0);
        }
        processedUnits += 1;
        if ((i + 1) % sampleChunkSize === 0 || i === payload.entries.length - 1) {
          const approxBytes =
            baselineBytes +
            Math.round(
              ((i + 1) / Math.max(1, payload.entries.length)) *
                estimateUtf8JsonBytes(payload.entries)
            );
          payload.onMemorySample?.(
            memMonitor.recordStep(
              processedUnits,
              totalWorkUnits,
              approxBytes,
              `Ledger batch ${i + 1}/${payload.entries.length}`
            )
          );
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      }

      const prodChunk = Math.max(10, Math.ceil(Math.max(1, payload.products.length) / 5));
      for (let i = 0; i < payload.products.length; i++) {
        const prod = payload.products[i];
        if (payload.queueOutbox) {
          const s0 = performance.now();
          await this.persistence.enqueueMutation({
            opType: 'upsert',
            collectionPath: 'products',
            docId: prod.id,
            tenantId: tid,
            payload: prod,
          });
          outboxSamplesMs.push(performance.now() - s0);
        }
        processedUnits += 1;
        if ((i + 1) % prodChunk === 0 || i === payload.products.length - 1) {
          payload.onMemorySample?.(
            memMonitor.recordStep(
              processedUnits,
              totalWorkUnits,
              baselineBytes + estimateUtf8JsonBytes(payload.entries) + (i + 1) * 512,
              `Product batch ${i + 1}/${payload.products.length}`
            )
          );
        }
      }

      if (payload.queueOutbox && incomingAccounts.length > 0) {
        const accSample = incomingAccounts.slice(0, Math.min(incomingAccounts.length, 250));
        for (const acc of accSample) {
          const s0 = performance.now();
          await this.persistence.enqueueMutation({
            opType: 'upsert',
            collectionPath: 'ledger_accounts',
            docId: acc.id,
            tenantId: tid,
            payload: acc,
          });
          outboxSamplesMs.push(performance.now() - s0);
        }
      }

      if (payload.queueOutbox) {
        outboxEnqueueMs = Math.round(Math.max(0, performance.now() - tOutbox0) * 100) / 100;
      }
    }

    const tFrameStart = performance.now();
    const tLs0 = performance.now();
    let localStorageQuotaWarning: string | undefined;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('succezo_journal_entries_v1', JSON.stringify(nextEntries));
        localStorage.setItem('sest_products_v1', JSON.stringify(nextProducts));
        if (incomingAccounts.length > 0) {
          localStorage.setItem('succezo_ledger_accounts_v1', JSON.stringify(nextAccounts));
        }
      }
    } catch (lsErr: any) {
      localStorageQuotaWarning =
        lsErr?.message ||
        'localStorage 5MB quota exceeded under extreme payload; IndexedDB holds authoritative copy.';
    }
    const localStorageMs = Math.round(Math.max(0, performance.now() - tLs0) * 100) / 100;

    const tIdb0 = performance.now();
    const idbWrites: Promise<any>[] = [
      this.persistence.saveSnapshot(tid, 'ledger_entries', nextEntries),
      this.persistence.saveSnapshot('global', 'products', nextProducts),
    ];
    if (incomingAccounts.length > 0) {
      idbWrites.push(this.persistence.saveSnapshot(tid, 'ledger_accounts', nextAccounts));
    }
    await Promise.all(idbWrites);
    const idbSnapshotMs = Math.round(Math.max(0, performance.now() - tIdb0) * 100) / 100;

    const frameJitterMaxMs = await new Promise<number>((resolve) => {
      if (typeof requestAnimationFrame !== 'function') {
        resolve(0);
        return;
      }
      requestAnimationFrame(() => {
        resolve(Math.round(Math.max(0, performance.now() - tFrameStart) * 100) / 100);
      });
    });

    let storageUsedBytes: number | undefined;
    let storageQuotaBytes: number | undefined;
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        storageUsedBytes = est.usage;
        storageQuotaBytes = est.quota;
      } catch {
        // optional telemetry
      }
    }

    const currentOutbox = await this.persistence.listOutbox();
    const micro = runStateSyncMicroBenchmark({
      ledgerEntries: nextEntries,
      products: nextProducts,
      accounts: nextAccounts,
      outboxItems: currentOutbox,
      jitterChunkSize: 25,
    });
    const outboxPercentiles = computeLatencyPercentiles(outboxSamplesMs);

    payload.onMemorySample?.(
      memMonitor.recordStep(
        totalWorkUnits,
        totalWorkUnits,
        micro.payloadBytes + baselineBytes,
        'Pipeline settled & balanced'
      )
    );
    const memoryGcSummary = memMonitor.finalize(performance.now() - tPipelineStart);

    const totalPipelineMs =
      Math.round(
        (payload.generationMs +
          micro.reconcileMs +
          micro.financialStatementMs +
          micro.deepRollupMs +
          micro.multiAccountReconcileMs +
          idbSnapshotMs +
          outboxEnqueueMs +
          localStorageMs) *
          100
      ) / 100;

    const modeNote =
      payload.mode === 'thundering_herd' && thunderingHerdReport
        ? `Thundering Herd: ${thunderingHerdReport.totalDispatchedMutations} concurrent colliding mutations converged cleanly to ${thunderingHerdReport.convergedDocsCount} docs.`
        : payload.mode === 'account_overflow'
          ? `Account Overflow: +${incomingAccounts.length} nested accounts (depth ${micro.deepNestedReport.maxDepth}) & +${payload.entries.length} multi-account vouchers verified.`
          : `Injected ${payload.entries.length} ledger vouchers + ${payload.products.length} products (${memoryGcSummary.gcEventsDetected} GC cycles, ${memoryGcSummary.gcFrequencyHz} Hz).`;

    const result: StressTestBenchmarkResult = {
      id: `stress-${Date.now().toString(36)}`,
      runAt: new Date().toLocaleTimeString(),
      mode: payload.mode,
      injectedLedgerCount: payload.entries.length,
      injectedProductCount: payload.products.length,
      injectedAccountCount: incomingAccounts.length,
      totalLedgerCount: micro.reconciledLedgerCount,
      totalProductCount: micro.reconciledProductCount,
      totalAccountCount: micro.reconciledAccountCount,
      outboxQueuedCount: currentOutbox.length,
      generationMs: payload.generationMs,
      reconcileMs: micro.reconcileMs,
      financialStatementMs: micro.financialStatementMs,
      idbSnapshotMs,
      outboxEnqueueMs,
      localStorageMs,
      totalPipelineMs,
      payloadBytes: micro.payloadBytes,
      isTrialBalanced: micro.snapshot.isTrialBalanced && micro.deepNestedReport.isDeepRollupBalanced,
      isBalanceSheetBalanced: micro.snapshot.isBalanceSheetBalanced,
      outboxP50Ms: outboxPercentiles.p50Ms,
      outboxP95Ms: outboxPercentiles.p95Ms,
      outboxP99Ms: outboxPercentiles.p99Ms,
      localStorageQuotaWarning,
      storageUsedBytes,
      storageQuotaBytes,
      frameJitterMaxMs,
      multiAccountReport: micro.multiAccountReport,
      deepNestedReport: micro.deepNestedReport,
      networkJitterReport: micro.networkJitterReport,
      thunderingHerdReport,
      memoryGcSummary,
      note: modeNote,
    };

    return { result, nextEntries, nextProducts, nextAccounts };
  }

  async purge(params: {
    tenantId: string;
    currentEntries: JournalEntry[];
    currentProducts: ProductItem[];
    currentAccounts: LedgerAccount[];
  }): Promise<{
    result: StressTestBenchmarkResult;
    cleanedEntries: JournalEntry[];
    cleanedProducts: ProductItem[];
    cleanedAccounts: LedgerAccount[];
  }> {
    const { tenantId: tid, currentEntries, currentProducts, currentAccounts } = params;
    const t0 = performance.now();
    const cleanedEntries = currentEntries.filter((e) => !isStressTestLedgerId(e.id));
    const cleanedProducts = currentProducts.filter((p) => !isStressTestProductId(p.id));
    const cleanedAccounts = currentAccounts.filter((a) => !isStressTestAccountId(a.id));
    const removedEntries = currentEntries.length - cleanedEntries.length;
    const removedProducts = currentProducts.length - cleanedProducts.length;
    const removedAccounts = currentAccounts.length - cleanedAccounts.length;

    const tLs0 = performance.now();
    this.persistence.writeLocal('succezo_journal_entries_v1', cleanedEntries);
    this.persistence.writeLocal('sest_products_v1', cleanedProducts);
    this.persistence.writeLocal('succezo_ledger_accounts_v1', cleanedAccounts);
    const localStorageMs = Math.round(Math.max(0, performance.now() - tLs0) * 100) / 100;

    const tIdb0 = performance.now();
    await Promise.all([
      this.persistence.saveSnapshot(tid, 'ledger_entries', cleanedEntries),
      this.persistence.saveSnapshot('global', 'products', cleanedProducts),
      this.persistence.saveSnapshot(tid, 'ledger_accounts', cleanedAccounts),
    ]);
    const existingOutbox = await this.persistence.listOutbox();
    const stressOutbox = existingOutbox.filter((item) => isStressTestRecordId(item.docId));
    for (const mut of stressOutbox) {
      await this.persistence.removeOutboxMutation(mut.id);
    }
    const idbSnapshotMs = Math.round(Math.max(0, performance.now() - tIdb0) * 100) / 100;

    const remainingOutbox = await this.persistence.listOutbox();
    const micro = runStateSyncMicroBenchmark({
      ledgerEntries: cleanedEntries,
      products: cleanedProducts,
      accounts: cleanedAccounts,
      outboxItems: remainingOutbox,
    });

    const result: StressTestBenchmarkResult = {
      id: `purge-${Date.now().toString(36)}`,
      runAt: new Date().toLocaleTimeString(),
      mode: 'purge',
      injectedLedgerCount: -removedEntries,
      injectedProductCount: -removedProducts,
      injectedAccountCount: -removedAccounts,
      totalLedgerCount: micro.reconciledLedgerCount,
      totalProductCount: micro.reconciledProductCount,
      totalAccountCount: micro.reconciledAccountCount,
      outboxQueuedCount: remainingOutbox.length,
      generationMs: 0,
      reconcileMs: micro.reconcileMs,
      financialStatementMs: micro.financialStatementMs,
      idbSnapshotMs,
      outboxEnqueueMs: 0,
      localStorageMs,
      totalPipelineMs: Math.round(Math.max(0, performance.now() - t0) * 100) / 100,
      payloadBytes: micro.payloadBytes,
      isTrialBalanced: micro.snapshot.isTrialBalanced,
      isBalanceSheetBalanced: micro.snapshot.isBalanceSheetBalanced,
      multiAccountReport: micro.multiAccountReport,
      deepNestedReport: micro.deepNestedReport,
      networkJitterReport: micro.networkJitterReport,
      note: `Purged ${removedEntries} ledger entries, ${removedProducts} products, ${removedAccounts} overflow accounts, and ${stressOutbox.length} outbox mutations.`,
    };

    return { result, cleanedEntries, cleanedProducts, cleanedAccounts };
  }
}
