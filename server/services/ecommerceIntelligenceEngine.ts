/**
 * Pure deterministic domain intelligence engines for the Ecommerce (`#04`) microservice.
 *
 * Covers:
 * - Search relevance tuning, synonym expansion & dynamic faceted navigation
 * - Merchandising rules (pin, boost, bury out-of-stock)
 * - Consent-gated personalized recommendations
 * - Delivery address validation & fulfillment/pickup pricing calculator
 * - Bot & fraud risk signal scoring
 * - A/B experiment conversion & statistical lift analysis
 * - Funnel analytics & drop-off diagnostics
 * - SEO Schema.org Product/Offer JSON-LD generator & WCAG accessibility audit
 * - Subscription renewal, pause, cancellation policies & payment retry / dunning engine
 */

export interface EcommerceCatalogItem {
  id: string;
  sku: string;
  title: string;
  subtitle: string;
  category: string;
  modality: 'boutique' | 'catalog' | 'private_allocation';
  priceINR: number;
  stock: number;
  description: string;
  leadTime: string;
  attributes: Record<string, string>;
  variants: Array<{ id: string; label: string; priceDeltaINR: number; stock: number }>;
  rating: number;
  reviewCount: number;
  subscriptionEligible: boolean;
  tags: string[];
}

export interface EcommerceNavigationItem {
  id: string;
  label: string;
  slot: 'header' | 'mega_menu' | 'footer';
  targetType: 'category' | 'collection' | 'page' | 'external';
  targetValue: string;
  order: number;
  visible: boolean;
  badgeText?: string;
}

export interface EcommerceSynonymGroup {
  id: string;
  canonicalTerm: string;
  synonyms: string[];
  active: boolean;
}

export interface EcommerceSearchTuningConfig {
  weights: {
    titleExact: number;
    titlePartial: number;
    skuMatch: number;
    categoryMatch: number;
    attributeMatch: number;
    descriptionMatch: number;
    inStockBonus: number;
  };
  fuzzyMinTokenLength: number;
  synonymExpansionEnabled: boolean;
  synonyms: EcommerceSynonymGroup[];
}

export interface EcommerceMerchandisingRule {
  id: string;
  name: string;
  ruleType: 'pin_sku' | 'boost_category' | 'bury_out_of_stock' | 'boost_tag';
  targetValue: string;
  weightDelta: number;
  active: boolean;
  scheduleLabel?: string;
}

export interface EcommerceConsentSettings {
  essential: true;
  analytics: boolean;
  personalization: boolean;
  marketing: boolean;
  updatedAt: string;
}

export interface EcommerceAccessibilitySettings {
  highContrastFocus: boolean;
  reducedMotionDefault: boolean;
  skipToContentEnabled: boolean;
  ariaLiveCartAnnouncements: boolean;
  minimumTouchTargetPx: number;
  altTextCompliancePercent: number;
}

export interface EcommerceLocalizationSettings {
  defaultLocale: string;
  enabledLocales: Array<{ code: string; label: string; rtl?: boolean }>;
  defaultCurrency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CHF';
  enabledCurrencies: Array<'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CHF'>;
  exchangeRates: Record<string, number>;
}

export interface EcommerceSeoConfig {
  metaTitleTemplate: string;
  defaultMetaDescription: string;
  canonicalBaseUrl: string;
  robotsPolicy: 'index,follow' | 'noindex,follow' | 'noindex,nofollow';
  ogSiteName: string;
  sitemapEnabled: boolean;
  structuredDataEnabled: boolean;
  productOverrides: Record<
    string,
    {
      metaTitle: string;
      metaDescription: string;
      canonicalSlug: string;
      keywords: string[];
    }
  >;
}

export interface EcommerceFulfillmentOption {
  id: string;
  code: string;
  label: string;
  mode: 'delivery' | 'pickup';
  carrierOrHub: string;
  etaDaysLabel: string;
  feeINR: number;
  freeOverINR: number;
  pickupAddress?: string;
  enabled: boolean;
}

export interface EcommerceAddressInput {
  recipientName?: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone?: string;
}

export interface EcommerceAddressValidationResult {
  valid: boolean;
  normalized: {
    line1: string;
    line2: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  serviceable: boolean;
  matchedZone: string;
  issues: Array<{ field: string; message: string; severity: 'error' | 'warning' }>;
  estimatedDeliveryDays: number;
}

export interface EcommerceAbExperiment {
  id: string;
  name: string;
  surface: 'landing_page' | 'checkout' | 'product_detail';
  status: 'draft' | 'running' | 'paused' | 'completed';
  trafficSplitPercent: number;
  primaryMetric: 'checkout_conversion' | 'add_to_cart_rate' | 'aov_inr';
  variantA: {
    name: string;
    description: string;
    impressions: number;
    conversions: number;
    revenueINR: number;
  };
  variantB: {
    name: string;
    description: string;
    impressions: number;
    conversions: number;
    revenueINR: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface EcommerceFunnelEvent {
  id: string;
  sessionId: string;
  step:
    | 'storefront_view'
    | 'product_view'
    | 'add_to_cart'
    | 'checkout_started'
    | 'checkout_submitted';
  productId?: string;
  valueINR?: number;
  experimentId?: string;
  variant?: 'A' | 'B';
  createdAt: string;
}

export interface EcommerceCartRecoveryRecord {
  id: string;
  sessionId: string;
  customerEmail: string;
  customerName: string;
  items: Array<{ productId: string; title: string; quantity: number; unitPriceINR: number }>;
  cartValueINR: number;
  status: 'active' | 'abandoned' | 'recovery_sent' | 'recovered';
  recoveryToken: string;
  recoveryEmailCount: number;
  lastActivityAt: string;
  recoveredAt?: string;
}

export interface EcommerceCheckoutDiagnostic {
  id: string;
  code:
    | 'ADDRESS_INVALID'
    | 'COUPON_REJECTED'
    | 'STOCK_SHORTAGE'
    | 'PAYMENT_DECLINED'
    | 'FRAUD_BLOCKED'
    | 'GATEWAY_TIMEOUT';
  step: 'cart' | 'address' | 'shipping' | 'payment' | 'submission';
  severity: 'warning' | 'error' | 'critical';
  message: string;
  sessionId: string;
  customerEmail?: string;
  cartValueINR: number;
  remediationHint: string;
  resolved: boolean;
  createdAt: string;
}

export interface EcommerceFraudSignalRecord {
  id: string;
  sessionId: string;
  customerEmail: string;
  ipAddress: string;
  userAgent: string;
  orderValueINR: number;
  score: number;
  tier: 'low' | 'medium' | 'high' | 'blocked';
  action: 'allow' | 'challenge_3ds' | 'manual_review' | 'block';
  reasons: string[];
  createdAt: string;
}

export interface EcommerceHeadlessToken {
  id: string;
  label: string;
  prefix: string;
  scopes: Array<'catalog:read' | 'navigation:read' | 'seo:read' | 'cart:write'>;
  rateLimitRpm: number;
  active: boolean;
  createdAt: string;
  lastUsedAt?: string;
}

export interface EcommerceCdnConfig {
  providerLabel: string;
  edgeCachingEnabled: boolean;
  catalogTtlSeconds: number;
  pdpTtlSeconds: number;
  navigationTtlSeconds: number;
  staleWhileRevalidateSeconds: number;
  cacheVersion: number;
  lastPurgedAt?: string;
  purgeHistory: Array<{
    id: string;
    scope: 'all' | 'catalog' | 'navigation' | 'seo';
    purgedBy: string;
    purgedAt: string;
    reason: string;
  }>;
}

export interface EcommerceSubscriptionPolicy {
  gracePeriodDays: number;
  maxPauseDays: number;
  cancellationNoticeDays: number;
  keepAccessUntilPeriodEnd: boolean;
  allowSelfServicePause: boolean;
  allowSelfServiceCancel: boolean;
  prorateUpgrades: boolean;
  dunningScheduleDays: number[];
  maxPaymentRetries: number;
  smartRetryEnabled: boolean;
}

export interface EcommerceSubscriptionRecord {
  id: string;
  tenantId: string;
  subscriptionCode: string;
  customerName: string;
  customerEmail: string;
  productId: string;
  productTitle: string;
  interval: 'weekly' | 'monthly' | 'quarterly' | 'annual';
  amountINR: number;
  quantity: number;
  status: 'active' | 'paused' | 'past_due' | 'cancelled';
  billingCycleCount: number;
  nextBillingDate: string;
  pausedUntil?: string;
  cancelAtPeriodEnd?: boolean;
  cancellationReason?: string;
  paymentRetry: {
    dunningStatus: 'ok' | 'retrying' | 'exhausted' | 'recovered';
    failedAttempts: number;
    maxAttempts: number;
    lastFailureCode?: string;
    lastFailureAt?: string;
    nextRetryAt?: string;
    retryLog: Array<{
      attempt: number;
      attemptedAt: string;
      outcome: 'failed' | 'succeeded';
      note: string;
    }>;
  };
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface EcommercePortalAddress {
  id: string;
  label: string;
  recipientName: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
  isDefault: boolean;
  verified: boolean;
}

export interface EcommerceReturnRequest {
  id: string;
  rmaCode: string;
  orderNumber: string;
  customerEmail: string;
  itemTitle: string;
  reason: string;
  resolution: 'refund' | 'replacement' | 'store_credit';
  amountINR: number;
  status: 'requested' | 'approved' | 'received' | 'refunded' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// 1. Search Relevance Tuning, Synonym Expansion, Facets & Merchandising Engine
// ---------------------------------------------------------------------------

export function expandSearchTerms(
  rawQuery: string,
  tuning: EcommerceSearchTuningConfig
): { tokens: string[]; expandedTerms: string[]; matchedSynonyms: string[] } {
  const tokens = rawQuery
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const expanded = new Set<string>(tokens);
  const matchedSynonyms: string[] = [];

  if (tuning.synonymExpansionEnabled && tokens.length > 0) {
    for (const group of tuning.synonyms) {
      if (!group.active) continue;
      const pool = [group.canonicalTerm, ...group.synonyms]
        .map((s) => s.toLowerCase().trim())
        .filter(Boolean);
      const hit = tokens.some((tok) => pool.some((term) => term === tok || term.includes(tok)));
      if (hit) {
        for (const term of pool) {
          if (!expanded.has(term)) {
            expanded.add(term);
            matchedSynonyms.push(term);
          }
        }
      }
    }
  }

  return {
    tokens,
    expandedTerms: Array.from(expanded),
    matchedSynonyms: Array.from(new Set(matchedSynonyms)),
  };
}

export function searchAndFacetCatalog(params: {
  catalog: EcommerceCatalogItem[];
  query?: string;
  category?: string;
  modality?: string;
  minPriceINR?: number;
  maxPriceINR?: number;
  inStockOnly?: boolean;
  attributeFilter?: string;
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'rating_desc';
  tuning: EcommerceSearchTuningConfig;
  merchandisingRules: EcommerceMerchandisingRule[];
}) {
  const {
    catalog,
    query = '',
    category = 'all',
    modality = 'all',
    minPriceINR,
    maxPriceINR,
    inStockOnly = false,
    attributeFilter = '',
    sort = 'relevance',
    tuning,
    merchandisingRules,
  } = params;

  const trimmedQ = query.trim().toLowerCase();
  const expansion = expandSearchTerms(trimmedQ, tuning);

  const scored = catalog.map((item) => {
    let score = 0;
    const matchedReasons: string[] = [];

    const titleLow = item.title.toLowerCase();
    const subLow = item.subtitle.toLowerCase();
    const skuLow = item.sku.toLowerCase();
    const catLow = item.category.toLowerCase();
    const descLow = item.description.toLowerCase();
    const attrBlob = Object.values(item.attributes).join(' ').toLowerCase();
    const tagBlob = item.tags.join(' ').toLowerCase();

    if (trimmedQ) {
      if (titleLow === trimmedQ) {
        score += tuning.weights.titleExact;
        matchedReasons.push(`Exact title match (+${tuning.weights.titleExact})`);
      } else if (titleLow.includes(trimmedQ)) {
        score += tuning.weights.titlePartial;
        matchedReasons.push(`Title match (+${tuning.weights.titlePartial})`);
      }

      if (skuLow.includes(trimmedQ)) {
        score += tuning.weights.skuMatch;
        matchedReasons.push(`SKU match (+${tuning.weights.skuMatch})`);
      }

      for (const term of expansion.expandedTerms) {
        const isSyn = !expansion.tokens.includes(term);
        const factor = isSyn ? 0.75 : 1;
        if (titleLow.includes(term) || subLow.includes(term)) {
          score += Math.round(tuning.weights.titlePartial * factor);
          if (isSyn) matchedReasons.push(`Synonym "${term}" in title`);
        }
        if (catLow.includes(term) || tagBlob.includes(term)) {
          score += Math.round(tuning.weights.categoryMatch * factor);
          if (isSyn) matchedReasons.push(`Synonym "${term}" in category/tag`);
        }
        if (attrBlob.includes(term)) {
          score += Math.round(tuning.weights.attributeMatch * factor);
        }
        if (descLow.includes(term)) {
          score += Math.round(tuning.weights.descriptionMatch * factor);
        }
      }
    } else {
      // Base discovery score when browsing without query
      score = 50 + Math.round(item.rating * 5);
    }

    if (item.stock > 0) {
      score += tuning.weights.inStockBonus;
    }

    // Apply Merchandising Rules
    const appliedRules: string[] = [];
    for (const rule of merchandisingRules) {
      if (!rule.active) continue;
      if (rule.ruleType === 'pin_sku' && item.sku.toLowerCase() === rule.targetValue.toLowerCase()) {
        score += Math.max(500, rule.weightDelta);
        appliedRules.push(`Pinned (${rule.name})`);
      } else if (
        rule.ruleType === 'boost_category' &&
        item.category.toLowerCase() === rule.targetValue.toLowerCase()
      ) {
        score += rule.weightDelta;
        appliedRules.push(`Boosted category (${rule.name})`);
      } else if (
        rule.ruleType === 'boost_tag' &&
        item.tags.some((t) => t.toLowerCase() === rule.targetValue.toLowerCase())
      ) {
        score += rule.weightDelta;
        appliedRules.push(`Boosted tag (${rule.name})`);
      } else if (rule.ruleType === 'bury_out_of_stock' && item.stock <= 0) {
        score -= Math.abs(rule.weightDelta || 300);
        appliedRules.push(`Buried OOS (${rule.name})`);
      }
    }

    return {
      ...item,
      relevanceScore: score,
      matchedReasons: matchedReasons.slice(0, 4),
      appliedMerchandisingRules: appliedRules,
      matchesQuery: !trimmedQ || score > tuning.weights.inStockBonus,
    };
  });

  // Compute dynamic facets over query-matched pool BEFORE category/modality filters narrow it
  const queryPool = scored.filter((i) => i.matchesQuery);
  const categoryCounts: Record<string, number> = {};
  const modalityCounts: Record<string, number> = {};
  const attributeCounts: Record<string, number> = {};
  const priceBuckets = {
    under25k: 0,
    from25kTo100k: 0,
    over100k: 0,
  };
  let inStockCount = 0;
  let outOfStockCount = 0;

  for (const item of queryPool) {
    categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
    modalityCounts[item.modality] = (modalityCounts[item.modality] || 0) + 1;
    if (item.stock > 0) inStockCount += 1;
    else outOfStockCount += 1;

    if (item.priceINR < 25000) priceBuckets.under25k += 1;
    else if (item.priceINR <= 100000) priceBuckets.from25kTo100k += 1;
    else priceBuckets.over100k += 1;

    for (const [k, v] of Object.entries(item.attributes)) {
      const facetKey = `${k}:${v}`;
      attributeCounts[facetKey] = (attributeCounts[facetKey] || 0) + 1;
    }
  }

  // Apply active filters
  let filtered = queryPool.filter((item) => {
    if (category && category !== 'all' && item.category !== category) return false;
    if (modality && modality !== 'all' && item.modality !== modality) return false;
    if (typeof minPriceINR === 'number' && Number.isFinite(minPriceINR) && item.priceINR < minPriceINR) {
      return false;
    }
    if (typeof maxPriceINR === 'number' && Number.isFinite(maxPriceINR) && item.priceINR > maxPriceINR) {
      return false;
    }
    if (inStockOnly && item.stock <= 0) return false;
    if (attributeFilter && attributeFilter.trim()) {
      const needle = attributeFilter.trim().toLowerCase();
      const hit = Object.entries(item.attributes).some(
        ([k, v]) => `${k}:${v}`.toLowerCase() === needle || v.toLowerCase().includes(needle)
      );
      if (!hit) return false;
    }
    return true;
  });

  if (sort === 'price_asc') {
    filtered = [...filtered].sort((a, b) => a.priceINR - b.priceINR);
  } else if (sort === 'price_desc') {
    filtered = [...filtered].sort((a, b) => b.priceINR - a.priceINR);
  } else if (sort === 'rating_desc') {
    filtered = [...filtered].sort((a, b) => b.rating - a.rating);
  } else {
    filtered = [...filtered].sort((a, b) => b.relevanceScore - a.relevanceScore);
  }

  return {
    total: filtered.length,
    query: trimmedQ,
    expandedTerms: expansion.expandedTerms,
    matchedSynonyms: expansion.matchedSynonyms,
    facets: {
      categories: Object.entries(categoryCounts).map(([key, count]) => ({ key, count })),
      modalities: Object.entries(modalityCounts).map(([key, count]) => ({ key, count })),
      priceBuckets,
      availability: { inStock: inStockCount, outOfStock: outOfStockCount },
      attributes: Object.entries(attributeCounts)
        .map(([key, count]) => ({ key, count }))
        .slice(0, 12),
    },
    items: filtered,
  };
}

// ---------------------------------------------------------------------------
// 2. Consent-Aware Personalized Recommendations Engine
// ---------------------------------------------------------------------------

export function buildConsentAwareRecommendations(params: {
  catalog: EcommerceCatalogItem[];
  consent: EcommerceConsentSettings;
  wishlistIds: string[];
  savedCartProductIds: string[];
  preferredCategories?: string[];
  limit?: number;
}) {
  const { catalog, consent, wishlistIds, savedCartProductIds, preferredCategories = [], limit = 4 } = params;

  // Strict privacy gate: if personalization consent is NOT granted, return non-personalized popular items only
  if (!consent.personalization) {
    const fallback = [...catalog]
      .filter((p) => p.stock > 0)
      .sort((a, b) => b.rating * b.reviewCount - a.rating * a.reviewCount)
      .slice(0, limit)
      .map((item) => ({
        productId: item.id,
        sku: item.sku,
        title: item.title,
        category: item.category,
        priceINR: item.priceINR,
        reason: 'Popular catalog item (personalization disabled by customer consent)',
        personalized: false,
      }));
    return {
      consentApplied: false,
      mode: 'non_personalized_popular' as const,
      explanation:
        'Customer personalization consent is disabled. Returning generic popularity recommendations with zero behavioral profiling.',
      items: fallback,
    };
  }

  const affinityCategories = new Set<string>(preferredCategories);
  for (const id of [...wishlistIds, ...savedCartProductIds]) {
    const match = catalog.find((c) => c.id === id);
    if (match) affinityCategories.add(match.category);
  }

  const ranked = catalog
    .filter((p) => p.stock > 0 && !savedCartProductIds.includes(p.id))
    .map((item) => {
      let score = Math.round(item.rating * 10);
      let reason = 'Top-rated storefront item';
      if (wishlistIds.includes(item.id)) {
        score += 45;
        reason = 'Saved in your wishlist';
      } else if (affinityCategories.has(item.category)) {
        score += 35;
        reason = `Matches your interest in ${item.category}`;
      }
      if (item.subscriptionEligible) {
        score += 5;
      }
      return { item, score, reason };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ item, reason }) => ({
      productId: item.id,
      sku: item.sku,
      title: item.title,
      category: item.category,
      priceINR: item.priceINR,
      reason,
      personalized: true,
    }));

  return {
    consentApplied: true,
    mode: 'personalized_consent_granted' as const,
    explanation:
      'Personalization consent is active. Ranked using wishlist items, saved cart affinities, and permitted category preferences.',
    items: ranked,
  };
}

// ---------------------------------------------------------------------------
// 3. Address Validation & Fulfillment Calculator
// ---------------------------------------------------------------------------

export function validateDeliveryAddress(
  input: EcommerceAddressInput
): EcommerceAddressValidationResult {
  const issues: EcommerceAddressValidationResult['issues'] = [];
  const line1 = String(input.line1 || '').trim();
  const line2 = String(input.line2 || '').trim();
  const city = String(input.city || '').trim();
  const state = String(input.state || '').trim();
  const postalCode = String(input.postalCode || '').trim().toUpperCase();
  const country = String(input.country || 'IN').trim().toUpperCase();

  if (line1.length < 5) {
    issues.push({
      field: 'line1',
      message: 'Street address must be at least 5 characters.',
      severity: 'error',
    });
  }
  if (city.length < 2) {
    issues.push({ field: 'city', message: 'City name is required.', severity: 'error' });
  }
  if (state.length < 2) {
    issues.push({ field: 'state', message: 'State or province is required.', severity: 'error' });
  }

  let serviceable = true;
  let matchedZone = 'International Express';
  let estimatedDeliveryDays = 7;

  if (country === 'IN' || country === 'INDIA') {
    if (!/^[1-9][0-9]{5}$/.test(postalCode)) {
      issues.push({
        field: 'postalCode',
        message: 'Indian PIN code must be 6 digits and cannot start with 0.',
        severity: 'error',
      });
      serviceable = false;
    } else {
      matchedZone = 'India Domestic (GST 18%)';
      const firstDigit = Number(postalCode[0]);
      estimatedDeliveryDays = [1, 4, 5, 6].includes(firstDigit) ? 2 : 4;
    }
  } else if (country === 'US' || country === 'USA') {
    if (!/^[0-9]{5}(-[0-9]{4})?$/.test(postalCode)) {
      issues.push({
        field: 'postalCode',
        message: 'US ZIP code must be 5 digits (or ZIP+4).',
        severity: 'error',
      });
      serviceable = false;
    }
  } else if (postalCode.length < 3 || postalCode.length > 12) {
    issues.push({
      field: 'postalCode',
      message: 'Postal code must be between 3 and 12 characters.',
      severity: 'error',
    });
    serviceable = false;
  }

  if (/po\s*box/i.test(line1)) {
    issues.push({
      field: 'line1',
      message: 'Insured courier shipments cannot be delivered to a P.O. Box; choose hub pickup or street address.',
      severity: 'warning',
    });
  }

  const hasErrors = issues.some((i) => i.severity === 'error');
  return {
    valid: !hasErrors,
    normalized: {
      line1,
      line2,
      city,
      state,
      postalCode,
      country: country === 'INDIA' ? 'IN' : country,
    },
    serviceable: !hasErrors && serviceable,
    matchedZone: !hasErrors ? matchedZone : 'Unverified',
    issues,
    estimatedDeliveryDays: !hasErrors ? estimatedDeliveryDays : 0,
  };
}

// ---------------------------------------------------------------------------
// 4. Bot & Fraud Risk Signal Analyzer
// ---------------------------------------------------------------------------

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'throwaway.test',
]);

export function evaluateBotAndFraudSignals(params: {
  sessionId: string;
  customerEmail: string;
  ipAddress: string;
  userAgent: string;
  orderValueINR: number;
  recentAttemptsInMinute?: number;
  billingCountry?: string;
  shippingCountry?: string;
}): Omit<EcommerceFraudSignalRecord, 'id' | 'createdAt'> {
  let score = 5;
  const reasons: string[] = [];

  const ua = (params.userAgent || '').toLowerCase();
  if (
    !ua ||
    ua.includes('headless') ||
    ua.includes('puppeteer') ||
    ua.includes('playwright') ||
    ua.includes('curl/') ||
    ua.includes('python-requests') ||
    ua.includes('bot')
  ) {
    score += 45;
    reasons.push('Automated / headless client User-Agent detected');
  }

  const domain = (params.customerEmail || '').split('@')[1]?.toLowerCase() || '';
  if (DISPOSABLE_DOMAINS.has(domain)) {
    score += 35;
    reasons.push(`Disposable email domain (${domain})`);
  }

  if ((params.recentAttemptsInMinute || 0) >= 4) {
    score += 30;
    reasons.push(`High checkout velocity (${params.recentAttemptsInMinute} attempts/min)`);
  }

  if (params.orderValueINR >= 250000) {
    score += 18;
    reasons.push(`High-value transaction (₹${params.orderValueINR.toLocaleString('en-IN')})`);
  }

  if (
    params.billingCountry &&
    params.shippingCountry &&
    params.billingCountry.toUpperCase() !== params.shippingCountry.toUpperCase()
  ) {
    score += 20;
    reasons.push(
      `Cross-border billing (${params.billingCountry}) vs shipping (${params.shippingCountry}) mismatch`
    );
  }

  score = Math.min(100, score);
  let tier: EcommerceFraudSignalRecord['tier'] = 'low';
  let action: EcommerceFraudSignalRecord['action'] = 'allow';
  if (score >= 80) {
    tier = 'blocked';
    action = 'block';
  } else if (score >= 55) {
    tier = 'high';
    action = 'manual_review';
  } else if (score >= 30) {
    tier = 'medium';
    action = 'challenge_3ds';
  }

  if (reasons.length === 0) {
    reasons.push('Normal browser telemetry & clean velocity profile');
  }

  return {
    sessionId: params.sessionId,
    customerEmail: params.customerEmail,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    orderValueINR: params.orderValueINR,
    score,
    tier,
    action,
    reasons,
  };
}

// ---------------------------------------------------------------------------
// 5. A/B Experiment Lift & Funnel Analytics Calculators
// ---------------------------------------------------------------------------

export function summarizeAbExperiment(exp: EcommerceAbExperiment) {
  const rateA =
    exp.variantA.impressions > 0
      ? Math.round((exp.variantA.conversions / exp.variantA.impressions) * 10000) / 100
      : 0;
  const rateB =
    exp.variantB.impressions > 0
      ? Math.round((exp.variantB.conversions / exp.variantB.impressions) * 10000) / 100
      : 0;
  const relativeLiftPercent =
    rateA > 0 ? Math.round(((rateB - rateA) / rateA) * 1000) / 10 : rateB > 0 ? 100 : 0;

  // Approximate two-proportion z-score for directional confidence
  const nA = Math.max(1, exp.variantA.impressions);
  const nB = Math.max(1, exp.variantB.impressions);
  const pA = exp.variantA.conversions / nA;
  const pB = exp.variantB.conversions / nB;
  const pooled = (exp.variantA.conversions + exp.variantB.conversions) / (nA + nB);
  const se = Math.sqrt(Math.max(0.000001, pooled * (1 - pooled) * (1 / nA + 1 / nB)));
  const z = Math.abs(pB - pA) / se;
  const confidencePercent =
    nA + nB < 40 ? 45 : z >= 2.58 ? 99 : z >= 1.96 ? 95 : z >= 1.64 ? 90 : Math.min(88, Math.round(50 + z * 22));

  const winningVariant =
    rateB > rateA && confidencePercent >= 90
      ? 'B'
      : rateA > rateB && confidencePercent >= 90
        ? 'A'
        : 'inconclusive';

  return {
    ...exp,
    metrics: {
      conversionRateA: rateA,
      conversionRateB: rateB,
      relativeLiftPercent,
      confidencePercent,
      winningVariant,
    },
  };
}

export function computeFunnelAnalytics(events: EcommerceFunnelEvent[]) {
  const orderedSteps: Array<{ key: EcommerceFunnelEvent['step']; label: string }> = [
    { key: 'storefront_view', label: 'Storefront Visits' },
    { key: 'product_view', label: 'Product Views' },
    { key: 'add_to_cart', label: 'Added to Cart' },
    { key: 'checkout_started', label: 'Checkout Initiated' },
    { key: 'checkout_submitted', label: 'Submitted to Commerce' },
  ];

  const counts = orderedSteps.map((s) => ({
    step: s.key,
    label: s.label,
    count: events.filter((e) => e.step === s.key).length,
  }));

  const topCount = Math.max(1, counts[0].count);
  const steps = counts.map((c, idx) => {
    const prevCount = idx === 0 ? c.count : Math.max(1, counts[idx - 1].count);
    const stepConversionPercent =
      idx === 0 ? 100 : Math.min(100, Math.round((c.count / prevCount) * 1000) / 10);
    const dropOffPercent = idx === 0 ? 0 : Math.max(0, Math.round((100 - stepConversionPercent) * 10) / 10);
    const overallConversionPercent = Math.min(100, Math.round((c.count / topCount) * 1000) / 10);
    return {
      ...c,
      stepConversionPercent,
      dropOffPercent,
      overallConversionPercent,
    };
  });

  const checkoutSubmittedValueINR = events
    .filter((e) => e.step === 'checkout_submitted')
    .reduce((sum, e) => sum + (e.valueINR || 0), 0);

  return {
    totalEvents: events.length,
    overallCheckoutConversionPercent: steps[steps.length - 1]?.overallConversionPercent || 0,
    cartToCheckoutPercent: steps[3]?.stepConversionPercent || 0,
    checkoutSubmittedValueINR,
    steps,
  };
}

// ---------------------------------------------------------------------------
// 6. SEO Schema.org JSON-LD Builder
// ---------------------------------------------------------------------------

export function buildProductJsonLd(params: {
  product: EcommerceCatalogItem;
  seo: EcommerceSeoConfig;
  currency: string;
}) {
  const { product, seo, currency } = params;
  const override = seo.productOverrides[product.id];
  const slug = override?.canonicalSlug || product.sku.toLowerCase();
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: override?.metaTitle || product.title,
    description: override?.metaDescription || product.description,
    sku: product.sku,
    category: product.category,
    url: `${seo.canonicalBaseUrl.replace(/\/+$/, '')}/products/${slug}`,
    offers: {
      '@type': 'Offer',
      priceCurrency: currency,
      price: product.priceINR,
      availability:
        product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: product.rating,
      reviewCount: product.reviewCount,
    },
  };
}

// ---------------------------------------------------------------------------
// 7. Subscription Policy Enforcement & Payment Retry Engine
// ---------------------------------------------------------------------------

export function computeNextBillingDate(
  fromIso: string,
  interval: EcommerceSubscriptionRecord['interval']
): string {
  const base = Number.isFinite(Date.parse(fromIso)) ? new Date(fromIso) : new Date();
  const next = new Date(base.getTime());
  if (interval === 'weekly') next.setUTCDate(next.getUTCDate() + 7);
  else if (interval === 'monthly') next.setUTCMonth(next.getUTCMonth() + 1);
  else if (interval === 'quarterly') next.setUTCMonth(next.getUTCMonth() + 3);
  else next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next.toISOString().slice(0, 10);
}

export function evaluateSubscriptionPolicyAction(params: {
  subscription: EcommerceSubscriptionRecord;
  action: 'pause' | 'resume' | 'cancel' | 'renew';
  pauseDays?: number;
  policy: EcommerceSubscriptionPolicy;
}): { allowed: boolean; error?: string; code?: string; note: string } {
  const { subscription, action, pauseDays = 14, policy } = params;
  if (action === 'pause') {
    if (!policy.allowSelfServicePause) {
      return {
        allowed: false,
        code: 'PAUSE_DISABLED_BY_POLICY',
        error: 'Subscription pausing is disabled under current renewal policy.',
        note: 'Policy blocked pause.',
      };
    }
    if (pauseDays > policy.maxPauseDays) {
      return {
        allowed: false,
        code: 'MAX_PAUSE_EXCEEDED',
        error: `Requested pause (${pauseDays}d) exceeds policy maximum of ${policy.maxPauseDays} days.`,
        note: 'Pause exceeded policy cap.',
      };
    }
    return { allowed: true, note: `Paused for ${pauseDays} days within ${policy.maxPauseDays}d policy cap.` };
  }

  if (action === 'cancel') {
    if (!policy.allowSelfServiceCancel) {
      return {
        allowed: false,
        code: 'CANCEL_REQUIRES_SUPPORT',
        error: 'Self-service cancellation is disabled by current policy.',
        note: 'Policy requires support cancellation.',
      };
    }
    return {
      allowed: true,
      note: policy.keepAccessUntilPeriodEnd
        ? `Scheduled cancellation at period end (${subscription.nextBillingDate}) with ${policy.cancellationNoticeDays}d notice policy.`
        : 'Immediate cancellation applied.',
    };
  }

  if (action === 'renew') {
    if (subscription.status === 'cancelled') {
      return {
        allowed: false,
        code: 'SUBSCRIPTION_CANCELLED',
        error: 'Cannot renew a cancelled subscription.',
        note: 'Cancelled subscriptions must be re-subscribed.',
      };
    }
    return { allowed: true, note: 'Renewal cycle billed successfully.' };
  }

  return { allowed: true, note: 'Subscription resumed to active billing.' };
}
