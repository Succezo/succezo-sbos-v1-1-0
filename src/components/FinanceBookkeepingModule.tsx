import React, { useState, useMemo, useRef } from 'react';
import {
  BookOpen,
  Scale,
  Receipt,
  Landmark,
  Plus,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Upload,
  FileSpreadsheet,
  ArrowRightLeft,
} from 'lucide-react';
import {
  BankStatementTx,
  ExpenseRecord,
  JournalEntry,
  JournalLine,
  LedgerAccount,
  LedgerAccountType,
} from '../types';
import {
  computeFinancialStatements,
  createExpenseJournalEntry,
  createReversalEntry,
  parseBankStatementCsv,
  roundINR,
  validateBalancedLines,
} from '../utils/accountingEngine';
import { authorizedFetch } from '../utils/apiClient';
import { DataPortabilityBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson } from '../utils/dataPortability';
import { FinanceAgingTaxPanel } from './ErpExtendedPanels';

interface FinanceBookkeepingModuleProps {
  tenantId: string;
  accounts: LedgerAccount[];
  entries: JournalEntry[];
  expenses: ExpenseRecord[];
  bankTransactions: BankStatementTx[];
  onSaveAccount: (acc: LedgerAccount) => Promise<void> | void;
  onSaveJournalEntry: (entry: JournalEntry) => Promise<void> | void;
  onReverseJournalEntry: (original: JournalEntry, reversal: JournalEntry) => Promise<void> | void;
  onSaveExpense: (expense: ExpenseRecord, autoJournal?: JournalEntry) => Promise<void> | void;
  onImportBankTransactions: (txs: BankStatementTx[]) => Promise<void> | void;
  onUpdateBankTransaction: (tx: BankStatementTx) => Promise<void> | void;
  createdByEmail: string;
  accentColor?: string;
  enabledSubmodules?: string[];
}

const formatINR = (val: number) => `₹${(Number(val) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const FinanceBookkeepingModule: React.FC<FinanceBookkeepingModuleProps> = ({
  tenantId,
  accounts,
  entries,
  expenses,
  bankTransactions,
  onSaveAccount,
  onSaveJournalEntry,
  onReverseJournalEntry,
  onSaveExpense,
  onImportBankTransactions,
  onUpdateBankTransaction,
  createdByEmail,
  accentColor = '#d97706',
  enabledSubmodules,
}) => {
  const isSubEnabled = (subId: string) => {
    if (!enabledSubmodules) return true;
    const aliases: Record<string, string[]> = {
      'accounting.journals': ['accounting.journals', 'accounting.coa_journals'],
      'accounting.expenses': ['accounting.expenses', 'accounting.ar_ap'],
      'accounting.statements': ['accounting.statements'],
      'accounting.reconciliation': ['accounting.reconciliation'],
    };
    const candidates = aliases[subId] || [subId];
    return candidates.some((id) => enabledSubmodules.includes(id));
  };
  const initialSubTab: 'statements' | 'journals' | 'expenses' | 'reconciliation' | 'coa' | 'aging_tax' =
    isSubEnabled('accounting.statements')
      ? 'statements'
      : isSubEnabled('accounting.journals')
        ? 'journals'
        : isSubEnabled('accounting.expenses')
          ? 'expenses'
          : isSubEnabled('accounting.reconciliation')
            ? 'reconciliation'
            : 'coa';
  const [subTab, setSubTab] = useState<'statements' | 'journals' | 'expenses' | 'reconciliation' | 'coa' | 'aging_tax'>(initialSubTab);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const bankCsvInputRef = useRef<HTMLInputElement | null>(null);

  const snapshot = useMemo(() => computeFinancialStatements(accounts, entries), [accounts, entries]);

  // New Journal Entry Form State
  const [jeDate, setJeDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [jeDesc, setJeDesc] = useState('');
  const [jeLines, setJeLines] = useState<{ accountId: string; debit: string; credit: string; memo: string }[]>([
    { accountId: accounts[1]?.id || accounts[0]?.id || '', debit: '', credit: '', memo: '' },
    { accountId: accounts.find((a) => a.type === 'income')?.id || accounts[0]?.id || '', debit: '', credit: '', memo: '' },
  ]);

  // New Expense Form State
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expVendor, setExpVendor] = useState('');
  const [expVendorGstin, setExpVendorGstin] = useState('');
  const [expCategoryId, setExpCategoryId] = useState(
    () => accounts.find((a) => a.type === 'expense')?.id || accounts[0]?.id || ''
  );
  const [expPayAccountId, setExpPayAccountId] = useState(
    () => accounts.find((a) => a.code === '1010')?.id || accounts[0]?.id || ''
  );
  const [expSubtotal, setExpSubtotal] = useState('');
  const [expGstRate, setExpGstRate] = useState(18);
  const [expItcEligible, setExpItcEligible] = useState(true);
  const [expBillNo, setExpBillNo] = useState('');

  // New COA Account Form
  const [newAccCode, setNewAccCode] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<LedgerAccountType>('expense');

  const resolvedDraftLines: JournalLine[] = useMemo(() => {
    return jeLines.map((raw, idx) => {
      const acc = accounts.find((a) => a.id === raw.accountId) || accounts[0];
      return {
        id: `draft-${idx}`,
        accountId: acc?.id || '',
        accountCode: acc?.code || '',
        accountName: acc?.name || '',
        accountType: acc?.type || 'asset',
        debit: Number(raw.debit || 0),
        credit: Number(raw.credit || 0),
        memo: raw.memo,
      };
    });
  }, [jeLines, accounts]);

  const draftBalance = useMemo(() => validateBalancedLines(resolvedDraftLines), [resolvedDraftLines]);

  const handlePostJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jeDesc.trim()) {
      setNotice({ type: 'err', text: 'Journal entry description is required.' });
      return;
    }
    const localValidation = validateBalancedLines(resolvedDraftLines);
    if (!localValidation.valid) {
      setNotice({ type: 'err', text: localValidation.error || 'Unbalanced journal entry.' });
      return;
    }

    // Server validation check when authenticated
    try {
      const resp = await authorizedFetch('/api/accounting/validate-journal', {
        method: 'POST',
        body: JSON.stringify({ lines: resolvedDraftLines }),
      });
      if (resp.status === 422) {
        const d = await resp.json();
        setNotice({ type: 'err', text: d.error || 'Server rejected unbalanced journal.' });
        return;
      }
    } catch {
      // Allow offline queuing when network is unreachable
    }

    const entry: JournalEntry = {
      id: `je-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId,
      entryNumber: `JE-${String(entries.length + 1).padStart(4, '0')}`,
      entryDate: jeDate,
      description: jeDesc.trim(),
      referenceType: 'manual',
      status: 'posted',
      lines: resolvedDraftLines,
      totalDebit: localValidation.totalDebit,
      totalCredit: localValidation.totalCredit,
      createdBy: createdByEmail,
      createdAt: new Date().toISOString(),
    };

    await onSaveJournalEntry(entry);
    setJeDesc('');
    setJeLines((prev) => prev.map((l) => ({ ...l, debit: '', credit: '', memo: '' })));
    setNotice({
      type: 'ok',
      text: `Posted balanced journal ${entry.entryNumber} (Dr/Cr ${formatINR(entry.totalDebit)}).`,
    });
  };

  const handleReverseEntry = async (entry: JournalEntry) => {
    if (entry.status === 'reversed') return;
    const reversal = createReversalEntry(entry, createdByEmail);
    await onReverseJournalEntry(entry, reversal);
    setNotice({
      type: 'ok',
      text: `Created reversal entry ${reversal.entryNumber} for ${entry.entryNumber}. Original entry locked as reversed.`,
    });
  };

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const sub = roundINR(Number(expSubtotal || 0));
    if (!expVendor.trim() || sub <= 0) {
      setNotice({ type: 'err', text: 'Vendor name and positive taxable subtotal are required.' });
      return;
    }
    const gstAmt = roundINR((sub * Number(expGstRate || 0)) / 100);
    const total = roundINR(sub + gstAmt);
    const catAcc = accounts.find((a) => a.id === expCategoryId) || accounts[0];

    const exp: ExpenseRecord = {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      tenantId,
      expenseNumber: `EXP-${String(expenses.length + 1).padStart(4, '0')}`,
      date: expDate,
      vendorName: expVendor.trim(),
      vendorGstin: expVendorGstin.trim() || undefined,
      categoryAccountId: catAcc.id,
      categoryName: catAcc.name,
      paymentAccountId: expPayAccountId,
      subtotalINR: sub,
      gstRatePercent: expGstRate,
      gstAmountINR: gstAmt,
      totalINR: total,
      itcEligible: expItcEligible,
      billNumber: expBillNo.trim() || undefined,
      status: 'recorded',
      createdAt: new Date().toISOString(),
    };

    const je = createExpenseJournalEntry({ expense: exp, accounts, createdBy: createdByEmail });
    exp.journalEntryId = je.id;

    await onSaveExpense(exp, je);
    setExpVendor('');
    setExpVendorGstin('');
    setExpSubtotal('');
    setExpBillNo('');
    setNotice({
      type: 'ok',
      text: `Recorded ${exp.expenseNumber} (${formatINR(total)}) and auto-posted double-entry journal ${je.entryNumber}.`,
    });
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccCode.trim() || !newAccName.trim()) return;
    if (accounts.some((a) => a.code === newAccCode.trim())) {
      setNotice({ type: 'err', text: `Account code ${newAccCode.trim()} already exists.` });
      return;
    }
    const normalBalance: 'debit' | 'credit' =
      newAccType === 'asset' || newAccType === 'expense' ? 'debit' : 'credit';
    const acc: LedgerAccount = {
      id: `acc-${tenantId}-${newAccCode.trim()}-${Date.now()}`,
      tenantId,
      code: newAccCode.trim(),
      name: newAccName.trim(),
      type: newAccType,
      normalBalance,
      isSystem: false,
      openingBalanceINR: 0,
    };
    await onSaveAccount(acc);
    setNewAccCode('');
    setNewAccName('');
    setNotice({ type: 'ok', text: `Added ledger account ${acc.code} — ${acc.name}.` });
  };

  const handleBankCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const content = String(ev.target?.result || '');
      let parsed: BankStatementTx[] = [];
      if (file.name.endsWith('.json')) {
        try {
          const raw = JSON.parse(content);
          if (Array.isArray(raw)) {
            parsed = raw.map((r, i) => ({
              id: r.id || `btx-${Date.now()}-${i}`,
              tenantId,
              date: String(r.date || new Date().toISOString().slice(0, 10)),
              description: String(r.description || 'Imported Tx'),
              reference: String(r.reference || `REF-${i + 1}`),
              amountINR: Math.abs(Number(r.amountINR || r.amount || 0)),
              direction: r.direction === 'credit' ? 'credit' : 'debit',
              matchedStatus: 'unmatched',
              importedAt: new Date().toISOString(),
            }));
          }
        } catch {
          setNotice({ type: 'err', text: 'Invalid JSON bank statement file.' });
          return;
        }
      } else {
        parsed = parseBankStatementCsv(content, tenantId);
      }

      if (parsed.length === 0) {
        setNotice({ type: 'err', text: 'No valid debit/credit rows parsed. Ensure Date, Description, Debit/Credit headers exist.' });
        return;
      }
      await onImportBankTransactions(parsed);
      setNotice({ type: 'ok', text: `Imported ${parsed.length} bank statement rows for reconciliation.` });
    };
    reader.readAsText(file);
    if (bankCsvInputRef.current) bankCsvInputRef.current.value = '';
  };

  const handleAutoMatchReconciliation = async () => {
    let matchedCount = 0;
    for (const tx of bankTransactions) {
      if (tx.matchedStatus !== 'unmatched') continue;
      const match = entries.find(
        (je) =>
          je.status === 'posted' &&
          Math.abs(je.totalDebit - tx.amountINR) < 1 &&
          !bankTransactions.some((b) => b.matchedJournalEntryId === je.id)
      );
      if (match) {
        await onUpdateBankTransaction({
          ...tx,
          matchedStatus: 'matched',
          matchedJournalEntryId: match.id,
          matchedEntityLabel: `${match.entryNumber}: ${match.description}`,
        });
        matchedCount++;
      }
    }
    setNotice({
      type: matchedCount > 0 ? 'ok' : 'err',
      text:
        matchedCount > 0
          ? `Auto-matched ${matchedCount} bank transactions to posted ledger entries by exact INR amount.`
          : 'No unmatched bank rows matched existing ledger entry amounts.',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5" style={{ color: accentColor }} />
            <h2 className="text-lg font-bold text-neutral-950 dark:text-neutral-100">
              Double-Entry Accounting, Expenses &amp; Reconciliation
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Immutable double-entry general ledger (reversal-only), GST Input Tax Credit tracking, Trial Balance, P&amp;L, Balance Sheet, and Bank Reconciliation.
          </p>
        </div>

        <DataPortabilityBar
          label="Ledger Journals"
          count={entries.length}
          onExportCsv={() =>
            exportToCsv('succezo-ledger-journals', entries, [
              { key: 'entryNumber', label: 'Entry #' },
              { key: 'entryDate', label: 'Date' },
              { key: 'description', label: 'Description' },
              { key: 'referenceType', label: 'Type' },
              { key: 'status', label: 'Status' },
              { key: 'totalDebit', label: 'Debit INR' },
              { key: 'totalCredit', label: 'Credit INR' },
              { key: 'createdBy', label: 'Created By' },
            ])
          }
          onExportJson={() => exportToJson('succezo-financial-snapshot', { accounts, entries, expenses, snapshot })}
          compact
        />
      </div>

      {/* Live Financial Invariant KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[10px] font-mono uppercase text-neutral-500">Cash &amp; Bank</div>
          <div className="text-base font-bold font-mono tabular-nums mt-1">{formatINR(snapshot.cashAndBankBalance)}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[10px] font-mono uppercase text-neutral-500">Revenue (YTD)</div>
          <div className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {formatINR(snapshot.incomeTotal)}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[10px] font-mono uppercase text-neutral-500">Expenses (YTD)</div>
          <div className="text-base font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-1">
            {formatINR(snapshot.expenseTotal)}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[10px] font-mono uppercase text-neutral-500">Net Profit / Loss</div>
          <div className="text-base font-bold font-mono tabular-nums mt-1">{formatINR(snapshot.netProfitLoss)}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[10px] font-mono uppercase text-neutral-500">Ledger Integrity</div>
          <div className={`text-xs font-mono font-bold mt-1.5 ${snapshot.isTrialBalanced && snapshot.isBalanceSheetBalanced ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
            {snapshot.isTrialBalanced && snapshot.isBalanceSheetBalanced ? 'BALANCED (A = L + E)' : 'OUT OF BALANCE'}
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg text-xs border flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Navigation Tabs (Filtered by Accounting Submodule Entitlements) */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-neutral-200 dark:border-neutral-800 pb-2 text-xs">
        {[
          { id: 'statements', label: 'Trial Balance, P&L & Balance Sheet', icon: Scale, sub: 'accounting.statements' },
          { id: 'journals', label: `Journal Entries (${entries.length})`, icon: BookOpen, sub: 'accounting.journals' },
          { id: 'expenses', label: `Expenses & GST ITC (${expenses.length})`, icon: Receipt, sub: 'accounting.expenses' },
          { id: 'reconciliation', label: `Bank Reconciliation (${bankTransactions.length})`, icon: Landmark, sub: 'accounting.reconciliation' },
          { id: 'coa', label: `Chart of Accounts (${accounts.length})`, icon: FileSpreadsheet, sub: 'accounting.coa_aging' },
          { id: 'aging_tax', label: 'AR/AP Aging, GSTR-3B & TDS', icon: ArrowRightLeft, sub: 'accounting.coa_aging' },
        ]
          .filter((t) => isSubEnabled(t.sub))
          .map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as any)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
      </div>

      {/* 1. FINANCIAL STATEMENTS */}
      {subTab === 'statements' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-2 text-xs">
              <h3 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">Balance Sheet Equation</h3>
              <div className="flex justify-between py-1 border-b border-neutral-200 dark:border-neutral-800">
                <span>Total Assets (Cash + AR + ITC)</span>
                <span className="font-mono font-bold tabular-nums">{formatINR(snapshot.assetsTotal)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-neutral-200 dark:border-neutral-800">
                <span>Total Liabilities (AP + Output GST + TDS)</span>
                <span className="font-mono font-bold tabular-nums">{formatINR(snapshot.liabilitiesTotal)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-neutral-200 dark:border-neutral-800">
                <span>Equity + Current Net Profit/Loss</span>
                <span className="font-mono font-bold tabular-nums">{formatINR(snapshot.equityTotal)}</span>
              </div>
              <div className="flex justify-between pt-1 font-bold text-emerald-700 dark:text-emerald-400">
                <span>Net GST Liability (Output - Input ITC)</span>
                <span className="font-mono tabular-nums">{formatINR(snapshot.gstPayableNet)}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-2 text-xs">
              <h3 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">Working Capital Summary</h3>
              <div className="flex justify-between py-1 border-b border-neutral-200 dark:border-neutral-800">
                <span>Accounts Receivable (1100)</span>
                <span className="font-mono font-bold tabular-nums">{formatINR(snapshot.accountsReceivableBalance)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-neutral-200 dark:border-neutral-800">
                <span>Accounts Payable (2000)</span>
                <span className="font-mono font-bold tabular-nums">{formatINR(snapshot.accountsPayableBalance)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span>Operating Income vs Expense</span>
                <span className="font-mono font-bold tabular-nums">
                  {formatINR(snapshot.incomeTotal)} / {formatINR(snapshot.expenseTotal)}
                </span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
            <table className="w-full text-xs text-left">
              <thead className="bg-neutral-50 dark:bg-neutral-900 text-[10px] font-mono uppercase text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5 text-right">Total Debit</th>
                  <th className="px-4 py-2.5 text-right">Total Credit</th>
                  <th className="px-4 py-2.5 text-right">Ending Debit</th>
                  <th className="px-4 py-2.5 text-right">Ending Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {snapshot.trialBalance.map((row) => (
                  <tr key={row.accountId} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40">
                    <td className="px-4 py-2 font-mono">{row.code}</td>
                    <td className="px-4 py-2 font-medium">{row.name}</td>
                    <td className="px-4 py-2 font-mono uppercase text-[10px] text-neutral-500">{row.type}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{formatINR(row.debitTotal)}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{formatINR(row.creditTotal)}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{formatINR(row.endingDebit)}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{formatINR(row.endingCredit)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-neutral-100 dark:bg-neutral-900 font-bold border-t border-neutral-300 dark:border-neutral-700">
                <tr>
                  <td colSpan={5} className="px-4 py-2.5 text-right font-mono">Trial Balance Totals</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(snapshot.totalTrialDebit)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(snapshot.totalTrialCredit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* 2. JOURNAL ENTRIES */}
      {subTab === 'journals' && (
        <div className="space-y-6">
          <form onSubmit={handlePostJournal} className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                Post Balanced Double-Entry Journal
              </h3>
              <span className={`text-[11px] font-mono px-2 py-0.5 rounded border ${draftBalance.valid ? 'border-emerald-300 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30' : 'border-amber-300 text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30'}`}>
                {draftBalance.valid ? `Balanced: ${formatINR(draftBalance.totalDebit)}` : draftBalance.error}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-neutral-600 dark:text-neutral-400 mb-1">Entry Date</label>
                <input
                  type="date"
                  value={jeDate}
                  onChange={(e) => setJeDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] text-neutral-600 dark:text-neutral-400 mb-1">Narration / Description *</label>
                <input
                  type="text"
                  required
                  value={jeDesc}
                  onChange={(e) => setJeDesc(e.target.value)}
                  placeholder="e.g. Owner capital infusion / client retainer settlement"
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2">
              {jeLines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={line.accountId}
                    onChange={(e) =>
                      setJeLines((prev) => prev.map((l, i) => (i === idx ? { ...l, accountId: e.target.value } : l)))
                    }
                    className="col-span-5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.code} — {acc.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Debit ₹"
                    value={line.debit}
                    onChange={(e) =>
                      setJeLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, debit: e.target.value, credit: e.target.value ? '' : l.credit } : l))
                      )
                    }
                    className="col-span-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono tabular-nums"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Credit ₹"
                    value={line.credit}
                    onChange={(e) =>
                      setJeLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, credit: e.target.value, debit: e.target.value ? '' : l.debit } : l))
                      )
                    }
                    className="col-span-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono tabular-nums"
                  />
                  <input
                    type="text"
                    placeholder="Memo"
                    value={line.memo}
                    onChange={(e) =>
                      setJeLines((prev) => prev.map((l, i) => (i === idx ? { ...l, memo: e.target.value } : l)))
                    }
                    className="col-span-3 px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() =>
                  setJeLines((prev) => [...prev, { accountId: accounts[0]?.id || '', debit: '', credit: '', memo: '' }])
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Ledger Line</span>
              </button>
              <button
                type="submit"
                disabled={!draftBalance.valid}
                style={{ backgroundColor: accentColor }}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-neutral-950 cursor-pointer disabled:opacity-40"
              >
                Post Balanced Entry
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {entries.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 text-xs text-neutral-500">
                No ledger journal entries recorded yet. Post a balanced entry or record an expense to populate your books.
              </div>
            ) : (
              entries.map((je) => (
                <div key={je.id} className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-neutral-950 dark:text-white">{je.entryNumber}</span>
                      <span className="font-mono text-neutral-500">{je.entryDate}</span>
                      <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] uppercase ${je.status === 'reversed' ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'}`}>
                        {je.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold tabular-nums">{formatINR(je.totalDebit)}</span>
                      {je.status === 'posted' && je.referenceType !== 'reversal' && (
                        <button
                          type="button"
                          onClick={() => handleReverseEntry(je)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reverse</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-neutral-700 dark:text-neutral-300">{je.description}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1 border-t border-neutral-200 dark:border-neutral-800 text-[11px] font-mono">
                    {je.lines.map((l) => (
                      <div key={l.id} className="flex justify-between pr-2">
                        <span className="truncate">{l.accountCode} {l.accountName}</span>
                        <span className="tabular-nums">
                          {l.debit > 0 ? `Dr ${formatINR(l.debit)}` : `Cr ${formatINR(l.credit)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. EXPENSES & GST ITC */}
      {subTab === 'expenses' && (
        <div className="space-y-6">
          <form onSubmit={handleRecordExpense} className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider">Record Vendor Expense &amp; Auto-Post GST ITC Journal</h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Date</label>
                <input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono" />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Vendor Name *</label>
                <input type="text" required value={expVendor} onChange={(e) => setExpVendor(e.target.value)} placeholder="AWS / Razorpay / CA Firm" className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800" />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Vendor GSTIN</label>
                <input type="text" maxLength={15} value={expVendorGstin} onChange={(e) => setExpVendorGstin(e.target.value.toUpperCase())} placeholder="Optional 15-char" className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono uppercase" />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Bill / Invoice #</label>
                <input type="text" value={expBillNo} onChange={(e) => setExpBillNo(e.target.value)} placeholder="BILL-2026-01" className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono" />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Expense Category</label>
                <select value={expCategoryId} onChange={(e) => setExpCategoryId(e.target.value)} className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800">
                  {accounts.filter((a) => a.type === 'expense').map((a) => (
                    <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Paid From</label>
                <select value={expPayAccountId} onChange={(e) => setExpPayAccountId(e.target.value)} className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800">
                  {accounts.filter((a) => a.code === '1000' || a.code === '1010' || a.code === '2000').map((a) => (
                    <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Taxable Subtotal (₹) *</label>
                <input type="number" required min="1" step="0.01" value={expSubtotal} onChange={(e) => setExpSubtotal(e.target.value)} className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums" />
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] text-neutral-500 mb-1">GST %</label>
                  <select value={expGstRate} onChange={(e) => setExpGstRate(Number(e.target.value))} className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono">
                    {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
                  </select>
                </div>
                <label className="flex items-center gap-1.5 pb-1.5 cursor-pointer">
                  <input type="checkbox" checked={expItcEligible} onChange={(e) => setExpItcEligible(e.target.checked)} />
                  <span className="text-[11px]">Claim ITC</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end">
              <button type="submit" style={{ backgroundColor: accentColor }} className="px-4 py-2 rounded-lg text-xs font-semibold text-neutral-950 cursor-pointer">
                Record Expense &amp; Post Ledger
              </button>
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
            <table className="w-full text-xs text-left">
              <thead className="bg-neutral-50 dark:bg-neutral-900 text-[10px] font-mono uppercase text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="px-4 py-2.5">Expense #</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Vendor</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5 text-right">Subtotal</th>
                  <th className="px-4 py-2.5 text-right">GST ITC</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {expenses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-neutral-500">No expenses recorded yet.</td>
                  </tr>
                ) : (
                  expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="px-4 py-2 font-mono">{ex.expenseNumber}</td>
                      <td className="px-4 py-2 font-mono">{ex.date}</td>
                      <td className="px-4 py-2 font-medium">{ex.vendorName}</td>
                      <td className="px-4 py-2">{ex.categoryName}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">{formatINR(ex.subtotalINR)}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {ex.itcEligible ? formatINR(ex.gstAmountINR) : 'Ineligible'}
                      </td>
                      <td className="px-4 py-2 text-right font-mono font-bold tabular-nums">{formatINR(ex.totalINR)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. BANK RECONCILIATION */}
      {subTab === 'reconciliation' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800">
            <div>
              <h3 className="text-xs font-bold">Import Bank Statement (CSV or JSON)</h3>
              <p className="text-[11px] text-neutral-500">Supports HDFC/ICICI/SBI/Axis columns: Date, Description, Reference, Debit, Credit, Balance.</p>
            </div>
            <div className="flex items-center gap-2">
              <input ref={bankCsvInputRef} type="file" accept=".csv,.json" onChange={handleBankCsvUpload} className="hidden" />
              <button
                type="button"
                onClick={() => bankCsvInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Statement CSV</span>
              </button>
              <button
                type="button"
                onClick={handleAutoMatchReconciliation}
                style={{ backgroundColor: accentColor }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-neutral-950 cursor-pointer"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Auto-Match Ledger</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
            <table className="w-full text-xs text-left">
              <thead className="bg-neutral-50 dark:bg-neutral-900 text-[10px] font-mono uppercase text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Description</th>
                  <th className="px-4 py-2.5">Ref</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Match Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {bankTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-neutral-500">
                      Upload a CSV bank statement to match deposits and withdrawals against your ledger.
                    </td>
                  </tr>
                ) : (
                  bankTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-2 font-mono">{tx.date}</td>
                      <td className="px-4 py-2">{tx.description}</td>
                      <td className="px-4 py-2 font-mono text-[11px]">{tx.reference}</td>
                      <td className={`px-4 py-2 text-right font-mono font-bold tabular-nums ${tx.direction === 'credit' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                        {tx.direction === 'credit' ? '+' : '-'}{formatINR(tx.amountINR)}
                      </td>
                      <td className="px-4 py-2 font-mono text-[10px] uppercase">{tx.matchedStatus}</td>
                      <td className="px-4 py-2">
                        {tx.matchedStatus === 'matched' ? (
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate block max-w-[200px]">
                            {tx.matchedEntityLabel || tx.matchedJournalEntryId}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBankTransaction({
                                ...tx,
                                matchedStatus: 'ignored',
                              })
                            }
                            className="text-[11px] underline text-neutral-600 dark:text-neutral-400 cursor-pointer"
                          >
                            Mark Reconciled / Ignore
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. CHART OF ACCOUNTS */}
      {subTab === 'coa' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateAccount} className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 text-xs">
            <input type="text" required value={newAccCode} onChange={(e) => setNewAccCode(e.target.value)} placeholder="Code (e.g. 5050)" className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono" />
            <input type="text" required value={newAccName} onChange={(e) => setNewAccName(e.target.value)} placeholder="Account Name" className="px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 sm:col-span-2" />
            <div className="flex gap-2">
              <select value={newAccType} onChange={(e) => setNewAccType(e.target.value as LedgerAccountType)} className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800">
                <option value="asset">Asset</option>
                <option value="liability">Liability</option>
                <option value="equity">Equity</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </select>
              <button type="submit" style={{ backgroundColor: accentColor }} className="px-3 py-1.5 rounded-lg font-semibold text-neutral-950 cursor-pointer">
                Add
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {accounts.map((acc) => (
              <div key={acc.id} className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 text-xs flex justify-between items-start">
                <div>
                  <div className="font-mono font-bold">{acc.code} · {acc.name}</div>
                  <div className="text-[11px] text-neutral-500">{acc.description || 'Custom ledger account'}</div>
                </div>
                <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800">
                  {acc.type}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. AR/AP AGING COHORTS, GSTR-1/3B NET ITC & TDS REGISTER */}
      {subTab === 'aging_tax' && (
        <FinanceAgingTaxPanel tenantId={tenantId} accentColor={accentColor} />
      )}
    </div>
  );
};
