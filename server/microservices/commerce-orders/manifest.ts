import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const commerceOrdersManifest: MicroserviceModuleManifest = {
  id: 'commerce-orders',
  name: 'Commerce, POS & Sales Pipeline Service',
  version: '2.0.0',
  description:
    'Manages storefront checkout, authoritative catalog pricing, Indian payment gateway initiation, HMAC-verified webhooks, POS shift & checkout operations, and B2B sales quotes/orders.',
  domain: 'commerce-revenue',
  ownerTeam: 'commerce-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['commerce', 'sales', 'pos'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: ['commerce.checkout.write', 'pos.shifts.manage', 'sales.pipeline.manage'],
  ownedBuckets: [
    'orders',
    'posShifts',
    'salesQuotes',
    'salesOrders',
    'deliveryChallans',
    'salesPipelines',
    'salesOpportunities',
    'salesProposals',
    'salesGovernance',
  ],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/orders', '/payments', '/webhooks', '/pos', '/sales'],
    publishedEvents: [
      'commerce.order.paid',
      'commerce.order.settled',
      'sales.deal.won',
      'ecommerce.checkout.submitted',
    ],
    consumedEvents: ['crm.lead.qualified', 'inventory.stock.reserved'],
  },
  configSchema: [
    {
      key: 'defaultCurrency',
      type: 'string',
      defaultValue: 'INR',
      description: 'Default transaction currency code.',
    },
    {
      key: 'strictWebhookHmac',
      type: 'boolean',
      defaultValue: true,
      description: 'Require HMAC-SHA256 verification on payment webhooks.',
    },
  ],
};
