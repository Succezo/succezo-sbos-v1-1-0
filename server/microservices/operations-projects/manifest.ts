import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const operationsProjectsManifest: MicroserviceModuleManifest = {
  id: 'operations-projects',
  name: 'Operations, Projects, Support & Agreements Service',
  version: '2.0.0',
  description:
    'Manages project task tracking, AI-classified support tickets, event-driven workflow automation rules, and cryptographically sealed digital agreements.',
  domain: 'operations-workflow',
  ownerTeam: 'operations-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['projects', 'support'],
  dependencies: [
    { moduleId: 'core-platform', versionRange: '^2.0.0' },
    { moduleId: 'ai-intelligence', versionRange: '^2.0.0', optional: true },
  ],
  permissions: [
    'operations.tasks.manage',
    'operations.support.manage',
    'operations.workflows.execute',
    'operations.agreements.sign',
  ],
  ownedBuckets: [
    'tasks',
    'tickets',
    'workflows',
    'workflowRuns',
    'agreements',
  ],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/tasks', '/support', '/workflows', '/agreements'],
    publishedEvents: [
      'projects.milestone.billable',
      'agreements.contract.sealed',
    ],
    consumedEvents: ['gbp.review.escalated_support', 'analytics.kpi.anomaly_detected'],
  },
  configSchema: [
    {
      key: 'enableAiTicketClassification',
      type: 'boolean',
      defaultValue: true,
      description: 'Auto-classify incoming support tickets by urgency and topic.',
    },
    {
      key: 'enforceAgreementSealImmutability',
      type: 'boolean',
      defaultValue: true,
      description: 'Lock signed agreements with SHA-256 tamper-evident seals.',
    },
  ],
};
