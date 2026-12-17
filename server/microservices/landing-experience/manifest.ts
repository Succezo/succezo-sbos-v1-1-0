import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const landingExperienceManifest: MicroserviceModuleManifest = {
  id: 'landing-experience',
  name: 'Landing Page, CMS & Brand Customization Service',
  version: '2.0.0',
  description:
    'Owns public landing page composition, section ordering/visibility, per-block styling overrides, SZ Glassed design system tokens, announcement bars, SEO metadata, snapshot versioning/rollback, and UTM-attributed lead capture.',
  domain: 'growth-reputation',
  ownerTeam: 'experience-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['landing-cms', 'cms', 'customization'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: [
    'landing.config.read',
    'landing.config.write',
    'landing.versions.publish',
    'landing.leads.capture',
  ],
  ownedBuckets: ['landingConfigs', 'landingVersions', 'cmsData', 'landingCmsData', 'customizationData'],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/landing'],
    publishedEvents: [
      'landing-cms.config.updated',
      'landing-cms.version.published',
      'landing-cms.lead.captured',
    ],
    consumedEvents: ['cms.content.published'],
  },
  configSchema: [
    {
      key: 'maxSavedVersions',
      type: 'number',
      defaultValue: 25,
      description: 'Maximum published landing page snapshots retained per tenant for rollback.',
    },
    {
      key: 'enablePublicLeadCapture',
      type: 'boolean',
      defaultValue: true,
      description: 'Accept public UTM-attributed lead forms and forward them to CRM via the Event Bus.',
    },
  ],
};
