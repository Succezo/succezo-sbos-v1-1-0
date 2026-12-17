# Succezo Business OS — Unified Microservices Architecture Standard (v2.0.0)

This specification defines the single architectural standard enforced across the entire codebase, both at runtime (`GET /api/v1/gateway/architecture`) and in automated CI validation (`npm run test:architecture`).

## 1. Strict 5-Layer Separation

1. **Frontend Layer (`src/`)**
   - `src/components/`: Pure presentation & interactive workspace components (no direct Firestore/outbox transport logic).
   - `src/services/`: Interface-driven domain service containers (`AuthTenantService`, `FinanceService`, `CrmService`, `CommerceService`, `LmsService`, `SiteCmsService`, `OperationsService`, `StressTestService`) wired exclusively through `src/services/contracts.ts` in `ServiceContainer.ts`.
   - `src/platform/`: Centralized client `ModuleRegistry` (32 Blueprint manifests with DAG & lifecycle hooks), canonical cross-module `EventBus` (with idempotency, fault isolation, and DLQ replay), and versioned `apiClient` (`/api/v1/*`, correlation tracing, Bearer auth, tenant context propagation).
2. **Middleware Layer (`server/middleware/`)**
   - `correlation.ts`: Distributed `X-Correlation-Id` tracing & child request logger.
   - `securityHeaders.ts`: Security headers, production HSTS, strict non-wildcard origin-checked CORS.
   - `inputSanitizer.ts`: Recursive prototype-pollution (`__proto__`, `constructor`, `prototype`) & null-byte sanitization across `body`, `query`, and `params`.
   - `authPolicy.ts`: Normalized public/authenticated/RBAC/S2S (`X-Service-Token`) policy gate + rate limiting.
   - `tenantContext.ts`: Sanitized tenant isolation resolved from verified auth/service claims.
   - `errorHandler.ts`: Standardized JSON error envelopes (`{ ok: false, code, error, correlationId }`).
3. **API Gateway Layer (`server/gateway/ApiGateway.ts`)**
   - Versioned `/api/v1/*` and backwards-compatible `/api/*` routing.
   - Live module lifecycle gating (deactivating a module immediately serves `503 MODULE_INACTIVE` without restart).
   - Contract response headers (`X-Module-Id`, `X-Module-Version`, `X-Contract-Version`, `X-API-Version`).
   - Service discovery (`/gateway/routes`), aggregated health (`/gateway/health`), and live conformance audit (`/gateway/architecture`).
4. **Independent Microservices Layer (`server/microservices/<module-id>/`)**
   - Every single one of the **15 domain microservices** conforms strictly to the **7-file Canonical Module Standard**:
     1. `manifest.ts` — Unique ID, SemVer version, domain, ownerTeam, platformCompatibility, dependencies, permissions, exclusive `ownedBuckets`, `contract`, and `configSchema`.
     2. `contract.ts` — Published API & Event contract descriptor + typed `I<Module>Service` interface.
     3. `repository.ts` — Module-scoped repository extending `BaseMicroserviceRepository` (enforcing `ScopedModuleRepository` data-ownership boundaries).
     4. `service.ts` — Application/domain service extending `BaseMicroserviceService` (logging, config, cache/storage/jobQueue, event bus, S2S tokens, health telemetry).
     5. `controller.ts` — Express HTTP transport adapter wired to `ctx` & `create<Module>Service(ctx)`.
     6. `index.ts` — Standardized `createStandardDomainModule` export + uniform re-exports.
     7. `README.md` — Module ownership, endpoints, events, and configuration documentation.
5. **Data & Infrastructure Layer (`server/infrastructure/`, `server/platform/registry/`)**
   - `CentralModuleRegistry`: SemVer compatibility, DAG dependency resolution, ordered migrations, auto-rollback on failed upgrades, contract-safe hot replacement, and immutable lifecycle audit logs.
   - `ScopedModuleRepository`: Enforces strict single-owner bucket boundaries (`ModuleOwnershipViolationError` HTTP 403 on cross-module access).
   - Pluggable `ICacheProvider`, `IObjectStorageProvider` (with path-traversal confinement), `IBackgroundJobQueue`, structured `ILogger`, and HMAC-SHA256 `ServiceAuth`.

## 2. Single-Owner Governance Invariants

- **Zero cross-microservice internal imports**: Modules only import from `../_shared/*`, shared infrastructure, or another module's published `contract.ts`.
- **Zero data-bucket collisions**: Every tenant data bucket has at most one authoritative owner microservice.
- **100% single-owner Blueprint coverage**: All 39 catalog modules (`MODULE_SERVICE_CATALOG`) are mapped to exactly one microservice owner with zero missing or duplicate assignments.
- **Zero mount-prefix collisions**: Each API mount prefix resolves unambiguously through the API Gateway.
