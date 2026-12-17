export interface EcommerceCatalogItemDto {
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
  relevanceScore?: number;
  matchedReasons?: string[];
  appliedMerchandisingRules?: string[];
}

export interface EcommerceNavigationItemDto {
  id: string;
  label: string;
  slot: 'header' | 'mega_menu' | 'footer';
  targetType: 'category' | 'collection' | 'page' | 'external';
  targetValue: string;
  order: number;
  visible: boolean;
  badgeText?: string;
}

export interface EcommerceSynonymGroupDto {
  id: string;
  canonicalTerm: string;
  synonyms: string[];
  active: boolean;
}

export interface EcommerceSearchTuningDto {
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
  synonyms: EcommerceSynonymGroupDto[];
}

export interface EcommerceMerchandisingRuleDto {
  id: string;
  name: string;
  ruleType: 'pin_sku' | 'boost_category' | 'bury_out_of_stock' | 'boost_tag';
  targetValue: string;
  weightDelta: number;
  active: boolean;
  scheduleLabel?: string;
}

export interface EcommerceConsentDto {
  essential: true;
  analytics: boolean;
  personalization: boolean;
  marketing: boolean;
  updatedAt: string;
}

export interface EcommerceAccessibilityDto {
  highContrastFocus: boolean;
  reducedMotionDefault: boolean;
  skipToContentEnabled: boolean;
  ariaLiveCartAnnouncements: boolean;
  minimumTouchTargetPx: number;
  altTextCompliancePercent: number;
}

export interface EcommerceLocalizationDto {
  defaultLocale: string;
  enabledLocales: Array<{ code: string; label: string; rtl?: boolean }>;
  defaultCurrency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CHF';
  enabledCurrencies: Array<'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CHF'>;
  exchangeRates: Record<string, number>;
}

export interface EcommerceSeoDto {
  metaTitleTemplate: string;
  defaultMetaDescription: string;
  canonicalBaseUrl: string;
  robotsPolicy: 'index,follow' | 'noindex,follow' | 'noindex,nofollow';
  ogSiteName: string;
  sitemapEnabled: boolean;
  structuredDataEnabled: boolean;
  productOverrides: Record<
    string,
    { metaTitle: string; metaDescription: string; canonicalSlug: string; keywords: string[] }
  >;
}

export interface EcommerceFulfillmentOptionDto {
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

export interface EcommerceAbExperimentDto {
  id: string;
  name: string;
  surface: 'landing_page' | 'checkout' | 'product_detail';
  status: 'draft' | 'running' | 'paused' | 'completed';
  trafficSplitPercent: number;
  primaryMetric: 'checkout_conversion' | 'add_to_cart_rate' | 'aov_inr';
  variantA: { name: string; description: string; impressions: number; conversions: number; revenueINR: number };
  variantB: { name: string; description: string; impressions: number; conversions: number; revenueINR: number };
  metrics: {
    conversionRateA: number;
    conversionRateB: number;
    relativeLiftPercent: number;
    confidencePercent: number;
    winningVariant: 'A' | 'B' | 'inconclusive';
  };
}

export interface EcommerceFunnelAnalyticsDto {
  totalEvents: number;
  overallCheckoutConversionPercent: number;
  cartToCheckoutPercent: number;
  checkoutSubmittedValueINR: number;
  steps: Array<{
    step: string;
    label: string;
    count: number;
    stepConversionPercent: number;
    dropOffPercent: number;
    overallConversionPercent: number;
  }>;
}

export interface EcommerceCartRecoveryDto {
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

export interface EcommerceCheckoutDiagnosticDto {
  id: string;
  code: string;
  step: string;
  severity: 'warning' | 'error' | 'critical';
  message: string;
  sessionId: string;
  customerEmail?: string;
  cartValueINR: number;
  remediationHint: string;
  resolved: boolean;
  createdAt: string;
}

export interface EcommerceFraudSignalDto {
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

export interface EcommerceHeadlessTokenDto {
  id: string;
  label: string;
  prefix: string;
  scopes: string[];
  rateLimitRpm: number;
  active: boolean;
  createdAt: string;
  lastUsedAt?: string;
}

export interface EcommerceCdnConfigDto {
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
    scope: string;
    purgedBy: string;
    purgedAt: string;
    reason: string;
  }>;
}

export interface EcommerceSubscriptionPolicyDto {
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

export interface EcommerceSubscriptionDto {
  id: string;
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
    nextRetryAt?: string;
    retryLog: Array<{ attempt: number; attemptedAt: string; outcome: string; note: string }>;
  };
}

export interface EcommercePortalAddressDto {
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

export interface EcommerceReturnRequestDto {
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

export interface EcommerceOverviewSnapshot {
  tenantId: string;
  isolationContract: {
    serviceId: 'ecommerce';
    blueprintNumber: string;
    owns: string[];
    isolatedFrom: Array<{ domain: string; label: string; boundaryRule: string; eventHandoff: string }>;
  };
  kpis: {
    catalogProductCount: number;
    conversionRatePercent: number;
    abandonedCartValueINR: number;
    activeExperiments: number;
    unresolvedDiagnostics: number;
    blockedFraudCount: number;
    activeSubscriptions: number;
    retryingPayments: number;
    activeMrrINR: number;
    wishlistCount: number;
    savedCartCount: number;
  };
  storefrontConfig: {
    storefrontKicker: string;
    storefrontHeadline: string;
    storefrontSubheadline: string;
    announcementBanner: { enabled: boolean; text: string };
    checkout: {
      allowGuestCheckout: boolean;
      requirePhone: boolean;
      requireShippingPincode: boolean;
      enableOrderNotes: boolean;
      lowStockThreshold: number;
      primaryCtaLabel: string;
      allocationCtaLabel: string;
    };
    features: {
      enableWishlist: boolean;
      enableProductCustomizer: boolean;
      enableDutyEstimator: boolean;
      enableAuthenticityChecker: boolean;
      enableStorefrontBookingCta: boolean;
    };
  };
  catalog: EcommerceCatalogItemDto[];
  facets: {
    categories: Array<{ key: string; count: number }>;
    modalities: Array<{ key: string; count: number }>;
    priceBuckets: { under25k: number; from25kTo100k: number; over100k: number };
    availability: { inStock: number; outOfStock: number };
    attributes: Array<{ key: string; count: number }>;
  };
  navigation: EcommerceNavigationItemDto[];
  searchTuning: EcommerceSearchTuningDto;
  merchandisingRules: EcommerceMerchandisingRuleDto[];
  consent: EcommerceConsentDto;
  accessibility: EcommerceAccessibilityDto;
  localization: EcommerceLocalizationDto;
  seo: EcommerceSeoDto;
  seoJsonLdPreview: Record<string, unknown> | null;
  fulfillmentOptions: EcommerceFulfillmentOptionDto[];
  wishlistIds: string[];
  savedCartItems: Array<{ productId: string; title: string; quantity: number; unitPriceINR: number }>;
  recommendations: {
    consentApplied: boolean;
    mode: string;
    explanation: string;
    items: Array<{
      productId: string;
      sku: string;
      title: string;
      category: string;
      priceINR: number;
      reason: string;
      personalized: boolean;
    }>;
  };
  abExperiments: EcommerceAbExperimentDto[];
  funnelAnalytics: EcommerceFunnelAnalyticsDto;
  cartRecoveries: EcommerceCartRecoveryDto[];
  checkoutDiagnostics: EcommerceCheckoutDiagnosticDto[];
  fraudSignals: EcommerceFraudSignalDto[];
  headlessTokens: EcommerceHeadlessTokenDto[];
  cdnConfig: EcommerceCdnConfigDto;
  portalOrders: Array<{
    id: string;
    orderNumber: string;
    clientName: string;
    clientEmail: string;
    totalINR: number;
    status: string;
    createdAt: string;
  }>;
  portalInvoices: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    totalINR: number;
    status: string;
    issuedAt: string;
  }>;
  portalAddresses: EcommercePortalAddressDto[];
  portalReturns: EcommerceReturnRequestDto[];
  subscriptionPolicy: EcommerceSubscriptionPolicyDto;
  subscriptions: EcommerceSubscriptionDto[];
}
