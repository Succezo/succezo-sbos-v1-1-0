# Core Platform & Observability Service (`core-platform`)

- **Module ID**: `core-platform`
- **Version**: `2.0.0` (API Contract: `v1/2.0.0`)
- **Dependencies**: None (root critical service)
- **API Mount Prefixes**: `/health, /ready, /auth, /persistence, /capabilities, /integrations, /robots.txt, /sitemap.xml`
- **Owned Data Buckets**: platformConfigs, auditLogs, outbox

## Architecture & Isolation Rules
- Exposed through the Centralized API Gateway at both `/api/v1/*` and `/api/*`.
- Governed by the Centralized Module Registry (`server/platform/registry/ModuleRegistry.ts`).
- Must only access its own declared data buckets via `ScopedModuleRepository`.
- Communicates with other microservices via published contracts, `CrossModuleEventBus`, or signed `X-Service-Token` headers.
