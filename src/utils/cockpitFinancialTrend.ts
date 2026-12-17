import { FinancialStatementsSnapshot, JournalEntry, LedgerAccountType } from '../types';

export interface MonthlyRevenueExpensePoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g., "Nov 26"
  revenue: number;
  expense: number;
  net: number;
}

export interface CockpitFinancialTrendResult {
  points: MonthlyRevenueExpensePoint[];
  totalRevenue: number;
  totalExpense: number;
  netProfitLoss: number;
  marginPercent: number | null;
  hasJournalHistory: boolean;
  activeMonthsCount: number;
  topRevenueAccount?: string;
  topExpenseAccount?: string;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const round2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

function parseYearMonth(input?: string | Date): { year: number; month: number } {
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return { year: input.getUTCFullYear(), month: input.getUTCMonth() + 1 };
  }
  if (typeof input === 'string') {
    const match = input.trim().match(/^(\d{4})-(\d{2})/);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      if (year >= 1970 && month >= 1 && month <= 12) {
        return { year, month };
      }
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function formatMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function formatMonthLabel(year: number, month: number): string {
  const shortMonth = MONTH_SHORT[month - 1] || 'Jan';
  return `${shortMonth} ${String(year).slice(-2)}`;
}

function inferLineAccountType(
  accountId: string,
  explicitType: LedgerAccountType | undefined,
  accountName: string,
  typeById: Map<string, LedgerAccountType>
): LedgerAccountType | undefined {
  const mapped = typeById.get(accountId);
  if (mapped) return mapped;
  if (explicitType) return explicitType;
  const lower = (accountName || '').toLowerCase();
  if (
    lower.includes('revenue') ||
    lower.includes('sales') ||
    lower.includes('income') ||
    lower.includes('retainer') ||
    lower.includes('tuition') ||
    lower.includes('fee')
  ) {
    return 'income';
  }
  if (
    lower.includes('expense') ||
    lower.includes('cogs') ||
    lower.includes('cost of') ||
    lower.includes('rent') ||
    lower.includes('salary') ||
    lower.includes('payroll') ||
    lower.includes('marketing') ||
    lower.includes('utility') ||
    lower.includes('freight') ||
    lower.includes('purchase')
  ) {
    return 'expense';
  }
  return undefined;
}

export function buildCockpitFinancialTrendSeries(params: {
  financialSnapshot: FinancialStatementsSnapshot;
  entries?: JournalEntry[];
  monthsCount?: number;
  referenceDate?: string | Date;
}): CockpitFinancialTrendResult {
  const { financialSnapshot, entries = [], monthsCount = 6, referenceDate } = params;
  const count = Math.max(1, Math.min(12, Math.floor(monthsCount)));

  const { year: refYear, month: refMonth } = parseYearMonth(referenceDate);

  // Build trailing `count` calendar months ending on (refYear, refMonth)
  const points: MonthlyRevenueExpensePoint[] = [];
  const indexByMonthKey = new Map<string, number>();

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const totalMonths = refYear * 12 + (refMonth - 1) - offset;
    const y = Math.floor(totalMonths / 12);
    const m = (totalMonths % 12) + 1;
    const key = formatMonthKey(y, m);
    indexByMonthKey.set(key, points.length);
    points.push({
      monthKey: key,
      label: formatMonthLabel(y, m),
      revenue: 0,
      expense: 0,
      net: 0,
    });
  }

  // Index trialBalance account types & identify leading income/expense heads
  const typeById = new Map<string, LedgerAccountType>();
  let topRevenueAccount: string | undefined;
  let topRevenueValue = 0;
  let topExpenseAccount: string | undefined;
  let topExpenseValue = 0;

  for (const row of financialSnapshot.trialBalance || []) {
    typeById.set(row.accountId, row.type);
    const amount = Math.abs(Number(row.netBalance || 0));
    if (row.type === 'income' && amount > topRevenueValue) {
      topRevenueValue = amount;
      topRevenueAccount = row.name;
    } else if (row.type === 'expense' && amount > topExpenseValue) {
      topExpenseValue = amount;
      topExpenseAccount = row.name;
    }
  }

  let allTimeJournalRevenue = 0;
  let allTimeJournalExpense = 0;
  let inWindowJournalCount = 0;

  for (const entry of entries) {
    const entryMonthKey = (entry.entryDate || entry.createdAt || '').slice(0, 7);
    const bucketIdx = indexByMonthKey.get(entryMonthKey);
    let touchedInWindow = false;

    for (const line of entry.lines || []) {
      const accType = inferLineAccountType(
        line.accountId,
        line.accountType,
        line.accountName,
        typeById
      );
      if (accType === 'income') {
        const delta = round2(Number(line.credit || 0) - Number(line.debit || 0));
        allTimeJournalRevenue = round2(allTimeJournalRevenue + delta);
        if (bucketIdx !== undefined) {
          points[bucketIdx].revenue = round2(points[bucketIdx].revenue + delta);
          touchedInWindow = true;
        }
      } else if (accType === 'expense') {
        const delta = round2(Number(line.debit || 0) - Number(line.credit || 0));
        allTimeJournalExpense = round2(allTimeJournalExpense + delta);
        if (bucketIdx !== undefined) {
          points[bucketIdx].expense = round2(points[bucketIdx].expense + delta);
          touchedInWindow = true;
        }
      }
    }

    if (touchedInWindow) {
      inWindowJournalCount += 1;
    }
  }

  // Reconcile any opening balances or snapshot totals not captured by journal entries
  // into the current active month bucket so the mini-dashboard stays consistent with financialSnapshot.
  const latestIdx = points.length - 1;
  const snapshotIncome = round2(Number(financialSnapshot.incomeTotal || 0));
  const snapshotExpense = round2(Number(financialSnapshot.expenseTotal || 0));

  const unattributedRevenue = round2(snapshotIncome - allTimeJournalRevenue);
  const unattributedExpense = round2(snapshotExpense - allTimeJournalExpense);

  if (unattributedRevenue > 0.01 && latestIdx >= 0) {
    points[latestIdx].revenue = round2(points[latestIdx].revenue + unattributedRevenue);
  }
  if (unattributedExpense > 0.01 && latestIdx >= 0) {
    points[latestIdx].expense = round2(points[latestIdx].expense + unattributedExpense);
  }

  let activeMonthsCount = 0;
  for (const pt of points) {
    pt.revenue = Math.max(0, round2(pt.revenue));
    pt.expense = Math.max(0, round2(pt.expense));
    pt.net = round2(pt.revenue - pt.expense);
    if (pt.revenue > 0 || pt.expense > 0) {
      activeMonthsCount += 1;
    }
  }

  const totalRevenue = snapshotIncome > 0 ? snapshotIncome : round2(allTimeJournalRevenue);
  const totalExpense = snapshotExpense > 0 ? snapshotExpense : round2(allTimeJournalExpense);
  const netProfitLoss =
    financialSnapshot.netProfitLoss !== undefined &&
    (snapshotIncome > 0 || snapshotExpense > 0)
      ? round2(financialSnapshot.netProfitLoss)
      : round2(totalRevenue - totalExpense);

  const marginPercent =
    totalRevenue > 0
      ? Math.round(((totalRevenue - totalExpense) / totalRevenue) * 1000) / 10
      : null;

  return {
    points,
    totalRevenue,
    totalExpense,
    netProfitLoss,
    marginPercent,
    hasJournalHistory: inWindowJournalCount > 0,
    activeMonthsCount,
    topRevenueAccount,
    topExpenseAccount,
  };
}
