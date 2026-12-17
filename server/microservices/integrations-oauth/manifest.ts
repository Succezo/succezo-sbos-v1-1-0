import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const integrationsOauthManifest: MicroserviceModuleManifest = {
  id: 'integrations-oauth',
  name: 'Integrations, OAuth Vault, Omnichannel & Search Service',
  version: '2.0.0',
  description:
    'Manages OAuth 2.0 PKCE initiation and callbacks, AES-256-GCM encrypted credential storage, omnichannel admin dispatch, and unified cross-entity tenant search.',
  domain: 'integrations-gateway',
  ownerTeam: 'integrations-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['integration-hub', 'notifications', 'communication-hub'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: ['integrations.oauth.connect', 'admin.omnichannel.dispatch', 'search.global.read'],
  ownedBuckets: ['integrationHubData', 'communicationHubData'],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/oauth', '/admin/omnichannel', '/search'],
    rootMounts: ['/auth/callback'],
    publishedEvents: ['notifications.reply.received', 'integrations.oauth.connected'],
    consumedEvents: ['gbp.review.critical_alert', 'iot.alert.triggered'],
  },
  configSchema: [
    {
      key: 'oauthStateTtlSeconds',
      type: 'number',
      defaultValue: 600,
      description: 'Expiry window for OAuth 2.0 PKCE state sessions.',
    },
  ],
};
