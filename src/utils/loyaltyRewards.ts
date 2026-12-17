import { CustomerProfile360, OrderItem } from '../types';

export type LoyaltyTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';

export interface LoyaltyTierInfo {
  tier: LoyaltyTier;
  label: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
  accentColor: string;
  color: string;
  totalPoints: number;
  points: number;
  redeemedPoints: number;
  availablePoints: number;
  purchasePoints: number;
  interactionPoints: number;
  minPoints: number;
  nextTier: LoyaltyTier | null;
  nextTierPoints: number | null;
  pointsToNextTier: number;
  pointsNeeded: number;
  progressPercent: number;
  progressToNext: number;
  perks: string[];
  privileges: string[];
  pointsHistory: {
    id: string;
    description: string;
    points: number;
    date: string;
    type: 'purchase' | 'interaction' | 'bonus';
  }[];
}

export interface LoyaltyRewardOffer {
  id: string;
  category: 'discount_voucher' | 'early_access_token';
  title: string;
  subtitle: string;
  benefitLabel: string;
  pointsCost: number;
  minTier: LoyaltyTier;
  discountPercentage?: number;
  windowHours?: number;
  validityDays: number;
}

export const LOYALTY_REWARD_OFFERS: LoyaltyRewardOffer[] = [
  {
    id: 'rew-voucher-5',
    category: 'discount_voucher',
    title: '5% Atelier Privilege Voucher',
    subtitle: 'Instant settlement rebate applicable to any catalog creation or curated order.',
    benefitLabel: '5% Off Next Order',
    pointsCost: 400,
    minTier: 'Bronze',
    discountPercentage: 5,
    validityDays: 90,
  },
  {
    id: 'rew-voucher-10',
    category: 'discount_voucher',
    title: '10% Bespoke Commission Voucher',
    subtitle: 'Preferred client deduction valid across horology, sculpture, and private salon bags.',
    benefitLabel: '10% Off Acquisition',
    pointsCost: 950,
    minTier: 'Silver',
    discountPercentage: 10,
    validityDays: 120,
  },
  {
    id: 'rew-voucher-15',
    category: 'discount_voucher',
    title: '15% Sovereign Vault Rebate',
    subtitle: 'High-value privilege voucher including zero-fee armored escort settlement credit.',
    benefitLabel: '15% Off + Custody Credit',
    pointsCost: 2000,
    minTier: 'Silver',
    discountPercentage: 15,
    validityDays: 180,
  },
  {
    id: 'rew-ea-48h',
    category: 'early_access_token',
    title: '48-Hour Private Drop Access Token',
    subtitle: 'Cryptographic priority token granting 48-hour preview and reservation prior to public release.',
    benefitLabel: '48h Early Release Pass',
    pointsCost: 350,
    minTier: 'Bronze',
    windowHours: 48,
    validityDays: 60,
  },
  {
    id: 'rew-ea-numbered',
    category: 'early_access_token',
    title: 'Numbered Edition Priority Token',
    subtitle: 'Bind a specific catalog reference or manufacture lot for 72-hour exclusive right-of-first-refusal.',
    benefitLabel: '72h Priority Allocation',
    pointsCost: 750,
    minTier: 'Silver',
    windowHours: 72,
    validityDays: 90,
  },
  {
    id: 'rew-ea-piece-unique',
    category: 'early_access_token',
    title: 'Pièce Unique Off-Market Token',
    subtitle: 'Direct curator pass unlocking confidential vault prototypes and bespoke commissioning slots.',
    benefitLabel: 'Off-Market Vault Token',
    pointsCost: 1600,
    minTier: 'Gold',
    windowHours: 168,
    validityDays: 180,
  },
];

const TIER_THRESHOLDS = {
  Bronze: 0,
  Silver: 1000,
  Gold: 5000,
  Platinum: 15000,
};

export const TIER_PERKS: Record<LoyaltyTier, string[]> = {
  Bronze: [
    'Priority Access to Seasonal Releases',
    'Privileged Online Catalog Access',
    'Dedicated Client Concierge Desk',
  ],
  Silver: [
    'Free Concierge Shipping Worldwide',
    'Priority Access to Atelier Previews',
    'Private Salon Invitations (Geneva & Paris)',
    'Annual Custody Maintenance Assessment',
  ],
  Gold: [
    'Free Concierge Shipping & Armored Transit',
    'Priority Access & First-Right Allocation',
    'Bespoke Atelier Movement Customizer Privileges',
    'Private Dining at the Geneva Manufacture Salon',
    'Personal Senior Watchmaker / Curatorial Advisor Assigned',
  ],
  Platinum: [
    'Free Concierge Shipping & Diplomatic Escort',
    'Priority Access to Pièce Unique Commissions',
    '24/7 Direct Line to Founding Partners & Master Watchmakers',
    'Private Helicopter & Chauffeur Tarmac Transfers',
    'Permanent Lifetime Manufacture Warranty & Servicing Guarantee',
  ],
};

export function calculateLoyaltyTier(
  customer: CustomerProfile360,
  orders?: OrderItem[]
): LoyaltyTierInfo {
  // 1. Purchase points: 1 point per $100 of spend
  let purchaseValue = customer.lifetimeValue || 0;

  // If customer has deals in 'won' or order items, factor them in
  if (customer.deals && customer.deals.length > 0) {
    const wonDealsValue = customer.deals
      .filter((d) => d.stage === 'won')
      .reduce((acc, d) => acc + d.value, 0);
    purchaseValue = Math.max(purchaseValue, wonDealsValue);
  }

  // Also check orders if matching customer email
  if (orders && orders.length > 0) {
    const clientOrdersTotal = orders
      .filter((o) => o.clientEmail.toLowerCase() === customer.email.toLowerCase())
      .reduce((acc, o) => acc + o.total, 0);
    purchaseValue = Math.max(purchaseValue, clientOrdersTotal);
  }

  const purchasePoints = Math.round(purchaseValue / 100);

  // 2. Interaction points: weighted based on timeline activity
  let interactionPoints = 0;
  const pointsHistory: LoyaltyTierInfo['pointsHistory'] = [];

  if (customer.timeline && customer.timeline.length > 0) {
    customer.timeline.forEach((event, idx) => {
      let pts = 40;
      if (event.type === 'salon_visit') pts = 250;
      else if (event.type === 'order') pts = 150;
      else if (event.type === 'call') pts = 60;
      else if (event.type === 'whatsapp' || event.type === 'email') pts = 35;
      else if (event.type === 'inquiry') pts = 50;

      interactionPoints += pts;
      pointsHistory.push({
        id: `pts-${idx}`,
        description: event.title,
        points: pts,
        date: event.timestamp || 'Recent',
        type: event.type === 'order' ? 'purchase' : 'interaction',
      });
    });
  } else {
    // Baseline points based on tier or tags
    interactionPoints = 120;
    pointsHistory.push({
      id: 'pts-init',
      description: 'Account Enrollment & Verification',
      points: 120,
      date: customer.lastContact || '2026-10-01',
      type: 'bonus',
    });
  }

  // Add purchase points entry if positive
  if (purchasePoints > 0) {
    pointsHistory.unshift({
      id: 'pts-acq',
      description: `Lifetime Acquisition Settlement ($${purchaseValue.toLocaleString()})`,
      points: purchasePoints,
      date: customer.lastContact || 'Recent',
      type: 'purchase',
    });
  }

  const totalPoints = purchasePoints + interactionPoints;
  const redeemedPoints = (customer.loyaltyRedemptions || []).reduce(
    (sum, r) => sum + (Number(r.pointsCost) || 0),
    0
  );
  const availablePoints = Math.max(0, totalPoints - redeemedPoints);

  // Determine Tier
  let tier: LoyaltyTier = 'Bronze';
  let nextTierPoints: number | null = TIER_THRESHOLDS.Silver;
  let minPoints = TIER_THRESHOLDS.Bronze;

  if (totalPoints >= TIER_THRESHOLDS.Platinum) {
    tier = 'Platinum';
    nextTierPoints = null;
    minPoints = TIER_THRESHOLDS.Platinum;
  } else if (totalPoints >= TIER_THRESHOLDS.Gold) {
    tier = 'Gold';
    nextTierPoints = TIER_THRESHOLDS.Platinum;
    minPoints = TIER_THRESHOLDS.Gold;
  } else if (totalPoints >= TIER_THRESHOLDS.Silver) {
    tier = 'Silver';
    nextTierPoints = TIER_THRESHOLDS.Gold;
    minPoints = TIER_THRESHOLDS.Silver;
  } else {
    tier = 'Bronze';
    nextTierPoints = TIER_THRESHOLDS.Silver;
    minPoints = TIER_THRESHOLDS.Bronze;
  }

  const pointsToNextTier = nextTierPoints ? Math.max(0, nextTierPoints - totalPoints) : 0;
  const progressPercent = nextTierPoints
    ? Math.min(100, Math.round(((totalPoints - minPoints) / (nextTierPoints - minPoints)) * 100))
    : 100;

  // Visual Styling per Tier
  let badgeBg = 'bg-amber-50 dark:bg-amber-950/40';
  let badgeText = 'text-amber-800 dark:text-amber-300';
  let borderColor = 'border-amber-300 dark:border-amber-700/60';
  let accentColor = '#D97706';
  let label = 'Bronze Patron';

  if (tier === 'Silver') {
    badgeBg = 'bg-slate-100 dark:bg-slate-900/80';
    badgeText = 'text-slate-800 dark:text-slate-200';
    borderColor = 'border-slate-300 dark:border-slate-500/60';
    accentColor = '#CBD5E1';
    label = 'Silver Connoisseur';
  } else if (tier === 'Gold') {
    badgeBg = 'bg-amber-50 dark:bg-amber-950/60';
    badgeText = 'text-amber-700 dark:text-amber-400';
    borderColor = 'border-amber-300 dark:border-amber-400/70';
    accentColor = '#F59E0B';
    label = 'Gold Sovereign Collector';
  } else if (tier === 'Platinum') {
    badgeBg = 'bg-indigo-50 dark:bg-indigo-950/60';
    badgeText = 'text-indigo-800 dark:text-indigo-200';
    borderColor = 'border-indigo-300 dark:border-indigo-400/70';
    accentColor = '#818CF8';
    label = 'Platinum Imperial Custodian';
  }

  let nextTier: LoyaltyTier | null = null;
  if (tier === 'Bronze') nextTier = 'Silver';
  else if (tier === 'Silver') nextTier = 'Gold';
  else if (tier === 'Gold') nextTier = 'Platinum';

  return {
    tier,
    label,
    badgeBg,
    badgeText,
    borderColor,
    accentColor,
    color: badgeText,
    totalPoints,
    points: totalPoints,
    redeemedPoints,
    availablePoints,
    purchasePoints,
    interactionPoints,
    minPoints,
    nextTier,
    nextTierPoints,
    pointsToNextTier,
    pointsNeeded: pointsToNextTier,
    progressPercent,
    progressToNext: progressPercent,
    perks: TIER_PERKS[tier],
    privileges: TIER_PERKS[tier],
    pointsHistory,
  };
}
