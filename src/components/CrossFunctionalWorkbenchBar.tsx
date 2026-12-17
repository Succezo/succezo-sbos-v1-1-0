import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Loader2,
  Package,
  Receipt,
  RefreshCw,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  dispatchStockTransferOrder,
  fetchUnifiedCustomer360,
  triggerArDunningSweep,
  triggerBookingCompleteToInvoice,
  triggerCommerceOmnichannelFlow,
  triggerHireToPayFlow,
  triggerLeadToCashFlow,
  triggerLowStockAutoReorder,
  triggerProcureToPayFlow,
  UnifiedCustomer360Profile,
} from '../utils/crossFunctionalFlowClient';

export type WorkbenchFlowVariant =
  | 'crm_lead_to_cash'
  | 'inventory_procure_to_pay'
  | 'hrms_hire_to_pay'
  | 'support_customer_360'
  | 'booking_to_invoice';

interface CrossFunctionalWorkbenchBarProps {
  variant: WorkbenchFlowVariant;
  tenantId?: string;
  contextLabel?: string;
  customerName?: string;
  customerEmail?: string;
  employeeName?: string;
  employeeEmail?: string;
  employeeBasicINR?: number;
  skuHint?: string;
  amountHintINR?: number;
  onOpenFlowHub?: () => void;
}

/**
 * Compact, single-elevation cross-functional operational strip embedded directly
 * inside native Business OS workbenches (CRM, Inventory/POS, HRMS/Payroll,
 * Support Helpdesk, and Bookings) to execute live multi-hop ERP/CRM sagas
 * without leaving the module.
 */
export const CrossFunctionalWorkbenchBar: React.FC<CrossFunctionalWorkbenchBarProps> = ({
  variant,
  tenantId = 'default-workspace',
  contextLabel,
  customerName,
  customerEmail,
  employeeName,
  employeeEmail,
  employeeBasicINR = 45000,
  skuHint,
  amountHintINR = 12500,
  onOpenFlowHub,
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [resultText, setResultText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [c360Drawer, setC360Drawer] = useState<UnifiedCustomer360Profile | null>(null);

  const run = async (key: string, fn: () => Promise<string>) => {
    setBusy(key);
    setResultText(null);
    setErrorText(null);
    try {
      const msg = await fn();
      setResultText(msg);
    } catch (err: any) {
      setErrorText(err?.message || 'Cross-functional action failed.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      data-testid={`cross-functional-workbench-bar-${variant}`}
      className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 px-3.5 py-2.5 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <GitBranch className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
          <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            {variant === 'crm_lead_to_cash' && 'Lead-to-Cash Orchestration'}
            {variant === 'inventory_procure_to_pay' && 'Procure-to-Pay & Warehouse Orchestration'}
            {variant === 'hrms_hire_to_pay' && 'Hire-to-Pay & Accounting GL Sync'}
            {variant === 'support_customer_360' && 'Customer 360 & Omnichannel Refund Resolution'}
            {variant === 'booking_to_invoice' && 'Booking Completion → Invoice & Review'}
          </span>
          {contextLabel && (
            <span className="hidden md:inline text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
              · {contextLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {variant === 'crm_lead_to_cash' && (
            <>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void run('l2c', async () => {
                    const res = await triggerLeadToCashFlow(
                      {
                        customerName: customerName || 'Priority CRM Account',
                        customerEmail: customerEmail || 'accounts@enterprise-client.in',
                        dealTitle: contextLabel || 'CRM Pipeline Conversion',
                        items: [{ title: 'Contracted Solution Package', quantity: 1, unitPriceINR: Math.max(1000, amountHintINR), gstRatePercent: 18 }],
                        discountPercent: 5,
                        collectImmediatePayment: false,
                      },
                      tenantId
                    );
                    return `Converted Deal → Quote → Order → Invoice & GL ${res.saga.postedVoucherNumbers.join(', ')} (CRM LTV synced).`;
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-medium cursor-pointer disabled:opacity-50"
              >
                {busy === 'l2c' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Receipt className="w-3 h-3" />}
                Deal → Invoice &amp; GL
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void run('dunning', async () => {
                    const res = await triggerArDunningSweep({ includeUnpaidDemoFallback: true }, tenantId);
                    return `AR Dunning Sweep dispatched ${res.dunningRecords.length} reminder(s) across ${res.scannedInvoices} invoice(s).`;
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-medium cursor-pointer"
              >
                {busy === 'dunning' ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                AR Dunning Sweep
              </button>
            </>
          )}

          {variant === 'inventory_procure_to_pay' && (
            <>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void run('auto-po', async () => {
                    const res = await triggerLowStockAutoReorder({ reorderThreshold: 25, targetStockLevel: 50 }, tenantId);
                    return `Low-stock scan found ${res.lowStockCount} SKU(s) → drafted ${res.generatedPurchaseOrders.length} Auto-PO.`;
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-medium cursor-pointer"
              >
                {busy === 'auto-po' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Package className="w-3 h-3" />}
                Low-Stock Auto-PO
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void run('sto', async () => {
                    const res = await dispatchStockTransferOrder(
                      {
                        sourceWarehouse: 'Mumbai BKC Central Vault',
                        destinationWarehouse: 'Bengaluru Regional Hub',
                        items: [{ skuOrProductId: skuHint || 'SUC-SKU-001', quantity: 1 }],
                      },
                      tenantId
                    );
                    return `Dispatched Inter-Warehouse STO ${res.transfer.transferNumber} (status: in_transit).`;
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-medium cursor-pointer"
              >
                {busy === 'sto' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Truck className="w-3 h-3" />}
                Dispatch STO
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void run('3wm', async () => {
                    const res = await triggerProcureToPayFlow(
                      {
                        vendorName: 'Preferred Warehouse Supplier',
                        skuOrProductId: skuHint,
                        orderedQty: 5,
                        poUnitCostINR: 1200,
                        grnAcceptedQty: 5,
                        billedQty: 5,
                        billedUnitCostINR: 1200,
                      },
                      tenantId
                    );
                    return `3-Way Match passed (${res.matchAudit.billNumber}) → AP GL ${res.matchAudit.apVoucherNumber}.`;
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-medium cursor-pointer"
              >
                {busy === '3wm' ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                3-Way Match → AP GL
              </button>
            </>
          )}

          {variant === 'hrms_hire_to_pay' && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() =>
                void run('h2p', async () => {
                  const res = await triggerHireToPayFlow(
                    {
                      candidateName: employeeName || 'Active Team Member',
                      candidateEmail: employeeEmail || 'payroll.member@succezo.in',
                      monthlyBasicINR: Math.max(15000, employeeBasicINR),
                      verifiedPresentDays: 25,
                      approvedLeaveDays: 1,
                      approvedExpenseReimbursementINR: 1500,
                    },
                    tenantId
                  );
                  return `Synced Attendance/Leave/Expenses & posted balanced Payroll GL ${res.payrollGl.voucherNumber} (Net ₹${res.payrollGl.netPayableINR.toLocaleString('en-IN')}).`;
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-medium cursor-pointer"
            >
              {busy === 'h2p' ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserCheck className="w-3 h-3" />}
              Sync Attendance &amp; Post Payroll GL
            </button>
          )}

          {variant === 'support_customer_360' && (
            <>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void run('c360', async () => {
                    const res = await fetchUnifiedCustomer360(customerEmail || customerName || '', tenantId);
                    const profile = res.profiles[0] || null;
                    setC360Drawer(profile);
                    return profile
                      ? `Loaded Customer 360 for ${profile.name}: LTV ₹${profile.lifetimeValueINR.toLocaleString('en-IN')}, ${profile.counts.orders} orders, ${profile.counts.invoices} invoices.`
                      : 'No linked Customer 360 profile found yet for this contact.';
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-medium cursor-pointer"
              >
                {busy === 'c360' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Users className="w-3 h-3" />}
                Customer 360 Context
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void run('refund', async () => {
                    const res = await triggerCommerceOmnichannelFlow(
                      {
                        sourceType: 'commerce_order',
                        customerName: customerName || 'Support Patron',
                        customerEmail: customerEmail || 'patron@client.in',
                        refundAmountINR: Math.max(500, amountHintINR),
                        reason: contextLabel || 'Resolved via Helpdesk — Credit Note & RMA Restock',
                        resellableRestock: true,
                        replyChannel: 'whatsapp',
                      },
                      tenantId
                    );
                    return `Issued Credit Note GL ${res.saga.postedVoucherNumbers.join(', ')}, restocked RMA & notified patron on WhatsApp.`;
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-medium cursor-pointer"
              >
                {busy === 'refund' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Receipt className="w-3 h-3" />}
                Credit Note + Restock + Notify
              </button>
            </>
          )}

          {variant === 'booking_to_invoice' && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() =>
                void run('bk-inv', async () => {
                  const res = await triggerBookingCompleteToInvoice(
                    {
                      clientName: customerName || 'Scheduled Client',
                      clientEmail: customerEmail || 'client@booking.in',
                      serviceTitle: contextLabel || 'Completed Consultation Session',
                      feeINR: Math.max(500, amountHintINR),
                      gstRatePercent: 18,
                    },
                    tenantId
                  );
                  return `Booking completed → Auto-generated GST Invoice & GL ${res.saga.postedVoucherNumbers.join(', ')} + post-visit review invite.`;
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-medium cursor-pointer"
            >
              {busy === 'bk-inv' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Receipt className="w-3 h-3" />}
              Complete → Auto-Invoice &amp; Review
            </button>
          )}

          {onOpenFlowHub && (
            <button
              type="button"
              onClick={onOpenFlowHub}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:underline cursor-pointer"
            >
              Flow Hub
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {resultText && (
        <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
          {resultText}
        </div>
      )}
      {errorText && (
        <div className="text-[11px] font-mono text-red-700 dark:text-red-400">
          {errorText}
        </div>
      )}

      {c360Drawer && (
        <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
          <div>
            <span className="text-neutral-500 block">Lifetime Value</span>
            <span className="font-semibold">₹{c360Drawer.lifetimeValueINR.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-neutral-500 block">Open AR</span>
            <span className="font-semibold">₹{c360Drawer.openReceivablesINR.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-neutral-500 block">Orders / Bookings</span>
            <span className="font-semibold">{c360Drawer.counts.orders} / {c360Drawer.counts.bookings}</span>
          </div>
          <div>
            <span className="text-neutral-500 block">Omnichannel Msgs</span>
            <span className="font-semibold">{c360Drawer.counts.omnichannelMessages}</span>
          </div>
        </div>
      )}
    </div>
  );
};
