# Developer Handbook: Building, Upgrading & Replacing Microservice Modules

This guide explains how any engineer—junior or senior—can locate, configure, add, test, upgrade, or hot-replace an independent microservice module without needing to understand the entire platform.

## 1. Standard Microservice Folder Layout

Every backend microservice lives under `server/microservices/<module-id>/`:

```
server/microservices/<module-id>/
├── manifest.ts      # Module ID, SemVer version, platform compatibility, dependencies, ownedBuckets, contract, configSchema
├── controller.ts    # Express Router factory receiving ModuleRuntimeContext (HTTP layer only)
├── index.ts         # MicroserviceModuleDefinition wiring manifest, migrations, healthCheck, and lifecycle hooks
└── README.md        # Module-specific responsibilities, endpoints, dependencies, and events
```

## 2. Creating a New Microservice in 4 Steps

1. **Define the Manifest (`manifest.ts`)**
   - Declare a unique `id`, SemVer `version`, `platformCompatibility` (e.g. `"^2.0.0"`), explicit `dependencies`, `permissions`, `ownedBuckets`, `contract` (`apiVersion`, `contractVersion`, `mountPrefixes`), and `configSchema`.
2. **Build the Controller (`controller.ts`)**
   - Export `create<Name>Controller(ctx: ModuleRuntimeContext): Router`.
   - Use `ctx.repository` for database reads/writes (strictly confined to `ownedBuckets`).
   - Use `ctx.infrastructure.eventBus.publish(...)` or signed `ctx.issueServiceToken(...)` calls to communicate with other modules—never import another module's internal files.
3. **Export the Module Definition (`index.ts`)**
   - Wrap with `createStandardDomainModule({ manifest, createRouter, migrations, healthCheck })`.
4. **Register in `server/platform/registry/bootstrapRegistry.ts`**
   - Add your module to `PLATFORM_MICROSERVICE_MODULES`. The registry validates platform compatibility and SemVer dependencies automatically and mounts it into `/api/v1/*` and `/api/*`.

## 3. Safe Upgrades, Migrations & Rollbacks

```ts
// Upgrade a module with ordered migrations and automatic rollback on failure
await centralModuleRegistry.upgrade('inventory-procurement', inventoryV2_1Module, 'ops-admin');

// Revert to the previous version checkpoint and execute down() migrations
await centralModuleRegistry.rollback('inventory-procurement', 'ops-admin');
```

## 4. Zero-Downtime Hot Replacement

A module can be replaced at runtime without touching unrelated modules as long as its published API contract (`apiVersion`, `contractVersion` major version, and `mountPrefixes`) remains backward compatible:

```ts
await centralModuleRegistry.replaceModule('crm-engagement', crmV2Replacement, 'platform-admin');
```

Incompatible contract replacements (breaking major version bump or dropped mount prefix) are rejected automatically and logged to the lifecycle audit trail.

## 5. Registry REST Control Plane (`/api/v1/registry`)

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/registry/catalog` | Discover all registered modules, versions, states, contracts, and owned buckets |
| `GET` | `/api/v1/registry/health` | Run live health checks across all microservices |
| `GET` | `/api/v1/registry/graph` | Inspect dependency graph and permission matrix |
| `GET` | `/api/v1/registry/audit-logs` | View immutable module lifecycle audit history |
| `POST` | `/api/v1/registry/modules/:id/activate` | Activate an installed/inactive module (validates dependencies) |
| `POST` | `/api/v1/registry/modules/:id/deactivate` | Deactivate a module (blocks if active dependents exist; enforces HTTP 503 at gateway) |
| `POST` | `/api/v1/registry/modules/:id/rollback` | Roll back a module to its previous version checkpoint |
| `PATCH` | `/api/v1/registry/modules/:id/config` | Validate and update module-level configuration |
