# Integrations, OAuth Vault, Omnichannel & Search Service (`integrations-oauth`)

- **Module ID**: `integrations-oauth`
- **Version**: `2.0.0` (API Contract: `v1/2.0.0`)
- **Dependencies**: core-platform@^2.0.0
- **API Mount Prefixes**: `/oauth, /admin/omnichannel, /search, /auth/callback`
- **Owned Data Buckets**: Stateless (encrypted vault via security service)

## Architecture & Isolation Rules
- Exposed through the Centralized API Gateway at both `/api/v1/*` and `/api/*`.
- Governed by the Centralized Module Registry (`server/platform/registry/ModuleRegistry.ts`).
- Must only access its own declared data buckets via `ScopedModuleRepository`.
- Communicates with other microservices via published contracts, `CrossModuleEventBus`, or signed `X-Service-Token` headers.
