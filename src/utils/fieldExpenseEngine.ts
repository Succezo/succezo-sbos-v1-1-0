import {
  ExpenseRecord,
  FieldExpenseCategory,
  FieldExpenseClaimRecord,
  JournalEntry,
  LedgerAccount,
} from '../types';
import {
  createExpenseJournalEntry,
  roundINR,
  validateBalancedLines,
} from './accountingEngine';

export const FIELD_EXPENSE_CATEGORIES: FieldExpenseCategory[] = [
  'Fuel & Conveyance',
  'Client Meals',
  'Travel & Lodging',
  'Site Consumables',
  'Courier & Freight',
  'Misc Field Expense',
];

export function computeFieldExpenseAmounts(params: {
  subtotalINR: number;
  gstRatePercent: number;
}): {
  subtotalINR: number;
  gstRatePercent: number;
  gstAmountINR: number;
  totalINR: number;
} {
  const subtotalINR = Math.max(0, roundINR(Number(params.subtotalINR || 0)));
  const gstRatePercent = Math.max(0, Math.min(28, Number(params.gstRatePercent ?? 0)));
  const gstAmountINR = roundINR((subtotalINR * gstRatePercent) / 100);
  const totalINR = roundINR(subtotalINR + gstAmountINR);
  return { subtotalINR, gstRatePercent, gstAmountINR, totalINR };
}

export function resolveFieldExpenseLedgerAccount(
  category: FieldExpenseCategory,
  accounts: LedgerAccount[]
): LedgerAccount {
  const expenses = accounts.filter((a) => a.type === 'expense');
  if (category === 'Travel & Lodging' || category === 'Fuel & Conveyance' || category === 'Client Meals') {
    const travel = expenses.find(
      (a) =>
        a.code === '5030' ||
        /travel|conveyance|client/i.test(a.name)
    );
    if (travel) return travel;
  }
  if (category === 'Courier & Freight' || category === 'Site Consumables') {
    const ops = expenses.find(
      (a) =>
        a.code === '5010' ||
        a.code === '5020' ||
        /software|operating|cost|logistics|freight/i.test(a.name)
    );
    if (ops) return ops;
  }
  return expenses.find((a) => a.code === '5030') || expenses[0] || accounts[0];
}

export type FieldExpenseApprovalResult =
  | {
      ok: true;
      updatedClaim: FieldExpenseClaimRecord;
      expenseRecord: ExpenseRecord;
      journalEntry: JournalEntry;
    }
  | {
      ok: false;
      error: string;
    };

export function buildApprovedFieldExpenseAccountingBundle(params: {
  claim: FieldExpenseClaimRecord;
  reviewerName: string;
  reviewRemarks?: string;
  accounts: LedgerAccount[];
  actorEmail: string;
}): FieldExpenseApprovalResult {
  const { claim, reviewerName, reviewRemarks, accounts, actorEmail } = params;
  if (claim.status !== 'pending') {
    return {
      ok: false,
      error: `Claim ${claim.claimNumber} is already ${claim.status}; cannot re-approve.`,
    };
  }
  if (!Array.isArray(accounts) || accounts.length === 0) {
    return {
      ok: false,
      error: 'Chart of accounts is required to generate an expense ledger entry.',
    };
  }
  if (claim.totalINR <= 0) {
    return {
      ok: false,
      error: 'Claim total must be greater than zero to approve and post.',
    };
  }

  const now = new Date().toISOString();
  const expAcc = resolveFieldExpenseLedgerAccount(claim.category, accounts);
  const payAcc =
    accounts.find((a) => a.code === '1010') ||
    accounts.find((a) => a.code === '1000') ||
    accounts.find((a) => a.type === 'asset') ||
    accounts[0];

  const expenseNumber = `EXP-${claim.claimNumber.replace(/^FEC-/, '')}`;
  const expenseId = `exp-fld-${claim.id}`;

  const expenseRecord: ExpenseRecord = {
    id: expenseId,
    tenantId: claim.tenantId,
    expenseNumber,
    date: claim.expenseDate || now.split('T')[0],
    vendorName: `${claim.vendorName} (via ${claim.employeeName})`,
    categoryAccountId: expAcc.id,
    categoryName: `${claim.category} · ${expAcc.name}`,
    paymentAccountId: payAcc.id,
    subtotalINR: roundINR(claim.subtotalINR),
    gstRatePercent: claim.gstRatePercent,
    gstAmountINR: roundINR(claim.gstAmountINR),
    totalINR: roundINR(claim.totalINR),
    itcEligible: Boolean(claim.itcEligible && claim.gstAmountINR > 0),
    receiptRef: claim.receiptFileName,
    status: 'recorded',
    notes: `Field Visit: ${claim.visitClientName} (${claim.visitLocationName})${
      claim.notes ? ` · ${claim.notes}` : ''
    }`,
    createdAt: now,
  };

  const baseJournal = createExpenseJournalEntry({
    expense: expenseRecord,
    accounts,
    createdBy: actorEmail || reviewerName,
  });

  const journalEntry: JournalEntry = {
    ...baseJournal,
    description: `Field Expense ${claim.claimNumber} · ${claim.employeeName} @ ${claim.visitClientName} (${claim.category})`,
    referenceNumber: claim.claimNumber,
  };

  const check = validateBalancedLines(journalEntry.lines);
  if (!check.valid) {
    return {
      ok: false,
      error: check.error || 'Generated field expense journal entry is unbalanced.',
    };
  }

  const updatedClaim: FieldExpenseClaimRecord = {
    ...claim,
    status: 'approved',
    reviewedBy: reviewerName,
    reviewedAt: now,
    reviewRemarks: String(reviewRemarks || 'Receipt verified & approved for payout + GST posting.').trim(),
    expenseRecordId: expenseRecord.id,
    journalEntryId: journalEntry.id,
    journalEntryNumber: journalEntry.entryNumber,
    updatedAt: now,
  };

  return {
    ok: true,
    updatedClaim,
    expenseRecord,
    journalEntry,
  };
}

export function rejectFieldExpenseClaim(params: {
  claim: FieldExpenseClaimRecord;
  reviewerName: string;
  reviewRemarks?: string;
}):
  | { ok: true; updatedClaim: FieldExpenseClaimRecord }
  | { ok: false; error: string } {
  const { claim, reviewerName, reviewRemarks } = params;
  if (claim.status !== 'pending') {
    return {
      ok: false,
      error: `Claim ${claim.claimNumber} is already ${claim.status}.`,
    };
  }
  const now = new Date().toISOString();
  return {
    ok: true,
    updatedClaim: {
      ...claim,
      status: 'rejected',
      reviewedBy: reviewerName,
      reviewedAt: now,
      reviewRemarks:
        String(reviewRemarks || '').trim() || 'Rejected by supervisor — receipt proof insufficient.',
      updatedAt: now,
    },
  };
}
