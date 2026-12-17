# Commerce, POS & Sales Pipeline Service (`commerce-orders`)

- **Module ID**: `commerce-orders`
- **Version**: `2.0.0` (API Contract: `v1/2.0.0`)
- **Dependencies**: core-platform@^2.0.0
- **API Mount Prefixes**: `/orders, /payments, /webhooks, /pos, /sales`
- **Owned Data Buckets**: orders, posShifts, salesQuotes, salesOrders, deliveryChallans

## Architecture & Isolation Rules
- Exposed through the Centralized API Gateway at both `/api/v1/*` and `/api/*`.
- Governed by the Centralized Module Registry (`server/platform/registry/ModuleRegistry.ts`).
- Must only access its own declared data buckets via `ScopedModuleRepository`.
- Communicates with other microservices via published contracts, `CrossModuleEventBus`, or signed `X-Service-Token` headers.
