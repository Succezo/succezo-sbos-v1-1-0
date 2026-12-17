import crypto from "crypto";
import { Router } from "express";
import { persistence } from "../../persistence";
import { executeGovernedCapability } from "../../capabilities";
import { validateDoubleEntryLines } from "../../accounting";
import {
  issuePersistentInvoice,
  allocateInvoicePayment,
  issueInvoiceCreditNote,
} from "../../erpOperations";
import { computeArApAgingAndTaxSummary } from "../../../src/utils/enterpriseOpsEngine";
import {
  computeFieldExpenseAmounts,
  buildApprovedFieldExpenseAccountingBundle,
  rejectFieldExpenseClaim,
} from "../../../src/utils/fieldExpenseEngine";
import { seedDefaultChartOfAccounts } from "../../../src/utils/accountingEngine";
import type { FieldExpenseClaimRecord } from "../../../src/types";
import type { ModuleRuntimeContext } from "../../platform/registry/types";
import { createAccountingFinanceService } from "./service";

export function createAccountingFinanceController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createAccountingFinanceService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });
router.post('/accounting/validate-journal', (req, res) => {
  const { lines } = req.body || {};
  const result = validateDoubleEntryLines(lines);
  if (!result.valid) {
    return res.status(422).json(result);
  }
  return res.json(result);
});

router.post('/accounting/reverse-journal', (req, res) => {
  const { entry } = req.body || {};
  if (!entry || !Array.isArray(entry.lines)) {
    return res.status(400).json({ error: 'Original posted journal entry is required.' });
  }
  if (entry.status === 'reversed') {
    return res.status(409).json({ error: 'Journal entry has already been reversed.' });
  }
  const reversedLines = entry.lines.map((l: any) => ({
    ...l,
    id: `rev-${l.id || Math.random().toString(36).slice(2, 7)}`,
    debit: Number(l.credit || 0),
    credit: Number(l.debit || 0),
    memo: `Reversal of ${entry.entryNumber || entry.id}`,
  }));
  const validation = validateDoubleEntryLines(reversedLines);
  if (!validation.valid) {
    return res.status(422).json(validation);
  }
  return res.json({
    success: true,
    reversalLines: reversedLines,
    totalDebit: validation.totalDebit,
    totalCredit: validation.totalCredit,
  });
});
router.get('/finance/invoices', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  return res.json({
    success: true,
    invoices: persistence.listByTenant('invoices', tenantId),
    payments: persistence.listByTenant('invoicePayments', tenantId),
  });
});

router.post('/finance/invoices', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'billing.invoice.issue',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      const {
        invoiceNumber,
        clientName,
        clientEmail,
        clientGstin,
        clientStateCode,
        sellerStateCode,
        issueDate,
        dueDate,
        notes,
        items,
      } = req.body || {};
      const issued = issuePersistentInvoice({
        invoiceNumber,
        clientName,
        clientEmail,
        clientGstin,
        clientStateCode,
        sellerStateCode,
        issueDate,
        dueDate,
        notes,
        items,
        tenantId,
        actorUid: req.auth?.uid || 'staff',
      });
      return { success: true, ...issued };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.post('/finance/invoices/:id/payments', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'billing.payment.allocate',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      const allocated = allocateInvoicePayment({
        tenantId,
        invoiceId: req.params.id,
        amountINR: Number(req.body?.amountINR || 0),
        method: String(req.body?.method || 'upi'),
        referenceNumber: req.body?.referenceNumber,
        actorUid: req.auth?.uid || 'staff',
      });
      return { success: true, ...allocated };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

router.post('/finance/invoices/:id/credit-note', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const result = await executeGovernedCapability(
    'billing.invoice.issue',
    {
      tenantId,
      actorUid: req.auth?.uid || 'system',
      actorRole: req.auth?.role || 'staff',
      actorType: 'human',
    },
    () => {
      const credited = issueInvoiceCreditNote({
        tenantId,
        invoiceId: req.params.id,
        amountINR: req.body?.amountINR !== undefined ? Number(req.body.amountINR) : undefined,
        reason: req.body?.reason,
        actorUid: req.auth?.uid || 'staff',
      });
      return { success: true, ...credited };
    }
  );
  if (!result.ok) {
    return res.status((result as any).httpStatus).json({ error: (result as any).error });
  }
  return res.json(result.data);
});

// 23e. Workflow Automation Rules & Execution Engine
router.get('/finance/aging-tax-summary', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const invoices = persistence.listByTenant('invoices', tenantId);
  const vendorBills = persistence.listByTenant<any>('vendorBills', tenantId);
  const purchaseOrders = persistence.listByTenant('purchaseOrders', tenantId);
  const damageReturns = persistence.listByTenant<any>('damageReturns', tenantId);
  const summary = computeArApAgingAndTaxSummary({
    invoices,
    vendorBills,
    purchaseOrders,
    damageReturns,
  });
  return res.json({
    success: true,
    ...summary,
    vendorBillsCount: vendorBills.length,
    damageReturnsCount: damageReturns.length,
  });
});

router.get('/field-expenses', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const claims = persistence
    .listByTenant('fieldExpenseClaims', tenantId)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  const fieldVisits = persistence
    .listByTenant('fieldVisits', tenantId)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return res.json({ success: true, claims, fieldVisits });
});

router.post('/field-expenses', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const body = req.body || {};
  const employeeName = String(body.employeeName || '').trim();
  const visitClientName = String(body.visitClientName || '').trim();
  const vendorName = String(body.vendorName || '').trim();
  if (!employeeName || !visitClientName || !vendorName) {
    return res.status(400).json({ error: 'employeeName, visitClientName, and vendorName are required.' });
  }
  const amounts = computeFieldExpenseAmounts({
    subtotalINR: Number(body.subtotalINR || 0),
    gstRatePercent: Number(body.gstRatePercent ?? 0),
  });
  if (amounts.totalINR <= 0) {
    return res.status(400).json({ error: 'Expense amount must be greater than zero.' });
  }

  const now = new Date().toISOString();
  const claimId = `fec-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
  const claimNumber = `FEC-${Date.now().toString().slice(-6)}`;
  const claim: FieldExpenseClaimRecord = {
    id: claimId,
    tenantId,
    claimNumber,
    employeeId: String(body.employeeId || 'exec-field-1'),
    employeeName,
    fieldVisitId: body.fieldVisitId ? String(body.fieldVisitId) : undefined,
    visitClientName,
    visitLocationName: String(body.visitLocationName || 'Client Site'),
    visitDate: String(body.visitDate || now.split('T')[0]),
    expenseDate: String(body.expenseDate || now.split('T')[0]),
    category: body.category || 'Fuel & Conveyance',
    vendorName,
    subtotalINR: amounts.subtotalINR,
    gstRatePercent: amounts.gstRatePercent,
    gstAmountINR: amounts.gstAmountINR,
    totalINR: amounts.totalINR,
    itcEligible: Boolean(body.itcEligible && amounts.gstAmountINR > 0),
    receiptFileName: String(body.receiptFileName || 'field-receipt.jpg'),
    receiptDataUrl: String(body.receiptDataUrl || ''),
    notes: String(body.notes || '').trim(),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  const saved = persistence.upsertInTenant('fieldExpenseClaims', claim);
  return res.status(201).json({ success: true, claim: saved });
});

router.patch('/field-expenses/:id/review', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const existing = persistence.getInTenant<FieldExpenseClaimRecord>(
    'fieldExpenseClaims',
    tenantId,
    req.params.id
  );
  if (!existing) {
    return res.status(404).json({ error: 'Field expense claim not found.' });
  }

  const action = req.body?.action;
  if (action !== 'approve' && action !== 'reject') return res.status(400).json({ error: 'Action must be approve or reject.' });
  const reviewerName = req.auth!.email;
  const reviewRemarks = String(req.body?.reviewRemarks || '').trim();

  if (action === 'reject') {
    const rejected = rejectFieldExpenseClaim({
      claim: existing,
      reviewerName,
      reviewRemarks,
    });
    if (rejected.ok === false) {
      return res.status(400).json({ error: rejected.error });
    }
    const saved = persistence.upsertInTenant('fieldExpenseClaims', rejected.updatedClaim);
    return res.json({ success: true, claim: saved });
  }

  const defaultAccounts = seedDefaultChartOfAccounts(tenantId);
  const bundled = buildApprovedFieldExpenseAccountingBundle({
    claim: existing,
    reviewerName,
    reviewRemarks,
    accounts: defaultAccounts,
    actorEmail: req.auth?.email || reviewerName,
  });
  if (bundled.ok === false) {
    return res.status(400).json({ error: bundled.error });
  }

  const lineCheck = validateDoubleEntryLines(bundled.journalEntry.lines as any);
  if (!lineCheck.valid) {
    return res.status(400).json({ error: lineCheck.error || 'Double-entry balance check failed.' });
  }

  const savedClaim = persistence.transaction(() => {
    persistence.upsertInTenant('journals', bundled.journalEntry);
    const savedClaim = persistence.upsertInTenant('fieldExpenseClaims', bundled.updatedClaim);
    persistence.enqueueOutboxEvent(
      tenantId,
      'field_expense.approved',
      'field_expense',
      savedClaim.id,
      {
        claimNumber: savedClaim.claimNumber,
        journalEntryNumber: bundled.journalEntry.entryNumber,
        totalINR: savedClaim.totalINR,
      }
    );
    return savedClaim;
  });

  return res.json({
    success: true,
    claim: savedClaim,
    expenseRecord: bundled.expenseRecord,
    journalEntry: bundled.journalEntry,
  });
});

// -----------------------------------------------------------------------------
// Staff Digital vCard Creation, Business Standard Customization & Public Sharing
// -----------------------------------------------------------------------------
  return router;
}
