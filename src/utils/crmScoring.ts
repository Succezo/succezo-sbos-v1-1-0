import { CustomerProfile360, LeadScoreBreakdown } from '../types';

/**
 * Deterministic CRM Lead Scoring Algorithm
 * Calculates patron score (0-100) dynamically based on:
 * 1. Interaction Frequency & Recency (Timeline events)
 * 2. Order History & Deal Velocity (Deal value & stage)
 * 3. High-Value Interest Tags (Bespoke luxury tags)
 * 4. VIP Tier Baseline
 */
export function calculateLeadScore(customer: CustomerProfile360): LeadScoreBreakdown {
  const factors: { category: string; points: number; detail: string }[] = [];

  // 1. Interaction Frequency & Channel Depth
  let interactionRaw = 0;
  const timeline = customer.timeline || [];

  const counts: Record<string, number> = {
    salon_visit: 0,
    order: 0,
    inquiry: 0,
    call: 0,
    whatsapp: 0,
    email: 0,
  };

  timeline.forEach((item) => {
    if (counts[item.type] !== undefined) {
      counts[item.type] += 1;
    }
  });

  if (counts.salon_visit > 0) {
    const pts = Math.min(30, counts.salon_visit * 15);
    interactionRaw += pts;
    factors.push({
      category: 'Interactions',
      points: pts,
      detail: `${counts.salon_visit} Private Salon Briefings attended in Geneva/NYC`,
    });
  }

  if (counts.call > 0) {
    const pts = Math.min(16, counts.call * 8);
    interactionRaw += pts;
    factors.push({
      category: 'Interactions',
      points: pts,
      detail: `${counts.call} Confidential SIP Voice Consultations completed`,
    });
  }

  if (counts.whatsapp > 0) {
    const pts = Math.min(18, counts.whatsapp * 6);
    interactionRaw += pts;
    factors.push({
      category: 'Interactions',
      points: pts,
      detail: `${counts.whatsapp} Direct Concierge WhatsApp dispatches`,
    });
  }

  if (counts.email > 0) {
    const pts = Math.min(12, counts.email * 4);
    interactionRaw += pts;
    factors.push({
      category: 'Interactions',
      points: pts,
      detail: `${counts.email} SMTP encrypted dossiers exchanged`,
    });
  }

  // Recency bonus
  let recencyBonus = 0;
  const lastContact = customer.lastContact?.toLowerCase() || '';
  if (lastContact.includes('today') || lastContact.includes('yesterday') || lastContact.includes('just now')) {
    recencyBonus = 8;
    factors.push({
      category: 'Recency',
      points: 8,
      detail: 'High Velocity: Patron interacted within past 24-48 hours',
    });
  } else if (lastContact.includes('nov') || lastContact.includes('oct')) {
    recencyBonus = 4;
    factors.push({
      category: 'Recency',
      points: 4,
      detail: 'Active Session: Interacted within current quarter',
    });
  }

  const interactionPoints = Math.min(35, interactionRaw);

  // 2. Order History & Deal Velocity
  let orderPoints = 0;
  const dealValue = customer.dealValue || 0;
  const lifetimeValue = customer.lifetimeValue || 0;
  const combinedValue = Math.max(dealValue, lifetimeValue);

  if (combinedValue >= 300000) {
    orderPoints += 25;
    factors.push({
      category: 'Deal Velocity',
      points: 25,
      detail: `Ultra-HNI Mandate value ($${combinedValue.toLocaleString()}) >= $300k`,
    });
  } else if (combinedValue >= 150000) {
    orderPoints += 20;
    factors.push({
      category: 'Deal Velocity',
      points: 20,
      detail: `High Complication Mandate ($${combinedValue.toLocaleString()}) >= $150k`,
    });
  } else if (combinedValue >= 50000) {
    orderPoints += 15;
    factors.push({
      category: 'Deal Velocity',
      points: 15,
      detail: `Substantial Allocation ($${combinedValue.toLocaleString()}) >= $50k`,
    });
  } else if (combinedValue > 0) {
    orderPoints += 10;
    factors.push({
      category: 'Deal Velocity',
      points: 10,
      detail: `Active Allocation Opportunity ($${combinedValue.toLocaleString()})`,
    });
  }

  // Pipeline stage bonus
  if (customer.stage === 'won') {
    orderPoints += 15;
    factors.push({
      category: 'Deal Velocity',
      points: 15,
      detail: 'Confirmed Acquisition: Mandate successfully settled',
    });
  } else if (customer.stage === 'negotiation') {
    orderPoints += 10;
    factors.push({
      category: 'Deal Velocity',
      points: 10,
      detail: 'Contract Stage: Escrow & bilateral covenants in review',
    });
  } else if (customer.stage === 'proposal') {
    orderPoints += 6;
    factors.push({
      category: 'Deal Velocity',
      points: 6,
      detail: 'Dossier Delivered: Bespoke proposal reviewed by patron',
    });
  }

  const orderHistoryPoints = Math.min(35, orderPoints);

  // 3. High-Value Interest Tags
  let tagRaw = 0;
  const tags = customer.tags || [];
  tags.forEach((tag) => {
    const t = tag.toLowerCase();
    if (t.includes('horology') || t.includes('geneva') || t.includes('wire verified') || t.includes('nda')) {
      tagRaw += 8;
    } else if (t.includes('sovereign') || t.includes('indian ultra-hni') || t.includes('upi') || t.includes('sanctuary')) {
      tagRaw += 6;
    } else {
      tagRaw += 3;
    }
  });

  const interestTagPoints = Math.min(25, tagRaw);
  if (interestTagPoints > 0) {
    factors.push({
      category: 'Interest Affinity',
      points: interestTagPoints,
      detail: `${tags.length} high-intent tags (${tags.slice(0, 3).join(', ')}${tags.length > 3 ? '...' : ''})`,
    });
  }

  // 4. VIP Tier Baseline
  let tierBaselinePoints = 8;
  switch (customer.tier) {
    case 'Patron':
      tierBaselinePoints = 15;
      break;
    case 'Enterprise':
      tierBaselinePoints = 12;
      break;
    case 'VIP':
      tierBaselinePoints = 10;
      break;
    default:
      tierBaselinePoints = 6;
      break;
  }
  factors.push({
    category: 'Patron Tier',
    points: tierBaselinePoints,
    detail: `${customer.tier} Tier baseline priority weighting`,
  });

  // Total Score (0-100 clamp)
  const totalRaw = interactionPoints + orderHistoryPoints + interestTagPoints + tierBaselinePoints + recencyBonus;
  const totalScore = Math.min(100, Math.max(15, totalRaw));

  let grade: LeadScoreBreakdown['grade'] = 'Qualified';
  let gradeColor = 'text-amber-700 dark:text-amber-400';

  if (totalScore >= 90) {
    grade = 'Sovereign';
    gradeColor = 'text-emerald-700 dark:text-emerald-400';
  } else if (totalScore >= 75) {
    grade = 'Priority';
    gradeColor = 'text-emerald-700 dark:text-emerald-400';
  } else if (totalScore >= 60) {
    grade = 'Qualified';
    gradeColor = 'text-amber-700 dark:text-amber-400';
  } else {
    grade = 'Nurture';
    gradeColor = 'text-neutral-600 dark:text-neutral-400';
  }

  return {
    totalScore,
    grade,
    gradeColor,
    interactionPoints,
    orderHistoryPoints,
    interestTagPoints,
    tierBaselinePoints,
    recencyBonus,
    factors,
  };
}
