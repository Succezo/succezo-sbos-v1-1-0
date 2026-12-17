/**
 * AI Lead Scoring Engine for Enterprise CRM
 * Evaluates lead data (budget vs. industry benchmark, intent keywords, organizational size)
 * to assign dynamic priority status (High / Med / Low) and quantitative score (0-100) for sales teams.
 */

export interface IndustryBenchmark {
  industryId: string;
  name: string;
  minQualifiedBudgetUSD: number;
  averageDealSizeUSD: number;
  highPriorityThresholdUSD: number;
  conversionCycleDays: number;
}

export const INDUSTRY_BENCHMARKS: Record<string, IndustryBenchmark> = {
  luxury_watch: {
    industryId: 'luxury_watch',
    name: 'Haute Horlogerie & Complications',
    minQualifiedBudgetUSD: 35000,
    averageDealSizeUSD: 95000,
    highPriorityThresholdUSD: 150000,
    conversionCycleDays: 14,
  },
  fine_jewelry: {
    industryId: 'fine_jewelry',
    name: 'Fine Jewelry & Rare Gems',
    minQualifiedBudgetUSD: 25000,
    averageDealSizeUSD: 75000,
    highPriorityThresholdUSD: 120000,
    conversionCycleDays: 10,
  },
  aerospace: {
    industryId: 'aerospace',
    name: 'Private Aviation & Aerospace',
    minQualifiedBudgetUSD: 150000,
    averageDealSizeUSD: 450000,
    highPriorityThresholdUSD: 600000,
    conversionCycleDays: 45,
  },
  architecture: {
    industryId: 'architecture',
    name: 'Architectural Sanctuaries & Real Estate',
    minQualifiedBudgetUSD: 250000,
    averageDealSizeUSD: 850000,
    highPriorityThresholdUSD: 1200000,
    conversionCycleDays: 60,
  },
  haute_couture: {
    industryId: 'haute_couture',
    name: 'Haute Couture & Bespoke Tailoring',
    minQualifiedBudgetUSD: 12000,
    averageDealSizeUSD: 35000,
    highPriorityThresholdUSD: 60000,
    conversionCycleDays: 7,
  },
  automotive: {
    industryId: 'automotive',
    name: 'Coachbuilt Hypercars & Supercars',
    minQualifiedBudgetUSD: 180000,
    averageDealSizeUSD: 550000,
    highPriorityThresholdUSD: 800000,
    conversionCycleDays: 30,
  },
  yachting: {
    industryId: 'yachting',
    name: 'Superyacht Charter & Naval Architecture',
    minQualifiedBudgetUSD: 300000,
    averageDealSizeUSD: 1200000,
    highPriorityThresholdUSD: 2000000,
    conversionCycleDays: 60,
  },
  technology: {
    industryId: 'technology',
    name: 'Enterprise AI & Defense Technology',
    minQualifiedBudgetUSD: 50000,
    averageDealSizeUSD: 180000,
    highPriorityThresholdUSD: 300000,
    conversionCycleDays: 30,
  },
  default: {
    industryId: 'default',
    name: 'Bespoke Luxury & Private Wealth',
    minQualifiedBudgetUSD: 30000,
    averageDealSizeUSD: 80000,
    highPriorityThresholdUSD: 125000,
    conversionCycleDays: 14,
  },
};

export interface AiLeadScoreResult {
  priority: 'High' | 'Med' | 'Low';
  score: number; // 0-100
  budgetAmountUSD: number;
  benchmarkUSD: number;
  budgetRatio: number;
  budgetEvaluation: string;
  industryBenchmarkLabel: string;
  rationale: string;
  salesRecommendation: string;
  urgencyLevel: 'Within 2 Hours' | 'Within 24 Hours' | 'Nurture Sequence';
  badgeColor: {
    bg: string;
    text: string;
    border: string;
    glow: string;
  };
  evaluatedAt: string;
}

/**
 * Normalizes any string representation of budget (USD, INR, EUR, k, M) into numeric USD equivalent
 */
export function parseBudgetToUSD(budgetStr?: string, fallbackDealValue?: number): number {
  if (fallbackDealValue && fallbackDealValue > 0) {
    return fallbackDealValue;
  }
  if (!budgetStr) return 40000;

  const raw = budgetStr.trim().toLowerCase();

  // If INR detected, approximate 1 USD ~ 85 INR
  const isINR = raw.includes('₹') || raw.includes('inr') || raw.includes('rs') || raw.includes('lakh') || raw.includes('crore');

  // Extract digits
  let multiplier = 1;
  if (raw.includes('crore') || raw.includes('cr')) {
    multiplier = 10000000;
  } else if (raw.includes('lakh') || raw.includes('lac')) {
    multiplier = 100000;
  } else if (raw.includes('m') || raw.includes('million')) {
    multiplier = 1000000;
  } else if (raw.includes('k')) {
    multiplier = 1000;
  }

  // Find numerical sequences
  const match = raw.match(/([\d,]+(\.\d+)?)/);
  if (!match) {
    if (raw.includes('unlimited') || raw.includes('bespoke') || raw.includes('high')) return 250000;
    if (raw.includes('standard') || raw.includes('mid')) return 50000;
    return 30000;
  }

  const cleanNum = parseFloat(match[1].replace(/,/g, ''));
  let total = cleanNum * multiplier;

  if (isINR) {
    total = total / 85; // Convert INR to approximate USD for benchmarking
  }

  return Math.max(5000, Math.round(total));
}

/**
 * Resolves the appropriate industry benchmark configuration based on templateId, tags, or message
 */
export function resolveIndustryBenchmark(industryKey?: string, textContext?: string): IndustryBenchmark {
  const normalizedKey = (industryKey || '').toLowerCase();
  if (normalizedKey in INDUSTRY_BENCHMARKS) {
    return INDUSTRY_BENCHMARKS[normalizedKey];
  }

  const text = `${normalizedKey} ${(textContext || '').toLowerCase()}`;
  if (text.includes('watch') || text.includes('horolog') || text.includes('tourbillon') || text.includes('timepiece')) {
    return INDUSTRY_BENCHMARKS.luxury_watch;
  }
  if (text.includes('jewel') || text.includes('diamond') || text.includes('emerald') || text.includes('gem')) {
    return INDUSTRY_BENCHMARKS.fine_jewelry;
  }
  if (text.includes('aero') || text.includes('jet') || text.includes('aviation') || text.includes('aircraft')) {
    return INDUSTRY_BENCHMARKS.aerospace;
  }
  if (text.includes('arch') || text.includes('sanctuary') || text.includes('villa') || text.includes('estate') || text.includes('pavilion')) {
    return INDUSTRY_BENCHMARKS.architecture;
  }
  if (text.includes('couture') || text.includes('atelier') || text.includes('garment') || text.includes('suit') || text.includes('silk')) {
    return INDUSTRY_BENCHMARKS.haute_couture;
  }
  if (text.includes('car') || text.includes('automotive') || text.includes('hypercar') || text.includes('vehicle')) {
    return INDUSTRY_BENCHMARKS.automotive;
  }
  if (text.includes('yacht') || text.includes('vessel') || text.includes('catamaran')) {
    return INDUSTRY_BENCHMARKS.yachting;
  }
  if (text.includes('tech') || text.includes('ai') || text.includes('software') || text.includes('cloud')) {
    return INDUSTRY_BENCHMARKS.technology;
  }

  return INDUSTRY_BENCHMARKS.default;
}

/**
 * Evaluates lead data (budget vs. industry benchmark) and assigns a priority status (High/Med/Low) for sales teams.
 */
export function evaluateLeadPriority(lead: {
  budget?: string;
  industry?: string;
  templateId?: string;
  message?: string;
  company?: string;
  dealValue?: number;
  name?: string;
  tier?: string;
}): AiLeadScoreResult {
  const benchmark = resolveIndustryBenchmark(lead.industry || lead.templateId, `${lead.message || ''} ${lead.company || ''}`);
  const budgetAmount = parseBudgetToUSD(lead.budget, lead.dealValue);
  const ratio = parseFloat((budgetAmount / benchmark.minQualifiedBudgetUSD).toFixed(2));

  // Base score calculation from budget-to-benchmark ratio (0 - 60 points)
  let baseScore = 0;
  if (ratio >= 3.0) {
    baseScore = 60;
  } else if (ratio >= 2.0) {
    baseScore = 52;
  } else if (ratio >= 1.2) {
    baseScore = 44;
  } else if (ratio >= 1.0) {
    baseScore = 36;
  } else if (ratio >= 0.7) {
    baseScore = 26;
  } else {
    baseScore = 15;
  }

  // Intent keyword signals (0 - 25 points)
  let intentScore = 0;
  const msg = `${lead.message || ''} ${lead.company || ''} ${lead.tier || ''}`.toLowerCase();
  const highIntentKeywords = ['immediate', 'nda', 'escrow', 'allocation', 'sovereign', 'family office', 'wire', 'acquisition', 'deposit', 'board', 'contract', 'director'];
  const medIntentKeywords = ['inquiry', 'pricing', 'quote', 'brochure', 'consultation', 'bespoke', 'meeting'];

  highIntentKeywords.forEach((kw) => {
    if (msg.includes(kw)) intentScore += 4;
  });
  medIntentKeywords.forEach((kw) => {
    if (msg.includes(kw)) intentScore += 2;
  });
  intentScore = Math.min(25, intentScore);

  // VIP / Corporate presence bonus (0 - 15 points)
  let corporateBonus = 0;
  if (lead.company && lead.company.trim().length > 3) corporateBonus += 7;
  if (lead.tier && (lead.tier.toLowerCase().includes('patron') || lead.tier.toLowerCase().includes('vip') || lead.tier.toLowerCase().includes('sovereign'))) {
    corporateBonus += 8;
  }

  const totalScore = Math.min(100, Math.max(12, baseScore + intentScore + corporateBonus));

  // Determine Priority
  let priority: 'High' | 'Med' | 'Low';
  let urgencyLevel: 'Within 2 Hours' | 'Within 24 Hours' | 'Nurture Sequence';
  let badgeColor: AiLeadScoreResult['badgeColor'];
  let rationale = '';
  let salesRecommendation = '';

  if (totalScore >= 75 || ratio >= 2.0) {
    priority = 'High';
    urgencyLevel = 'Within 2 Hours';
    badgeColor = {
      bg: 'bg-emerald-50 dark:bg-emerald-950/70',
      text: 'text-emerald-700 dark:text-emerald-300',
      border: 'border-emerald-300 dark:border-emerald-500/40',
      glow: 'shadow-emerald-500/20',
    };
    rationale = `Strong financial viability: Budget ($${budgetAmount.toLocaleString()}) is ${ratio}x above the ${benchmark.name} entry threshold ($${benchmark.minQualifiedBudgetUSD.toLocaleString()}) with confirmed purchase intent.`;
    salesRecommendation = `Assign to Senior Atelier Director immediately. Initiate encrypted WhatsApp or VIP SIP call within 2 hours; prepare bespoke allocation deed and non-disclosure covenants.`;
  } else if (totalScore >= 50 || ratio >= 0.9) {
    priority = 'Med';
    urgencyLevel = 'Within 24 Hours';
    badgeColor = {
      bg: 'bg-amber-50 dark:bg-amber-950/70',
      text: 'text-amber-700 dark:text-amber-300',
      border: 'border-amber-300 dark:border-amber-500/40',
      glow: 'shadow-amber-500/20',
    };
    rationale = `Qualified prospect: Budget ($${budgetAmount.toLocaleString()}) aligns with the ${benchmark.name} average deal size ($${benchmark.averageDealSizeUSD.toLocaleString()}) with moderate buying signals.`;
    salesRecommendation = `Curator discovery call recommended within 24 hours. Send curated PDF monographic catalog and offer an appointment booking at the nearest regional salon.`;
  } else {
    priority = 'Low';
    urgencyLevel = 'Nurture Sequence';
    badgeColor = {
      bg: 'bg-neutral-100 dark:bg-neutral-900',
      text: 'text-neutral-700 dark:text-neutral-400',
      border: 'border-neutral-300 dark:border-neutral-700',
      glow: 'shadow-none',
    };
    rationale = `Exploratory inquiry: Budget ($${budgetAmount.toLocaleString()}) is below the standard ${benchmark.name} threshold ($${benchmark.minQualifiedBudgetUSD.toLocaleString()}).`;
    salesRecommendation = `Enroll in automated curatorial email drip workflow; invite to public digital showcase and monitor re-engagement triggers before live concierge routing.`;
  }

  return {
    priority,
    score: totalScore,
    budgetAmountUSD: budgetAmount,
    benchmarkUSD: benchmark.minQualifiedBudgetUSD,
    budgetRatio: ratio,
    budgetEvaluation: `${ratio}x of ${benchmark.name} Hurdle`,
    industryBenchmarkLabel: `${benchmark.name} ($${benchmark.minQualifiedBudgetUSD.toLocaleString()} min)`,
    rationale,
    salesRecommendation,
    urgencyLevel,
    badgeColor,
    evaluatedAt: new Date().toISOString(),
  };
}
