import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const aiIntelligenceManifest: MicroserviceModuleManifest = {
  id: 'ai-intelligence',
  name: 'AI Intelligence & Hybrid Gateway Service',
  version: '2.0.0',
  description:
    'Owns hybrid Gemini AI routing, business concierge chat, industry-contextual SOP assistance, marketing pitch/copy generation, executive analytics insights, and LMS tutoring.',
  domain: 'intelligence',
  ownerTeam: 'ai-platform',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['ai-service', 'multi-agent', 'analytics'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: ['ai.gateway.invoke', 'ai.copy.generate', 'ai.analytics.read'],
  ownedBuckets: ['aiUsage', 'analyticsData', 'aiServiceData', 'multiAgentData'],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/ai', '/gemini', '/analytics'],
    publishedEvents: ['ai.plan.generated', 'analytics.kpi.anomaly_detected'],
    consumedEvents: [],
  },
  configSchema: [
    {
      key: 'defaultModel',
      type: 'string',
      defaultValue: 'gemini-2.5-flash',
      description: 'Default Gemini model alias for conversational and copy tasks.',
    },
    {
      key: 'enableSearchGrounding',
      type: 'boolean',
      defaultValue: true,
      description: 'Allow Google Search Grounding for live industry trend queries.',
    },
  ],
};
