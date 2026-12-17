import { Router } from 'express';
import { persistence } from '../../persistence';
import { DEFAULT_PRODUCTS } from '../../../src/data/defaultProducts';
import { sanitizeTrimmedString } from '../../../src/utils/fieldValidation';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import { createEcommerceStorefrontService } from "./service";

export interface EcommerceCategoryOption {
  id: string;
  label: string;
  description?: string;
  enabled: boolean;
}

export interface EcommerceModalityTab {
  id: 'boutique' | 'catalog' | 'private_allocation';
  label: string;
  enabled: boolean;
}

export interface EcommerceCouponRule {
  code: string;
  discountPercent: number;
  minOrderINR: number;
  active: boolean;
  description: string;
}

export interface EcommerceTaxShippingZone {
  id: string;
  label: string;
  taxRatePercent: number;
  shippingFeeINR: number;
  freeShippingThresholdINR: number;
}

export interface EcommerceAttributeGroup {
  key: string;
  label: string;
  options: string[];
}

export interface EcommerceStorefrontConfig {
  id: string;
  tenantId: string;
  storefrontKicker: string;
  storefrontHeadline: string;
  storefrontSubheadline: string;
  announcementBanner: {
    enabled: boolean;
    text: string;
  };
  categories: EcommerceCategoryOption[];
  modalities: EcommerceModalityTab[];
  enabledCurrencies: Array<'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CHF'>;
  defaultCurrency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CHF';
  coupons: EcommerceCouponRule[];
  taxShippingZones: EcommerceTaxShippingZone[];
  productCustomizerGroups: EcommerceAttributeGroup[];
  checkout: {
    allowGuestCheckout: boolean;
    requirePhone: boolean;
    requireShippingPincode: boolean;
    enableOrderNotes: boolean;
    enableWaitlistOnOutOfStock: boolean;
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
  updatedBy: string;
  updatedAt: string;
  [key: string]: unknown;
}

export function buildDefaultEcommerceConfig(tenantId: string): EcommerceStorefrontConfig {
  return {
    id: `ecom-cfg-${tenantId}`,
    tenantId,
    storefrontKicker: 'Digital Storefront & Catalog',
    storefrontHeadline: 'Products, Plans & Enterprise Catalog',
    storefrontSubheadline:
      'Explore commercial hardware, software subscriptions, service packages, and private enterprise allocations.',
    announcementBanner: {
      enabled: false,
      text: 'Complimentary express dispatch on orders above Rs. 25,000 · Use code SUZ-VCH-10 for 10% off',
    },
    categories: [
      { id: 'all', label: 'All Categories', enabled: true },
      { id: 'horology', label: 'Flagship Hardware & Devices', enabled: true },
      { id: 'saas_cluster', label: 'Software & Cloud Suites', enabled: true },
      { id: 'real_estate', label: 'Enterprise Packages & Turnkey', enabled: true },
      { id: 'services', label: 'Advisory & Retainers', enabled: true },
    ],
    modalities: [
      { id: 'boutique', label: 'Featured Showcase', enabled: true },
      { id: 'catalog', label: 'Complete Catalog', enabled: true },
      { id: 'private_allocation', label: 'Enterprise / B2B Quote', enabled: true },
    ],
    enabledCurrencies: ['INR', 'USD', 'EUR', 'GBP', 'AED', 'CHF'],
    defaultCurrency: 'INR',
    coupons: [
      {
        code: 'SUZ-VCH-10',
        discountPercent: 10,
        minOrderINR: 0,
        active: true,
        description: '10% welcome loyalty discount',
      },
      {
        code: 'SUC-15',
        discountPercent: 15,
        minOrderINR: 25000,
        active: true,
        description: '15% off commercial orders above INR 25,000',
      },
      {
        code: 'SUC-20',
        discountPercent: 20,
        minOrderINR: 100000,
        active: true,
        description: '20% enterprise bundle discount above INR 1,00,000',
      },
    ],
    taxShippingZones: [
      {
        id: 'india_gst',
        label: 'India Domestic (GST 18%)',
        taxRatePercent: 18,
        shippingFeeINR: 499,
        freeShippingThresholdINR: 25000,
      },
      {
        id: 'sez_zero',
        label: 'SEZ / Export Zero-Rated (0%)',
        taxRatePercent: 0,
        shippingFeeINR: 0,
        freeShippingThresholdINR: 0,
      },
      {
        id: 'intl_express',
        label: 'International Express (Duties Estimate 10%)',
        taxRatePercent: 10,
        shippingFeeINR: 3500,
        freeShippingThresholdINR: 200000,
      },
    ],
    productCustomizerGroups: [
      {
        key: 'edition',
        label: 'Edition & Configuration Tier',
        options: ['Standard Commercial', 'Pro Multi-Branch', 'Enterprise Dedicated', 'Custom White-Label'],
      },
      {
        key: 'finish',
        label: 'Material / Packaging Spec',
        options: ['Matte Obsidian', 'Brushed Titanium', 'Pearl White', 'Custom Branded'],
      },
      {
        key: 'fulfillment',
        label: 'Fulfillment & Onboarding Mode',
        options: ['Express Insured Courier', 'On-Site Specialist Setup', 'Regional Hub Pickup'],
      },
    ],
    checkout: {
      allowGuestCheckout: true,
      requirePhone: false,
      requireShippingPincode: true,
      enableOrderNotes: true,
      enableWaitlistOnOutOfStock: true,
      lowStockThreshold: 5,
      primaryCtaLabel: 'Add to Bag',
      allocationCtaLabel: 'Request Quote',
    },
    features: {
      enableWishlist: true,
      enableProductCustomizer: true,
      enableDutyEstimator: true,
      enableAuthenticityChecker: true,
      enableStorefrontBookingCta: true,
    },
    updatedBy: 'system-default',
    updatedAt: new Date().toISOString(),
  };
}

function getTenantEcommerceConfig(
  ctx: ModuleRuntimeContext,
  tenantId: string
): EcommerceStorefrontConfig {
  const existing = ctx.repository.get<EcommerceStorefrontConfig>(
    'ecommerceConfigs',
    tenantId,
    `ecom-cfg-${tenantId}`
  );
  const defaults = buildDefaultEcommerceConfig(tenantId);
  if (!existing) return defaults;
  return {
    ...defaults,
    ...existing,
    announcementBanner: { ...defaults.announcementBanner, ...(existing.announcementBanner || {}) },
    checkout: { ...defaults.checkout, ...(existing.checkout || {}) },
    features: { ...defaults.features, ...(existing.features || {}) },
    categories:
      Array.isArray(existing.categories) && existing.categories.length > 0
        ? existing.categories
        : defaults.categories,
    modalities:
      Array.isArray(existing.modalities) && existing.modalities.length > 0
        ? existing.modalities
        : defaults.modalities,
    coupons: Array.isArray(existing.coupons) ? existing.coupons : defaults.coupons,
    taxShippingZones:
      Array.isArray(existing.taxShippingZones) && existing.taxShippingZones.length > 0
        ? existing.taxShippingZones
        : defaults.taxShippingZones,
    productCustomizerGroups:
      Array.isArray(existing.productCustomizerGroups) && existing.productCustomizerGroups.length > 0
        ? existing.productCustomizerGroups
        : defaults.productCustomizerGroups,
  };
}

export function createEcommerceStorefrontController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createEcommerceStorefrontService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });

  router.get('/ecommerce/config', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    return res.json({
      ok: true,
      tenantId,
      config: getTenantEcommerceConfig(ctx, tenantId),
    });
  });

  router.put('/ecommerce/config', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actor = req.auth?.email || req.auth?.uid || 'operator';
    const current = getTenantEcommerceConfig(ctx, tenantId);
    const body = req.body || {};

    const validCurrencies = new Set(['INR', 'USD', 'EUR', 'GBP', 'AED', 'CHF']);
    const enabledCurrencies = Array.isArray(body.enabledCurrencies)
      ? (body.enabledCurrencies.filter((c: string) => validCurrencies.has(c)) as EcommerceStorefrontConfig['enabledCurrencies'])
      : current.enabledCurrencies;

    const saved: EcommerceStorefrontConfig = {
      ...current,
      storefrontKicker:
        typeof body.storefrontKicker === 'string'
          ? sanitizeTrimmedString(body.storefrontKicker, 80)
          : current.storefrontKicker,
      storefrontHeadline:
        typeof body.storefrontHeadline === 'string' && body.storefrontHeadline.trim()
          ? sanitizeTrimmedString(body.storefrontHeadline, 140)
          : current.storefrontHeadline,
      storefrontSubheadline:
        typeof body.storefrontSubheadline === 'string'
          ? sanitizeTrimmedString(body.storefrontSubheadline, 320)
          : current.storefrontSubheadline,
      announcementBanner: {
        enabled:
          typeof body.announcementBanner?.enabled === 'boolean'
            ? body.announcementBanner.enabled
            : current.announcementBanner.enabled,
        text:
          typeof body.announcementBanner?.text === 'string'
            ? sanitizeTrimmedString(body.announcementBanner.text, 220)
            : current.announcementBanner.text,
      },
      categories: Array.isArray(body.categories)
        ? body.categories
            .filter((c: any) => c && typeof c.id === 'string' && typeof c.label === 'string')
            .slice(0, 30)
            .map((c: any) => ({
              id: sanitizeTrimmedString(c.id, 48).toLowerCase().replace(/[^a-z0-9_-]+/g, '_'),
              label: sanitizeTrimmedString(c.label, 64),
              description: typeof c.description === 'string' ? sanitizeTrimmedString(c.description, 160) : undefined,
              enabled: c.enabled !== false,
            }))
        : current.categories,
      modalities: Array.isArray(body.modalities)
        ? body.modalities
            .filter(
              (m: any) =>
                m &&
                ['boutique', 'catalog', 'private_allocation'].includes(m.id) &&
                typeof m.label === 'string'
            )
            .map((m: any) => ({
              id: m.id,
              label: sanitizeTrimmedString(m.label, 48),
              enabled: m.enabled !== false,
            }))
        : current.modalities,
      enabledCurrencies: enabledCurrencies.length > 0 ? enabledCurrencies : ['INR'],
      defaultCurrency: validCurrencies.has(body.defaultCurrency)
        ? body.defaultCurrency
        : current.defaultCurrency,
      coupons: Array.isArray(body.coupons)
        ? body.coupons
            .filter((cp: any) => cp && typeof cp.code === 'string')
            .slice(0, 40)
            .map((cp: any) => ({
              code: sanitizeTrimmedString(cp.code, 32).toUpperCase(),
              discountPercent: Math.max(1, Math.min(90, Number(cp.discountPercent || 10))),
              minOrderINR: Math.max(0, Number(cp.minOrderINR || 0)),
              active: cp.active !== false,
              description: sanitizeTrimmedString(cp.description || 'Promotional coupon', 120),
            }))
        : current.coupons,
      taxShippingZones: Array.isArray(body.taxShippingZones)
        ? body.taxShippingZones
            .filter((z: any) => z && typeof z.id === 'string' && typeof z.label === 'string')
            .slice(0, 20)
            .map((z: any) => ({
              id: sanitizeTrimmedString(z.id, 48),
              label: sanitizeTrimmedString(z.label, 80),
              taxRatePercent: Math.max(0, Math.min(50, Number(z.taxRatePercent || 0))),
              shippingFeeINR: Math.max(0, Number(z.shippingFeeINR || 0)),
              freeShippingThresholdINR: Math.max(0, Number(z.freeShippingThresholdINR || 0)),
            }))
        : current.taxShippingZones,
      productCustomizerGroups: Array.isArray(body.productCustomizerGroups)
        ? body.productCustomizerGroups
            .filter((g: any) => g && typeof g.key === 'string' && typeof g.label === 'string')
            .slice(0, 10)
            .map((g: any) => ({
              key: sanitizeTrimmedString(g.key, 40).toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
              label: sanitizeTrimmedString(g.label, 80),
              options: Array.isArray(g.options)
                ? g.options.map((o: unknown) => sanitizeTrimmedString(String(o), 60)).filter(Boolean).slice(0, 12)
                : [],
            }))
            .filter((g: EcommerceAttributeGroup) => g.options.length > 0)
        : current.productCustomizerGroups,
      checkout: {
        allowGuestCheckout:
          typeof body.checkout?.allowGuestCheckout === 'boolean'
            ? body.checkout.allowGuestCheckout
            : current.checkout.allowGuestCheckout,
        requirePhone:
          typeof body.checkout?.requirePhone === 'boolean'
            ? body.checkout.requirePhone
            : current.checkout.requirePhone,
        requireShippingPincode:
          typeof body.checkout?.requireShippingPincode === 'boolean'
            ? body.checkout.requireShippingPincode
            : current.checkout.requireShippingPincode,
        enableOrderNotes:
          typeof body.checkout?.enableOrderNotes === 'boolean'
            ? body.checkout.enableOrderNotes
            : current.checkout.enableOrderNotes,
        enableWaitlistOnOutOfStock:
          typeof body.checkout?.enableWaitlistOnOutOfStock === 'boolean'
            ? body.checkout.enableWaitlistOnOutOfStock
            : current.checkout.enableWaitlistOnOutOfStock,
        lowStockThreshold: Number.isFinite(Number(body.checkout?.lowStockThreshold))
          ? Math.max(1, Math.min(100, Number(body.checkout.lowStockThreshold)))
          : current.checkout.lowStockThreshold,
        primaryCtaLabel:
          typeof body.checkout?.primaryCtaLabel === 'string' && body.checkout.primaryCtaLabel.trim()
            ? sanitizeTrimmedString(body.checkout.primaryCtaLabel, 40)
            : current.checkout.primaryCtaLabel,
        allocationCtaLabel:
          typeof body.checkout?.allocationCtaLabel === 'string' && body.checkout.allocationCtaLabel.trim()
            ? sanitizeTrimmedString(body.checkout.allocationCtaLabel, 40)
            : current.checkout.allocationCtaLabel,
      },
      features: {
        enableWishlist:
          typeof body.features?.enableWishlist === 'boolean'
            ? body.features.enableWishlist
            : current.features.enableWishlist,
        enableProductCustomizer:
          typeof body.features?.enableProductCustomizer === 'boolean'
            ? body.features.enableProductCustomizer
            : current.features.enableProductCustomizer,
        enableDutyEstimator:
          typeof body.features?.enableDutyEstimator === 'boolean'
            ? body.features.enableDutyEstimator
            : current.features.enableDutyEstimator,
        enableAuthenticityChecker:
          typeof body.features?.enableAuthenticityChecker === 'boolean'
            ? body.features.enableAuthenticityChecker
            : current.features.enableAuthenticityChecker,
        enableStorefrontBookingCta:
          typeof body.features?.enableStorefrontBookingCta === 'boolean'
            ? body.features.enableStorefrontBookingCta
            : current.features.enableStorefrontBookingCta,
      },
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };

    ctx.repository.upsert('ecommerceConfigs', saved as any);
    return res.json({ ok: true, config: saved });
  });

  router.post('/ecommerce/config/reset', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actor = req.auth?.email || req.auth?.uid || 'operator';
    const fresh: EcommerceStorefrontConfig = {
      ...buildDefaultEcommerceConfig(tenantId),
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };
    ctx.repository.upsert('ecommerceConfigs', fresh as any);
    return res.json({ ok: true, config: fresh });
  });

  // Faceted catalog query combining authoritative stock with storefront filters
  router.get('/ecommerce/catalog', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const config = getTenantEcommerceConfig(ctx, tenantId);
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';

    const liveCatalog = persistence.listCatalogItems(tenantId);
    const merged = DEFAULT_PRODUCTS.map((p) => {
      const live = liveCatalog.find((c) => c.id === p.id || c.sku === p.sku);
      return {
        ...p,
        price: live ? live.unitPriceINR : p.price,
        stock: live ? live.stock : p.stock,
      };
    });

    let items = merged.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.subtitle.toLowerCase().includes(q) &&
        !item.sku.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sort === 'price_asc') items = [...items].sort((a, b) => a.price - b.price);
    if (sort === 'price_desc') items = [...items].sort((a, b) => b.price - a.price);

    return res.json({
      ok: true,
      tenantId,
      total: items.length,
      lowStockThreshold: config.checkout.lowStockThreshold,
      items,
    });
  });

  // Server-side coupon validation against tenant-customizable coupon rules
  router.post('/ecommerce/coupons/validate', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const config = getTenantEcommerceConfig(ctx, tenantId);
    const code = sanitizeTrimmedString(req.body?.code || '', 32).toUpperCase();
    const subtotalINR = Math.max(0, Number(req.body?.subtotalINR || 0));

    if (!code) {
      return res.status(400).json({ ok: false, error: 'Coupon code is required.' });
    }

    const match = config.coupons.find((c) => c.active && c.code.toUpperCase() === code);
    if (!match) {
      return res.status(404).json({ ok: false, error: `Coupon "${code}" is invalid or inactive.` });
    }
    if (subtotalINR < match.minOrderINR) {
      return res.status(400).json({
        ok: false,
        error: `Minimum order value of INR ${match.minOrderINR.toLocaleString('en-IN')} required for ${match.code}.`,
      });
    }

    const discountAmountINR = Math.round((subtotalINR * match.discountPercent) / 100);
    return res.json({
      ok: true,
      coupon: match,
      discountAmountINR,
      finalSubtotalINR: Math.max(0, subtotalINR - discountAmountINR),
    });
  });

  // Persisted Wishlist CRUD
  router.get('/ecommerce/wishlists', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorKey = req.auth?.uid || 'guest';
    const rec = ctx.repository.get<{ id: string; tenantId: string; productIds: string[] }>(
      'ecommerceWishlists',
      tenantId,
      `wish-${tenantId}-${actorKey}`
    );
    return res.json({ ok: true, productIds: rec?.productIds || [] });
  });

  router.post('/ecommerce/wishlists', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorKey = req.auth?.uid || 'guest';
    const productId = sanitizeTrimmedString(req.body?.productId || '', 80);
    if (!productId) return res.status(400).json({ ok: false, error: 'productId is required.' });

    const id = `wish-${tenantId}-${actorKey}`;
    const existing = ctx.repository.get<{ id: string; tenantId: string; productIds: string[] }>(
      'ecommerceWishlists',
      tenantId,
      id
    );
    const currentIds = new Set(existing?.productIds || []);
    if (currentIds.has(productId)) {
      currentIds.delete(productId);
    } else {
      currentIds.add(productId);
    }
    const next = Array.from(currentIds);
    ctx.repository.upsert('ecommerceWishlists', { id, tenantId, productIds: next });
    return res.json({ ok: true, productIds: next });
  });

  // Persisted Saved Carts for abandoned-cart recovery
  router.get('/ecommerce/saved-carts', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorKey = req.auth?.uid || 'guest';
    const rec = ctx.repository.get<{ id: string; tenantId: string; items: unknown[] }>(
      'ecommerceSavedCarts',
      tenantId,
      `cart-${tenantId}-${actorKey}`
    );
    return res.json({ ok: true, items: rec?.items || [] });
  });

  router.put('/ecommerce/saved-carts', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorKey = req.auth?.uid || 'guest';
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 50) : [];
    const id = `cart-${tenantId}-${actorKey}`;
    ctx.repository.upsert('ecommerceSavedCarts', { id, tenantId, items });
    return res.json({ ok: true, items });
  });

  return router;
}
