import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Crown,
  Lock,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import {
  LmsBillingState,
  LmsCourse,
  LmsPlanTier,
} from '../types';
import { LMS_PLAN_TIERS } from '../data/defaultLmsData';
import { getEffectivePlanTier, hasTierOrPurchaseAccess } from '../utils/lmsEngine';

interface LmsBillingAccessPanelProps {
  billing: LmsBillingState;
  courses: LmsCourse[];
  onUpgradePlan: (plan: LmsPlanTier, paymentMethod: string) => void;
  onUnlockCourseOneTime: (course: LmsCourse, paymentMethod: string) => void;
  onToggleExpiration: (expired: boolean) => void;
  accentColor: string;
}

type CheckoutTarget =
  | { kind: 'plan'; tier: LmsPlanTier; label: string; amountINR: number }
  | { kind: 'course'; course: LmsCourse; label: string; amountINR: number };

export const LmsBillingAccessPanel: React.FC<LmsBillingAccessPanelProps> = ({
  billing,
  courses,
  onUpgradePlan,
  onUnlockCourseOneTime,
  onToggleExpiration,
  accentColor,
}) => {
  const [checkoutTarget, setCheckoutTarget] = useState<CheckoutTarget | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<
    'Razorpay UPI AutoPay' | 'Corporate Visa / Mastercard' | 'NEFT / Wire Transfer'
  >('Razorpay UPI AutoPay');
  const [billingFeedback, setBillingFeedback] = useState<string | null>(null);

  const effectiveTier = getEffectivePlanTier(billing);

  const handleConfirmPayment = () => {
    if (!checkoutTarget) return;
    if (checkoutTarget.kind === 'plan') {
      onUpgradePlan(checkoutTarget.tier, paymentMethod);
      setBillingFeedback(
        `Subscription updated to ${checkoutTarget.label}. All gated playlists, Drive decks, and badges are now active.`
      );
    } else {
      onUnlockCourseOneTime(checkoutTarget.course, paymentMethod);
      setBillingFeedback(
        `Lifetime single-course license activated for "${checkoutTarget.course.title}".`
      );
    }
    setCheckoutTarget(null);
  };

  return (
    <div className="space-y-6">
      {billingFeedback && (
        <div className="p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-mono text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{billingFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setBillingFeedback(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Active Subscription & Automatic Downgrade Guard */}
      <div className="p-5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-neutral-500">
            <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Billing Enforcement Engine</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h3 className="text-lg font-bold text-neutral-950 dark:text-white uppercase">
              Subscribed Plan: {billing.plan}
            </h3>
            <span
              className={`text-xs font-mono font-semibold ${
                billing.status === 'expired'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              · Status: {billing.status.toUpperCase()}
              {billing.status === 'expired' && ` (Effective Access Downgraded -> ${effectiveTier.toUpperCase()})`}
            </span>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Next cycle date: {billing.renewalDate} · One-time unlocked courses:{' '}
            {billing.unlockedCourseIds.length}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {billing.status === 'active' ? (
            <button
              type="button"
              onClick={() => {
                onToggleExpiration(true);
                setBillingFeedback(
                  'Simulated billing expiration: Tier-gated Drive files, private playlists, and Pro badges have been automatically downgraded to Free.'
                );
              }}
              className="px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 text-xs font-mono text-rose-800 dark:text-rose-300 flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Simulate Plan Expiration</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onToggleExpiration(false);
                setBillingFeedback(
                  `Billing reactivated for ${billing.plan.toUpperCase()} plan. Tier permissions restored immediately.`
                );
              }}
              className="px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-mono font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Restore Active Billing</span>
            </button>
          )}
        </div>
      </div>

      {/* Recurring Subscription Tiers */}
      <div className="space-y-3">
        <div>
          <h4 className="text-sm font-semibold text-neutral-950 dark:text-white">
            Recurring Subscription Plans
          </h4>
          <p className="text-xs text-neutral-500 font-mono">
            Controls Drive slides/PDF access, unlisted/private YouTube playlists & gamified rewards
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {LMS_PLAN_TIERS.map((tier) => {
            const isCurrent = billing.plan === tier.id && billing.status === 'active';
            return (
              <div
                key={tier.id}
                className={`p-5 rounded-lg border flex flex-col justify-between gap-4 ${
                  isCurrent
                    ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-neutral-950 dark:text-white">
                      {tier.name}
                    </span>
                    {tier.id === 'pro' && <Crown className="w-4 h-4 text-amber-500" />}
                  </div>

                  <div className="font-mono tabular-nums">
                    <span className="text-2xl font-bold text-neutral-950 dark:text-white">
                      ₹{tier.monthlyPriceINR.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-neutral-500"> / month</span>
                  </div>

                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    {tier.tagline}
                  </p>

                  <ul className="space-y-1.5 pt-2 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-700 dark:text-neutral-300">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={() => {
                    if (tier.monthlyPriceINR === 0) {
                      onUpgradePlan('free', 'Account Downgrade');
                      setBillingFeedback('Switched plan to Free Foundation.');
                    } else {
                      setCheckoutTarget({
                        kind: 'plan',
                        tier: tier.id,
                        label: tier.name,
                        amountINR: tier.monthlyPriceINR,
                      });
                    }
                  }}
                  style={!isCurrent && tier.id !== 'free' ? { backgroundColor: accentColor } : undefined}
                  className={`w-full py-2 px-3 rounded-lg text-xs font-mono font-semibold cursor-pointer ${
                    isCurrent
                      ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 cursor-default'
                      : tier.id === 'free'
                      ? 'border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                      : 'text-white dark:text-neutral-950 hover:opacity-90'
                  }`}
                >
                  {isCurrent
                    ? 'Active Plan'
                    : tier.monthlyPriceINR === 0
                    ? 'Downgrade to Free'
                    : `Select ${tier.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Individual One-Time Course Unlocks */}
      <div className="space-y-3">
        <div>
          <h4 className="text-sm font-semibold text-neutral-950 dark:text-white">
            One-Time Course Unlocks & Granular Access Matrix
          </h4>
          <p className="text-xs text-neutral-500 font-mono">
            Buy individual courses outright without upgrading your recurring tier
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {courses.map((course) => {
            const access = hasTierOrPurchaseAccess(billing, course.requiredPlan, course.id);
            const purchasedDirectly = billing.unlockedCourseIds.includes(course.id);

            return (
              <div
                key={course.id}
                className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    {access.allowed ? (
                      <Unlock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    )}
                    <div className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                      {course.title}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500">
                    Min Plan: {course.requiredPlan.toUpperCase()} ·{' '}
                    {purchasedDirectly
                      ? 'Lifetime One-Time Owned'
                      : access.allowed
                      ? 'Unlocked via Subscription'
                      : 'Restricted'}
                  </div>
                </div>

                {course.oneTimePriceINR > 0 && !purchasedDirectly ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCheckoutTarget({
                        kind: 'course',
                        course,
                        label: course.title,
                        amountINR: course.oneTimePriceINR,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-mono tabular-nums font-semibold text-neutral-900 dark:text-neutral-100 shrink-0 cursor-pointer"
                  >
                    Unlock ₹{course.oneTimePriceINR.toLocaleString('en-IN')}
                  </button>
                ) : (
                  <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 shrink-0">
                    Included
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Payment Gateway Confirmation Drawer */}
      {checkoutTarget && (
        <div className="p-5 rounded-lg border-2 border-amber-500 bg-neutral-50 dark:bg-neutral-900 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h4 className="text-sm font-bold text-neutral-950 dark:text-white">
                Automated Payment Gateway · {checkoutTarget.label}
              </h4>
            </div>
            <span className="text-base font-mono font-bold tabular-nums text-neutral-950 dark:text-white">
              ₹{checkoutTarget.amountINR.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                'Razorpay UPI AutoPay',
                'Corporate Visa / Mastercard',
                'NEFT / Wire Transfer',
              ] as const
            ).map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => setPaymentMethod(method)}
                className={`p-2.5 rounded-lg border text-xs font-mono text-left cursor-pointer ${
                  paymentMethod === method
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-semibold'
                    : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {method}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCheckoutTarget(null)}
              className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono text-neutral-700 dark:text-neutral-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmPayment}
              style={{ backgroundColor: accentColor }}
              className="px-4 py-1.5 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 hover:opacity-90 cursor-pointer"
            >
              Authorize & Activate Access
            </button>
          </div>
        </div>
      )}

      {/* Invoice Ledger */}
      <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-2">
          <Receipt className="w-4 h-4 text-neutral-600 dark:text-neutral-400" />
          <h4 className="text-sm font-semibold text-neutral-950 dark:text-white">
            Billing Invoices & License Receipts
          </h4>
        </div>
        {billing.invoices.length === 0 ? (
          <div className="p-6 text-center text-xs font-mono text-neutral-500">
            No paid invoices recorded yet on this account.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 text-[10px] uppercase tracking-wider text-neutral-500">
                  <th className="py-2 px-4">Invoice ID</th>
                  <th className="py-2 px-4">Description</th>
                  <th className="py-2 px-4">Gateway</th>
                  <th className="py-2 px-4">Date</th>
                  <th className="py-2 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 tabular-nums">
                {billing.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2 px-4 text-neutral-800 dark:text-neutral-200">{inv.id}</td>
                    <td className="py-2 px-4 font-sans text-neutral-900 dark:text-white">
                      {inv.description}
                    </td>
                    <td className="py-2 px-4 text-neutral-600 dark:text-neutral-400">{inv.method}</td>
                    <td className="py-2 px-4 text-neutral-600 dark:text-neutral-400">{inv.date}</td>
                    <td className="py-2 px-4 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      ₹{inv.amountINR.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
