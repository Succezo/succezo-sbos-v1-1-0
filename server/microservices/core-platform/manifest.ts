import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const corePlatformManifest: MicroserviceModuleManifest = {
  id: 'core-platform',
  name: 'Core Platform & Observability Service',
  version: '2.0.0',
  description:
    'Provides foundational health/readiness probes, auth session inspection, capability registry, persistence telemetry, integration health, and SEO crawl endpoints.',
  domain: 'platform-core',
  ownerTeam: 'platform-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['database', 'storage'],
  dependencies: [],
  permissions: ['platform.health.read', 'platform.capabilities.read', 'platform.session.read'],
  ownedBuckets: ['platformConfigs', 'auditLogs', 'outbox'],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/health', '/ready', '/auth', '/persistence', '/capabilities', '/integrations'],
    rootMounts: ['/robots.txt', '/sitemap.xml'],
    publishedEvents: ['platform.health.checked'],
    consumedEvents: [],
  },
  configSchema: [
    {
      key: 'healthCacheTtlSeconds',
      type: 'number',
      defaultValue: 15,
      description: 'Cache TTL for non-critical health telemetry responses.',
    },
    {
      key: 'seoSitemapEnabled',
      type: 'boolean',
      defaultValue: true,
      description: 'Enables dynamic /robots.txt and /sitemap.xml generation.',
    },
  ],
  critical: true,
};
