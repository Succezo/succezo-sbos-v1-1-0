import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const verticalsEnterpriseManifest: MicroserviceModuleManifest = {
  id: 'verticals-enterprise',
  name: 'Multi-Industry Verticals Service (35 Sectors)',
  version: '2.0.0',
  description:
    'Owns specialized industry-pack operational records across Manufacturing BOM, Real Estate BOQ, Jewellery Bullion, Salon Studio, Healthcare/Pharma, Hospitality, Agro-Dairy, Fleet, and Institutions.',
  domain: 'industry-verticals',
  ownerTeam: 'verticals-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['verticals', 'dine', 'food-restaurant', 'hospitality', 'healthcare'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: ['verticals.records.read', 'verticals.records.write'],
  ownedBuckets: ['verticalRecords', 'healthcareData'],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/verticals'],
    publishedEvents: ['healthcare.encounter.billed', 'dine.order.submitted'],
    consumedEvents: ['booking.slot.confirmed'],
  },
  configSchema: [
    {
      key: 'strictDomainAllowlist',
      type: 'boolean',
      defaultValue: true,
      description: 'Restrict vertical record creation to verified sector domains.',
    },
  ],
};
