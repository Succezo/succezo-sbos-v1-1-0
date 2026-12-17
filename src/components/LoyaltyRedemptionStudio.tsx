import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  QrCode,
  Sparkles,
  Tag,
  Ticket,
  X,
} from 'lucide-react';
import { LoyaltyRedemptionRecord, ProductItem } from '../types';
import {
  LOYALTY_REWARD_OFFERS,
  LoyaltyRewardOffer,
  LoyaltyTier,
  LoyaltyTierInfo,
} from '../utils/loyaltyRewards';

interface LoyaltyRedemptionStudioProps {
  loyalty: LoyaltyTierInfo;
  redemptions: LoyaltyRedemptionRecord[];
  products?: ProductItem[];
  onRedeemOffer: (record: LoyaltyRedemptionRecord) => void;
  onUpdateRedemptionStatus?: (redemptionId: string, status: LoyaltyRedemptionRecord['status']) => void;
  onOpenContact: (interest?: string) => void;
  onShowQrToken: (record: LoyaltyRedemptionRecord) => void;
}

const TIER_RANK: Record<LoyaltyTier, number> = {
  Bronze: 1,
  Silver: 2,
  Gold: 3,
  Platinum: 4,
};

export const LoyaltyRedemptionStudio: React.FC<LoyaltyRedemptionStudioProps> = ({
  loyalty,
  redemptions,
  products = [],
  onRedeemOffer,
  onUpdateRedemptionStatus,
  onOpenContact,
  onShowQrToken,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'discount_voucher' | 'early_access_token'>('all');
  const [pendingOffer, setPendingOffer] = useState<LoyaltyRewardOffer | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [justIssuedRecord, setJustIssuedRecord] = useState<LoyaltyRedemptionRecord | null>(null);

  const filteredOffers = useMemo(() => {
    if (categoryFilter === 'all') return LOYALTY_REWARD_OFFERS;
    return LOYALTY_REWARD_OFFERS.filter((o) => o.category === categoryFilter);
  }, [categoryFilter]);

  const featuredProducts = useMemo(() => {
    return products.slice(0, 12);
  }, [products]);

  const handleOpenConfirm = (offer: LoyaltyRewardOffer) => {
    setPendingOffer(offer);
    setJustIssuedRecord(null);
    if (offer.category === 'early_access_token' && featuredProducts.length > 0) {
      setSelectedProductId(featuredProducts[0].id);
    } else {
      setSelectedProductId('');
    }
  };

  const handleConfirmExchange = () => {
    if (!pendingOffer) return;
    if (loyalty.availablePoints < pendingOffer.pointsCost) return;

    const now = new Date();
    const expiry = new Date(now.getTime() + pendingOffer.validityDays * 86400000);
    const randomToken = Math.random().toString(36).substring(2, 6).toUpperCase();
    const prefix = pendingOffer.category === 'discount_voucher' ? 'SUZ-VCH' : 'SUZ-EA';
    const code = `${prefix}-${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}-${randomToken}`;

    const matchedProduct = featuredProducts.find((p) => p.id === selectedProductId);

    const record: LoyaltyRedemptionRecord = {
      id: `red-${Date.now()}-${randomToken}`,
      rewardId: pendingOffer.id,
      category: pendingOffer.category,
      title: pendingOffer.title,
      benefitLabel: pendingOffer.benefitLabel,
      pointsCost: pendingOffer.pointsCost,
      code,
      discountPercentage: pendingOffer.discountPercentage,
      targetProductId: matchedProduct?.id,
      targetProductTitle:
        pendingOffer.category === 'early_access_token'
          ? matchedProduct?.title || 'All Upcoming Catalog Releases'
          : undefined,
      redeemedAt: now.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      expiresAt: expiry.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      status: 'active',
    };

    onRedeemOffer(record);
    setPendingOffer(null);
    setJustIssuedRecord(record);
  };

  const handleCopyCode = (record: LoyaltyRedemptionRecord) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(record.code);
    }
    setCopiedId(record.id);
    setTimeout(() => setCopiedId(null), 2200);
  };

  return (
    <section
      aria-label="Point Redemption Studio"
      className="border border-neutral-200 dark:border-neutral-800 rounded-lg bg-neutral-50 dark:bg-neutral-900/40 overflow-hidden"
    >
      {/* Studio Header & Category Controls */}
      <div className="px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Ticket className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h4 className="text-xs sm:text-sm font-semibold text-neutral-950 dark:text-neutral-100">
              Point Redemption &amp; Privilege Exchange
            </h4>
          </div>
          <p className="text-[11px] font-mono tabular-nums text-neutral-600 dark:text-neutral-400 mt-0.5">
            Spendable Balance:{' '}
            <strong className="text-amber-700 dark:text-amber-400">
              {loyalty.availablePoints.toLocaleString()} pts
            </strong>
            <span className="mx-1.5" aria-hidden="true">·</span>
            Redeemed: {loyalty.redeemedPoints.toLocaleString()} pts
            <span className="mx-1.5" aria-hidden="true">·</span>
            Current Tier: {loyalty.tier}
          </p>
        </div>

        {/* Category Filter Segmented Control */}
        <div
          role="tablist"
          aria-label="Reward Catalog Filter"
          className="inline-flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md text-[11px] font-mono shrink-0"
        >
          {[
            { id: 'all', label: 'All Rewards' },
            { id: 'discount_voucher', label: 'Discount Vouchers' },
            { id: 'early_access_token', label: 'Early-Access Tokens' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={categoryFilter === tab.id}
              onClick={() => setCategoryFilter(tab.id as typeof categoryFilter)}
              className={`px-2.5 py-1 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                categoryFilter === tab.id
                  ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 space-y-5">
        {/* Newly Issued Confirmation Banner */}
        {justIssuedRecord && (
          <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700/70 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                  {justIssuedRecord.category === 'discount_voucher' ? 'Discount Voucher Issued' : 'Early-Access Token Minted'}:{' '}
                  <span className="font-mono">{justIssuedRecord.code}</span>
                </div>
                <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-mono tabular-nums mt-0.5">
                  -{justIssuedRecord.pointsCost.toLocaleString()} pts · Valid until {justIssuedRecord.expiresAt}
                  {justIssuedRecord.targetProductTitle ? ` · Bound to ${justIssuedRecord.targetProductTitle}` : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyCode(justIssuedRecord)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-neutral-950 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 rounded font-mono text-[11px] cursor-pointer"
              >
                {copiedId === justIssuedRecord.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedId === justIssuedRecord.id ? 'Copied' : 'Copy Code'}</span>
              </button>
              <button
                type="button"
                onClick={() => setJustIssuedRecord(null)}
                aria-label="Dismiss confirmation"
                className="p-1 text-emerald-700 dark:text-emerald-400 hover:opacity-75 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Interactive Exchange Confirmation Sheet */}
        {pendingOffer && (
          <div
            role="region"
            aria-label="Confirm Loyalty Point Exchange"
            className="p-4 bg-white dark:bg-neutral-950 border border-amber-400/70 rounded-md space-y-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Step 2 of 2 · Confirm Point Exchange
                </div>
                <h5 className="text-sm font-semibold text-neutral-950 dark:text-white mt-0.5">
                  {pendingOffer.title}
                </h5>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                  {pendingOffer.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingOffer(null)}
                className="p-1 text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                aria-label="Cancel exchange"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Balance Math Strip */}
            <div className="grid grid-cols-3 gap-3 p-3 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded text-xs font-mono tabular-nums">
              <div>
                <span className="text-[10px] uppercase text-neutral-500 block">Current Balance</span>
                <span className="font-bold text-neutral-950 dark:text-neutral-100">
                  {loyalty.availablePoints.toLocaleString()} pts
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-neutral-500 block">Points Exchange</span>
                <span className="font-bold text-rose-700 dark:text-rose-400">
                  -{pendingOffer.pointsCost.toLocaleString()} pts
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase text-neutral-500 block">Remaining Balance</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  {(loyalty.availablePoints - pendingOffer.pointsCost).toLocaleString()} pts
                </span>
              </div>
            </div>

            {/* Target Product Allocation Selector for Early-Access Tokens */}
            {pendingOffer.category === 'early_access_token' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="early-access-product-select"
                  className="block text-[11px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400"
                >
                  Bind Early-Access Token to Collection or Reference
                </label>
                <select
                  id="early-access-product-select"
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded text-xs text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
                >
                  {featuredProducts.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.title} ({prod.sku})
                    </option>
                  ))}
                  <option value="">All Upcoming Atelier Capsule Releases</option>
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingOffer(null)}
                className="px-3.5 py-2 text-xs font-mono text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmExchange}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 text-neutral-950 font-semibold text-xs rounded cursor-pointer transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  Confirm &amp; Issue{' '}
                  {pendingOffer.category === 'discount_voucher' ? 'Voucher' : 'Token'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Step 1: Catalog of Exchangeable Rewards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredOffers.map((offer) => {
            const hasPoints = loyalty.availablePoints >= offer.pointsCost;
            const meetsTier = TIER_RANK[loyalty.tier] >= TIER_RANK[offer.minTier];
            const canRedeem = hasPoints && meetsTier;
            const deficit = Math.max(0, offer.pointsCost - loyalty.availablePoints);
            const isVoucher = offer.category === 'discount_voucher';

            return (
              <div
                key={offer.id}
                className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-md flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                    <span className="inline-flex items-center gap-1 uppercase text-amber-700 dark:text-amber-400 font-semibold">
                      {isVoucher ? <Tag className="w-3 h-3" /> : <KeyRound className="w-3 h-3" />}
                      <span>{isVoucher ? 'Discount Voucher' : 'Early-Access Token'}</span>
                    </span>
                    <span>Min Tier: {offer.minTier}</span>
                  </div>

                  <h5 className="text-xs font-semibold text-neutral-950 dark:text-neutral-100">
                    {offer.title}
                  </h5>

                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {offer.subtitle}
                  </p>
                </div>

                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800/80 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-neutral-600 dark:text-neutral-400">
                      {offer.benefitLabel}
                    </span>
                    <strong className="text-neutral-950 dark:text-neutral-100">
                      {offer.pointsCost.toLocaleString()} pts
                    </strong>
                  </div>

                  <button
                    type="button"
                    disabled={!canRedeem}
                    onClick={() => handleOpenConfirm(offer)}
                    className={`w-full py-2 px-3 rounded text-xs font-mono font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                      canRedeem
                        ? 'bg-neutral-900 dark:bg-amber-400 hover:bg-neutral-800 dark:hover:bg-amber-300 text-white dark:text-neutral-950 cursor-pointer'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-400 dark:text-neutral-600 border border-neutral-200 dark:border-neutral-800 cursor-not-allowed'
                    }`}
                  >
                    {!meetsTier ? (
                      <>
                        <Lock className="w-3 h-3" />
                        <span>Requires {offer.minTier} Tier</span>
                      </>
                    ) : !hasPoints ? (
                      <>
                        <Lock className="w-3 h-3" />
                        <span className="tabular-nums">Need {deficit.toLocaleString()} more pts</span>
                      </>
                    ) : (
                      <span>Redeem for {offer.pointsCost.toLocaleString()} pts</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Step 3: Issued Vouchers & Early-Access Tokens Vault */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200 uppercase font-mono tracking-wider">
              Issued Vouchers &amp; Early-Access Vault ({redemptions.length})
            </div>
            <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              Cryptographically tracked against your Patron dossier
            </span>
          </div>

          {redemptions.length === 0 ? (
            <div className="p-6 text-center bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-md text-xs text-neutral-600 dark:text-neutral-400">
              No vouchers or early-access tokens redeemed yet. Exchange points above to generate an active code.
            </div>
          ) : (
            <div className="border border-neutral-200 dark:border-neutral-800 rounded-md overflow-hidden bg-white dark:bg-neutral-950 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
              {redemptions.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                        {rec.code}
                      </span>
                      <span className="text-neutral-400" aria-hidden="true">·</span>
                      <span className="font-semibold text-neutral-950 dark:text-neutral-100">
                        {rec.title}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                      <span>{rec.benefitLabel}</span>
                      {rec.targetProductTitle && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>Lot: {rec.targetProductTitle}</span>
                        </>
                      )}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="tabular-nums">-{rec.pointsCost.toLocaleString()} pts</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>Expires {rec.expiresAt}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span
                        className={
                          rec.status === 'applied'
                            ? 'text-neutral-500'
                            : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        }
                      >
                        {rec.status === 'applied' ? 'Applied' : 'Active'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => handleCopyCode(rec)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded cursor-pointer transition-colors"
                    >
                      {copiedId === rec.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId === rec.id ? 'Copied' : 'Copy'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onShowQrToken(rec)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded cursor-pointer transition-colors"
                    >
                      <QrCode className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      <span>QR Seal</span>
                    </button>

                    {rec.category === 'early_access_token' ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenContact(
                            `Early-Access Priority Allocation · ${rec.targetProductTitle || rec.title} (Token: ${rec.code})`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 text-neutral-950 font-semibold rounded cursor-pointer transition-colors"
                      >
                        <span>Reserve Priority</span>
                      </button>
                    ) : (
                      onUpdateRedemptionStatus && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRedemptionStatus(
                              rec.id,
                              rec.status === 'active' ? 'applied' : 'active'
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 text-neutral-950 font-semibold rounded cursor-pointer transition-colors"
                        >
                          <span>{rec.status === 'active' ? 'Mark Applied' : 'Reactivate'}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
