import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const crmEngagementManifest: MicroserviceModuleManifest = {
  id: 'crm-engagement',
  name: 'CRM 360, Intelligence & Staff vCard Service',
  version: '2.0.0',
  description:
    'Manages customer 360 records, timeline interactions, AI sentiment/lead scoring/conversion forecasting, voice memo summaries, and enterprise Staff Digital vCards & scan analytics.',
  domain: 'customer-engagement',
  ownerTeam: 'crm-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['crm'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: ['crm.customers.write', 'crm.scoring.invoke', 'crm.vcards.manage'],
  ownedBuckets: [
    'customers',
    'timeline',
    'crmAccounts',
    'crmLeads',
    'crmSegments',
    'crmCases',
    'crmSettings',
    'staffVCards',
    'vcardStandards',
    'vcardScanEvents',
  ],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/crm', '/staff-vcards', '/public/staff-vcards'],
    publishedEvents: ['crm.lead.qualified', 'crm.vcard.scanned'],
    consumedEvents: ['gbp.reviewer.linked_crm'],
  },
  configSchema: [
    {
      key: 'deduplicationStrictMode',
      type: 'boolean',
      defaultValue: true,
      description: 'Deduplicate CRM leads by normalized email and phone number.',
    },
    {
      key: 'publicVCardEnabled',
      type: 'boolean',
      defaultValue: true,
      description: 'Allow public resolution of active Staff vCard share URLs.',
    },
  ],
};
