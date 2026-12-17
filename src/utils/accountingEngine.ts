import {
  LedgerAccount,
  JournalEntry,
  JournalLine,
  ExpenseRecord,
  TrialBalanceRow,
  FinancialStatementsSnapshot,
  BankStatementTx,
} from '../types';

export function roundINR(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function seedDefaultChartOfAccounts(tenantId: string): LedgerAccount[] {
  return [
    {
      id: `acc-${tenantId}-1000`,
      tenantId,
      code: '1000',
      name: 'Cash in Hand',
      type: 'asset',
      normalBalance: 'debit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Petty cash & counter register',
    },
    {
      id: `acc-${tenantId}-1010`,
      tenantId,
      code: '1010',
      name: 'Current Bank Account',
      type: 'asset',
      normalBalance: 'debit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Primary business current bank account',
    },
    {
      id: `acc-${tenantId}-1100`,
      tenantId,
      code: '1100',
      name: 'Accounts Receivable',
      type: 'asset',
      normalBalance: 'debit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Unpaid client invoices & receivables',
    },
    {
      id: `acc-${tenantId}-1200`,
      tenantId,
      code: '1200',
      name: 'Input GST Credit (ITC)',
      type: 'asset',
      normalBalance: 'debit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Eligible CGST/SGST/IGST input credit from vendor bills',
    },
    {
      id: `acc-${tenantId}-2000`,
      tenantId,
      code: '2000',
      name: 'Accounts Payable',
      type: 'liability',
      normalBalance: 'credit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Outstanding vendor bills & contractor dues',
    },
    {
      id: `acc-${tenantId}-2100`,
      tenantId,
      code: '2100',
      name: 'Output GST Payable',
      type: 'liability',
      normalBalance: 'credit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Collected GST payable to tax authority',
    },
    {
      id: `acc-${tenantId}-2200`,
      tenantId,
      code: '2200',
      name: 'Statutory TDS & EPF Payable',
      type: 'liability',
      normalBalance: 'credit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Deducted TDS, EPF, ESI, and Professional Tax dues',
    },
    {
      id: `acc-${tenantId}-3000`,
      tenantId,
      code: '3000',
      name: 'Owner / Share Capital',
      type: 'equity',
      normalBalance: 'credit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Founder equity & paid-up capital',
    },
    {
      id: `acc-${tenantId}-3100`,
      tenantId,
      code: '3100',
      name: 'Retained Earnings',
      type: 'equity',
      normalBalance: 'credit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Prior-period accumulated earnings',
    },
    {
      id: `acc-${tenantId}-4000`,
      tenantId,
      code: '4000',
      name: 'Product & Commerce Revenue',
      type: 'income',
      normalBalance: 'credit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Direct sales & storefront revenue',
    },
    {
      id: `acc-${tenantId}-4010`,
      tenantId,
      code: '4010',
      name: 'Consulting & Retainer Revenue',
      type: 'income',
      normalBalance: 'credit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Service fees, retainers, and milestone billing',
    },
    {
      id: `acc-${tenantId}-5000`,
      tenantId,
      code: '5000',
      name: 'Software, Cloud & Hosting',
      type: 'expense',
      normalBalance: 'debit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'SaaS tools, domains, cloud compute',
    },
    {
      id: `acc-${tenantId}-5010`,
      tenantId,
      code: '5010',
      name: 'Marketing & Client Acquisition',
      type: 'expense',
      normalBalance: 'debit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Advertising, campaigns, events',
    },
    {
      id: `acc-${tenantId}-5020`,
      tenantId,
      code: '5020',
      name: 'Payroll & Contractor Fees',
      type: 'expense',
      normalBalance: 'debit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Salaries, freelancer payouts, stipends',
    },
    {
      id: `acc-${tenantId}-5030`,
      tenantId,
      code: '5030',
      name: 'Compliance, Legal & CA Fees',
      type: 'expense',
      normalBalance: 'debit',
      isSystem: true,
      openingBalanceINR: 0,
      description: 'Filings, statutory audit, legal counsel',
    },
    {
      id: `acc-${tenantId}-5040`,
      tenantId,
      code: '5040',
      name: 'Bank & Payment Gateway Fees',
      type: 'expense',
      normalBalance: 'debit',
      isSystem: false,
      openingBalanceINR: 0,
      description: 'MDR charges, wire fees, FX spread',
    },
  ];
}

export function validateBalancedLines(lines: JournalLine[]): {
  valid: boolean;
  error?: string;
  totalDebit: number;
  totalCredit: number;
} {
  if (!Array.isArray(lines) || lines.length < 2) {
    return { valid: false, error: 'A journal entry requires at least 2 ledger lines.', totalDebit: 0, totalCredit: 0 };
  }

  let debitPaise = 0;
  let creditPaise = 0;

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.accountId || !l.accountCode) {
      return { valid: false, error: `Line ${i + 1}: ledger account is required.`, totalDebit: 0, totalCredit: 0 };
    }
    const d = Number(l.debit ?? 0);
    const c = Number(l.credit ?? 0);
    if (!Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0) {
      return { valid: false, error: `Line ${i + 1}: amounts must be non-negative finite numbers.`, totalDebit: 0, totalCredit: 0 };
    }
    if (d > 0 && c > 0) {
      return { valid: false, error: `Line ${i + 1}: enter either Debit OR Credit on a single line.`, totalDebit: 0, totalCredit: 0 };
    }
    if (d === 0 && c === 0) {
      return { valid: false, error: `Line ${i + 1}: line amount cannot be zero.`, totalDebit: 0, totalCredit: 0 };
    }
    debitPaise += Math.round(d * 100);
    creditPaise += Math.round(c * 100);
  }

  const totalDebit = debitPaise / 100;
  const totalCredit = creditPaise / 100;

  if (debitPaise <= 0) {
    return { valid: false, error: 'Total journal amount must be greater than zero.', totalDebit, totalCredit };
  }
  if (debitPaise !== creditPaise) {
    return {
      valid: false,
      error: `Out of balance: Debits (${totalDebit.toFixed(2)}) != Credits (${totalCredit.toFixed(2)}).`,
      totalDebit,
      totalCredit,
    };
  }

  return { valid: true, totalDebit, totalCredit };
}

export function createInvoiceJournalEntry(params: {
  tenantId: string;
  accounts: LedgerAccount[];
  invoiceNumber: string;
  entryDate: string;
  clientName: string;
  subtotalINR: number;
  gstAmountINR: number;
  isPaid: boolean;
  createdBy: string;
}): JournalEntry {
  const { tenantId, accounts, invoiceNumber, entryDate, clientName, subtotalINR, gstAmountINR, isPaid, createdBy } = params;
  const totalINR = roundINR(subtotalINR + gstAmountINR);
  const debitAcc =
    accounts.find((a) => a.code === (isPaid ? '1010' : '1100')) || accounts[0];
  const revAcc =
    accounts.find((a) => a.code === '4010') || accounts.find((a) => a.type === 'income') || accounts[0];
  const gstAcc = accounts.find((a) => a.code === '2100') || accounts.find((a) => a.type === 'liability') || accounts[0];

  const lines: JournalLine[] = [
    {
      id: `jl-dr-${Date.now()}`,
      accountId: debitAcc.id,
      accountCode: debitAcc.code,
      accountName: debitAcc.name,
      accountType: debitAcc.type,
      debit: totalINR,
      credit: 0,
      memo: `Invoice ${invoiceNumber} — ${clientName}`,
    },
    {
      id: `jl-rev-${Date.now()}`,
      accountId: revAcc.id,
      accountCode: revAcc.code,
      accountName: revAcc.name,
      accountType: revAcc.type,
      debit: 0,
      credit: roundINR(subtotalINR),
      memo: `Taxable value (${invoiceNumber})`,
    },
  ];

  if (gstAmountINR > 0) {
    lines.push({
      id: `jl-gst-${Date.now()}`,
      accountId: gstAcc.id,
      accountCode: gstAcc.code,
      accountName: gstAcc.name,
      accountType: gstAcc.type,
      debit: 0,
      credit: roundINR(gstAmountINR),
      memo: `Output GST (${invoiceNumber})`,
    });
  }

  return {
    id: `je-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tenantId,
    entryNumber: `JE-INV-${invoiceNumber.replace(/[^a-zA-Z0-9-]/g, '')}`,
    entryDate,
    description: `Invoice ${invoiceNumber} for ${clientName}`,
    referenceType: 'invoice',
    referenceNumber: invoiceNumber,
    status: 'posted',
    lines,
    totalDebit: totalINR,
    totalCredit: totalINR,
    gstAmountINR: roundINR(gstAmountINR),
    createdBy,
    createdAt: new Date().toISOString(),
  };
}

export function createExpenseJournalEntry(params: {
  expense: ExpenseRecord;
  accounts: LedgerAccount[];
  createdBy: string;
}): JournalEntry {
  const { expense, accounts, createdBy } = params;
  const expAcc =
    accounts.find((a) => a.id === expense.categoryAccountId) ||
    accounts.find((a) => a.type === 'expense') ||
    accounts[0];
  const payAcc =
    accounts.find((a) => a.id === expense.paymentAccountId) ||
    accounts.find((a) => a.code === '1010') ||
    accounts[0];
  const itcAcc = accounts.find((a) => a.code === '1200');

  const lines: JournalLine[] = [];

  if (expense.itcEligible && expense.gstAmountINR > 0 && itcAcc) {
    lines.push({
      id: `jl-exp-${Date.now()}`,
      accountId: expAcc.id,
      accountCode: expAcc.code,
      accountName: expAcc.name,
      accountType: expAcc.type,
      debit: roundINR(expense.subtotalINR),
      credit: 0,
      memo: `${expense.vendorName} (${expense.expenseNumber})`,
    });
    lines.push({
      id: `jl-itc-${Date.now()}`,
      accountId: itcAcc.id,
      accountCode: itcAcc.code,
      accountName: itcAcc.name,
      accountType: itcAcc.type,
      debit: roundINR(expense.gstAmountINR),
      credit: 0,
      memo: `Input GST ITC (${expense.expenseNumber})`,
    });
  } else {
    lines.push({
      id: `jl-exp-${Date.now()}`,
      accountId: expAcc.id,
      accountCode: expAcc.code,
      accountName: expAcc.name,
      accountType: expAcc.type,
      debit: roundINR(expense.totalINR),
      credit: 0,
      memo: `${expense.vendorName} (${expense.expenseNumber})`,
    });
  }

  lines.push({
    id: `jl-pay-${Date.now()}`,
    accountId: payAcc.id,
    accountCode: payAcc.code,
    accountName: payAcc.name,
    accountType: payAcc.type,
    debit: 0,
    credit: roundINR(expense.totalINR),
    memo: `Settlement (${expense.expenseNumber})`,
  });

  return {
    id: `je-exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tenantId: expense.tenantId,
    entryNumber: `JE-${expense.expenseNumber}`,
    entryDate: expense.date,
    description: `Expense ${expense.expenseNumber} — ${expense.vendorName}`,
    referenceType: 'expense',
    referenceId: expense.id,
    referenceNumber: expense.expenseNumber,
    status: 'posted',
    lines,
    totalDebit: roundINR(expense.totalINR),
    totalCredit: roundINR(expense.totalINR),
    gstAmountINR: roundINR(expense.gstAmountINR),
    createdBy,
    createdAt: new Date().toISOString(),
  };
}

export function createReversalEntry(original: JournalEntry, createdBy: string): JournalEntry {
  const reversedLines: JournalLine[] = original.lines.map((l, idx) => ({
    ...l,
    id: `rev-${idx}-${Date.now()}`,
    debit: roundINR(l.credit),
    credit: roundINR(l.debit),
    memo: `Reversal of ${original.entryNumber}`,
  }));

  return {
    id: `je-rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tenantId: original.tenantId,
    entryNumber: `REV-${original.entryNumber}`,
    entryDate: new Date().toISOString().slice(0, 10),
    description: `Reversal of ${original.entryNumber}: ${original.description}`,
    referenceType: 'reversal',
    referenceId: original.id,
    referenceNumber: original.entryNumber,
    reversalOfEntryId: original.id,
    status: 'posted',
    lines: reversedLines,
    totalDebit: roundINR(original.totalCredit),
    totalCredit: roundINR(original.totalDebit),
    createdBy,
    createdAt: new Date().toISOString(),
  };
}

export function computeFinancialStatements(
  accounts: LedgerAccount[],
  entries: JournalEntry[]
): FinancialStatementsSnapshot {
  const totalsMap = new Map<string, { dr: number; cr: number }>();

  for (const acc of accounts) {
    const ob = roundINR(acc.openingBalanceINR || 0);
    if (ob !== 0) {
      totalsMap.set(acc.id, {
        dr: acc.normalBalance === 'debit' && ob > 0 ? ob : 0,
        cr: acc.normalBalance === 'credit' && ob > 0 ? ob : 0,
      });
    } else {
      totalsMap.set(acc.id, { dr: 0, cr: 0 });
    }
  }

  for (const entry of entries) {
    for (const line of entry.lines || []) {
      const prev = totalsMap.get(line.accountId) || { dr: 0, cr: 0 };
      totalsMap.set(line.accountId, {
        dr: roundINR(prev.dr + Number(line.debit || 0)),
        cr: roundINR(prev.cr + Number(line.credit || 0)),
      });
    }
  }

  const trialBalance: TrialBalanceRow[] = [];
  let totalTrialDebit = 0;
  let totalTrialCredit = 0;
  let incomeTotal = 0;
  let expenseTotal = 0;
  let assetsTotal = 0;
  let liabilitiesTotal = 0;
  let equityBaseTotal = 0;

  let cashAndBankBalance = 0;
  let accountsReceivableBalance = 0;
  let accountsPayableBalance = 0;
  let inputGstCredit = 0;
  let outputGstPayable = 0;

  for (const acc of accounts) {
    const t = totalsMap.get(acc.id) || { dr: 0, cr: 0 };
    const netDrMinusCr = roundINR(t.dr - t.cr);
    const endingDebit = netDrMinusCr > 0 ? netDrMinusCr : 0;
    const endingCredit = netDrMinusCr < 0 ? Math.abs(netDrMinusCr) : 0;
    const netBalance =
      acc.normalBalance === 'debit' ? roundINR(t.dr - t.cr) : roundINR(t.cr - t.dr);

    totalTrialDebit = roundINR(totalTrialDebit + endingDebit);
    totalTrialCredit = roundINR(totalTrialCredit + endingCredit);

    if (acc.type === 'income') incomeTotal = roundINR(incomeTotal + netBalance);
    if (acc.type === 'expense') expenseTotal = roundINR(expenseTotal + netBalance);
    if (acc.type === 'asset') assetsTotal = roundINR(assetsTotal + netBalance);
    if (acc.type === 'liability') liabilitiesTotal = roundINR(liabilitiesTotal + netBalance);
    if (acc.type === 'equity') equityBaseTotal = roundINR(equityBaseTotal + netBalance);

    if (acc.code === '1000' || acc.code === '1010') {
      cashAndBankBalance = roundINR(cashAndBankBalance + netBalance);
    }
    if (acc.code === '1100') accountsReceivableBalance = roundINR(accountsReceivableBalance + netBalance);
    if (acc.code === '2000') accountsPayableBalance = roundINR(accountsPayableBalance + netBalance);
    if (acc.code === '1200') inputGstCredit = roundINR(inputGstCredit + netBalance);
    if (acc.code === '2100') outputGstPayable = roundINR(outputGstPayable + netBalance);

    trialBalance.push({
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      type: acc.type,
      debitTotal: t.dr,
      creditTotal: t.cr,
      netBalance,
      endingDebit,
      endingCredit,
    });
  }

  trialBalance.sort((a, b) => a.code.localeCompare(b.code));

  const netProfitLoss = roundINR(incomeTotal - expenseTotal);
  const equityTotal = roundINR(equityBaseTotal + netProfitLoss);
  const isTrialBalanced = Math.abs(totalTrialDebit - totalTrialCredit) < 0.01;
  const isBalanceSheetBalanced = Math.abs(assetsTotal - (liabilitiesTotal + equityTotal)) < 0.01;

  return {
    trialBalance,
    totalTrialDebit,
    totalTrialCredit,
    isTrialBalanced,
    incomeTotal,
    expenseTotal,
    netProfitLoss,
    assetsTotal,
    liabilitiesTotal,
    equityTotal,
    isBalanceSheetBalanced,
    cashAndBankBalance,
    accountsReceivableBalance,
    accountsPayableBalance,
    gstPayableNet: roundINR(outputGstPayable - inputGstCredit),
  };
}

export function parseBankStatementCsv(csvText: string, tenantId: string): BankStatementTx[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitRow = (row: string) => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date'));
  const descIdx = headers.findIndex((h) => h.includes('desc') || h.includes('narration') || h.includes('particular'));
  const refIdx = headers.findIndex((h) => h.includes('ref') || h.includes('utr') || h.includes('chq'));
  const debitIdx = headers.findIndex((h) => h.includes('debit') || h.includes('withdrawal') || h.includes('dr'));
  const creditIdx = headers.findIndex((h) => h.includes('credit') || h.includes('deposit') || h.includes('cr'));
  const amountIdx = headers.findIndex((h) => h === 'amount' || h.includes('amount'));
  const typeIdx = headers.findIndex((h) => h.includes('type') || h.includes('direction'));
  const balIdx = headers.findIndex((h) => h.includes('balance'));

  const cleanNum = (s?: string) => {
    if (!s) return 0;
    const n = Number(s.replace(/[^0-9.-]/g, ''));
    return Number.isFinite(n) ? roundINR(n) : 0;
  };

  const results: BankStatementTx[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    const dateVal = (dateIdx >= 0 ? cols[dateIdx] : cols[0]) || new Date().toISOString().slice(0, 10);
    const descVal = (descIdx >= 0 ? cols[descIdx] : cols[1]) || `Bank Tx Row ${i}`;
    const refVal = (refIdx >= 0 ? cols[refIdx] : `UTR-${Date.now()}-${i}`) || `ROW-${i}`;

    let amountINR = 0;
    let direction: 'credit' | 'debit' = 'debit';

    if (debitIdx >= 0 || creditIdx >= 0) {
      const dr = debitIdx >= 0 ? Math.abs(cleanNum(cols[debitIdx])) : 0;
      const cr = creditIdx >= 0 ? Math.abs(cleanNum(cols[creditIdx])) : 0;
      if (cr > 0) {
        amountINR = cr;
        direction = 'credit';
      } else {
        amountINR = dr;
        direction = 'debit';
      }
    } else if (amountIdx >= 0) {
      const rawAmt = cleanNum(cols[amountIdx]);
      const typeStr = typeIdx >= 0 ? (cols[typeIdx] || '').toLowerCase() : '';
      if (typeStr.includes('cr') || rawAmt > 0 && !typeStr.includes('dr')) {
        direction = typeStr.includes('dr') || rawAmt < 0 ? 'debit' : 'credit';
      }
      amountINR = Math.abs(rawAmt);
    }

    if (amountINR <= 0) continue;

    results.push({
      id: `btx-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      tenantId,
      date: dateVal.slice(0, 20),
      description: descVal.slice(0, 180),
      reference: refVal.slice(0, 64),
      amountINR,
      direction,
      balanceINR: balIdx >= 0 ? cleanNum(cols[balIdx]) : undefined,
      matchedStatus: 'unmatched',
      importedAt: new Date().toISOString(),
    });
  }

  return results;
}
