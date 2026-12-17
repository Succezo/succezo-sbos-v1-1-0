import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const accountingFinanceManifest: MicroserviceModuleManifest = {
  id: 'accounting-finance',
  name: 'Accounting, Ledger & Finance Service',
  version: '2.0.0',
  description:
    'Enforces balanced double-entry journal validation & reversal, GST invoicing, payment allocation, credit notes, AR/AP aging & tax summaries, and field expense approvals.',
  domain: 'finance-ledger',
  ownerTeam: 'finance-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['accounting', 'finance', 'billing', 'compliance'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: ['accounting.journals.write', 'finance.invoices.manage', 'finance.expenses.review'],
  ownedBuckets: ['journals', 'invoices', 'invoicePayments', 'fieldExpenseClaims'],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/accounting', '/finance', '/field-expenses'],
    publishedEvents: ['accounting.period.closed'],
    consumedEvents: ['sales.deal.won', 'commerce.order.settled', 'projects.milestone.billable'],
  },
  configSchema: [
    {
      key: 'enforceBalancedDoubleEntry',
      type: 'boolean',
      defaultValue: true,
      description: 'Block any journal posting where total debits do not equal total credits.',
    },
    {
      key: 'defaultGstJurisdiction',
      type: 'string',
      defaultValue: 'IN',
      description: 'Default GST tax jurisdiction.',
    },
  ],
};
