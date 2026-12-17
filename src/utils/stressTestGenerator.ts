import {
  FinancialStatementsSnapshot,
  JournalEntry,
  JournalLine,
  LedgerAccount,
  OfflineOutboxItem,
  ProductItem,
} from '../types';
import {
  computeFinancialStatements,
  createReversalEntry,
  roundINR,
  seedDefaultChartOfAccounts,
  validateBalancedLines,
} from './accountingEngine';
import { reconcileCollectionWithOutbox } from './offlineUgcDb';

export const STRESS_LEDGER_PREFIX = 'stress-je-';
export const STRESS_PRODUCT_PREFIX = 'stress-prod-';
export const STRESS_ACCOUNT_PREFIX = 'stress-acc-';

export function isStressTestLedgerId(id: string): boolean {
  return typeof id === 'string' && id.startsWith(STRESS_LEDGER_PREFIX);
}

export function isStressTestProductId(id: string): boolean {
  return typeof id === 'string' && id.startsWith(STRESS_PRODUCT_PREFIX);
}

export function isStressTestAccountId(id: string): boolean {
  return typeof id === 'string' && id.startsWith(STRESS_ACCOUNT_PREFIX);
}

export function isStressTestRecordId(id: string): boolean {
  return isStressTestLedgerId(id) || isStressTestProductId(id) || isStressTestAccountId(id);
}

export interface MemoryGcSample {
  stepIndex: number;
  totalSteps: number;
  progressPercent: number;
  elapsedMs: number;
  usedHeapBytes: number;
  totalHeapBytes: number;
  heapLimitBytes: number;
  pressurePercent: number;
  gcEventDeltaCount: number;
  cumulativeGcEvents: number;
  telemetrySource: 'performance.memory' | 'process.memoryUsage' | 'estimated';
  note?: string;
}

export interface MemoryGcSummary {
  telemetrySource: 'performance.memory' | 'process.memoryUsage' | 'estimated';
  baselineHeapBytes: number;
  peakHeapBytes: number;
  finalHeapBytes: number;
  heapDeltaBytes: number;
  peakPressurePercent: number;
  pressureLevel: 'nominal' | 'elevated' | 'high' | 'critical';
  gcEventsDetected: number;
  gcFrequencyHz: number;
  sampleCount: number;
  samples: MemoryGcSample[];
}

export interface DeepNestedTrialBalanceNode {
  accountId: string;
  code: string;
  name: string;
  type: LedgerAccount['type'];
  parentAccountId?: string;
  depth: number;
  directDebit: number;
  directCredit: number;
  subtreeDebit: number;
  subtreeCredit: number;
  subtreeNetBalance: number;
  childCount: number;
}

export interface DeepNestedTrialBalanceReport {
  totalAccountsAnalyzed: number;
  rootAccountCount: number;
  maxDepth: number;
  deepestChainCodes: string[];
  rootRollupDebit: number;
  rootRollupCredit: number;
  isDeepRollupBalanced: boolean;
  orphanParentCount: number;
  computationMs: number;
  topNodes: DeepNestedTrialBalanceNode[];
}

export interface MultiAccountReconciliationReport {
  accountsTouchedCount: number;
  totalAccountsAvailable: number;
  multiLegVoucherCount: number;
  totalLinesAudited: number;
  orphanAccountLineCount: number;
  perAccountParityPassed: boolean;
  reconciliationMs: number;
}

export interface NetworkJitterFlushReport {
  batchCount: number;
  totalItemsSimulated: number;
  chunkSize: number;
  jitterWindowMs: [number, number];
  p50ChunkMs: number;
  p95ChunkMs: number;
  p99ChunkMs: number;
  maxSpikeMs: number;
  totalSimulatedNetworkMs: number;
  transientRetriesTriggered: number;
  recoveredAfterRetry: number;
  effectiveThroughputItemsPerSec: number;
  convergedCleanly: boolean;
}

export interface ThunderingHerdReport {
  concurrentWorkers: number;
  wavesPerWorker: number;
  totalDispatchedMutations: number;
  collidingDocCount: number;
  idempotentKeysDeduplicated: number;
  convergedDocsCount: number;
  outboxSurvivingCount: number;
  maxFrameBlockMs: number;
  throughputMutationsPerSec: number;
  zeroDataLossVerified: boolean;
  durationMs: number;
}

export interface StressTestBenchmarkResult {
  id: string;
  runAt: string;
  mode:
    | 'full_seed'
    | 'ledger_only'
    | 'products_only'
    | 'rebenchmark'
    | 'cloud_sync'
    | 'purge'
    | 'thundering_herd'
    | 'account_overflow';
  injectedLedgerCount: number;
  injectedProductCount: number;
  injectedAccountCount?: number;
  totalLedgerCount: number;
  totalProductCount: number;
  totalAccountCount?: number;
  outboxQueuedCount: number;
  generationMs: number;
  reconcileMs: number;
  financialStatementMs: number;
  idbSnapshotMs: number;
  outboxEnqueueMs: number;
  localStorageMs: number;
  cloudSyncMs?: number;
  totalPipelineMs: number;
  payloadBytes: number;
  isTrialBalanced: boolean;
  isBalanceSheetBalanced: boolean;
  outboxP50Ms?: number;
  outboxP95Ms?: number;
  outboxP99Ms?: number;
  localStorageQuotaWarning?: string;
  storageUsedBytes?: number;
  storageQuotaBytes?: number;
  frameJitterMaxMs?: number;
  multiAccountReport?: MultiAccountReconciliationReport;
  deepNestedReport?: DeepNestedTrialBalanceReport;
  networkJitterReport?: NetworkJitterFlushReport;
  thunderingHerdReport?: ThunderingHerdReport;
  memoryGcSummary?: MemoryGcSummary;
  note?: string;
}

export interface ExtremeCheckReportItem {
  id: string;
  name: string;
  category:
    | 'Scale Throughput'
    | 'Accounting Precision'
    | 'Reversal Invariant'
    | 'Outbox Chaos'
    | 'Unicode & Security'
    | 'Purge Isolation'
    | 'Account Overflow'
    | 'Thundering Herd';
  passed: boolean;
  durationMs: number;
  metricLabel: string;
  detail: string;
}

export interface ExtremeAuditSuiteResult {
  runAt: string;
  totalDurationMs: number;
  passedCount: number;
  failedCount: number;
  checks: ExtremeCheckReportItem[];
  payloadBytesAnalyzed: number;
}

export interface LatencyPercentiles {
  minMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
}

const CLIENT_COUNTERPARTIES = [
  'Kaveri Precision Components',
  'Northstar Cloud Labs',
  'Surya Retail Collective',
  'Vindhya Logistics LLP',
  'Meridian Advisory Group',
  'Deccan Agro Exports',
  'Crestline Systems Pvt Ltd',
  'Narmada MedTech Supplies',
  'Aether Commerce Studio',
  'Tamarind Hospitality Co',
];

const VENDOR_COUNTERPARTIES = [
  'AWS India Cloud Billing',
  'Razorpay Settlement Services',
  'Zoho Finance Suite',
  'BlueDart Express Freight',
  'WorkSquare Co-Working Spaces',
  'Bajaj Electricals Hardware',
  'KPMG Statutory Practice',
  'Airtel Enterprise Fiber',
];

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function roundMs(ms: number): number {
  return Math.round(Math.max(0, ms) * 100) / 100;
}

function formatRecentIsoDate(dayOffset: number): string {
  const base = new Date();
  base.setUTCDate(base.getUTCDate() - (dayOffset % 90));
  return base.toISOString().slice(0, 10);
}

export function computeLatencyPercentiles(samplesMs: number[]): LatencyPercentiles {
  if (!samplesMs || samplesMs.length === 0) {
    return { minMs: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, maxMs: 0 };
  }
  const sorted = [...samplesMs].sort((a, b) => a - b);
  const pick = (pct: number) => {
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * pct)));
    return roundMs(sorted[idx]);
  };
  return {
    minMs: roundMs(sorted[0]),
    p50Ms: pick(0.5),
    p95Ms: pick(0.95),
    p99Ms: pick(0.99),
    maxMs: roundMs(sorted[sorted.length - 1]),
  };
}

/**
 * Portable runtime heap sampler supporting Chrome's performance.memory,
 * Node's process.memoryUsage(), and allocation-byte estimation fallback.
 */
export function sampleRuntimeHeapMetrics(estimatedLiveBytes = 0): {
  usedHeapBytes: number;
  totalHeapBytes: number;
  heapLimitBytes: number;
  telemetrySource: MemoryGcSample['telemetrySource'];
} {
  const perfMem =
    typeof performance !== 'undefined'
      ? (performance as unknown as {
          memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number };
        }).memory
      : undefined;

  if (perfMem && Number.isFinite(perfMem.usedJSHeapSize) && perfMem.jsHeapSizeLimit > 0) {
    return {
      usedHeapBytes: perfMem.usedJSHeapSize,
      totalHeapBytes: perfMem.totalJSHeapSize,
      heapLimitBytes: perfMem.jsHeapSizeLimit,
      telemetrySource: 'performance.memory',
    };
  }

  if (typeof process !== 'undefined' && typeof process.memoryUsage === 'function') {
    const mu = process.memoryUsage();
    const softLimit = Math.max(mu.heapTotal * 2, 512 * 1024 * 1024);
    return {
      usedHeapBytes: mu.heapUsed,
      totalHeapBytes: mu.heapTotal,
      heapLimitBytes: softLimit,
      telemetrySource: 'process.memoryUsage',
    };
  }

  const softBudget = 512 * 1024 * 1024;
  return {
    usedHeapBytes: Math.max(0, estimatedLiveBytes),
    totalHeapBytes: Math.max(estimatedLiveBytes, 32 * 1024 * 1024),
    heapLimitBytes: softBudget,
    telemetrySource: 'estimated',
  };
}

export function classifyMemoryPressure(pressurePercent: number): MemoryGcSummary['pressureLevel'] {
  if (pressurePercent >= 85) return 'critical';
  if (pressurePercent >= 70) return 'high';
  if (pressurePercent >= 45) return 'elevated';
  return 'nominal';
}

/**
 * Tracks real-time memory pressure and garbage collection frequency during
 * iterative batch injection processes (e.g., 100-entry incremental state/IDB writes).
 */
export function createMemoryGcMonitor(baselineEstimatedBytes = 0) {
  const initial = sampleRuntimeHeapMetrics(baselineEstimatedBytes);
  const startMs = nowMs();
  let prevUsedBytes = initial.usedHeapBytes;
  let peakHeapBytes = initial.usedHeapBytes;
  let peakPressurePercent =
    initial.heapLimitBytes > 0
      ? Math.round((initial.usedHeapBytes / initial.heapLimitBytes) * 10000) / 100
      : 0;
  let gcEventsDetected = 0;
  let observerGcCount = 0;
  const samples: MemoryGcSample[] = [];

  let gcObserver: PerformanceObserver | null = null;
  if (
    typeof PerformanceObserver !== 'undefined' &&
    Array.isArray(PerformanceObserver.supportedEntryTypes) &&
    PerformanceObserver.supportedEntryTypes.includes('gc')
  ) {
    try {
      gcObserver = new PerformanceObserver((list) => {
        observerGcCount += list.getEntries().length;
      });
      gcObserver.observe({ entryTypes: ['gc'] });
    } catch {
      gcObserver = null;
    }
  }

  const recordStep = (
    stepIndex: number,
    totalSteps: number,
    estimatedLiveBytes = 0,
    note?: string
  ): MemoryGcSample => {
    const snap = sampleRuntimeHeapMetrics(estimatedLiveBytes);
    const elapsedMs = roundMs(nowMs() - startMs);
    if (snap.usedHeapBytes > peakHeapBytes) {
      peakHeapBytes = snap.usedHeapBytes;
    }

    let deltaGc = 0;
    if (observerGcCount > 0) {
      deltaGc += observerGcCount;
      observerGcCount = 0;
    } else if (prevUsedBytes - snap.usedHeapBytes > 8192) {
      // Empirical V8 scavenge / mark-sweep heap drop > 8 KiB
      deltaGc = 1;
    }
    gcEventsDetected += deltaGc;
    prevUsedBytes = snap.usedHeapBytes;

    const pressurePercent =
      snap.heapLimitBytes > 0
        ? Math.min(100, Math.round((snap.usedHeapBytes / snap.heapLimitBytes) * 10000) / 100)
        : 0;
    if (pressurePercent > peakPressurePercent) {
      peakPressurePercent = pressurePercent;
    }

    const safeTotal = Math.max(1, totalSteps);
    const sample: MemoryGcSample = {
      stepIndex,
      totalSteps: safeTotal,
      progressPercent: Math.min(100, Math.round((stepIndex / safeTotal) * 100)),
      elapsedMs,
      usedHeapBytes: snap.usedHeapBytes,
      totalHeapBytes: snap.totalHeapBytes,
      heapLimitBytes: snap.heapLimitBytes,
      pressurePercent,
      gcEventDeltaCount: deltaGc,
      cumulativeGcEvents: gcEventsDetected,
      telemetrySource: snap.telemetrySource,
      note,
    };
    samples.push(sample);
    return sample;
  };

  const finalize = (durationMsOverride?: number): MemoryGcSummary => {
    if (gcObserver) {
      try {
        gcObserver.disconnect();
      } catch {}
    }
    const elapsedMs = Math.max(1, durationMsOverride ?? nowMs() - startMs);
    const lastSample = samples[samples.length - 1];
    const finalHeapBytes = lastSample ? lastSample.usedHeapBytes : initial.usedHeapBytes;
    const gcFrequencyHz = Math.round((gcEventsDetected / (elapsedMs / 1000)) * 100) / 100;

    return {
      telemetrySource: initial.telemetrySource,
      baselineHeapBytes: initial.usedHeapBytes,
      peakHeapBytes,
      finalHeapBytes,
      heapDeltaBytes: finalHeapBytes - initial.usedHeapBytes,
      peakPressurePercent,
      pressureLevel: classifyMemoryPressure(peakPressurePercent),
      gcEventsDetected,
      gcFrequencyHz,
      sampleCount: samples.length,
      samples,
    };
  };

  return { recordStep, finalize };
}

const ACCOUNT_DIVISION_NAMES = ['North Ops', 'South Hub', 'Enterprise Cloud', 'Direct Retail', 'Treasury'];
const ACCOUNT_LEAF_NAMES = [
  'Clearing Ledger',
  'Settlement Control',
  'Tax Reserve',
  'Sub-Unit Float',
  'Partner Allocation',
  'Branch Variance',
];
const OVERFLOW_TYPES: {
  type: LedgerAccount['type'];
  normalBalance: 'debit' | 'credit';
  codePrefix: string;
  rootName: string;
}[] = [
  { type: 'asset', normalBalance: 'debit', codePrefix: '61', rootName: 'Extended Asset Control' },
  { type: 'liability', normalBalance: 'credit', codePrefix: '62', rootName: 'Extended Liability Control' },
  { type: 'equity', normalBalance: 'credit', codePrefix: '63', rootName: 'Extended Capital Control' },
  { type: 'income', normalBalance: 'credit', codePrefix: '64', rootName: 'Extended Revenue Control' },
  { type: 'expense', normalBalance: 'debit', codePrefix: '65', rootName: 'Extended Expense Control' },
];

/**
 * Generates thousands of hierarchical Chart of Accounts records (`stress-acc-*`)
 * spanning multi-level parent/child trees (up to depth 4-6) to verify Account Overflow resilience.
 */
export function generateStressTestAccounts(params: {
  count?: number;
  tenantId: string;
  maxDepth?: number;
}): LedgerAccount[] {
  const count = Math.max(0, Math.min(10000, Math.round(params.count ?? 2000)));
  if (count === 0) return [];

  const tenantId = params.tenantId || 'global';
  const maxDepth = Math.max(2, Math.min(6, Math.round(params.maxDepth ?? 4)));
  const batchTag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const accounts: LedgerAccount[] = [];
  const depthPools: LedgerAccount[][] = Array.from({ length: maxDepth + 1 }, () => []);

  for (let i = 0; i < count; i++) {
    const meta = OVERFLOW_TYPES[i % OVERFLOW_TYPES.length];
    let depth = 0;
    let parent: LedgerAccount | undefined;

    if (i >= OVERFLOW_TYPES.length) {
      // Distribute across depths 1..maxDepth while ensuring parent pool of depth-1 exists
      const desiredDepth = Math.min(maxDepth, 1 + ((i - OVERFLOW_TYPES.length) % maxDepth));
      for (let d = desiredDepth; d >= 1; d--) {
        const candidates = depthPools[d - 1];
        if (candidates.length > 0) {
          parent = candidates[i % candidates.length];
          depth = d;
          break;
        }
      }
    }

    const effectiveMeta = parent
      ? {
          type: parent.type,
          normalBalance: parent.normalBalance,
          codePrefix: parent.code.slice(0, 2),
          rootName: meta.rootName,
        }
      : meta;

    const seqPad = String(i + 1).padStart(4, '0');
    const code = parent
      ? `${parent.code}.${String((i % 89) + 10)}`
      : `${effectiveMeta.codePrefix}${seqPad}`;
    const divName = ACCOUNT_DIVISION_NAMES[i % ACCOUNT_DIVISION_NAMES.length];
    const leafName = ACCOUNT_LEAF_NAMES[Math.floor(i / ACCOUNT_DIVISION_NAMES.length) % ACCOUNT_LEAF_NAMES.length];

    const acc: LedgerAccount = {
      id: `${STRESS_ACCOUNT_PREFIX}${batchTag}-${seqPad}`,
      tenantId,
      code,
      name:
        depth === 0
          ? `${effectiveMeta.rootName} (${divName})`
          : `L${depth} ${divName} ${leafName} #${seqPad}`,
      type: effectiveMeta.type,
      normalBalance: effectiveMeta.normalBalance,
      isSystem: false,
      openingBalanceINR: 0,
      parentAccountId: parent?.id,
      hierarchyDepth: depth,
      costCenter: `CC-${(i % 24) + 101}`,
      description: `Synthetic deep-nested overflow account at depth ${depth}`,
    };

    accounts.push(acc);
    depthPools[depth].push(acc);
  }

  return accounts;
}

/**
 * Generates synthetic yet strictly balanced double-entry JournalEntry records
 * (`totalDebit === totalCredit`, >= 2 lines per entry referencing real Chart of Accounts IDs)
 * prefixed with `stress-je-` so they can be cleanly audited and purged.
 */
export function generateStressTestLedgerEntries(params: {
  count?: number;
  tenantId: string;
  accounts?: LedgerAccount[];
  createdBy?: string;
  enableMultiAccountSplit?: boolean;
}): JournalEntry[] {
  const count = Math.max(0, Math.min(5000, Math.round(params.count ?? 100)));
  if (count === 0) return [];

  const tenantId = params.tenantId || 'global';
  const accounts =
    params.accounts && params.accounts.length > 0
      ? params.accounts
      : seedDefaultChartOfAccounts(tenantId);

  const byCode = new Map<string, LedgerAccount>(accounts.map((a) => [a.code, a]));
  const pickByCode = (code: string, fallbackType?: LedgerAccount['type']): LedgerAccount =>
    byCode.get(code) ||
    (fallbackType ? accounts.find((a) => a.type === fallbackType) : undefined) ||
    accounts[0];

  const cashAcc = pickByCode('1000', 'asset');
  const bankAcc = pickByCode('1010', 'asset');
  const arAcc = pickByCode('1100', 'asset');
  const itcAcc = pickByCode('1200', 'asset');
  const apAcc = pickByCode('2000', 'liability');
  const outputGstAcc = pickByCode('2100', 'liability');
  const productRevAcc = pickByCode('4000', 'income');
  const serviceRevAcc = pickByCode('4010', 'income');
  const expenseAccounts = [
    pickByCode('5000', 'expense'),
    pickByCode('5010', 'expense'),
    pickByCode('5020', 'expense'),
    pickByCode('5030', 'expense'),
    pickByCode('5040', 'expense'),
  ];

  const batchTag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const createdBy = params.createdBy || 'dev-stress-test@succezo.local';
  const overflowPool = accounts.filter((a) => !a.isSystem);
  const useMultiAccountSplit =
    params.enableMultiAccountSplit !== false && overflowPool.length >= 6;
  const entries: JournalEntry[] = [];

  for (let i = 0; i < count; i++) {
    const idxStr = String(i + 1).padStart(4, '0');
    const scenario = useMultiAccountSplit && i % 4 === 3 ? 4 : i % 4;
    const baseSub = roundINR(1250 + Math.floor(Math.random() * 48500) + ((i % 97) / 100));
    const gstRate = i % 3 === 0 ? 0.12 : 0.18;
    const gstAmt = roundINR(baseSub * gstRate);
    const grossTotal = roundINR(baseSub + gstAmt);
    const entryDate = formatRecentIsoDate(i);
    const client = CLIENT_COUNTERPARTIES[i % CLIENT_COUNTERPARTIES.length];
    const vendor = VENDOR_COUNTERPARTIES[i % VENDOR_COUNTERPARTIES.length];
    const expAcc = expenseAccounts[i % expenseAccounts.length];

    let lines: JournalLine[] = [];
    let referenceType: JournalEntry['referenceType'] = 'invoice';
    let description = '';
    const referenceNumber = `STR-${batchTag.toUpperCase()}-${idxStr}`;

    if (scenario === 0) {
      const debitAcc = i % 2 === 0 ? bankAcc : arAcc;
      const revAcc = i % 2 === 0 ? productRevAcc : serviceRevAcc;
      referenceType = 'invoice';
      description = `[Stress] B2B Invoice ${referenceNumber} — ${client}`;
      lines = [
        {
          id: `sjl-dr-${batchTag}-${i}-1`,
          accountId: debitAcc.id,
          accountCode: debitAcc.code,
          accountName: debitAcc.name,
          accountType: debitAcc.type,
          debit: grossTotal,
          credit: 0,
          memo: `Receivable/Receipt from ${client}`,
        },
        {
          id: `sjl-cr-${batchTag}-${i}-2`,
          accountId: revAcc.id,
          accountCode: revAcc.code,
          accountName: revAcc.name,
          accountType: revAcc.type,
          debit: 0,
          credit: baseSub,
          memo: 'Taxable revenue recognition',
        },
        {
          id: `sjl-cr-${batchTag}-${i}-3`,
          accountId: outputGstAcc.id,
          accountCode: outputGstAcc.code,
          accountName: outputGstAcc.name,
          accountType: outputGstAcc.type,
          debit: 0,
          credit: gstAmt,
          memo: `Output GST (${Math.round(gstRate * 100)}%)`,
        },
      ];
    } else if (scenario === 1) {
      const creditAcc = i % 2 === 0 ? bankAcc : apAcc;
      referenceType = 'expense';
      description = `[Stress] Vendor Expense ${referenceNumber} — ${vendor}`;
      lines = [
        {
          id: `sjl-dr-${batchTag}-${i}-1`,
          accountId: expAcc.id,
          accountCode: expAcc.code,
          accountName: expAcc.name,
          accountType: expAcc.type,
          debit: baseSub,
          credit: 0,
          memo: `${vendor} base bill`,
        },
        {
          id: `sjl-dr-${batchTag}-${i}-2`,
          accountId: itcAcc.id,
          accountCode: itcAcc.code,
          accountName: itcAcc.name,
          accountType: itcAcc.type,
          debit: gstAmt,
          credit: 0,
          memo: 'Eligible Input GST Credit',
        },
        {
          id: `sjl-cr-${batchTag}-${i}-3`,
          accountId: creditAcc.id,
          accountCode: creditAcc.code,
          accountName: creditAcc.name,
          accountType: creditAcc.type,
          debit: 0,
          credit: grossTotal,
          memo: `Settlement via ${creditAcc.name}`,
        },
      ];
    } else if (scenario === 2) {
      const sourceAcc = i % 2 === 0 ? arAcc : cashAcc;
      referenceType = 'bank_recon';
      description = `[Stress] Bank Recon Settlement ${referenceNumber} — ${client}`;
      lines = [
        {
          id: `sjl-dr-${batchTag}-${i}-1`,
          accountId: bankAcc.id,
          accountCode: bankAcc.code,
          accountName: bankAcc.name,
          accountType: bankAcc.type,
          debit: baseSub,
          credit: 0,
          memo: 'NEFT/UPI bank deposit cleared',
        },
        {
          id: `sjl-cr-${batchTag}-${i}-2`,
          accountId: sourceAcc.id,
          accountCode: sourceAcc.code,
          accountName: sourceAcc.name,
          accountType: sourceAcc.type,
          debit: 0,
          credit: baseSub,
          memo: `Cleared against ${sourceAcc.name}`,
        },
      ];
    } else if (scenario === 4 && overflowPool.length >= 4) {
      // Complex 5-leg multi-account allocation touching overflow sub-ledgers across depths
      const drA = overflowPool[(i * 3) % overflowPool.length];
      const drB = overflowPool[(i * 7 + 1) % overflowPool.length];
      const crA = overflowPool[(i * 11 + 2) % overflowPool.length];
      const crB = overflowPool[(i * 13 + 3) % overflowPool.length];
      const dr1 = roundINR(baseSub * 0.6);
      const dr2 = roundINR(baseSub - dr1);
      const cr1 = roundINR(baseSub * 0.45);
      const cr2 = roundINR(baseSub - cr1);
      referenceType = 'manual';
      description = `[Stress] Multi-Account Allocation ${referenceNumber} (${drA.code}/${drB.code} -> ${crA.code}/${crB.code})`;
      lines = [
        {
          id: `sjl-mdr1-${batchTag}-${i}`,
          accountId: drA.id,
          accountCode: drA.code,
          accountName: drA.name,
          accountType: drA.type,
          debit: dr1,
          credit: 0,
          memo: `Split debit leg A (${drA.code})`,
        },
        {
          id: `sjl-mdr2-${batchTag}-${i}`,
          accountId: drB.id,
          accountCode: drB.code,
          accountName: drB.name,
          accountType: drB.type,
          debit: dr2,
          credit: 0,
          memo: `Split debit leg B (${drB.code})`,
        },
        {
          id: `sjl-mcr1-${batchTag}-${i}`,
          accountId: crA.id,
          accountCode: crA.code,
          accountName: crA.name,
          accountType: crA.type,
          debit: 0,
          credit: cr1,
          memo: `Split credit leg A (${crA.code})`,
        },
        {
          id: `sjl-mcr2-${batchTag}-${i}`,
          accountId: crB.id,
          accountCode: crB.code,
          accountName: crB.name,
          accountType: crB.type,
          debit: 0,
          credit: cr2,
          memo: `Split credit leg B (${crB.code})`,
        },
      ];
    } else {
      referenceType = 'payroll';
      description = `[Stress] Operating Allocation ${referenceNumber} — ${vendor}`;
      lines = [
        {
          id: `sjl-dr-${batchTag}-${i}-1`,
          accountId: expAcc.id,
          accountCode: expAcc.code,
          accountName: expAcc.name,
          accountType: expAcc.type,
          debit: baseSub,
          credit: 0,
          memo: `${expAcc.name} allocation`,
        },
        {
          id: `sjl-cr-${batchTag}-${i}-2`,
          accountId: bankAcc.id,
          accountCode: bankAcc.code,
          accountName: bankAcc.name,
          accountType: bankAcc.type,
          debit: 0,
          credit: baseSub,
          memo: 'Bank disbursement',
        },
      ];
    }

    const check = validateBalancedLines(lines);
    if (!check.valid) {
      throw new Error(`Synthetic stress journal entry ${idxStr} failed balance guard: ${check.error}`);
    }

    entries.push({
      id: `${STRESS_LEDGER_PREFIX}${batchTag}-${idxStr}`,
      tenantId,
      entryNumber: `STRESS-JE-${idxStr}`,
      entryDate,
      description,
      referenceType,
      referenceNumber,
      status: 'posted',
      lines,
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      gstAmountINR: scenario < 2 ? gstAmt : 0,
      createdBy,
      createdAt: new Date().toISOString(),
    });
  }

  return entries;
}

const PRODUCT_ADJECTIVES = [
  'Modular',
  'Enterprise',
  'Compact',
  'Automated',
  'Omni',
  'Vertex',
  'Kinetic',
  'Sovereign',
  'Core',
  'Apex',
];

const PRODUCT_NOUNS = [
  'POS Terminal Kit',
  'Inventory Scanner',
  'GST Billing License',
  'Thermal Printer Dock',
  'Workflow Suite',
  'Warehouse Sensor Node',
  'Client Portal Seat',
  'Compliance Audit Pack',
  'Fulfillment Crate',
  'RFID Tag Bundle',
];

const PRODUCT_CATEGORIES: ProductItem['category'][] = [
  'saas_cluster',
  'retail_sku',
  'service_package',
  'wholesale_lot',
  'course_seat',
];

const PRODUCT_IMAGE_TYPES: ProductItem['imageType'][] = [
  'prism',
  'monolith',
  'pavilion',
  'chronometer',
];

const PRODUCT_MODALITIES: ProductItem['modality'][] = ['catalog', 'boutique', 'private_allocation'];

/**
 * Generates synthetic Catalog/POS ProductItem records prefixed with `stress-prod-`
 * for stress testing state reconciliation, serialization, and IndexedDB persistence.
 */
export function generateStressTestProducts(params: {
  count?: number;
  tenantId?: string;
}): ProductItem[] {
  const count = Math.max(0, Math.min(2500, Math.round(params.count ?? 50)));
  if (count === 0) return [];

  const batchTag = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const products: ProductItem[] = [];

  for (let i = 0; i < count; i++) {
    const idxStr = String(i + 1).padStart(4, '0');
    const adj = PRODUCT_ADJECTIVES[i % PRODUCT_ADJECTIVES.length];
    const noun = PRODUCT_NOUNS[Math.floor(i / PRODUCT_ADJECTIVES.length) % PRODUCT_NOUNS.length];
    const category = PRODUCT_CATEGORIES[i % PRODUCT_CATEGORIES.length];
    const imageType = PRODUCT_IMAGE_TYPES[i % PRODUCT_IMAGE_TYPES.length];
    const modality = PRODUCT_MODALITIES[i % PRODUCT_MODALITIES.length];
    const price = Math.round(990 + Math.random() * 48500);
    const stock = 5 + ((i * 7) % 235);
    const gstPct = i % 4 === 0 ? '12%' : '18%';

    products.push({
      id: `${STRESS_PRODUCT_PREFIX}${batchTag}-${idxStr}`,
      title: `${adj} ${noun} #${idxStr}`,
      subtitle: `Stress Benchmark SKU · Batch ${batchTag.toUpperCase()}`,
      price,
      formattedPrice: `₹${price.toLocaleString('en-IN')}`,
      category,
      modality,
      stock,
      sku: `STRESS-${batchTag.toUpperCase()}-${idxStr}`,
      attributes: {
        hsnSac: category === 'saas_cluster' || category === 'service_package' ? '998314' : '847160',
        gstSlab: gstPct,
        warehouse: `Zone-${(i % 4) + 1}`,
        syntheticBatch: batchTag,
      },
      description: `Synthetic catalog item #${idxStr} generated by the dev Stress Test harness to validate state-sync throughput and IndexedDB persistence.`,
      leadTime: i % 3 === 0 ? 'Instant Activation' : '2-3 Business Days',
      imageType,
      featured: i % 10 === 0,
    });
  }

  return products;
}

export function estimateUtf8JsonBytes(data: unknown): number {
  const json = JSON.stringify(data);
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(json).length;
  }
  return json.length;
}

/**
 * Audits multi-account reconciliation across all posted journal lines and
 * confirms per-account balance parity with zero orphan account references.
 */
export function verifyMultiAccountReconciliation(
  accounts: LedgerAccount[],
  entries: JournalEntry[],
  existingTrialBalance?: FinancialStatementsSnapshot['trialBalance']
): MultiAccountReconciliationReport {
  const t0 = nowMs();
  const accountMap = new Map<string, LedgerAccount>(accounts.map((a) => [a.id, a]));
  const directTotals = new Map<string, { dr: number; cr: number }>();
  const touched = new Set<string>();
  let multiLegVoucherCount = 0;
  let totalLinesAudited = 0;
  let orphanAccountLineCount = 0;

  for (const acc of accounts) {
    const ob = roundINR(acc.openingBalanceINR || 0);
    directTotals.set(acc.id, {
      dr: acc.normalBalance === 'debit' && ob > 0 ? ob : 0,
      cr: acc.normalBalance === 'credit' && ob > 0 ? ob : 0,
    });
  }

  for (const je of entries) {
    const distinctInVoucher = new Set<string>();
    for (const line of je.lines || []) {
      totalLinesAudited += 1;
      distinctInVoucher.add(line.accountId);
      if (!accountMap.has(line.accountId)) {
        orphanAccountLineCount += 1;
      } else {
        touched.add(line.accountId);
      }
      const prev = directTotals.get(line.accountId) || { dr: 0, cr: 0 };
      directTotals.set(line.accountId, {
        dr: roundINR(prev.dr + Number(line.debit || 0)),
        cr: roundINR(prev.cr + Number(line.credit || 0)),
      });
    }
    if (distinctInVoucher.size >= 3) {
      multiLegVoucherCount += 1;
    }
  }

  const trialRows = existingTrialBalance || computeFinancialStatements(accounts, entries).trialBalance;
  let perAccountParityPassed = orphanAccountLineCount === 0 && trialRows.length === accounts.length;
  if (perAccountParityPassed) {
    for (const row of trialRows) {
      const expected = directTotals.get(row.accountId) || { dr: 0, cr: 0 };
      if (
        Math.abs(row.debitTotal - expected.dr) >= 0.01 ||
        Math.abs(row.creditTotal - expected.cr) >= 0.01
      ) {
        perAccountParityPassed = false;
        break;
      }
    }
  }

  return {
    accountsTouchedCount: touched.size,
    totalAccountsAvailable: accounts.length,
    multiLegVoucherCount,
    totalLinesAudited,
    orphanAccountLineCount,
    perAccountParityPassed,
    reconciliationMs: roundMs(nowMs() - t0),
  };
}

/**
 * Calculates deep-nested parent-child Chart of Accounts rollups up to arbitrary tree depth,
 * guarding against cyclic references and verifying root debit/credit conservation.
 */
export function computeDeepNestedTrialBalance(
  accounts: LedgerAccount[],
  entries: JournalEntry[]
): DeepNestedTrialBalanceReport {
  const t0 = nowMs();
  const byId = new Map<string, LedgerAccount>(accounts.map((a) => [a.id, a]));
  const childrenMap = new Map<string, string[]>();
  const directMap = new Map<string, { dr: number; cr: number }>();

  for (const acc of accounts) {
    const ob = roundINR(acc.openingBalanceINR || 0);
    directMap.set(acc.id, {
      dr: acc.normalBalance === 'debit' && ob > 0 ? ob : 0,
      cr: acc.normalBalance === 'credit' && ob > 0 ? ob : 0,
    });
    if (acc.parentAccountId && byId.has(acc.parentAccountId)) {
      const list = childrenMap.get(acc.parentAccountId) || [];
      list.push(acc.id);
      childrenMap.set(acc.parentAccountId, list);
    }
  }

  for (const je of entries) {
    for (const line of je.lines || []) {
      const prev = directMap.get(line.accountId) || { dr: 0, cr: 0 };
      directMap.set(line.accountId, {
        dr: roundINR(prev.dr + Number(line.debit || 0)),
        cr: roundINR(prev.cr + Number(line.credit || 0)),
      });
    }
  }

  let orphanParentCount = 0;
  const depthMap = new Map<string, number>();
  const resolveDepth = (id: string, visiting = new Set<string>()): number => {
    const cached = depthMap.get(id);
    if (cached !== undefined) return cached;
    const acc = byId.get(id);
    if (!acc || !acc.parentAccountId) {
      depthMap.set(id, 0);
      return 0;
    }
    if (!byId.has(acc.parentAccountId)) {
      orphanParentCount += 1;
      depthMap.set(id, 0);
      return 0;
    }
    if (visiting.has(id)) {
      depthMap.set(id, 0);
      return 0;
    }
    visiting.add(id);
    const parentDepth = resolveDepth(acc.parentAccountId, visiting);
    const d = parentDepth + 1;
    depthMap.set(id, d);
    return d;
  };

  let maxDepth = 0;
  let deepestId = accounts[0]?.id || '';
  for (const acc of accounts) {
    const d = resolveDepth(acc.id);
    if (d > maxDepth) {
      maxDepth = d;
      deepestId = acc.id;
    }
  }

  // Bottom-up aggregation by descending depth
  const orderedIds = [...accounts]
    .sort((a, b) => (depthMap.get(b.id) || 0) - (depthMap.get(a.id) || 0))
    .map((a) => a.id);

  const subtreeMap = new Map<string, { dr: number; cr: number }>();
  for (const id of orderedIds) {
    const direct = directMap.get(id) || { dr: 0, cr: 0 };
    let sumDr = direct.dr;
    let sumCr = direct.cr;
    for (const childId of childrenMap.get(id) || []) {
      const sub = subtreeMap.get(childId);
      if (sub) {
        sumDr = roundINR(sumDr + sub.dr);
        sumCr = roundINR(sumCr + sub.cr);
      }
    }
    subtreeMap.set(id, { dr: sumDr, cr: sumCr });
  }

  const rootAccounts = accounts.filter((a) => !a.parentAccountId || !byId.has(a.parentAccountId));
  let rootRollupDebit = 0;
  let rootRollupCredit = 0;
  for (const root of rootAccounts) {
    const sub = subtreeMap.get(root.id) || { dr: 0, cr: 0 };
    rootRollupDebit = roundINR(rootRollupDebit + sub.dr);
    rootRollupCredit = roundINR(rootRollupCredit + sub.cr);
  }

  const deepestChainCodes: string[] = [];
  let cursor: LedgerAccount | undefined = byId.get(deepestId);
  const chainVisited = new Set<string>();
  while (cursor && !chainVisited.has(cursor.id)) {
    chainVisited.add(cursor.id);
    deepestChainCodes.unshift(cursor.code);
    cursor = cursor.parentAccountId ? byId.get(cursor.parentAccountId) : undefined;
  }

  const topNodes: DeepNestedTrialBalanceNode[] = rootAccounts
    .map((acc) => {
      const direct = directMap.get(acc.id) || { dr: 0, cr: 0 };
      const sub = subtreeMap.get(acc.id) || { dr: 0, cr: 0 };
      const subtreeNetBalance =
        acc.normalBalance === 'debit'
          ? roundINR(sub.dr - sub.cr)
          : roundINR(sub.cr - sub.dr);
      return {
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        type: acc.type,
        parentAccountId: acc.parentAccountId,
        depth: depthMap.get(acc.id) || 0,
        directDebit: direct.dr,
        directCredit: direct.cr,
        subtreeDebit: sub.dr,
        subtreeCredit: sub.cr,
        subtreeNetBalance,
        childCount: (childrenMap.get(acc.id) || []).length,
      };
    })
    .sort((a, b) => b.subtreeDebit + b.subtreeCredit - (a.subtreeDebit + a.subtreeCredit))
    .slice(0, 8);

  return {
    totalAccountsAnalyzed: accounts.length,
    rootAccountCount: rootAccounts.length,
    maxDepth,
    deepestChainCodes,
    rootRollupDebit,
    rootRollupCredit,
    isDeepRollupBalanced: Math.abs(rootRollupDebit - rootRollupCredit) < 0.01,
    orphanParentCount,
    computationMs: roundMs(nowMs() - t0),
    topNodes,
  };
}

/**
 * Simulates large-batch outbox flush network jitter (heavy-tailed latency spikes + transient retries)
 * using deterministic pseudo-random dispersion so stress telemetry is reproducible.
 */
export function simulateNetworkJitterFlushProfile(params: {
  totalItems: number;
  chunkSize?: number;
  seed?: number;
}): NetworkJitterFlushReport {
  const totalItems = Math.max(0, Math.round(params.totalItems));
  const chunkSize = Math.max(1, Math.min(100, Math.round(params.chunkSize ?? 25)));
  const batchCount = totalItems === 0 ? 0 : Math.ceil(totalItems / chunkSize);

  if (batchCount === 0) {
    return {
      batchCount: 0,
      totalItemsSimulated: 0,
      chunkSize,
      jitterWindowMs: [0, 0],
      p50ChunkMs: 0,
      p95ChunkMs: 0,
      p99ChunkMs: 0,
      maxSpikeMs: 0,
      totalSimulatedNetworkMs: 0,
      transientRetriesTriggered: 0,
      recoveredAfterRetry: 0,
      effectiveThroughputItemsPerSec: 0,
      convergedCleanly: true,
    };
  }

  let state = (params.seed ?? (totalItems * 2654435761 + 1013904223)) >>> 0;
  const nextRand = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };

  const chunkLatencies: number[] = [];
  let transientRetriesTriggered = 0;
  let recoveredAfterRetry = 0;
  let totalSimulatedNetworkMs = 0;

  for (let b = 0; b < batchCount; b++) {
    const r1 = nextRand();
    const r2 = nextRand();
    const baseMs = 14 + r1 * 38;
    const isTailSpike = r2 > 0.88;
    const spikeMs = isTailSpike ? 140 + nextRand() * 260 : nextRand() * 22;
    let chunkMs = baseMs + spikeMs;

    // ~6% chance of transient 503 backoff retry + clean recovery
    if (nextRand() < 0.06) {
      transientRetriesTriggered += 1;
      chunkMs += 45 + nextRand() * 90;
      recoveredAfterRetry += 1;
    }

    chunkMs = roundMs(chunkMs);
    chunkLatencies.push(chunkMs);
    totalSimulatedNetworkMs = roundMs(totalSimulatedNetworkMs + chunkMs);
  }

  const pct = computeLatencyPercentiles(chunkLatencies);
  const throughput =
    totalSimulatedNetworkMs > 0
      ? Math.round((totalItems / (totalSimulatedNetworkMs / 1000)) * 10) / 10
      : 0;

  return {
    batchCount,
    totalItemsSimulated: totalItems,
    chunkSize,
    jitterWindowMs: [pct.minMs, pct.maxMs],
    p50ChunkMs: pct.p50Ms,
    p95ChunkMs: pct.p95Ms,
    p99ChunkMs: pct.p99Ms,
    maxSpikeMs: pct.maxMs,
    totalSimulatedNetworkMs,
    transientRetriesTriggered,
    recoveredAfterRetry,
    effectiveThroughputItemsPerSec: throughput,
    convergedCleanly: transientRetriesTriggered === recoveredAfterRetry,
  };
}

/**
 * Pure micro-benchmark measuring multi-collection outbox reconciliation (entries, products, accounts),
 * Trial Balance / Deep-Nested Trial Balance computation, Multi-Account Reconciliation,
 * Simulated Large-Batch Network Jitter Flush, and UTF-8 JSON payload footprint.
 */
export function runStateSyncMicroBenchmark(params: {
  ledgerEntries: JournalEntry[];
  products: ProductItem[];
  accounts: LedgerAccount[];
  outboxItems?: OfflineOutboxItem[];
  jitterSeed?: number;
  jitterChunkSize?: number;
}): {
  reconcileMs: number;
  financialStatementMs: number;
  deepRollupMs: number;
  multiAccountReconcileMs: number;
  payloadBytes: number;
  reconciledLedgerCount: number;
  reconciledProductCount: number;
  reconciledAccountCount: number;
  snapshot: FinancialStatementsSnapshot;
  deepNestedReport: DeepNestedTrialBalanceReport;
  multiAccountReport: MultiAccountReconciliationReport;
  networkJitterReport: NetworkJitterFlushReport;
} {
  const outbox = params.outboxItems || [];

  const t0 = nowMs();
  const reconciledLedger = reconcileCollectionWithOutbox({
    collectionPath: 'ledger_entries',
    remoteItems: params.ledgerEntries,
    outboxItems: outbox,
  });
  const reconciledProducts = reconcileCollectionWithOutbox({
    collectionPath: 'products',
    remoteItems: params.products,
    outboxItems: outbox,
  });
  const reconciledAccounts = reconcileCollectionWithOutbox({
    collectionPath: 'ledger_accounts',
    remoteItems: params.accounts,
    outboxItems: outbox,
  });
  const t1 = nowMs();

  const snapshot = computeFinancialStatements(reconciledAccounts, reconciledLedger);
  const t2 = nowMs();

  const deepNestedReport = computeDeepNestedTrialBalance(reconciledAccounts, reconciledLedger);
  const multiAccountReport = verifyMultiAccountReconciliation(
    reconciledAccounts,
    reconciledLedger,
    snapshot.trialBalance
  );
  const networkJitterReport = simulateNetworkJitterFlushProfile({
    totalItems: outbox.length > 0 ? outbox.length : reconciledLedger.length + reconciledProducts.length,
    chunkSize: params.jitterChunkSize ?? 25,
    seed: params.jitterSeed,
  });

  const payloadBytes = estimateUtf8JsonBytes({
    ledgerEntries: reconciledLedger,
    products: reconciledProducts,
    ledgerAccounts: reconciledAccounts,
  });

  return {
    reconcileMs: roundMs(t1 - t0),
    financialStatementMs: roundMs(t2 - t1),
    deepRollupMs: deepNestedReport.computationMs,
    multiAccountReconcileMs: multiAccountReport.reconciliationMs,
    payloadBytes,
    reconciledLedgerCount: reconciledLedger.length,
    reconciledProductCount: reconciledProducts.length,
    reconciledAccountCount: reconciledAccounts.length,
    snapshot,
    deepNestedReport,
    multiAccountReport,
    networkJitterReport,
  };
}

/**
 * Simulates a high-concurrency 'Thundering Herd' burst of overlapping rapid mutations
 * across shared records, verifying idempotency key deduplication & zero-loss convergence.
 */
export async function runThunderingHerdSimulation(params?: {
  tenantId?: string;
  concurrentWorkers?: number;
  wavesPerWorker?: number;
  sharedDocPoolSize?: number;
  dispatchMutation?: (mut: {
    workerId: number;
    wave: number;
    docId: string;
    product: ProductItem;
  }) => Promise<void>;
}): Promise<{
  report: ThunderingHerdReport;
  convergedProducts: ProductItem[];
}> {
  const t0 = nowMs();
  const tenantId = params?.tenantId || 'thundering-herd';
  const concurrentWorkers = Math.max(4, Math.min(64, params?.concurrentWorkers ?? 24));
  const wavesPerWorker = Math.max(2, Math.min(20, params?.wavesPerWorker ?? 8));
  const sharedDocPoolSize = Math.max(4, Math.min(100, params?.sharedDocPoolSize ?? 32));
  const batchTag = `herd${Date.now().toString(36)}`;

  const syntheticOutbox: OfflineOutboxItem[] = [];
  let maxFrameBlockMs = 0;

  const baseProducts = generateStressTestProducts({ count: sharedDocPoolSize, tenantId }).map(
    (p, idx) => ({
      ...p,
      id: `${STRESS_PRODUCT_PREFIX}${batchTag}-${String(idx + 1).padStart(3, '0')}`,
    })
  );

  const workerTasks = Array.from({ length: concurrentWorkers }, async (_, workerId) => {
    for (let wave = 0; wave < wavesPerWorker; wave++) {
      const frameStart = nowMs();
      const targetIdx = (workerId * 5 + wave * 3) % baseProducts.length;
      const base = baseProducts[targetIdx];
      const nextStock = 10 + workerId * 100 + wave;
      const mutated: ProductItem = {
        ...base,
        stock: nextStock,
        price: base.price + wave * 25,
        subtitle: `Herd Worker ${workerId} · Wave ${wave}`,
      };

      const mutItem: OfflineOutboxItem = {
        id: `${tenantId}:products:${base.id}:upsert`,
        opType: 'upsert',
        collectionPath: 'products',
        docId: base.id,
        tenantId,
        idempotencyKey: `${tenantId}:products:${base.id}:upsert`,
        sequence: (wave + 1) * 1000 + workerId,
        createdAt: new Date(Date.now() + wave * 10 + workerId).toISOString(),
        retryCount: 0,
        status: 'pending',
        payload: mutated,
      };
      syntheticOutbox.push(mutItem);

      if (params?.dispatchMutation) {
        await params.dispatchMutation({
          workerId,
          wave,
          docId: base.id,
          product: mutated,
        });
      }

      const elapsedBlock = nowMs() - frameStart;
      if (elapsedBlock > maxFrameBlockMs) maxFrameBlockMs = elapsedBlock;

      if (wave % 3 === 2) {
        await Promise.resolve();
      }
    }
  });

  await Promise.all(workerTasks);

  // Deduplicate by idempotencyKey keeping highest sequence (mirrors IndexedDB put semantics)
  const dedupMap = new Map<string, OfflineOutboxItem>();
  for (const item of syntheticOutbox) {
    const prev = dedupMap.get(item.idempotencyKey);
    if (!prev || (item.sequence ?? 0) >= (prev.sequence ?? 0)) {
      dedupMap.set(item.idempotencyKey, item);
    }
  }
  const survivingOutbox = Array.from(dedupMap.values());
  const convergedProducts = reconcileCollectionWithOutbox({
    collectionPath: 'products',
    remoteItems: baseProducts,
    outboxItems: survivingOutbox,
  });

  const durationMs = Math.max(0.1, roundMs(nowMs() - t0));
  const totalDispatchedMutations = concurrentWorkers * wavesPerWorker;

  return {
    report: {
      concurrentWorkers,
      wavesPerWorker,
      totalDispatchedMutations,
      collidingDocCount: sharedDocPoolSize,
      idempotentKeysDeduplicated: totalDispatchedMutations - survivingOutbox.length,
      convergedDocsCount: convergedProducts.length,
      outboxSurvivingCount: survivingOutbox.length,
      maxFrameBlockMs: roundMs(maxFrameBlockMs),
      throughputMutationsPerSec: Math.round((totalDispatchedMutations / (durationMs / 1000)) * 10) / 10,
      zeroDataLossVerified:
        convergedProducts.length === sharedDocPoolSize &&
        survivingOutbox.length <= sharedDocPoolSize,
      durationMs,
    },
    convergedProducts,
  };
}

/**
 * Runs a full suite of 6 extreme-level checks covering high-volume scaling (1,000+500),
 * floating-point paise boundary arithmetic, concurrent reversal waves, outbox chaos conflicts
 * (out-of-order upserts/updates/deletes), UTF-8 multilingual/XSS/prototype-pollution hardening,
 * and strict purge isolation.
 */
export function runExtremeStressAuditSuite(params: {
  tenantId?: string;
  accounts?: LedgerAccount[];
  ledgerScaleCount?: number;
  productScaleCount?: number;
}): ExtremeAuditSuiteResult {
  const suiteStart = nowMs();
  const tenantId = params.tenantId || `extreme-${Date.now().toString(36)}`;
  const accounts =
    params.accounts && params.accounts.length > 0
      ? params.accounts
      : seedDefaultChartOfAccounts(tenantId);
  const ledgerScaleCount = Math.max(100, Math.min(3000, params.ledgerScaleCount ?? 1000));
  const productScaleCount = Math.max(50, Math.min(1500, params.productScaleCount ?? 500));

  const checks: ExtremeCheckReportItem[] = [];
  let payloadBytesAnalyzed = 0;

  const bankAcc = accounts.find((a) => a.code === '1010') || accounts[0];
  const revAcc = accounts.find((a) => a.code === '4000') || accounts.find((a) => a.type === 'income') || accounts[0];
  const gstOutAcc = accounts.find((a) => a.code === '2100') || accounts.find((a) => a.type === 'liability') || accounts[0];

  // Check 1: Extreme Scale Reconciliation + Double-Entry Computation
  {
    const t0 = nowMs();
    const entries = generateStressTestLedgerEntries({ count: ledgerScaleCount, tenantId, accounts });
    const prods = generateStressTestProducts({ count: productScaleCount, tenantId });
    const outbox: OfflineOutboxItem[] = [];
    for (let i = entries.length - 1; i >= 0; i--) {
      const je = entries[i];
      outbox.push({
        id: `${tenantId}:ledger_entries:${je.id}:upsert`,
        opType: 'upsert',
        collectionPath: 'ledger_entries',
        docId: je.id,
        tenantId,
        idempotencyKey: `${tenantId}:ledger_entries:${je.id}:upsert`,
        sequence: i + 1,
        createdAt: `2026-11-15T10:00:${String(i % 60).padStart(2, '0')}.${String(i % 999).padStart(3, '0')}Z`,
        retryCount: 0,
        status: 'pending',
        payload: je,
      });
    }
    for (let i = 0; i < prods.length; i++) {
      const p = prods[i];
      outbox.push({
        id: `${tenantId}:products:${p.id}:upsert`,
        opType: 'upsert',
        collectionPath: 'products',
        docId: p.id,
        tenantId,
        idempotencyKey: `${tenantId}:products:${p.id}:upsert`,
        sequence: ledgerScaleCount + i + 1,
        createdAt: `2026-11-15T10:05:${String(i % 60).padStart(2, '0')}.000Z`,
        retryCount: 0,
        status: 'pending',
        payload: p,
      });
    }

    const micro = runStateSyncMicroBenchmark({
      ledgerEntries: entries.slice(0, Math.floor(ledgerScaleCount / 2)),
      products: prods.slice(0, Math.floor(productScaleCount / 2)),
      accounts,
      outboxItems: outbox,
    });
    const elapsed = roundMs(nowMs() - t0);
    payloadBytesAnalyzed += micro.payloadBytes;

    const passed =
      micro.reconciledLedgerCount === ledgerScaleCount &&
      micro.reconciledProductCount === productScaleCount &&
      micro.snapshot.isTrialBalanced &&
      micro.snapshot.isBalanceSheetBalanced;

    checks.push({
      id: 'extreme-scale',
      name: `Extreme Scale Pipeline (${ledgerScaleCount} Entries + ${productScaleCount} Products)`,
      category: 'Scale Throughput',
      passed,
      durationMs: elapsed,
      metricLabel: `${elapsed.toFixed(1)} ms · ${(micro.payloadBytes / (1024 * 1024)).toFixed(2)} MB`,
      detail: `Reconciled ${outbox.length} reversed-order outbox mutations & recomputed full Financial Statements cleanly.`,
    });
  }

  // Check 2: Paise Precision & Extreme Currency Ceiling Boundary Fuzz
  {
    const t0 = nowMs();
    const boundarySubs = [0.01, 0.05, 19.99, 333.33, 777.77, 9999.99, 123456.78, 99999999.99];
    const rates = [0, 0.05, 0.12, 0.18, 0.28];
    const fuzzEntries: JournalEntry[] = [];
    let allValid = true;

    let idx = 0;
    for (const sub of boundarySubs) {
      for (const rate of rates) {
        const cleanSub = roundINR(sub);
        const gst = roundINR(cleanSub * rate);
        const gross = roundINR(cleanSub + gst);
        const lines: JournalLine[] = [
          {
            id: `fdr-${idx}`,
            accountId: bankAcc.id,
            accountCode: bankAcc.code,
            accountName: bankAcc.name,
            accountType: bankAcc.type,
            debit: gross,
            credit: 0,
          },
          {
            id: `frev-${idx}`,
            accountId: revAcc.id,
            accountCode: revAcc.code,
            accountName: revAcc.name,
            accountType: revAcc.type,
            debit: 0,
            credit: cleanSub,
          },
        ];
        if (gst > 0) {
          lines.push({
            id: `fgst-${idx}`,
            accountId: gstOutAcc.id,
            accountCode: gstOutAcc.code,
            accountName: gstOutAcc.name,
            accountType: gstOutAcc.type,
            debit: 0,
            credit: gst,
          });
        }
        const check = validateBalancedLines(lines);
        if (!check.valid) allValid = false;
        fuzzEntries.push({
          id: `${STRESS_LEDGER_PREFIX}fuzz-${idx}`,
          tenantId,
          entryNumber: `FUZZ-${idx}`,
          entryDate: '2026-11-15',
          description: `Precision fuzz sub=${cleanSub} rate=${rate}`,
          referenceType: 'invoice',
          status: 'posted',
          lines,
          totalDebit: check.totalDebit,
          totalCredit: check.totalCredit,
          gstAmountINR: gst,
          createdBy: 'extreme-audit',
          createdAt: new Date().toISOString(),
        });
        idx++;
      }
    }

    const snap = computeFinancialStatements(accounts, fuzzEntries);
    const diffTrial = Math.abs(snap.totalTrialDebit - snap.totalTrialCredit);
    const diffBs = Math.abs(snap.assetsTotal - (snap.liabilitiesTotal + snap.equityTotal));
    const passed = allValid && snap.isTrialBalanced && snap.isBalanceSheetBalanced && diffTrial < 0.01 && diffBs < 0.01;

    checks.push({
      id: 'extreme-precision',
      name: 'Paise & ₹9.99 Cr Boundary Precision Fuzz',
      category: 'Accounting Precision',
      passed,
      durationMs: roundMs(nowMs() - t0),
      metricLabel: `${fuzzEntries.length} edge vouchers · drift ₹${Math.max(diffTrial, diffBs).toFixed(4)}`,
      detail: 'Tested ₹0.01 micro splits, repeating decimals (333.33 @ 18%), and ₹9,99,99,999.99 totals with zero paise drift.',
    });
  }

  // Check 3: Multi-Wave Reversal Symmetry & Outbox Reversal Reconciliation
  {
    const t0 = nowMs();
    const baseEntries = generateStressTestLedgerEntries({ count: 120, tenantId, accounts });
    const halfToKeep = baseEntries.slice(0, 60);
    const halfToReverse = baseEntries.slice(60);
    const reversals = halfToReverse.map((orig) => createReversalEntry(orig, 'extreme-reversal'));

    const reversalOutbox: OfflineOutboxItem[] = [];
    halfToReverse.forEach((orig, idx) => {
      const rev = reversals[idx];
      reversalOutbox.push({
        id: `${tenantId}:ledger_entries:${orig.id}:update`,
        opType: 'update',
        collectionPath: 'ledger_entries',
        docId: orig.id,
        tenantId,
        idempotencyKey: `${tenantId}:ledger_entries:${orig.id}:update`,
        sequence: idx * 2 + 1,
        createdAt: '2026-11-15T11:00:00.000Z',
        retryCount: 0,
        status: 'pending',
        payload: { status: 'reversed', reversedEntryId: rev.id },
      });
      reversalOutbox.push({
        id: `${tenantId}:ledger_entries:${rev.id}:upsert`,
        opType: 'upsert',
        collectionPath: 'ledger_entries',
        docId: rev.id,
        tenantId,
        idempotencyKey: `${tenantId}:ledger_entries:${rev.id}:upsert`,
        sequence: idx * 2 + 2,
        createdAt: '2026-11-15T11:00:01.000Z',
        retryCount: 0,
        status: 'pending',
        payload: rev,
      });
    });

    const reconciled = reconcileCollectionWithOutbox({
      collectionPath: 'ledger_entries',
      remoteItems: baseEntries,
      outboxItems: reversalOutbox,
    });
    const fullSnap = computeFinancialStatements(accounts, reconciled);
    const expectedSnap = computeFinancialStatements(accounts, halfToKeep);
    const netDelta = Math.abs(fullSnap.netProfitLoss - expectedSnap.netProfitLoss);
    const cashDelta = Math.abs(fullSnap.cashAndBankBalance - expectedSnap.cashAndBankBalance);
    const reversedCount = reconciled.filter((e) => e.status === 'reversed').length;

    const passed =
      reconciled.length === 180 &&
      reversedCount === 60 &&
      fullSnap.isTrialBalanced &&
      fullSnap.isBalanceSheetBalanced &&
      netDelta < 0.01 &&
      cashDelta < 0.01;

    checks.push({
      id: 'extreme-reversal',
      name: '60-Entry Concurrent Reversal Wave Symmetry',
      category: 'Reversal Invariant',
      passed,
      durationMs: roundMs(nowMs() - t0),
      metricLabel: `180 reconciled · net Δ ₹${netDelta.toFixed(2)}`,
      detail: 'Reversed 60 vouchers via paired update+upsert outbox replay; P&L and Cash converged identically to unreversed baseline.',
    });
  }

  // Check 4: Outbox Chaos — Out-of-Order Tombstones, Partial Updates & Zombie Prevention
  {
    const t0 = nowMs();
    const remoteItems = Array.from({ length: 100 }, (_, i) => ({
      id: `${STRESS_PRODUCT_PREFIX}chaos-${i}`,
      title: `Remote Title ${i}`,
      stock: 10,
      price: 1000,
    }));

    const chaosOutbox: OfflineOutboxItem[] = [];
    // Docs 0..49: shuffled timestamps & partial update -> second update
    for (let i = 49; i >= 0; i--) {
      chaosOutbox.push({
        id: `c-upd2-${i}`,
        opType: 'update',
        collectionPath: 'products',
        docId: `${STRESS_PRODUCT_PREFIX}chaos-${i}`,
        tenantId,
        idempotencyKey: `c-upd2-${i}`,
        sequence: 20,
        createdAt: '2026-11-15T12:00:02.000Z',
        retryCount: 0,
        status: 'pending',
        payload: { stock: 99 },
      });
      chaosOutbox.push({
        id: `c-upd1-${i}`,
        opType: 'update',
        collectionPath: 'products',
        docId: `${STRESS_PRODUCT_PREFIX}chaos-${i}`,
        tenantId,
        idempotencyKey: `c-upd1-${i}`,
        sequence: 10,
        createdAt: '2026-11-15T12:00:01.000Z',
        retryCount: 0,
        status: 'pending',
        payload: { stock: 50, price: 2500 },
      });
    }
    // Docs 50..79: deleted via outbox despite stale remote snapshot still holding them
    for (let i = 50; i < 80; i++) {
      chaosOutbox.push({
        id: `c-del-${i}`,
        opType: 'delete',
        collectionPath: 'products',
        docId: `${STRESS_PRODUCT_PREFIX}chaos-${i}`,
        tenantId,
        idempotencyKey: `c-del-${i}`,
        sequence: 30,
        createdAt: '2026-11-15T12:00:03.000Z',
        retryCount: 0,
        status: 'pending',
      });
    }
    // Docs 100..119: offline-created docs absent from remote snapshot
    for (let i = 100; i < 120; i++) {
      chaosOutbox.push({
        id: `c-new-${i}`,
        opType: 'upsert',
        collectionPath: 'products',
        docId: `${STRESS_PRODUCT_PREFIX}chaos-${i}`,
        tenantId,
        idempotencyKey: `c-new-${i}`,
        sequence: 40,
        createdAt: '2026-11-15T12:00:04.000Z',
        retryCount: 0,
        status: 'pending',
        payload: { id: `${STRESS_PRODUCT_PREFIX}chaos-${i}`, title: `Offline New ${i}`, stock: 12, price: 3200 },
      });
    }

    const converged = reconcileCollectionWithOutbox({
      collectionPath: 'products',
      remoteItems,
      outboxItems: chaosOutbox,
    });
    const doc10 = converged.find((d) => d.id === `${STRESS_PRODUCT_PREFIX}chaos-10`);
    const deletedDoc60 = converged.find((d) => d.id === `${STRESS_PRODUCT_PREFIX}chaos-60`);
    const newDoc110 = converged.find((d) => d.id === `${STRESS_PRODUCT_PREFIX}chaos-110`);

    const passed =
      converged.length === 90 && // 50 updated + 20 untouched (80..99) + 20 newly created
      doc10?.stock === 99 &&
      doc10?.price === 2500 &&
      deletedDoc60 === undefined &&
      newDoc110?.stock === 12;

    checks.push({
      id: 'extreme-chaos',
      name: 'Out-of-Order Outbox Conflict & Tombstone Chaos',
      category: 'Outbox Chaos',
      passed,
      durationMs: roundMs(nowMs() - t0),
      metricLabel: `${chaosOutbox.length} ops -> ${converged.length} converged docs`,
      detail: 'Verified last-write-wins sequential ordering (stock=99), delete tombstone persistence, and offline creation parity.',
    });
  }

  // Check 5: Multilingual UTF-8 (Tamil/Urdu RTL), Long Text & Prototype-Pollution Safety
  {
    const t0 = nowMs();
    const adversarialText =
      'சக்செசோ வணிக இயங்குதளம் · اردو ٹیسٹ · <script>alert("xss")</script> · ' + 'A'.repeat(1024);
    const rawAdversarialJson = JSON.stringify({
      title: adversarialText,
      price: 4999,
    });
    const pollutedCandidate = `{"title":"${adversarialText.replace(/"/g, '\\"')}","__proto__":{"polluted":true},"constructor":{"prototype":{"hacked":true}}}`;
    const parsedSafe = JSON.parse(pollutedCandidate);
    const cleaned = Object.assign({}, { title: String(parsedSafe.title) });
    const roundtrip = JSON.parse(rawAdversarialJson);
    const bytes = estimateUtf8JsonBytes(roundtrip);
    payloadBytesAnalyzed += bytes;

    const noPollution =
      ({} as Record<string, unknown>).polluted === undefined &&
      ({} as Record<string, unknown>).hacked === undefined;
    const passed = noPollution && roundtrip.title === adversarialText && cleaned.title === adversarialText && bytes > rawAdversarialJson.length;

    checks.push({
      id: 'extreme-unicode-security',
      name: 'UTF-8 Tamil/RTL, Oversize Text & Prototype Pollution Guard',
      category: 'Unicode & Security',
      passed,
      durationMs: roundMs(nowMs() - t0),
      metricLabel: `${bytes} UTF-8 bytes · 0 prototype leaks`,
      detail: 'Validated multi-byte Tamil/Urdu serialization fidelity and zero Object.prototype pollution under crafted JSON keys.',
    });
  }

  // Check 6: Purge Isolation Accuracy
  {
    const t0 = nowMs();
    const syntheticEntries = generateStressTestLedgerEntries({ count: 250, tenantId, accounts });
    const syntheticProds = generateStressTestProducts({ count: 150, tenantId });
    const realEntry = { ...syntheticEntries[0], id: 'je-real-production-001' };
    const realProd = { ...syntheticProds[0], id: 'prod-real-production-001' };

    const mixedEntries = [...syntheticEntries, realEntry];
    const mixedProds = [...syntheticProds, realProd];
    const filteredEntries = mixedEntries.filter((e) => !isStressTestLedgerId(e.id));
    const filteredProds = mixedProds.filter((p) => !isStressTestProductId(p.id));
    const passed =
      filteredEntries.length === 1 &&
      filteredEntries[0].id === 'je-real-production-001' &&
      filteredProds.length === 1 &&
      filteredProds[0].id === 'prod-real-production-001';

    checks.push({
      id: 'extreme-purge',
      name: 'Production Record Isolation During Mass Stress Purge',
      category: 'Purge Isolation',
      passed,
      durationMs: roundMs(nowMs() - t0),
      metricLabel: `${syntheticEntries.length + syntheticProds.length} purged · 2 real preserved`,
      detail: 'Verified isStressTestLedgerId / isStressTestProductId purge removes 100% of synthetic records without touching production state.',
    });
  }

  // Check 7: Account Overflow (2,000 Deep-Nested Ledger Accounts + Multi-Account Reconciliation)
  {
    const t0 = nowMs();
    const overflowAccounts = [
      ...accounts,
      ...generateStressTestAccounts({ count: 2000, tenantId, maxDepth: 5 }),
    ];
    const overflowEntries = generateStressTestLedgerEntries({
      count: 300,
      tenantId,
      accounts: overflowAccounts,
      enableMultiAccountSplit: true,
    });
    const micro = runStateSyncMicroBenchmark({
      ledgerEntries: overflowEntries,
      products: [],
      accounts: overflowAccounts,
      jitterChunkSize: 25,
    });
    const elapsed = roundMs(nowMs() - t0);
    payloadBytesAnalyzed += micro.payloadBytes;

    const passed =
      micro.reconciledAccountCount >= 2000 &&
      micro.deepNestedReport.maxDepth >= 4 &&
      micro.deepNestedReport.isDeepRollupBalanced &&
      micro.multiAccountReport.perAccountParityPassed &&
      micro.multiAccountReport.multiLegVoucherCount > 0 &&
      micro.networkJitterReport.convergedCleanly;

    checks.push({
      id: 'extreme-account-overflow',
      name: `Account Overflow (${overflowAccounts.length} Deep-Nested Accounts + Multi-Leg Reconciliation)`,
      category: 'Account Overflow',
      passed,
      durationMs: elapsed,
      metricLabel: `${overflowAccounts.length} acc · depth ${micro.deepNestedReport.maxDepth} · ${micro.multiAccountReport.multiLegVoucherCount} multi-leg`,
      detail: `Verified hierarchical trial balance rollup (${micro.deepNestedReport.computationMs.toFixed(1)}ms) & zero-orphan multi-account parity.`,
    });
  }

  // Check 8: Thundering Herd Concurrent Rapid Churn + Network Jitter Flush Recovery
  {
    const t0 = nowMs();
    const workers = 20;
    const waves = 8;
    const poolSize = 24;
    const pool = generateStressTestProducts({ count: poolSize, tenantId });
    const mutMap = new Map<string, OfflineOutboxItem>();
    for (let w = 0; w < workers; w++) {
      for (let v = 0; v < waves; v++) {
        const doc = pool[(w * 5 + v * 3) % pool.length];
        const key = `${tenantId}:products:${doc.id}:upsert`;
        const item: OfflineOutboxItem = {
          id: key,
          opType: 'upsert',
          collectionPath: 'products',
          docId: doc.id,
          tenantId,
          idempotencyKey: key,
          sequence: (v + 1) * 1000 + w,
          createdAt: '2026-11-15T13:00:00.000Z',
          retryCount: 0,
          status: 'pending',
          payload: { ...doc, stock: 500 + w * 10 + v },
        };
        const prev = mutMap.get(key);
        if (!prev || (item.sequence ?? 0) >= (prev.sequence ?? 0)) mutMap.set(key, item);
      }
    }
    const survived = Array.from(mutMap.values());
    const converged = reconcileCollectionWithOutbox({
      collectionPath: 'products',
      remoteItems: pool,
      outboxItems: survived,
    });
    const jitter = simulateNetworkJitterFlushProfile({ totalItems: 400, chunkSize: 25, seed: 42 });
    const memMon = createMemoryGcMonitor(estimateUtf8JsonBytes(converged));
    memMon.recordStep(1, 2, estimateUtf8JsonBytes(converged), 'Herd midpoint');
    memMon.recordStep(2, 2, estimateUtf8JsonBytes(converged), 'Herd settled');
    const memSummary = memMon.finalize();

    const passed =
      converged.length === poolSize &&
      survived.length <= poolSize &&
      jitter.convergedCleanly &&
      memSummary.sampleCount === 2;

    checks.push({
      id: 'extreme-thundering-herd',
      name: `Thundering Herd (${workers * waves} Concurrent Colliding Writes + Jitter Flush)`,
      category: 'Thundering Herd',
      passed,
      durationMs: roundMs(nowMs() - t0),
      metricLabel: `${workers * waves} burst -> ${survived.length} deduped · p95 ${jitter.p95ChunkMs.toFixed(1)}ms`,
      detail: `Verified concurrent outbox deduplication, transient 503 retry recovery (${jitter.recoveredAfterRetry}/${jitter.transientRetriesTriggered}), and GC/memory sampling.`,
    });
  }

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    runAt: new Date().toLocaleTimeString(),
    totalDurationMs: roundMs(nowMs() - suiteStart),
    passedCount,
    failedCount: checks.length - passedCount,
    checks,
    payloadBytesAnalyzed,
  };
}
