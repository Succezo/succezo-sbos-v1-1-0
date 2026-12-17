import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const ecommerceStorefrontManifest: MicroserviceModuleManifest = {
  id: 'ecommerce-storefront',
  name: 'Ecommerce Storefront, Merchandising & Customization Service',
  version: '2.0.0',
  description:
    'Owns customer-facing storefront layout, customizable product categories & modalities, multi-currency & tax/shipping zone rules, promo banners, server-validated coupon campaigns, wishlists, saved carts, and configurable product attribute customizers.',
  domain: 'commerce-revenue',
  ownerTeam: 'storefront-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['ecommerce'],
  dependencies: [
    { moduleId: 'core-platform', versionRange: '^2.0.0' },
    { moduleId: 'commerce-orders', versionRange: '^2.0.0' },
  ],
  permissions: [
    'ecommerce.config.read',
    'ecommerce.config.write',
    'ecommerce.catalog.read',
    'ecommerce.wishlists.manage',
    'ecommerce.carts.manage',
  ],
  ownedBuckets: [
    'ecommerceConfigs',
    'ecommerceWishlists',
    'ecommerceSavedCarts',
    'ecommerceOperations',
    'ecommerceSubscriptions',
  ],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/ecommerce'],
    publishedEvents: [
      'ecommerce.config.updated',
      'ecommerce.wishlist.updated',
      'ecommerce.cart.saved',
    ],
    consumedEvents: ['commerce.order.paid', 'inventory.stock.reserved'],
  },
  configSchema: [
    {
      key: 'lowStockThreshold',
      type: 'number',
      defaultValue: 5,
      description: 'Inventory count below which storefront displays low-stock urgency indicators.',
    },
    {
      key: 'allowGuestCheckout',
      type: 'boolean',
      defaultValue: true,
      description: 'Allow visitors to complete checkout without creating an authenticated portal account.',
    },
  ],
};
