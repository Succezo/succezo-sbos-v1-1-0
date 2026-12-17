# Operations, Projects, Support & Agreements Service (`operations-projects`)

- **Module ID**: `operations-projects`
- **Version**: `2.0.0` (API Contract: `v1/2.0.0`)
- **Dependencies**: core-platform@^2.0.0, ai-intelligence@^2.0.0 (optional)
- **API Mount Prefixes**: `/appointments, /workspace, /tasks, /support, /workflows, /agreements`
- **Owned Data Buckets**: appointments, calendarSyncConfigs, tasks, tickets, workflows, workflowRuns, agreements

## Architecture & Isolation Rules
- Exposed through the Centralized API Gateway at both `/api/v1/*` and `/api/*`.
- Governed by the Centralized Module Registry (`server/platform/registry/ModuleRegistry.ts`).
- Must only access its own declared data buckets via `ScopedModuleRepository`.
- Communicates with other microservices via published contracts, `CrossModuleEventBus`, or signed `X-Service-Token` headers.
