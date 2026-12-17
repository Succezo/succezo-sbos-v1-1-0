# 32-Module Blueprint Gateway, Event Bus & Universal Platform Service (`blueprint-services`)

- **Module ID**: `blueprint-services`
- **Version**: `2.0.0` (API Contract: `v1/2.0.0`)
- **Dependencies**: core-platform@^2.0.0
- **API Mount Prefixes**: `/platform, /services, /events, /rag, /domains, /ai/agent, /ai/approvals`
- **Owned Data Buckets**: agencies, agencyClients, agencyModulePolicies, clientModuleOverrides, blueprintModuleRecords, canonicalEvents, moduleApprovalGates, knowledgeDocuments, knowledgeChunks, ragFeedback, agentApprovals, customDomains, storedObjects, backupSnapshots, platformJobs, rbacPolicies

## Architecture & Isolation Rules
- Exposed through the Centralized API Gateway at both `/api/v1/*` and `/api/*`.
- Governed by the Centralized Module Registry (`server/platform/registry/ModuleRegistry.ts`).
- Must only access its own declared data buckets via `ScopedModuleRepository`.
- Communicates with other microservices via published contracts, `CrossModuleEventBus`, or signed `X-Service-Token` headers.
