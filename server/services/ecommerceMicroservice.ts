import crypto from 'crypto';
import { Router } from 'express';
import { persistence, type TenantScopedRecord } from '../persistence';
import { DEFAULT_PRODUCTS } from '../../src/data/defaultProducts';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  buildDefaultEcommerceConfig,
  type EcommerceStorefrontConfig,
} from '../microservices/ecommerce-storefront/controller';
import {
  buildConsentAwareRecommendations,
  buildProductJsonLd,
  computeFunnelAnalytics,
  computeNextBillingDate,
  evaluateBotAndFraudSignals,
  evaluateSubscriptionPolicyAction,
  searchAndFacetCatalog,
  summarizeAbExperiment,
  validateDeliveryAddress,
  type EcommerceAbExperiment,
  type EcommerceAccessibilitySettings,
  type EcommerceCartRecoveryRecord,
  type EcommerceCatalogItem,
  type EcommerceCdnConfig,
  type EcommerceCheckoutDiagnostic,
  type EcommerceConsentSettings,
  type EcommerceFraudSignalRecord,
  type EcommerceFulfillmentOption,
  type EcommerceFunnelEvent,
  type EcommerceHeadlessToken,
  type EcommerceLocalizationSettings,
  type EcommerceMerchandisingRule,
  type EcommerceNavigationItem,
  type EcommercePortalAddress,
  type EcommerceReturnRequest,
  type EcommerceSearchTuningConfig,
  type EcommerceSeoConfig,
  type EcommerceSubscriptionPolicy,
  type EcommerceSubscriptionRecord,
} from './ecommerceIntelligenceEngine';

/**
 * Isolated Ecommerce Microservice (`#04` — `/api/services/ecommerce/*`)
 *
 * Strict Domain Ownership & Isolation Guarantee:
 * - OWNS: Storefront Builder, Product Catalogue Display, Navigation, Faceted Search & Synonyms,
 *         Merchandising Rules, Product Comparison, Wishlists, Saved Carts & Recovery,
 *         Checkout Experience, Address Validation, Delivery/Pickup Options, Bot/Fraud Signals,
 *         Checkout Diagnostics, Customer Portal (Orders/Invoices/Addresses/Returns),
 *         SEO & JSON-LD, Localization, Accessibility & Consent, Consent-Gated Recommendations,
 *         A/B Testing, Funnel Analytics, Headless Storefront APIs, CDN/Caching, and
 *         Subscriptions + Renewal/Pause/Cancel Policies + Payment Retry Management.
 * - ISOLATED FROM COMMERCE (#01): Ecommerce never mutates authoritative Commerce orders,
 *         settlement ledgers, or pricing authority tables directly; checkout submissions
 *         hand off strictly via `crossModuleEventBus` (`ecommerce.checkout.submitted` -> `commerce`).
 */

export const ECOMMERCE_ISOLATION_CONTRACT = {
  serviceId: 'ecommerce' as const,
  blueprintNumber: '04',
  owns: [
    'Storefront Builder, Navigation, Localization, SEO & Accessibility/Consent',
    'Synonym-Tuned Faceted Search, Merchandising Rules, Comparison, Wishlists & Saved Carts',
    'Checkout Experience, Address Validation, Fulfillment/Pickup, Fraud Signals & Customer Portal',
    'A/B Testing, Funnel Analytics, Headless APIs, CDN Caching & Subscriptions/Payment Retries',
  ],
  isolatedFrom: [
    {
      domain: 'commerce',
      label: 'Commerce Engine (#01)',
      boundaryRule:
        'Commerce owns authoritative cart pricing, promotions, and order orchestration. Ecommerce hands off verified checkout sessions via Event Bus.',
      eventHandoff: 'ecommerce.checkout.submitted',
    },
    {
      domain: 'crm',
      label: 'CRM Customer Relationship Management (#02)',
      boundaryRule:
        'Ecommerce respects customer consent controls locally and never directly overwrites CRM account/contact records.',
      eventHandoff: 'ecommerce.cart.abandoned',
    },
  ],
};

interface EcommerceOpsEnvelope extends TenantScopedRecord {
  kind:
    | 'navigation'
    | 'search_tuning'
    | 'merchandising'
    | 'consent'
    | 'accessibility'
    | 'localization'
    | 'seo'
    | 'fulfillment'
    | 'ab_experiment'
    | 'funnel_event'
    | 'cart_recovery'
    | 'checkout_diagnostic'
    | 'fraud_signal'
    | 'headless_token'
    | 'cdn_config'
    | 'portal_address'
    | 'portal_return'
    | 'subscription_policy';
  payload: unknown;
}

// ---------------------------------------------------------------------------
// Bucket Helpers
// ---------------------------------------------------------------------------

function listOpsByKind<T>(tenantId: string, kind: EcommerceOpsEnvelope['kind']): T[] {
  return persistence
    .listByTenant<EcommerceOpsEnvelope>('ecommerceOperations', tenantId)
    .filter((r) => r.kind === kind)
    .map((r) => r.payload as T);
}

function getSingletonOp<T>(tenantId: string, kind: EcommerceOpsEnvelope['kind']): T | null {
  const rec = persistence.getInTenant<EcommerceOpsEnvelope>(
    'ecommerceOperations',
    tenantId,
    `ecom-op-${tenantId}-${kind}`
  );
  return rec ? (rec.payload as T) : null;
}

function upsertSingletonOp<T>(tenantId: string, kind: EcommerceOpsEnvelope['kind'], payload: T): T {
  persistence.upsertInTenant('ecommerceOperations', {
    id: `ecom-op-${tenantId}-${kind}`,
    tenantId,
    kind,
    payload,
    updatedAt: new Date().toISOString(),
  });
  return payload;
}

function upsertListOp<T extends { id: string }>(
  tenantId: string,
  kind: EcommerceOpsEnvelope['kind'],
  item: T
): T {
  persistence.upsertInTenant('ecommerceOperations', {
    id: item.id,
    tenantId,
    kind,
    payload: item,
    updatedAt: new Date().toISOString(),
  });
  return item;
}

function deleteOp(tenantId: string, id: string): boolean {
  return persistence.deleteInTenant('ecommerceOperations', tenantId, id);
}

function getOrInitStorefrontConfig(tenantId: string): EcommerceStorefrontConfig {
  const existing = persistence.getInTenant<EcommerceStorefrontConfig>(
    'ecommerceConfigs',
    tenantId,
    `ecom-cfg-${tenantId}`
  );
  if (existing) return existing;
  const fresh = buildDefaultEcommerceConfig(tenantId);
  persistence.upsertInTenant('ecommerceConfigs', fresh);
  return fresh;
}

export function getMergedEcommerceCatalog(): EcommerceCatalogItem[] {
  const liveCatalog = persistence.listCatalogItems();
  const baseItems: EcommerceCatalogItem[] = DEFAULT_PRODUCTS.map((p, idx) => {
    const live = liveCatalog.find((c) => c.id === p.id || c.sku === p.sku);
    const priceINR = live ? live.unitPriceINR : p.price;
    const stock = live ? live.stock : p.stock;
    return {
      id: p.id,
      sku: p.sku,
      title: p.title,
      subtitle: p.subtitle,
      category: p.category,
      modality: p.modality,
      priceINR,
      stock,
      description: p.description,
      leadTime: p.leadTime,
      attributes: p.attributes || {},
      variants: [
        { id: `${p.id}-std`, label: 'Standard Commercial', priceDeltaINR: 0, stock },
        { id: `${p.id}-pro`, label: 'Pro Multi-Branch', priceDeltaINR: Math.round(priceINR * 0.2), stock: Math.max(1, stock) },
        { id: `${p.id}-ent`, label: 'Enterprise Dedicated', priceDeltaINR: Math.round(priceINR * 0.45), stock: Math.max(1, Math.floor(stock / 2) + 1) },
      ],
      rating: Number((4.5 + ((idx % 5) * 0.1)).toFixed(1)),
      reviewCount: 18 + idx * 9,
      subscriptionEligible: p.category === 'saas_cluster' || p.category === 'services' || idx % 2 === 0,
      tags: [
        p.category,
        p.modality,
        stock <= 5 ? 'limited_stock' : 'ready_to_ship',
        idx < 2 ? 'featured' : 'catalog',
      ],
    };
  });
  return baseItems;
}

// ---------------------------------------------------------------------------
// Seed Initializer (Idempotent per Tenant)
// ---------------------------------------------------------------------------

function ensureSeededEcommerceData(tenantId: string): void {
  getOrInitStorefrontConfig(tenantId);
  if (getSingletonOp<EcommerceSearchTuningConfig>(tenantId, 'search_tuning')) {
    return;
  }

  const now = new Date().toISOString();
  const isoAgo = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3600000).toISOString();
  const catalog = getMergedEcommerceCatalog();
  const firstProd = catalog[0];
  const secondProd = catalog[1] || firstProd;
  const thirdProd = catalog[2] || firstProd;

  // 1. Navigation Items
  const seedNav: EcommerceNavigationItem[] = [
    { id: `ecom-nav-${tenantId}-1`, label: 'Featured Showcase', slot: 'header', targetType: 'collection', targetValue: 'boutique', order: 1, visible: true },
    { id: `ecom-nav-${tenantId}-2`, label: 'Hardware & Devices', slot: 'header', targetType: 'category', targetValue: 'horology', order: 2, visible: true },
    { id: `ecom-nav-${tenantId}-3`, label: 'Cloud & SaaS Suites', slot: 'header', targetType: 'category', targetValue: 'saas_cluster', order: 3, visible: true, badgeText: 'Recurring' },
    { id: `ecom-nav-${tenantId}-4`, label: 'Advisory Retainers', slot: 'mega_menu', targetType: 'category', targetValue: 'services', order: 4, visible: true },
    { id: `ecom-nav-${tenantId}-5`, label: 'Returns & Warranty Policy', slot: 'footer', targetType: 'page', targetValue: '/returns', order: 5, visible: true },
  ];
  seedNav.forEach((n) => upsertListOp(tenantId, 'navigation', n));

  // 2. Search Relevance Tuning & Synonyms
  upsertSingletonOp<EcommerceSearchTuningConfig>(tenantId, 'search_tuning', {
    weights: {
      titleExact: 120,
      titlePartial: 55,
      skuMatch: 95,
      categoryMatch: 35,
      attributeMatch: 25,
      descriptionMatch: 15,
      inStockBonus: 20,
    },
    fuzzyMinTokenLength: 3,
    synonymExpansionEnabled: true,
    synonyms: [
      { id: 'syn-1', canonicalTerm: 'horology', synonyms: ['watch', 'timepiece', 'chronograph', 'hardware'], active: true },
      { id: 'syn-2', canonicalTerm: 'saas_cluster', synonyms: ['software', 'cloud', 'erp', 'subscription', 'suite'], active: true },
      { id: 'syn-3', canonicalTerm: 'services', synonyms: ['advisory', 'retainer', 'consulting', 'onboarding'], active: true },
      { id: 'syn-4', canonicalTerm: 'real_estate', synonyms: ['turnkey', 'enterprise', 'infrastructure', 'facility'], active: true },
    ],
  });

  // 3. Merchandising Rules
  const seedMerch: EcommerceMerchandisingRule[] = [
    {
      id: `ecom-merch-${tenantId}-1`,
      name: 'Pin Flagship SKU to Top Slot',
      ruleType: 'pin_sku',
      targetValue: firstProd?.sku || 'SZ-001',
      weightDelta: 550,
      active: true,
      scheduleLabel: 'Always On',
    },
    {
      id: `ecom-merch-${tenantId}-2`,
      name: 'Boost Recurring SaaS Suites',
      ruleType: 'boost_category',
      targetValue: 'saas_cluster',
      weightDelta: 85,
      active: true,
      scheduleLabel: 'Q4 Growth Push',
    },
    {
      id: `ecom-merch-${tenantId}-3`,
      name: 'Bury Out-of-Stock Items',
      ruleType: 'bury_out_of_stock',
      targetValue: 'stock:0',
      weightDelta: 300,
      active: true,
      scheduleLabel: 'Continuous Inventory Hygiene',
    },
  ];
  seedMerch.forEach((m) => upsertListOp(tenantId, 'merchandising', m));

  // 4. Consent & Accessibility
  upsertSingletonOp<EcommerceConsentSettings>(tenantId, 'consent', {
    essential: true,
    analytics: true,
    personalization: true,
    marketing: false,
    updatedAt: now,
  });

  upsertSingletonOp<EcommerceAccessibilitySettings>(tenantId, 'accessibility', {
    highContrastFocus: true,
    reducedMotionDefault: false,
    skipToContentEnabled: true,
    ariaLiveCartAnnouncements: true,
    minimumTouchTargetPx: 44,
    altTextCompliancePercent: 100,
  });

  // 5. Localization
  upsertSingletonOp<EcommerceLocalizationSettings>(tenantId, 'localization', {
    defaultLocale: 'en-IN',
    enabledLocales: [
      { code: 'en-IN', label: 'English (India)' },
      { code: 'hi-IN', label: 'Hindi (हिन्दी)' },
      { code: 'ta-IN', label: 'Tamil (தமிழ்)' },
      { code: 'en-US', label: 'English (United States)' },
      { code: 'de-DE', label: 'Deutsch (DACH)' },
      { code: 'ar-AE', label: 'Arabic (UAE)', rtl: true },
    ],
    defaultCurrency: 'INR',
    enabledCurrencies: ['INR', 'USD', 'EUR', 'GBP', 'AED', 'CHF'],
    exchangeRates: { INR: 1, USD: 0.0118, EUR: 0.0109, GBP: 0.0093, AED: 0.0433, CHF: 0.0104 },
  });

  // 6. SEO Management
  upsertSingletonOp<EcommerceSeoConfig>(tenantId, 'seo', {
    metaTitleTemplate: '{{productTitle}} | Succezo Digital Storefront',
    defaultMetaDescription:
      'Discover enterprise hardware, SaaS subscriptions, and advisory retainers with live inventory, GST invoicing, and self-service fulfillment.',
    canonicalBaseUrl: 'https://store.succezo.in',
    robotsPolicy: 'index,follow',
    ogSiteName: 'Succezo Commerce Storefront',
    sitemapEnabled: true,
    structuredDataEnabled: true,
    productOverrides: firstProd
      ? {
          [firstProd.id]: {
            metaTitle: `${firstProd.title} — Direct Official Allocation`,
            metaDescription: firstProd.description.slice(0, 155),
            canonicalSlug: firstProd.sku.toLowerCase(),
            keywords: [firstProd.category, firstProd.sku, 'official store', 'enterprise'],
          },
        }
      : {},
  });

  // 7. Delivery & Pickup Fulfillment Options
  const seedFulfillment: EcommerceFulfillmentOption[] = [
    {
      id: `ecom-ful-${tenantId}-1`,
      code: 'STD_COURIER',
      label: 'Standard Tracked Courier',
      mode: 'delivery',
      carrierOrHub: 'BlueDart / Delhivery Surface',
      etaDaysLabel: '3–5 business days',
      feeINR: 499,
      freeOverINR: 25000,
      enabled: true,
    },
    {
      id: `ecom-ful-${tenantId}-2`,
      code: 'EXP_INSURED',
      label: 'Express Insured Air Delivery',
      mode: 'delivery',
      carrierOrHub: 'DHL / BlueDart Air Priority',
      etaDaysLabel: '1–2 business days',
      feeINR: 1499,
      freeOverINR: 100000,
      enabled: true,
    },
    {
      id: `ecom-ful-${tenantId}-3`,
      code: 'HUB_BLR',
      label: 'Bengaluru Experience Hub Pickup',
      mode: 'pickup',
      carrierOrHub: 'Indiranagar 100ft Rd Flagship Hub',
      etaDaysLabel: 'Ready in 2 hours',
      feeINR: 0,
      freeOverINR: 0,
      pickupAddress: 'MG Road · Indiranagar Business Corridor, Bengaluru 560038',
      enabled: true,
    },
    {
      id: `ecom-ful-${tenantId}-4`,
      code: 'HUB_BOM',
      label: 'Mumbai BKC Vault Pickup',
      mode: 'pickup',
      carrierOrHub: 'BKC Tower B Concierge Desk',
      etaDaysLabel: 'Same-day pickup',
      feeINR: 0,
      freeOverINR: 0,
      pickupAddress: 'Bandra Kurla Complex, Tower B, Mumbai 400051',
      enabled: true,
    },
  ];
  seedFulfillment.forEach((f) => upsertListOp(tenantId, 'fulfillment', f));

  // 8. A/B Experiments (Landing Page & Checkout)
  const seedExps: EcommerceAbExperiment[] = [
    {
      id: `ecom-exp-${tenantId}-1`,
      name: 'Hero Value Prop & Instant Spec Comparison CTA',
      surface: 'landing_page',
      status: 'running',
      trafficSplitPercent: 50,
      primaryMetric: 'add_to_cart_rate',
      variantA: {
        name: 'Control — Classic Grid Hero',
        description: 'Standard hero banner with Explore Catalog CTA',
        impressions: 1240,
        conversions: 118,
        revenueINR: 4820000,
      },
      variantB: {
        name: 'Variant B — Split Hero + Compare Strip',
        description: 'Editorial split hero with instant side-by-side comparison trigger',
        impressions: 1265,
        conversions: 159,
        revenueINR: 6490000,
      },
      createdAt: isoAgo(168),
      updatedAt: isoAgo(4),
    },
    {
      id: `ecom-exp-${tenantId}-2`,
      name: 'Single-Page Checkout vs 2-Step Address Verification',
      surface: 'checkout',
      status: 'running',
      trafficSplitPercent: 50,
      primaryMetric: 'checkout_conversion',
      variantA: {
        name: 'Control — 2-Step Checkout',
        description: 'Separate shipping and payment review screens',
        impressions: 420,
        conversions: 158,
        revenueINR: 7940000,
      },
      variantB: {
        name: 'Variant B — Unified Express Checkout',
        description: 'Inline PIN validation + pickup toggle + one-click payment summary',
        impressions: 435,
        conversions: 196,
        revenueINR: 9850000,
      },
      createdAt: isoAgo(120),
      updatedAt: isoAgo(2),
    },
  ];
  seedExps.forEach((e) => upsertListOp(tenantId, 'ab_experiment', e));

  // 9. Funnel Events (realistic multi-stage funnel)
  const funnelCounts: Array<{ step: EcommerceFunnelEvent['step']; count: number }> = [
    { step: 'storefront_view', count: 18 },
    { step: 'product_view', count: 13 },
    { step: 'add_to_cart', count: 8 },
    { step: 'checkout_started', count: 5 },
    { step: 'checkout_submitted', count: 3 },
  ];
  let fIdx = 1;
  for (const fc of funnelCounts) {
    for (let i = 0; i < fc.count; i++) {
      upsertListOp<EcommerceFunnelEvent>(tenantId, 'funnel_event', {
        id: `ecom-fnl-${tenantId}-${fIdx++}`,
        sessionId: `sess-seed-${(i % 18) + 1}`,
        step: fc.step,
        productId: firstProd?.id,
        valueINR: fc.step === 'checkout_submitted' ? (firstProd?.priceINR || 45000) : undefined,
        createdAt: isoAgo(36 - i),
      });
    }
  }

  // 10. Abandoned Cart Recovery Records
  const seedRecoveries: EcommerceCartRecoveryRecord[] = [
    {
      id: `ecom-rec-${tenantId}-1`,
      sessionId: 'sess-abn-401',
      customerEmail: 'procurement@coromandel-supplies.in',
      customerName: 'Kavitha Ramanathan',
      items: [
        {
          productId: firstProd?.id || 'prod-1',
          title: firstProd?.title || 'Flagship Unit',
          quantity: 2,
          unitPriceINR: firstProd?.priceINR || 45000,
        },
      ],
      cartValueINR: (firstProd?.priceINR || 45000) * 2,
      status: 'abandoned',
      recoveryToken: `RCV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      recoveryEmailCount: 0,
      lastActivityAt: isoAgo(5),
    },
    {
      id: `ecom-rec-${tenantId}-2`,
      sessionId: 'sess-abn-402',
      customerEmail: 'ops@malabar-coldchain.in',
      customerName: 'Siddharth Menon',
      items: [
        {
          productId: secondProd?.id || 'prod-2',
          title: secondProd?.title || 'Cloud Suite',
          quantity: 1,
          unitPriceINR: secondProd?.priceINR || 85000,
        },
      ],
      cartValueINR: secondProd?.priceINR || 85000,
      status: 'recovery_sent',
      recoveryToken: `RCV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      recoveryEmailCount: 1,
      lastActivityAt: isoAgo(14),
    },
  ];
  seedRecoveries.forEach((r) => upsertListOp(tenantId, 'cart_recovery', r));

  // 11. Checkout Diagnostics
  const seedDiags: EcommerceCheckoutDiagnostic[] = [
    {
      id: `ecom-diag-${tenantId}-1`,
      code: 'ADDRESS_INVALID',
      step: 'address',
      severity: 'warning',
      message: 'Submitted PIN code "040001" failed Indian 6-digit format validation (leading zero).',
      sessionId: 'sess-diag-101',
      customerEmail: 'buyer@deccan-tools.in',
      cartValueINR: 62000,
      remediationHint: 'Prompt customer to confirm 6-digit postal code via inline address lookup.',
      resolved: false,
      createdAt: isoAgo(7),
    },
    {
      id: `ecom-diag-${tenantId}-2`,
      code: 'PAYMENT_DECLINED',
      step: 'payment',
      severity: 'error',
      message: 'Corporate card 3DS challenge timed out on UPI/Card gateway.',
      sessionId: 'sess-diag-102',
      customerEmail: 'finance@sahyadri.in',
      cartValueINR: 185000,
      remediationHint: 'Offer NEFT/RTGS wire settlement or retry with fallback UPI intent.',
      resolved: false,
      createdAt: isoAgo(3),
    },
  ];
  seedDiags.forEach((d) => upsertListOp(tenantId, 'checkout_diagnostic', d));

  // 12. Fraud Signals
  const seedFraud: EcommerceFraudSignalRecord[] = [
    {
      id: `ecom-frd-${tenantId}-1`,
      sessionId: 'sess-bot-991',
      customerEmail: 'checkout@mailinator.com',
      ipAddress: '198.51.100.42',
      userAgent: 'HeadlessChrome/128.0 Puppeteer',
      orderValueINR: 340000,
      score: 98,
      tier: 'blocked',
      action: 'block',
      reasons: [
        'Automated / headless client User-Agent detected',
        'Disposable email domain (mailinator.com)',
        'High-value transaction (₹3,40,000)',
      ],
      createdAt: isoAgo(9),
    },
    {
      id: `ecom-frd-${tenantId}-2`,
      sessionId: 'sess-legit-204',
      customerEmail: 'rohit@vindhyaretail.in',
      ipAddress: '103.21.58.14',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36',
      orderValueINR: 48000,
      score: 5,
      tier: 'low',
      action: 'allow',
      reasons: ['Normal browser telemetry & clean velocity profile'],
      createdAt: isoAgo(2),
    },
  ];
  seedFraud.forEach((f) => upsertListOp(tenantId, 'fraud_signal', f));

  // 13. Headless Storefront Tokens & CDN Config
  upsertListOp<EcommerceHeadlessToken>(tenantId, 'headless_token', {
    id: `ecom-tok-${tenantId}-1`,
    label: 'Next.js Web Storefront Edge Key',
    prefix: 'sz_ecom_live_9a4f',
    scopes: ['catalog:read', 'navigation:read', 'seo:read', 'cart:write'],
    rateLimitRpm: 1200,
    active: true,
    createdAt: isoAgo(240),
    lastUsedAt: isoAgo(1),
  });

  upsertSingletonOp<EcommerceCdnConfig>(tenantId, 'cdn_config', {
    providerLabel: 'Cloudflare / Fastly Multi-Region Edge CDN',
    edgeCachingEnabled: true,
    catalogTtlSeconds: 300,
    pdpTtlSeconds: 600,
    navigationTtlSeconds: 900,
    staleWhileRevalidateSeconds: 120,
    cacheVersion: 1,
    lastPurgedAt: isoAgo(18),
    purgeHistory: [
      {
        id: `purge-${tenantId}-1`,
        scope: 'catalog',
        purgedBy: 'storefront-ops@succezo.in',
        purgedAt: isoAgo(18),
        reason: 'Refreshed seasonal merchandising pins',
      },
    ],
  });

  // 14. Customer Portal Saved Addresses & Returns
  const seedAddrs: EcommercePortalAddress[] = [
    {
      id: `ecom-addr-${tenantId}-1`,
      label: 'Bengaluru HQ Office',
      recipientName: 'Kavitha Ramanathan',
      line1: '42 Residency Road, 4th Floor, Prestige Enclave',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560025',
      country: 'IN',
      phone: '+91 98450 22190',
      isDefault: true,
      verified: true,
    },
    {
      id: `ecom-addr-${tenantId}-2`,
      label: 'Mumbai Distribution Depot',
      recipientName: 'Ananya Deshmukh',
      line1: 'Plot C-18, MIDC Andheri East',
      city: 'Mumbai',
      state: 'Maharashtra',
      postalCode: '400093',
      country: 'IN',
      phone: '+91 98201 88741',
      isDefault: false,
      verified: true,
    },
  ];
  seedAddrs.forEach((a) => upsertListOp(tenantId, 'portal_address', a));

  upsertListOp<EcommerceReturnRequest>(tenantId, 'portal_return', {
    id: `ecom-rma-${tenantId}-1`,
    rmaCode: 'RMA-8001',
    orderNumber: 'ORD-2026-1042',
    customerEmail: 'procurement@coromandel-supplies.in',
    itemTitle: thirdProd?.title || 'Commercial Accessory Kit',
    reason: 'Transit box dent — requesting unopened replacement unit',
    resolution: 'replacement',
    amountINR: thirdProd?.priceINR || 18000,
    status: 'approved',
    createdAt: isoAgo(48),
    updatedAt: isoAgo(24),
  });

  // 15. Subscription Policy & Recurring Subscriptions + Payment Retry
  upsertSingletonOp<EcommerceSubscriptionPolicy>(tenantId, 'subscription_policy', {
    gracePeriodDays: 7,
    maxPauseDays: 30,
    cancellationNoticeDays: 7,
    keepAccessUntilPeriodEnd: true,
    allowSelfServicePause: true,
    allowSelfServiceCancel: true,
    prorateUpgrades: true,
    dunningScheduleDays: [1, 3, 5, 7],
    maxPaymentRetries: 4,
    smartRetryEnabled: true,
  });

  const seedSubs: EcommerceSubscriptionRecord[] = [
    {
      id: `ecom-sub-${tenantId}-1`,
      tenantId,
      subscriptionCode: 'SUB-7001',
      customerName: 'Coromandel Industrial Supplies',
      customerEmail: 'billing@coromandel-supplies.in',
      productId: secondProd?.id || 'prod-saas-1',
      productTitle: secondProd?.title || 'Enterprise Cloud Suite',
      interval: 'monthly',
      amountINR: 45000,
      quantity: 1,
      status: 'active',
      billingCycleCount: 6,
      nextBillingDate: computeNextBillingDate(now, 'monthly'),
      paymentRetry: {
        dunningStatus: 'ok',
        failedAttempts: 0,
        maxAttempts: 4,
        retryLog: [],
      },
      createdAt: isoAgo(24 * 180),
      updatedAt: isoAgo(24),
    },
    {
      id: `ecom-sub-${tenantId}-2`,
      tenantId,
      subscriptionCode: 'SUB-7002',
      customerName: 'Vindhya Retail Ventures LLP',
      customerEmail: 'accounts@vindhyaretail.in',
      productId: thirdProd?.id || 'prod-svc-1',
      productTitle: thirdProd?.title || 'Quarterly Operations Retainer',
      interval: 'quarterly',
      amountINR: 75000,
      quantity: 1,
      status: 'past_due',
      billingCycleCount: 3,
      nextBillingDate: now.slice(0, 10),
      paymentRetry: {
        dunningStatus: 'retrying',
        failedAttempts: 1,
        maxAttempts: 4,
        lastFailureCode: 'INSUFFICIENT_FUNDS_AUTOPAY',
        lastFailureAt: isoAgo(12),
        nextRetryAt: new Date(Date.now() + 2 * 86400000).toISOString(),
        retryLog: [
          {
            attempt: 1,
            attemptedAt: isoAgo(12),
            outcome: 'failed',
            note: 'Auto-debit mandate declined (INSUFFICIENT_FUNDS_AUTOPAY); retry scheduled in 48h.',
          },
        ],
      },
      createdAt: isoAgo(24 * 270),
      updatedAt: isoAgo(12),
    },
  ];
  seedSubs.forEach((s) => persistence.upsertInTenant('ecommerceSubscriptions', s));
}

// ---------------------------------------------------------------------------
// Overview Snapshot Builder
// ---------------------------------------------------------------------------

export function getEcommerceOverviewSnapshot(tenantId: string, actorKey: string = 'operator') {
  ensureSeededEcommerceData(tenantId);
  const storefrontConfig = getOrInitStorefrontConfig(tenantId);
  const catalog = getMergedEcommerceCatalog();
  const navigation = listOpsByKind<EcommerceNavigationItem>(tenantId, 'navigation').sort(
    (a, b) => a.order - b.order
  );
  const searchTuning = getSingletonOp<EcommerceSearchTuningConfig>(tenantId, 'search_tuning')!;
  const merchandisingRules = listOpsByKind<EcommerceMerchandisingRule>(tenantId, 'merchandising');
  const consent = getSingletonOp<EcommerceConsentSettings>(tenantId, 'consent')!;
  const accessibility = getSingletonOp<EcommerceAccessibilitySettings>(tenantId, 'accessibility')!;
  const localization = getSingletonOp<EcommerceLocalizationSettings>(tenantId, 'localization')!;
  const seo = getSingletonOp<EcommerceSeoConfig>(tenantId, 'seo')!;
  const fulfillmentOptions = listOpsByKind<EcommerceFulfillmentOption>(tenantId, 'fulfillment');
  const abExperiments = listOpsByKind<EcommerceAbExperiment>(tenantId, 'ab_experiment').map(
    summarizeAbExperiment
  );
  const funnelEvents = listOpsByKind<EcommerceFunnelEvent>(tenantId, 'funnel_event');
  const funnelAnalytics = computeFunnelAnalytics(funnelEvents);
  const cartRecoveries = listOpsByKind<EcommerceCartRecoveryRecord>(tenantId, 'cart_recovery').sort(
    (a, b) => Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt)
  );
  const checkoutDiagnostics = listOpsByKind<EcommerceCheckoutDiagnostic>(
    tenantId,
    'checkout_diagnostic'
  ).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const fraudSignals = listOpsByKind<EcommerceFraudSignalRecord>(tenantId, 'fraud_signal').sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
  const headlessTokens = listOpsByKind<EcommerceHeadlessToken>(tenantId, 'headless_token');
  const cdnConfig = getSingletonOp<EcommerceCdnConfig>(tenantId, 'cdn_config')!;
  const portalAddresses = listOpsByKind<EcommercePortalAddress>(tenantId, 'portal_address');
  const portalReturns = listOpsByKind<EcommerceReturnRequest>(tenantId, 'portal_return').sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
  const subscriptionPolicy = getSingletonOp<EcommerceSubscriptionPolicy>(
    tenantId,
    'subscription_policy'
  )!;
  const subscriptions = persistence.listByTenant<EcommerceSubscriptionRecord>(
    'ecommerceSubscriptions',
    tenantId
  );

  // Shared wishlist & saved cart buckets with public storefront!
  const wishRec = persistence.getInTenant<{ id: string; tenantId: string; productIds: string[] }>(
    'ecommerceWishlists',
    tenantId,
    `wish-${tenantId}-${actorKey}`
  );
  const wishlistIds = Array.isArray(wishRec?.productIds) ? wishRec.productIds : [];

  const cartRec = persistence.getInTenant<{
    id: string;
    tenantId: string;
    items: Array<{ productId: string; title: string; quantity: number; unitPriceINR: number }>;
  }>('ecommerceSavedCarts', tenantId, `cart-${tenantId}-${actorKey}`);
  const savedCartItems = Array.isArray(cartRec?.items) ? cartRec.items : [];

  // Customer Portal Orders & Invoices (read-only projection from persisted tenant orders/invoices)
  const rawOrders = persistence.listByTenant<TenantScopedRecord>('orders', tenantId);
  const portalOrders =
    rawOrders.length > 0
      ? rawOrders.slice(0, 15).map((o) => ({
          id: o.id,
          orderNumber: String(o.orderNumber || o.id),
          clientName: String(o.clientName || 'Storefront Customer'),
          clientEmail: String(o.clientEmail || ''),
          totalINR: Number(o.total || o.totalINR || 0),
          status: String(o.status || 'confirmed'),
          createdAt: String(o.createdAt || new Date().toISOString()),
        }))
      : [
          {
            id: `portal-ord-${tenantId}-1`,
            orderNumber: 'ORD-2026-1042',
            clientName: 'Coromandel Industrial Supplies',
            clientEmail: 'procurement@coromandel-supplies.in',
            totalINR: (catalog[0]?.priceINR || 45000) * 2,
            status: 'fulfilled',
            createdAt: new Date(Date.now() - 5 * 86400000).toISOString(),
          },
        ];

  const rawInvoices = persistence.listByTenant<TenantScopedRecord>('invoices', tenantId);
  const portalInvoices =
    rawInvoices.length > 0
      ? rawInvoices.slice(0, 15).map((inv) => ({
          id: inv.id,
          invoiceNumber: String(inv.invoiceNumber || inv.id),
          customerName: String(inv.customerName || 'Storefront Customer'),
          totalINR: Number(inv.totalINR || inv.grandTotal || 0),
          status: String(inv.status || 'issued'),
          issuedAt: String(inv.issuedAt || inv.createdAt || new Date().toISOString()),
        }))
      : [
          {
            id: `portal-inv-${tenantId}-1`,
            invoiceNumber: 'INV-2026-4401',
            customerName: 'Coromandel Industrial Supplies',
            totalINR: (catalog[0]?.priceINR || 45000) * 2,
            status: 'paid',
            issuedAt: new Date(Date.now() - 5 * 86400000).toISOString(),
          },
        ];

  const recommendations = buildConsentAwareRecommendations({
    catalog,
    consent,
    wishlistIds,
    savedCartProductIds: savedCartItems.map((i) => i.productId),
  });

  const searchPreview = searchAndFacetCatalog({
    catalog,
    tuning: searchTuning,
    merchandisingRules,
  });

  const seoJsonLdPreview = catalog[0]
    ? buildProductJsonLd({
        product: catalog[0],
        seo,
        currency: localization.defaultCurrency,
      })
    : null;

  const activeMrrINR = subscriptions
    .filter((s) => s.status === 'active' || s.status === 'past_due')
    .reduce((sum, s) => {
      const monthlyFactor =
        s.interval === 'weekly'
          ? 4.33
          : s.interval === 'quarterly'
            ? 1 / 3
            : s.interval === 'annual'
              ? 1 / 12
              : 1;
      return sum + Math.round(s.amountINR * s.quantity * monthlyFactor);
    }, 0);

  return {
    isolationContract: ECOMMERCE_ISOLATION_CONTRACT,
    kpis: {
      catalogProductCount: catalog.length,
      conversionRatePercent: funnelAnalytics.overallCheckoutConversionPercent,
      abandonedCartValueINR: cartRecoveries
        .filter((c) => c.status === 'abandoned' || c.status === 'recovery_sent')
        .reduce((s, c) => s + c.cartValueINR, 0),
      activeExperiments: abExperiments.filter((e) => e.status === 'running').length,
      unresolvedDiagnostics: checkoutDiagnostics.filter((d) => !d.resolved).length,
      blockedFraudCount: fraudSignals.filter((f) => f.tier === 'blocked' || f.tier === 'high').length,
      activeSubscriptions: subscriptions.filter((s) => s.status === 'active').length,
      retryingPayments: subscriptions.filter((s) => s.paymentRetry.dunningStatus === 'retrying').length,
      activeMrrINR,
      wishlistCount: wishlistIds.length,
      savedCartCount: savedCartItems.length,
    },
    storefrontConfig,
    catalog: searchPreview.items,
    facets: searchPreview.facets,
    navigation,
    searchTuning,
    merchandisingRules,
    consent,
    accessibility,
    localization,
    seo,
    seoJsonLdPreview,
    fulfillmentOptions,
    wishlistIds,
    savedCartItems,
    recommendations,
    abExperiments,
    funnelAnalytics,
    cartRecoveries,
    checkoutDiagnostics,
    fraudSignals,
    headlessTokens,
    cdnConfig,
    portalOrders,
    portalInvoices,
    portalAddresses,
    portalReturns,
    subscriptionPolicy,
    subscriptions,
  };
}

// ---------------------------------------------------------------------------
// Express Sub-Router (`/api/services/ecommerce/*`)
// ---------------------------------------------------------------------------

export function attachEcommerceMicroserviceRoutes(router: Router): void {
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorKey = req.auth?.uid || 'operator';
    return res.json({
      ok: true,
      tenantId,
      ...getEcommerceOverviewSnapshot(tenantId, actorKey),
    });
  });

  // =========================================================================
  // Submodule 1: Storefront, Catalog, Navigation, Merchandising, SEO, i18n, A11y (`ecommerce.storefront`)
  // =========================================================================
  router.put('/storefront/config', requireModuleEntitlement('ecommerce', 'ecommerce.storefront'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const current = getOrInitStorefrontConfig(tenantId);
    const body = req.body || {};
    const updated: EcommerceStorefrontConfig = {
      ...current,
      storefrontKicker:
        typeof body.storefrontKicker === 'string' && body.storefrontKicker.trim()
          ? body.storefrontKicker.trim()
          : current.storefrontKicker,
      storefrontHeadline:
        typeof body.storefrontHeadline === 'string' && body.storefrontHeadline.trim()
          ? body.storefrontHeadline.trim()
          : current.storefrontHeadline,
      storefrontSubheadline:
        typeof body.storefrontSubheadline === 'string'
          ? body.storefrontSubheadline.trim()
          : current.storefrontSubheadline,
      announcementBanner: {
        enabled:
          typeof body.announcementBanner?.enabled === 'boolean'
            ? body.announcementBanner.enabled
            : current.announcementBanner.enabled,
        text:
          typeof body.announcementBanner?.text === 'string'
            ? body.announcementBanner.text.trim()
            : current.announcementBanner.text,
      },
      checkout: {
        ...current.checkout,
        ...(body.checkout && typeof body.checkout === 'object' ? body.checkout : {}),
      },
      features: {
        ...current.features,
        ...(body.features && typeof body.features === 'object' ? body.features : {}),
      },
      updatedBy: req.auth?.email || req.auth?.uid || 'operator',
      updatedAt: new Date().toISOString(),
    };
    persistence.upsertInTenant('ecommerceConfigs', updated);
    return res.json({ ok: true, config: updated });
  });

  router.post('/storefront/navigation', requireModuleEntitlement('ecommerce', 'ecommerce.storefront'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const body = req.body || {};
    const label = String(body.label || '').trim();
    if (!label) return res.status(400).json({ error: 'Navigation label is required.' });
    const existing = listOpsByKind<EcommerceNavigationItem>(tenantId, 'navigation');
    const item: EcommerceNavigationItem = {
      id: `ecom-nav-${crypto.randomBytes(4).toString('hex')}`,
      label,
      slot: body.slot === 'mega_menu' || body.slot === 'footer' ? body.slot : 'header',
      targetType: ['category', 'collection', 'page', 'external'].includes(body.targetType)
        ? body.targetType
        : 'category',
      targetValue: String(body.targetValue || 'all').trim(),
      order: Number(body.order) || existing.length + 1,
      visible: body.visible !== false,
      badgeText: typeof body.badgeText === 'string' && body.badgeText.trim() ? body.badgeText.trim() : undefined,
    };
    upsertListOp(tenantId, 'navigation', item);
    return res.status(201).json({ ok: true, item });
  });

  router.delete('/storefront/navigation/:navId', requireModuleEntitlement('ecommerce', 'ecommerce.storefront'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    deleteOp(tenantId, String(req.params.navId || ''));
    return res.json({ ok: true, deletedId: req.params.navId });
  });

  router.post('/storefront/merchandising', requireModuleEntitlement('ecommerce', 'ecommerce.storefront'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const targetValue = String(body.targetValue || '').trim();
    if (!name || !targetValue) {
      return res.status(400).json({ error: 'Merchandising rule name and targetValue are required.' });
    }
    const rule: EcommerceMerchandisingRule = {
      id: `ecom-merch-${crypto.randomBytes(4).toString('hex')}`,
      name,
      ruleType: ['pin_sku', 'boost_category', 'bury_out_of_stock', 'boost_tag'].includes(body.ruleType)
        ? body.ruleType
        : 'boost_category',
      targetValue,
      weightDelta: Number(body.weightDelta) || 100,
      active: body.active !== false,
      scheduleLabel: String(body.scheduleLabel || 'Active Campaign').trim(),
    };
    upsertListOp(tenantId, 'merchandising', rule);
    return res.status(201).json({ ok: true, rule });
  });

  router.patch('/storefront/merchandising/:ruleId', requireModuleEntitlement('ecommerce', 'ecommerce.storefront'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const rules = listOpsByKind<EcommerceMerchandisingRule>(tenantId, 'merchandising');
    const existing = rules.find((r) => r.id === req.params.ruleId);
    if (!existing) return res.status(404).json({ error: 'Merchandising rule not found.' });
    const updated: EcommerceMerchandisingRule = {
      ...existing,
      active: typeof req.body?.active === 'boolean' ? req.body.active : existing.active,
      weightDelta:
        typeof req.body?.weightDelta === 'number' ? req.body.weightDelta : existing.weightDelta,
    };
    upsertListOp(tenantId, 'merchandising', updated);
    return res.json({ ok: true, rule: updated });
  });

  router.delete('/storefront/merchandising/:ruleId', requireModuleEntitlement('ecommerce', 'ecommerce.storefront'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    deleteOp(tenantId, String(req.params.ruleId || ''));
    return res.json({ ok: true, deletedId: req.params.ruleId });
  });

  router.put('/storefront/seo', requireModuleEntitlement('ecommerce', 'ecommerce.storefront'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const current = getSingletonOp<EcommerceSeoConfig>(tenantId, 'seo')!;
    const body = req.body || {};
    const updated: EcommerceSeoConfig = {
      ...current,
      metaTitleTemplate:
        typeof body.metaTitleTemplate === 'string' && body.metaTitleTemplate.trim()
          ? body.metaTitleTemplate.trim()
          : current.metaTitleTemplate,
      defaultMetaDescription:
        typeof body.defaultMetaDescription === 'string'
          ? body.defaultMetaDescription.trim()
          : current.defaultMetaDescription,
      canonicalBaseUrl:
        typeof body.canonicalBaseUrl === 'string' && body.canonicalBaseUrl.trim()
          ? body.canonicalBaseUrl.trim()
          : current.canonicalBaseUrl,
      robotsPolicy: ['index,follow', 'noindex,follow', 'noindex,nofollow'].includes(body.robotsPolicy)
        ? body.robotsPolicy
        : current.robotsPolicy,
      ogSiteName:
        typeof body.ogSiteName === 'string' && body.ogSiteName.trim()
          ? body.ogSiteName.trim()
          : current.ogSiteName,
      sitemapEnabled:
        typeof body.sitemapEnabled === 'boolean' ? body.sitemapEnabled : current.sitemapEnabled,
      structuredDataEnabled:
        typeof body.structuredDataEnabled === 'boolean'
          ? body.structuredDataEnabled
          : current.structuredDataEnabled,
      productOverrides:
        body.productOverrides && typeof body.productOverrides === 'object'
          ? { ...current.productOverrides, ...body.productOverrides }
          : current.productOverrides,
    };
    upsertSingletonOp(tenantId, 'seo', updated);
    const catalog = getMergedEcommerceCatalog();
    const loc = getSingletonOp<EcommerceLocalizationSettings>(tenantId, 'localization')!;
    const jsonLdPreview = catalog[0]
      ? buildProductJsonLd({ product: catalog[0], seo: updated, currency: loc.defaultCurrency })
      : null;
    return res.json({ ok: true, seo: updated, jsonLdPreview });
  });

  router.put('/storefront/localization', requireModuleEntitlement('ecommerce', 'ecommerce.storefront'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const current = getSingletonOp<EcommerceLocalizationSettings>(tenantId, 'localization')!;
    const body = req.body || {};
    const validCurrencies = new Set(['INR', 'USD', 'EUR', 'GBP', 'AED', 'CHF']);
    const updated: EcommerceLocalizationSettings = {
      ...current,
      defaultLocale:
        typeof body.defaultLocale === 'string' && body.defaultLocale.trim()
          ? body.defaultLocale.trim()
          : current.defaultLocale,
      defaultCurrency: validCurrencies.has(body.defaultCurrency)
        ? body.defaultCurrency
        : current.defaultCurrency,
      enabledCurrencies: Array.isArray(body.enabledCurrencies)
        ? body.enabledCurrencies.filter((c: string) => validCurrencies.has(c))
        : current.enabledCurrencies,
      enabledLocales: Array.isArray(body.enabledLocales) && body.enabledLocales.length > 0
        ? body.enabledLocales
        : current.enabledLocales,
    };
    upsertSingletonOp(tenantId, 'localization', updated);

    // Keep public storefront config defaultCurrency & enabledCurrencies synced
    const cfg = getOrInitStorefrontConfig(tenantId);
    persistence.upsertInTenant('ecommerceConfigs', {
      ...cfg,
      defaultCurrency: updated.defaultCurrency,
      enabledCurrencies: updated.enabledCurrencies.length > 0 ? updated.enabledCurrencies : ['INR'],
      updatedAt: new Date().toISOString(),
    });

    return res.json({ ok: true, localization: updated });
  });

  router.put(
    '/storefront/accessibility-consent',
    requireModuleEntitlement('ecommerce', 'ecommerce.storefront'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const curA11y = getSingletonOp<EcommerceAccessibilitySettings>(tenantId, 'accessibility')!;
      const curConsent = getSingletonOp<EcommerceConsentSettings>(tenantId, 'consent')!;
      const body = req.body || {};

      const nextA11y: EcommerceAccessibilitySettings = {
        ...curA11y,
        ...(body.accessibility && typeof body.accessibility === 'object' ? body.accessibility : {}),
      };
      const nextConsent: EcommerceConsentSettings = {
        essential: true,
        analytics:
          typeof body.consent?.analytics === 'boolean' ? body.consent.analytics : curConsent.analytics,
        personalization:
          typeof body.consent?.personalization === 'boolean'
            ? body.consent.personalization
            : curConsent.personalization,
        marketing:
          typeof body.consent?.marketing === 'boolean' ? body.consent.marketing : curConsent.marketing,
        updatedAt: new Date().toISOString(),
      };
      upsertSingletonOp(tenantId, 'accessibility', nextA11y);
      upsertSingletonOp(tenantId, 'consent', nextConsent);

      const recommendations = buildConsentAwareRecommendations({
        catalog: getMergedEcommerceCatalog(),
        consent: nextConsent,
        wishlistIds: [],
        savedCartProductIds: [],
      });

      return res.json({
        ok: true,
        accessibility: nextA11y,
        consent: nextConsent,
        recommendations,
      });
    }
  );

  // =========================================================================
  // Submodule 2: Faceted Search, Tuning/Synonyms, Compare, Wishlist, Saved Cart & Recovery (`ecommerce.discovery`)
  // =========================================================================
  router.get('/discovery/search', requireModuleEntitlement('ecommerce', 'ecommerce.discovery'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const catalog = getMergedEcommerceCatalog();
    const tuning = getSingletonOp<EcommerceSearchTuningConfig>(tenantId, 'search_tuning')!;
    const merchandisingRules = listOpsByKind<EcommerceMerchandisingRule>(tenantId, 'merchandising');

    const result = searchAndFacetCatalog({
      catalog,
      query: typeof req.query.q === 'string' ? req.query.q : '',
      category: typeof req.query.category === 'string' ? req.query.category : 'all',
      modality: typeof req.query.modality === 'string' ? req.query.modality : 'all',
      minPriceINR: req.query.minPrice ? Number(req.query.minPrice) : undefined,
      maxPriceINR: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
      inStockOnly: req.query.inStockOnly === 'true',
      attributeFilter: typeof req.query.attribute === 'string' ? req.query.attribute : '',
      sort: (['relevance', 'price_asc', 'price_desc', 'rating_desc'].includes(String(req.query.sort))
        ? String(req.query.sort)
        : 'relevance') as any,
      tuning,
      merchandisingRules,
    });

    return res.json({ ok: true, ...result });
  });

  router.put('/discovery/search-tuning', requireModuleEntitlement('ecommerce', 'ecommerce.discovery'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const current = getSingletonOp<EcommerceSearchTuningConfig>(tenantId, 'search_tuning')!;
    const body = req.body || {};
    const updated: EcommerceSearchTuningConfig = {
      weights: {
        ...current.weights,
        ...(body.weights && typeof body.weights === 'object' ? body.weights : {}),
      },
      fuzzyMinTokenLength: Number(body.fuzzyMinTokenLength) || current.fuzzyMinTokenLength,
      synonymExpansionEnabled:
        typeof body.synonymExpansionEnabled === 'boolean'
          ? body.synonymExpansionEnabled
          : current.synonymExpansionEnabled,
      synonyms: Array.isArray(body.synonyms) ? body.synonyms : current.synonyms,
    };
    upsertSingletonOp(tenantId, 'search_tuning', updated);
    return res.json({ ok: true, searchTuning: updated });
  });

  router.post('/discovery/compare', requireModuleEntitlement('ecommerce', 'ecommerce.discovery'), (req, res) => {
    const catalog = getMergedEcommerceCatalog();
    const productIds: string[] = Array.isArray(req.body?.productIds)
      ? req.body.productIds.map((id: unknown) => String(id)).slice(0, 4)
      : [];
    const products: EcommerceCatalogItem[] = productIds
      .map((id: string) => catalog.find((p) => p.id === id || p.sku === id))
      .filter((p): p is EcommerceCatalogItem => Boolean(p));

    if (products.length < 2) {
      return res.status(400).json({ error: 'Select at least 2 valid products to compare.' });
    }

    const attrKeys: string[] = Array.from(
      new Set(products.flatMap((p) => Object.keys(p.attributes || {})))
    );
    const rows = [
      { metric: 'Price (INR)', values: products.map((p) => `₹${p.priceINR.toLocaleString('en-IN')}`) },
      { metric: 'Category', values: products.map((p) => p.category) },
      { metric: 'Stock Available', values: products.map((p) => `${p.stock} units`) },
      { metric: 'Lead Time', values: products.map((p) => p.leadTime) },
      { metric: 'Rating', values: products.map((p) => `${p.rating}/5 (${p.reviewCount})`) },
      { metric: 'Subscription Eligible', values: products.map((p) => (p.subscriptionEligible ? 'Yes' : 'One-Time')) },
      ...attrKeys.map((k: string) => ({
        metric: k,
        values: products.map((p) => p.attributes[k] || '—'),
      })),
    ];

    return res.json({ ok: true, products, comparisonRows: rows });
  });

  router.post('/discovery/wishlist/toggle', requireModuleEntitlement('ecommerce', 'ecommerce.discovery'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorKey = req.auth?.uid || 'operator';
    const productId = String(req.body?.productId || '').trim();
    if (!productId) return res.status(400).json({ error: 'productId is required.' });

    const id = `wish-${tenantId}-${actorKey}`;
    const existing = persistence.getInTenant<{ id: string; tenantId: string; productIds: string[] }>(
      'ecommerceWishlists',
      tenantId,
      id
    );
    const set = new Set(existing?.productIds || []);
    if (set.has(productId)) set.delete(productId);
    else set.add(productId);
    const productIds = Array.from(set);
    persistence.upsertInTenant('ecommerceWishlists', { id, tenantId, productIds });
    return res.json({ ok: true, productIds });
  });

  router.put('/discovery/saved-cart', requireModuleEntitlement('ecommerce', 'ecommerce.discovery'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorKey = req.auth?.uid || 'operator';
    const rawItems = Array.isArray(req.body?.items) ? req.body.items.slice(0, 50) : [];
    const catalog = getMergedEcommerceCatalog();
    const items = rawItems
      .map((ri: any) => {
        const prod = catalog.find((p) => p.id === ri.productId || p.sku === ri.sku);
        if (!prod) return null;
        return {
          productId: prod.id,
          title: prod.title,
          quantity: Math.max(1, Math.round(Number(ri.quantity) || 1)),
          unitPriceINR: prod.priceINR,
        };
      })
      .filter(Boolean);

    const id = `cart-${tenantId}-${actorKey}`;
    persistence.upsertInTenant('ecommerceSavedCarts', { id, tenantId, items });
    return res.json({ ok: true, items });
  });

  router.get('/discovery/recommendations', requireModuleEntitlement('ecommerce', 'ecommerce.discovery'), (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorKey = req.auth?.uid || 'operator';
    ensureSeededEcommerceData(tenantId);
    const consent = getSingletonOp<EcommerceConsentSettings>(tenantId, 'consent')!;
    const wishRec = persistence.getInTenant<{ id: string; tenantId: string; productIds: string[] }>(
      'ecommerceWishlists',
      tenantId,
      `wish-${tenantId}-${actorKey}`
    );
    const cartRec = persistence.getInTenant<{ id: string; tenantId: string; items: Array<{ productId: string }> }>(
      'ecommerceSavedCarts',
      tenantId,
      `cart-${tenantId}-${actorKey}`
    );
    const recs = buildConsentAwareRecommendations({
      catalog: getMergedEcommerceCatalog(),
      consent,
      wishlistIds: wishRec?.productIds || [],
      savedCartProductIds: (cartRec?.items || []).map((i) => i.productId),
    });
    return res.json({ ok: true, ...recs });
  });

  router.post(
    '/discovery/cart-recovery/:recoveryId/trigger',
    requireModuleEntitlement('ecommerce', 'ecommerce.discovery'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const list = listOpsByKind<EcommerceCartRecoveryRecord>(tenantId, 'cart_recovery');
      const existing = list.find((c) => c.id === req.params.recoveryId);
      if (!existing) return res.status(404).json({ error: 'Abandoned cart session not found.' });
      const updated: EcommerceCartRecoveryRecord = {
        ...existing,
        status: 'recovery_sent',
        recoveryEmailCount: existing.recoveryEmailCount + 1,
        lastActivityAt: new Date().toISOString(),
      };
      upsertListOp(tenantId, 'cart_recovery', updated);
      return res.json({ ok: true, recovery: updated });
    }
  );

  router.post(
    '/discovery/cart-recovery/:recoveryId/recover',
    requireModuleEntitlement('ecommerce', 'ecommerce.discovery'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const list = listOpsByKind<EcommerceCartRecoveryRecord>(tenantId, 'cart_recovery');
      const existing = list.find((c) => c.id === req.params.recoveryId);
      if (!existing) return res.status(404).json({ error: 'Abandoned cart session not found.' });
      const now = new Date().toISOString();
      const updated: EcommerceCartRecoveryRecord = {
        ...existing,
        status: 'recovered',
        recoveredAt: now,
        lastActivityAt: now,
      };
      upsertListOp(tenantId, 'cart_recovery', updated);
      return res.json({ ok: true, recovery: updated });
    }
  );

  // =========================================================================
  // Submodule 3: Checkout, Address Validation, Fulfillment, Fraud, Diagnostics & Customer Portal (`ecommerce.checkout_portal`)
  // =========================================================================
  router.post(
    '/checkout/validate-address',
    requireModuleEntitlement('ecommerce', 'ecommerce.checkout_portal'),
    (req, res) => {
      const result = validateDeliveryAddress({
        recipientName: req.body?.recipientName,
        line1: String(req.body?.line1 || ''),
        line2: req.body?.line2,
        city: String(req.body?.city || ''),
        state: String(req.body?.state || ''),
        postalCode: String(req.body?.postalCode || ''),
        country: String(req.body?.country || 'IN'),
        phone: req.body?.phone,
      });
      return res.status(result.valid ? 200 : 422).json({ ok: result.valid, validation: result });
    }
  );

  router.post(
    '/checkout/fulfillment',
    requireModuleEntitlement('ecommerce', 'ecommerce.checkout_portal'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const body = req.body || {};
      const label = String(body.label || '').trim();
      if (!label) return res.status(400).json({ error: 'Fulfillment option label is required.' });
      const opt: EcommerceFulfillmentOption = {
        id: `ecom-ful-${crypto.randomBytes(4).toString('hex')}`,
        code: String(body.code || `OPT_${crypto.randomBytes(2).toString('hex').toUpperCase()}`),
        label,
        mode: body.mode === 'pickup' ? 'pickup' : 'delivery',
        carrierOrHub: String(body.carrierOrHub || 'Standard Partner').trim(),
        etaDaysLabel: String(body.etaDaysLabel || '2–4 business days').trim(),
        feeINR: Math.max(0, Number(body.feeINR) || 0),
        freeOverINR: Math.max(0, Number(body.freeOverINR) || 0),
        pickupAddress: typeof body.pickupAddress === 'string' ? body.pickupAddress.trim() : undefined,
        enabled: body.enabled !== false,
      };
      upsertListOp(tenantId, 'fulfillment', opt);
      return res.status(201).json({ ok: true, option: opt });
    }
  );

  router.patch(
    '/checkout/fulfillment/:optionId',
    requireModuleEntitlement('ecommerce', 'ecommerce.checkout_portal'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const opts = listOpsByKind<EcommerceFulfillmentOption>(tenantId, 'fulfillment');
      const existing = opts.find((o) => o.id === req.params.optionId);
      if (!existing) return res.status(404).json({ error: 'Fulfillment option not found.' });
      const updated: EcommerceFulfillmentOption = {
        ...existing,
        enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : existing.enabled,
        feeINR: typeof req.body?.feeINR === 'number' ? Math.max(0, req.body.feeINR) : existing.feeINR,
      };
      upsertListOp(tenantId, 'fulfillment', updated);
      return res.json({ ok: true, option: updated });
    }
  );

  router.post(
    '/checkout/fraud-check',
    requireModuleEntitlement('ecommerce', 'ecommerce.checkout_portal'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const body = req.body || {};
      const evalRes = evaluateBotAndFraudSignals({
        sessionId: String(body.sessionId || `sess-${crypto.randomBytes(3).toString('hex')}`),
        customerEmail: String(body.customerEmail || 'guest@example.com'),
        ipAddress: String(body.ipAddress || req.ip || '127.0.0.1'),
        userAgent: String(body.userAgent ?? req.headers['user-agent'] ?? ''),
        orderValueINR: Math.max(0, Number(body.orderValueINR) || 0),
        recentAttemptsInMinute: Number(body.recentAttemptsInMinute) || 1,
        billingCountry: body.billingCountry,
        shippingCountry: body.shippingCountry,
      });
      const record: EcommerceFraudSignalRecord = {
        id: `ecom-frd-${crypto.randomBytes(4).toString('hex')}`,
        ...evalRes,
        createdAt: new Date().toISOString(),
      };
      upsertListOp(tenantId, 'fraud_signal', record);
      return res.json({ ok: true, signal: record });
    }
  );

  // Checkout Submission -> Validates Address + Bot/Fraud -> Hands off to Commerce (#01) via Event Bus!
  router.post(
    '/checkout/submit',
    requireModuleEntitlement('ecommerce', 'ecommerce.checkout_portal'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const body = req.body || {};
      const sessionId = String(body.sessionId || `chk-${crypto.randomBytes(4).toString('hex')}`);
      const customerEmail = String(body.customerEmail || req.auth?.email || 'customer@example.com').trim();
      const customerName = String(body.customerName || 'Storefront Customer').trim();
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        return res.status(400).json({ error: 'At least one cart item is required for checkout.' });
      }

      const catalog = getMergedEcommerceCatalog();
      let subtotalINR = 0;
      const verifiedItems: Array<{ productId: string; sku: string; title: string; quantity: number; unitPriceINR: number }> = [];
      for (const ri of items) {
        const prod = catalog.find((p) => p.id === ri.productId || p.sku === ri.sku);
        if (!prod) continue;
        const qty = Math.max(1, Math.round(Number(ri.quantity) || 1));
        if (qty > prod.stock && prod.stock >= 0) {
          const diag: EcommerceCheckoutDiagnostic = {
            id: `ecom-diag-${crypto.randomBytes(4).toString('hex')}`,
            code: 'STOCK_SHORTAGE',
            step: 'cart',
            severity: 'error',
            message: `Requested qty ${qty} of ${prod.title} exceeds available stock (${prod.stock}).`,
            sessionId,
            customerEmail,
            cartValueINR: prod.priceINR * qty,
            remediationHint: 'Reduce item quantity or enable waitlist notification.',
            resolved: false,
            createdAt: new Date().toISOString(),
          };
          upsertListOp(tenantId, 'checkout_diagnostic', diag);
          return res.status(409).json({
            code: 'STOCK_SHORTAGE',
            error: diag.message,
            diagnostic: diag,
          });
        }
        subtotalINR += prod.priceINR * qty;
        verifiedItems.push({
          productId: prod.id,
          sku: prod.sku,
          title: prod.title,
          quantity: qty,
          unitPriceINR: prod.priceINR,
        });
      }

      if (verifiedItems.length === 0) {
        return res.status(400).json({ error: 'No valid catalog items found in checkout cart.' });
      }

      // Fulfillment & Delivery Address Check
      const fulOpts = listOpsByKind<EcommerceFulfillmentOption>(tenantId, 'fulfillment');
      const selectedFul =
        fulOpts.find((f) => f.id === body.fulfillmentOptionId || f.code === body.fulfillmentCode) ||
        fulOpts[0];

      if (selectedFul?.mode === 'delivery') {
        const addrVal = validateDeliveryAddress(body.address || {});
        if (!addrVal.valid) {
          const diag: EcommerceCheckoutDiagnostic = {
            id: `ecom-diag-${crypto.randomBytes(4).toString('hex')}`,
            code: 'ADDRESS_INVALID',
            step: 'address',
            severity: 'warning',
            message: addrVal.issues.map((i) => i.message).join(' '),
            sessionId,
            customerEmail,
            cartValueINR: subtotalINR,
            remediationHint: 'Fix invalid postal code or street line before re-submitting checkout.',
            resolved: false,
            createdAt: new Date().toISOString(),
          };
          upsertListOp(tenantId, 'checkout_diagnostic', diag);
          return res.status(422).json({
            code: 'ADDRESS_INVALID',
            error: 'Delivery address validation failed.',
            validation: addrVal,
            diagnostic: diag,
          });
        }
      }

      // Bot & Fraud Check
      const fraudEval = evaluateBotAndFraudSignals({
        sessionId,
        customerEmail,
        ipAddress: String(body.ipAddress || req.ip || '127.0.0.1'),
        userAgent: String(body.userAgent ?? req.headers['user-agent'] ?? 'Mozilla/5.0'),
        orderValueINR: subtotalINR,
        recentAttemptsInMinute: Number(body.recentAttemptsInMinute) || 1,
        billingCountry: body.billingCountry,
        shippingCountry: body.address?.country,
      });
      const fraudRecord: EcommerceFraudSignalRecord = {
        id: `ecom-frd-${crypto.randomBytes(4).toString('hex')}`,
        ...fraudEval,
        createdAt: new Date().toISOString(),
      };
      upsertListOp(tenantId, 'fraud_signal', fraudRecord);

      if (fraudRecord.tier === 'blocked') {
        const diag: EcommerceCheckoutDiagnostic = {
          id: `ecom-diag-${crypto.randomBytes(4).toString('hex')}`,
          code: 'FRAUD_BLOCKED',
          step: 'submission',
          severity: 'critical',
          message: `Checkout blocked by fraud/bot protection (score ${fraudRecord.score}/100): ${fraudRecord.reasons.join('; ')}`,
          sessionId,
          customerEmail,
          cartValueINR: subtotalINR,
          remediationHint: 'Require verified customer login or manual deal-desk review.',
          resolved: false,
          createdAt: new Date().toISOString(),
        };
        upsertListOp(tenantId, 'checkout_diagnostic', diag);
        return res.status(403).json({
          code: 'FRAUD_BLOCKED',
          error: diag.message,
          fraudSignal: fraudRecord,
          diagnostic: diag,
        });
      }

      const shippingFeeINR =
        selectedFul && (selectedFul.freeOverINR === 0 || subtotalINR < selectedFul.freeOverINR)
          ? selectedFul.feeINR
          : 0;
      const grandTotalINR = subtotalINR + shippingFeeINR;

      // Record Funnel Event
      upsertListOp<EcommerceFunnelEvent>(tenantId, 'funnel_event', {
        id: `ecom-fnl-${crypto.randomBytes(4).toString('hex')}`,
        sessionId,
        step: 'checkout_submitted',
        productId: verifiedItems[0].productId,
        valueINR: grandTotalINR,
        createdAt: new Date().toISOString(),
      });

      // Strict Domain Split: hand off checkout to Commerce (#01) via Cross-Module Event Bus
      const actor = req.auth?.email || req.auth?.uid || customerEmail;
      const handoff = await crossModuleEventBus.publish({
        tenantId,
        sourceModule: 'ecommerce',
        targetModule: 'commerce',
        eventType: 'ecommerce.checkout.submitted',
        summary: `Ecommerce checkout ${sessionId} (${customerName} · ₹${grandTotalINR.toLocaleString('en-IN')}) handed off to Commerce`,
        payload: {
          sessionId,
          customerName,
          customerEmail,
          fulfillmentMode: selectedFul?.mode || 'delivery',
          fulfillmentLabel: selectedFul?.label || 'Standard Courier',
          subtotalINR,
          shippingFeeINR,
          grandTotalINR,
          items: verifiedItems,
          fraudScore: fraudRecord.score,
        },
        idempotencyKey: `ecom-chk-${tenantId}-${sessionId}`,
        actorUid: actor,
      });

      return res.status(201).json({
        ok: true,
        sessionId,
        subtotalINR,
        shippingFeeINR,
        grandTotalINR,
        fulfillment: selectedFul,
        fraudSignal: fraudRecord,
        commerceHandoff: handoff.ok
          ? {
              delivered: true,
              correlationId: handoff.event.correlationId,
              eventType: handoff.event.eventType,
            }
          : {
              delivered: false,
              code: handoff.code,
              error: handoff.error,
            },
      });
    }
  );

  router.patch(
    '/checkout/diagnostics/:diagId/resolve',
    requireModuleEntitlement('ecommerce', 'ecommerce.checkout_portal'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const list = listOpsByKind<EcommerceCheckoutDiagnostic>(tenantId, 'checkout_diagnostic');
      const existing = list.find((d) => d.id === req.params.diagId);
      if (!existing) return res.status(404).json({ error: 'Diagnostic record not found.' });
      const updated: EcommerceCheckoutDiagnostic = { ...existing, resolved: true };
      upsertListOp(tenantId, 'checkout_diagnostic', updated);
      return res.json({ ok: true, diagnostic: updated });
    }
  );

  // Customer Portal Saved Addresses & Returns
  router.post(
    '/checkout/portal/addresses',
    requireModuleEntitlement('ecommerce', 'ecommerce.checkout_portal'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const body = req.body || {};
      const validation = validateDeliveryAddress({
        recipientName: body.recipientName,
        line1: String(body.line1 || ''),
        line2: body.line2,
        city: String(body.city || ''),
        state: String(body.state || ''),
        postalCode: String(body.postalCode || ''),
        country: String(body.country || 'IN'),
      });
      if (!validation.valid) {
        return res.status(422).json({
          code: 'ADDRESS_INVALID',
          error: 'Address failed validation.',
          validation,
        });
      }
      const addr: EcommercePortalAddress = {
        id: `ecom-addr-${crypto.randomBytes(4).toString('hex')}`,
        label: String(body.label || 'Delivery Address').trim(),
        recipientName: String(body.recipientName || 'Customer').trim(),
        ...validation.normalized,
        phone: String(body.phone || '').trim(),
        isDefault: Boolean(body.isDefault),
        verified: true,
      };
      upsertListOp(tenantId, 'portal_address', addr);
      return res.status(201).json({ ok: true, address: addr });
    }
  );

  router.delete(
    '/checkout/portal/addresses/:addrId',
    requireModuleEntitlement('ecommerce', 'ecommerce.checkout_portal'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      deleteOp(tenantId, String(req.params.addrId || ''));
      return res.json({ ok: true, deletedId: req.params.addrId });
    }
  );

  router.post(
    '/checkout/portal/returns',
    requireModuleEntitlement('ecommerce', 'ecommerce.checkout_portal'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const body = req.body || {};
      const orderNumber = String(body.orderNumber || '').trim();
      const itemTitle = String(body.itemTitle || '').trim();
      const reason = String(body.reason || '').trim();
      if (!orderNumber || !itemTitle || !reason) {
        return res.status(400).json({ error: 'orderNumber, itemTitle, and reason are required.' });
      }
      const existing = listOpsByKind<EcommerceReturnRequest>(tenantId, 'portal_return');
      const now = new Date().toISOString();
      const rma: EcommerceReturnRequest = {
        id: `ecom-rma-${crypto.randomBytes(4).toString('hex')}`,
        rmaCode: `RMA-${8001 + existing.length}`,
        orderNumber,
        customerEmail: String(body.customerEmail || req.auth?.email || 'customer@example.com'),
        itemTitle,
        reason,
        resolution: ['refund', 'replacement', 'store_credit'].includes(body.resolution)
          ? body.resolution
          : 'refund',
        amountINR: Math.max(0, Number(body.amountINR) || 0),
        status: 'requested',
        createdAt: now,
        updatedAt: now,
      };
      upsertListOp(tenantId, 'portal_return', rma);
      return res.status(201).json({ ok: true, returnRequest: rma });
    }
  );

  router.patch(
    '/checkout/portal/returns/:returnId',
    requireModuleEntitlement('ecommerce', 'ecommerce.checkout_portal'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const list = listOpsByKind<EcommerceReturnRequest>(tenantId, 'portal_return');
      const existing = list.find((r) => r.id === req.params.returnId);
      if (!existing) return res.status(404).json({ error: 'Return request not found.' });
      const status = req.body?.status;
      if (!['requested', 'approved', 'received', 'refunded', 'rejected'].includes(status)) {
        return res.status(400).json({ error: 'Invalid return status.' });
      }
      const updated: EcommerceReturnRequest = {
        ...existing,
        status,
        updatedAt: new Date().toISOString(),
      };
      upsertListOp(tenantId, 'portal_return', updated);
      return res.json({ ok: true, returnRequest: updated });
    }
  );

  // =========================================================================
  // Submodule 4: A/B Testing, Funnel Analytics, Headless APIs, CDN, Subscriptions & Payment Retry (`ecommerce.subscriptions`)
  // =========================================================================
  router.post(
    '/subscriptions/experiments',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Experiment name is required.' });
      const now = new Date().toISOString();
      const exp: EcommerceAbExperiment = {
        id: `ecom-exp-${crypto.randomBytes(4).toString('hex')}`,
        name,
        surface: ['landing_page', 'checkout', 'product_detail'].includes(body.surface)
          ? body.surface
          : 'landing_page',
        status: 'running',
        trafficSplitPercent: Math.max(10, Math.min(90, Number(body.trafficSplitPercent) || 50)),
        primaryMetric: ['checkout_conversion', 'add_to_cart_rate', 'aov_inr'].includes(body.primaryMetric)
          ? body.primaryMetric
          : 'checkout_conversion',
        variantA: {
          name: String(body.variantAName || 'Control (A)'),
          description: String(body.variantADesc || 'Baseline storefront experience'),
          impressions: 0,
          conversions: 0,
          revenueINR: 0,
        },
        variantB: {
          name: String(body.variantBName || 'Challenger (B)'),
          description: String(body.variantBDesc || 'Optimized experimental variant'),
          impressions: 0,
          conversions: 0,
          revenueINR: 0,
        },
        createdAt: now,
        updatedAt: now,
      };
      upsertListOp(tenantId, 'ab_experiment', exp);
      return res.status(201).json({ ok: true, experiment: summarizeAbExperiment(exp) });
    }
  );

  router.post(
    '/subscriptions/experiments/:expId/event',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const list = listOpsByKind<EcommerceAbExperiment>(tenantId, 'ab_experiment');
      const existing = list.find((e) => e.id === req.params.expId);
      if (!existing) return res.status(404).json({ error: 'Experiment not found.' });

      const variant = req.body?.variant === 'B' ? 'variantB' : 'variantA';
      const eventType = req.body?.eventType === 'conversion' ? 'conversion' : 'impression';
      const revenueINR = Math.max(0, Number(req.body?.revenueINR) || 0);
      const target = { ...existing[variant] };
      if (eventType === 'impression') {
        target.impressions += 1;
      } else {
        target.conversions += 1;
        target.revenueINR += revenueINR;
        if (target.impressions < target.conversions) target.impressions = target.conversions;
      }

      const updated: EcommerceAbExperiment = {
        ...existing,
        [variant]: target,
        updatedAt: new Date().toISOString(),
      };
      upsertListOp(tenantId, 'ab_experiment', updated);
      return res.json({ ok: true, experiment: summarizeAbExperiment(updated) });
    }
  );

  router.post(
    '/subscriptions/funnel/event',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const step = req.body?.step;
      if (
        !['storefront_view', 'product_view', 'add_to_cart', 'checkout_started', 'checkout_submitted'].includes(
          step
        )
      ) {
        return res.status(400).json({ error: 'Invalid funnel step.' });
      }
      const ev: EcommerceFunnelEvent = {
        id: `ecom-fnl-${crypto.randomBytes(4).toString('hex')}`,
        sessionId: String(req.body?.sessionId || `sess-${crypto.randomBytes(3).toString('hex')}`),
        step,
        productId: typeof req.body?.productId === 'string' ? req.body.productId : undefined,
        valueINR: typeof req.body?.valueINR === 'number' ? req.body.valueINR : undefined,
        createdAt: new Date().toISOString(),
      };
      upsertListOp(tenantId, 'funnel_event', ev);
      const all = listOpsByKind<EcommerceFunnelEvent>(tenantId, 'funnel_event');
      return res.status(201).json({ ok: true, event: ev, funnelAnalytics: computeFunnelAnalytics(all) });
    }
  );

  // Headless Storefront Tokens & Live Cache-Controlled Headless Endpoints
  router.post(
    '/subscriptions/headless/tokens',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const label = String(req.body?.label || '').trim();
      if (!label) return res.status(400).json({ error: 'Token label is required.' });
      const rawSecret = `sz_ecom_${crypto.randomBytes(12).toString('hex')}`;
      const token: EcommerceHeadlessToken = {
        id: `ecom-tok-${crypto.randomBytes(4).toString('hex')}`,
        label,
        prefix: rawSecret.slice(0, 16),
        scopes: Array.isArray(req.body?.scopes) && req.body.scopes.length > 0
          ? req.body.scopes
          : ['catalog:read', 'navigation:read', 'seo:read'],
        rateLimitRpm: Math.max(60, Math.min(10000, Number(req.body?.rateLimitRpm) || 600)),
        active: true,
        createdAt: new Date().toISOString(),
      };
      upsertListOp(tenantId, 'headless_token', token);
      return res.status(201).json({ ok: true, token, plainTextPreviewOnce: rawSecret });
    }
  );

  router.delete(
    '/subscriptions/headless/tokens/:tokenId',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      deleteOp(tenantId, String(req.params.tokenId || ''));
      return res.json({ ok: true, deletedId: req.params.tokenId });
    }
  );

  router.put(
    '/subscriptions/cdn',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const current = getSingletonOp<EcommerceCdnConfig>(tenantId, 'cdn_config')!;
      const body = req.body || {};
      const updated: EcommerceCdnConfig = {
        ...current,
        edgeCachingEnabled:
          typeof body.edgeCachingEnabled === 'boolean'
            ? body.edgeCachingEnabled
            : current.edgeCachingEnabled,
        catalogTtlSeconds: Math.max(30, Math.min(86400, Number(body.catalogTtlSeconds) || current.catalogTtlSeconds)),
        pdpTtlSeconds: Math.max(30, Math.min(86400, Number(body.pdpTtlSeconds) || current.pdpTtlSeconds)),
        navigationTtlSeconds: Math.max(
          30,
          Math.min(86400, Number(body.navigationTtlSeconds) || current.navigationTtlSeconds)
        ),
        staleWhileRevalidateSeconds: Math.max(
          0,
          Math.min(3600, Number(body.staleWhileRevalidateSeconds ?? current.staleWhileRevalidateSeconds))
        ),
      };
      upsertSingletonOp(tenantId, 'cdn_config', updated);
      return res.json({ ok: true, cdnConfig: updated });
    }
  );

  router.post(
    '/subscriptions/cdn/purge',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const current = getSingletonOp<EcommerceCdnConfig>(tenantId, 'cdn_config')!;
      const scope = ['all', 'catalog', 'navigation', 'seo'].includes(req.body?.scope)
        ? req.body.scope
        : 'all';
      const now = new Date().toISOString();
      const entry = {
        id: `purge-${crypto.randomBytes(4).toString('hex')}`,
        scope,
        purgedBy: req.auth?.email || req.auth?.uid || 'operator',
        purgedAt: now,
        reason: String(req.body?.reason || 'Manual storefront edge cache invalidation').trim(),
      };
      const updated: EcommerceCdnConfig = {
        ...current,
        cacheVersion: current.cacheVersion + 1,
        lastPurgedAt: now,
        purgeHistory: [entry, ...(current.purgeHistory || [])].slice(0, 20),
      };
      upsertSingletonOp(tenantId, 'cdn_config', updated);
      return res.json({ ok: true, cdnConfig: updated, purgeEntry: entry });
    }
  );

  // Live Headless Storefront Delivery Endpoints (with CDN Cache-Control, ETag & Surrogate-Key headers!)
  router.get('/headless/catalog', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const cdn = getSingletonOp<EcommerceCdnConfig>(tenantId, 'cdn_config')!;
    const catalog = getMergedEcommerceCatalog();
    const loc = getSingletonOp<EcommerceLocalizationSettings>(tenantId, 'localization')!;
    const etag = `"ecom-cat-v${cdn.cacheVersion}-${catalog.length}"`;

    res.setHeader(
      'Cache-Control',
      cdn.edgeCachingEnabled
        ? `public, max-age=${cdn.catalogTtlSeconds}, stale-while-revalidate=${cdn.staleWhileRevalidateSeconds}`
        : 'no-store'
    );
    res.setHeader('ETag', etag);
    res.setHeader('Surrogate-Key', `tenant:${tenantId} ecommerce:catalog`);
    res.setHeader('X-CDN-Cache-Version', String(cdn.cacheVersion));

    return res.json({
      ok: true,
      headlessApiVersion: '1.0',
      tenantId,
      currency: loc.defaultCurrency,
      locale: loc.defaultLocale,
      cacheVersion: cdn.cacheVersion,
      etag,
      items: catalog,
    });
  });

  router.get('/headless/navigation', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const cdn = getSingletonOp<EcommerceCdnConfig>(tenantId, 'cdn_config')!;
    const navigation = listOpsByKind<EcommerceNavigationItem>(tenantId, 'navigation')
      .filter((n) => n.visible)
      .sort((a, b) => a.order - b.order);

    res.setHeader(
      'Cache-Control',
      cdn.edgeCachingEnabled
        ? `public, max-age=${cdn.navigationTtlSeconds}, stale-while-revalidate=${cdn.staleWhileRevalidateSeconds}`
        : 'no-store'
    );
    res.setHeader('Surrogate-Key', `tenant:${tenantId} ecommerce:navigation`);
    res.setHeader('X-CDN-Cache-Version', String(cdn.cacheVersion));

    return res.json({ ok: true, tenantId, cacheVersion: cdn.cacheVersion, navigation });
  });

  router.get('/headless/seo', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededEcommerceData(tenantId);
    const cdn = getSingletonOp<EcommerceCdnConfig>(tenantId, 'cdn_config')!;
    const seo = getSingletonOp<EcommerceSeoConfig>(tenantId, 'seo')!;
    const loc = getSingletonOp<EcommerceLocalizationSettings>(tenantId, 'localization')!;
    const catalog = getMergedEcommerceCatalog();
    const jsonLd = catalog.slice(0, 6).map((p) =>
      buildProductJsonLd({ product: p, seo, currency: loc.defaultCurrency })
    );

    res.setHeader(
      'Cache-Control',
      cdn.edgeCachingEnabled ? `public, max-age=${cdn.pdpTtlSeconds}` : 'no-store'
    );
    res.setHeader('Surrogate-Key', `tenant:${tenantId} ecommerce:seo`);
    return res.json({ ok: true, tenantId, seo, structuredData: jsonLd });
  });

  // Subscriptions, Renewal/Pause/Cancellation Policies & Payment Retry Management
  router.put(
    '/subscriptions/policy',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const current = getSingletonOp<EcommerceSubscriptionPolicy>(tenantId, 'subscription_policy')!;
      const body = req.body || {};
      const updated: EcommerceSubscriptionPolicy = {
        ...current,
        gracePeriodDays: Math.max(0, Math.min(60, Number(body.gracePeriodDays ?? current.gracePeriodDays))),
        maxPauseDays: Math.max(1, Math.min(180, Number(body.maxPauseDays ?? current.maxPauseDays))),
        cancellationNoticeDays: Math.max(
          0,
          Math.min(90, Number(body.cancellationNoticeDays ?? current.cancellationNoticeDays))
        ),
        keepAccessUntilPeriodEnd:
          typeof body.keepAccessUntilPeriodEnd === 'boolean'
            ? body.keepAccessUntilPeriodEnd
            : current.keepAccessUntilPeriodEnd,
        allowSelfServicePause:
          typeof body.allowSelfServicePause === 'boolean'
            ? body.allowSelfServicePause
            : current.allowSelfServicePause,
        allowSelfServiceCancel:
          typeof body.allowSelfServiceCancel === 'boolean'
            ? body.allowSelfServiceCancel
            : current.allowSelfServiceCancel,
        prorateUpgrades:
          typeof body.prorateUpgrades === 'boolean' ? body.prorateUpgrades : current.prorateUpgrades,
        maxPaymentRetries: Math.max(1, Math.min(8, Number(body.maxPaymentRetries ?? current.maxPaymentRetries))),
        smartRetryEnabled:
          typeof body.smartRetryEnabled === 'boolean'
            ? body.smartRetryEnabled
            : current.smartRetryEnabled,
        dunningScheduleDays: Array.isArray(body.dunningScheduleDays)
          ? body.dunningScheduleDays.map((n: unknown) => Math.max(1, Number(n) || 1)).slice(0, 8)
          : current.dunningScheduleDays,
      };
      upsertSingletonOp(tenantId, 'subscription_policy', updated);
      return res.json({ ok: true, policy: updated });
    }
  );

  router.post(
    '/subscriptions/plans',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const body = req.body || {};
      const customerName = String(body.customerName || '').trim();
      const customerEmail = String(body.customerEmail || '').trim();
      const productId = String(body.productId || '').trim();
      if (!customerName || !customerEmail || !productId) {
        return res.status(400).json({ error: 'customerName, customerEmail, and productId are required.' });
      }
      const catalog = getMergedEcommerceCatalog();
      const prod = catalog.find((p) => p.id === productId || p.sku === productId) || catalog[0];
      const policy = getSingletonOp<EcommerceSubscriptionPolicy>(tenantId, 'subscription_policy')!;
      const interval: EcommerceSubscriptionRecord['interval'] = ['weekly', 'monthly', 'quarterly', 'annual'].includes(
        body.interval
      )
        ? body.interval
        : 'monthly';
      const now = new Date().toISOString();
      const existing = persistence.listByTenant<EcommerceSubscriptionRecord>('ecommerceSubscriptions', tenantId);
      const sub: EcommerceSubscriptionRecord = {
        id: `ecom-sub-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        subscriptionCode: `SUB-${7001 + existing.length}`,
        customerName,
        customerEmail,
        productId: prod.id,
        productTitle: prod.title,
        interval,
        amountINR: Math.max(1, Number(body.amountINR) || prod.priceINR),
        quantity: Math.max(1, Math.round(Number(body.quantity) || 1)),
        status: 'active',
        billingCycleCount: 1,
        nextBillingDate: computeNextBillingDate(now, interval),
        paymentRetry: {
          dunningStatus: 'ok',
          failedAttempts: 0,
          maxAttempts: policy.maxPaymentRetries,
          retryLog: [],
        },
        createdAt: now,
        updatedAt: now,
      };
      persistence.upsertInTenant('ecommerceSubscriptions', sub);
      return res.status(201).json({ ok: true, subscription: sub });
    }
  );

  router.post(
    '/subscriptions/plans/:subId/action',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const existing = persistence.getInTenant<EcommerceSubscriptionRecord>(
        'ecommerceSubscriptions',
        tenantId,
        String(req.params.subId || '')
      );
      if (!existing) return res.status(404).json({ error: 'Subscription not found.' });
      const action = req.body?.action as 'pause' | 'resume' | 'cancel' | 'renew';
      if (!['pause', 'resume', 'cancel', 'renew'].includes(action)) {
        return res.status(400).json({ error: 'Action must be pause, resume, cancel, or renew.' });
      }
      const policy = getSingletonOp<EcommerceSubscriptionPolicy>(tenantId, 'subscription_policy')!;
      const pauseDays = Math.max(1, Number(req.body?.pauseDays) || 14);
      const check = evaluateSubscriptionPolicyAction({
        subscription: existing,
        action,
        pauseDays,
        policy,
      });
      if (!check.allowed) {
        return res.status(422).json({
          code: check.code,
          error: check.error,
          policy,
        });
      }

      const now = new Date().toISOString();
      const updated: EcommerceSubscriptionRecord = { ...existing, updatedAt: now };
      if (action === 'pause') {
        updated.status = 'paused';
        updated.pausedUntil = new Date(Date.now() + pauseDays * 86400000).toISOString().slice(0, 10);
      } else if (action === 'resume') {
        updated.status = 'active';
        updated.pausedUntil = undefined;
      } else if (action === 'cancel') {
        updated.status = 'cancelled';
        updated.cancelAtPeriodEnd = policy.keepAccessUntilPeriodEnd;
        updated.cancellationReason = String(req.body?.reason || 'Customer requested cancellation').trim();
      } else if (action === 'renew') {
        updated.status = 'active';
        updated.billingCycleCount = existing.billingCycleCount + 1;
        updated.nextBillingDate = computeNextBillingDate(existing.nextBillingDate, existing.interval);
      }

      persistence.upsertInTenant('ecommerceSubscriptions', updated);
      return res.json({ ok: true, policyNote: check.note, subscription: updated });
    }
  );

  // Payment Retry & Dunning Management
  router.post(
    '/subscriptions/plans/:subId/payment-retry',
    requireModuleEntitlement('ecommerce', 'ecommerce.subscriptions'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededEcommerceData(tenantId);
      const existing = persistence.getInTenant<EcommerceSubscriptionRecord>(
        'ecommerceSubscriptions',
        tenantId,
        String(req.params.subId || '')
      );
      if (!existing) return res.status(404).json({ error: 'Subscription not found.' });
      const policy = getSingletonOp<EcommerceSubscriptionPolicy>(tenantId, 'subscription_policy')!;
      const mode = req.body?.mode === 'simulate_failure' ? 'simulate_failure' : 'retry_charge';
      const now = new Date().toISOString();
      const pr = { ...existing.paymentRetry, retryLog: [...(existing.paymentRetry.retryLog || [])] };

      let nextStatus = existing.status;
      if (mode === 'simulate_failure') {
        pr.failedAttempts += 1;
        pr.maxAttempts = policy.maxPaymentRetries;
        pr.lastFailureCode = String(req.body?.failureCode || 'CARD_DECLINED_SOFT');
        pr.lastFailureAt = now;
        const scheduleDay =
          policy.dunningScheduleDays[Math.min(pr.failedAttempts - 1, policy.dunningScheduleDays.length - 1)] || 2;
        if (pr.failedAttempts >= policy.maxPaymentRetries) {
          pr.dunningStatus = 'exhausted';
          pr.nextRetryAt = undefined;
          nextStatus = 'cancelled';
        } else {
          pr.dunningStatus = 'retrying';
          pr.nextRetryAt = new Date(Date.now() + scheduleDay * 86400000).toISOString();
          nextStatus = 'past_due';
        }
        pr.retryLog.unshift({
          attempt: pr.failedAttempts,
          attemptedAt: now,
          outcome: 'failed',
          note: `Charge failed (${pr.lastFailureCode}). ${
            pr.dunningStatus === 'exhausted'
              ? 'Max retries exhausted; subscription cancelled per dunning policy.'
              : `Next smart retry scheduled in ${scheduleDay} day(s).`
          }`,
        });
      } else {
        // Retry charge succeeds and recovers subscription!
        const attemptNum = pr.failedAttempts + 1;
        pr.dunningStatus = 'recovered';
        pr.nextRetryAt = undefined;
        nextStatus = 'active';
        pr.retryLog.unshift({
          attempt: attemptNum,
          attemptedAt: now,
          outcome: 'succeeded',
          note: String(req.body?.note || 'Smart payment retry succeeded; dunning cleared.'),
        });
      }

      const updated: EcommerceSubscriptionRecord = {
        ...existing,
        status: nextStatus,
        billingCycleCount: mode === 'retry_charge' ? existing.billingCycleCount + 1 : existing.billingCycleCount,
        nextBillingDate:
          mode === 'retry_charge'
            ? computeNextBillingDate(existing.nextBillingDate, existing.interval)
            : existing.nextBillingDate,
        paymentRetry: pr,
        updatedAt: now,
      };
      persistence.upsertInTenant('ecommerceSubscriptions', updated);
      return res.json({ ok: true, subscription: updated });
    }
  );
}
