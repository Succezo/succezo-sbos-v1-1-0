# Modular Microservices Architecture & Complete Restructure Blueprint

## 1. Comprehensive Codebase Audit Findings

Prior to restructuring, a full audit of the codebase identified the following architectural bottlenecks:

| Area | Pre-Restructure State | Target Modular Architecture |
|---|---|---|
| **Server Entry Point** | Monolithic `server.ts` (5,491 lines, 140 inline Express route handlers mixing HTTP, AI prompts, database persistence, webhooks, and Vite bootstrap) | Thin `server.ts` bootstrapper (~140 lines) wiring Infrastructure → Middleware → Module Registry → API Gateway → Static/Vite host |
| **Layer Separation** | Middleware, route handlers, domain services, and persistence calls interleaved across `server.ts` | Strict 5-layer separation: **Frontend** (`src/platform/*`), **Middleware** (`server/middleware/*`), **API Gateway** (`server/gateway/*`), **Backend Microservices** (`server/microservices/*`), and **Infrastructure** (`server/infrastructure/*`, `server/config/*`) |
| **Module Lifecycle** | Static entitlement catalog only; no runtime install, activate, deactivate, upgrade, migration, rollback, or hot-replace engine | **Centralized Module Registry** (`server/platform/registry/ModuleRegistry.ts`) with SemVer dependency validation, ordered migrations + rollback checkpoints, contract-checked hot replacement, health checks, and immutable lifecycle audit logs |
| **Data Ownership** | Direct global `persistence` calls across routes without module bucket ownership boundaries | `ScopedModuleRepository` enforcing per-module `ownedBuckets`; unauthorized cross-module bucket access throws `ModuleOwnershipViolationError` (HTTP 403) and logs a security audit event |
| **API Versioning & Routing** | Unversioned `/api/*` paths directly mounted on root Express app | Centralized **API Gateway** serving versioned `/api/v1/*` and backwards-compatible `/api/*`, emitting contract headers (`X-API-Version`, `X-Module-Id`, `X-Module-Version`, `X-Contract-Version`) and live `503 MODULE_INACTIVE` gating |
| **Security & Observability** | No request correlation IDs, no recursive prototype-pollution sanitization middleware, no service-to-service auth tokens, no strict non-wildcard CORS layer | Correlation ID tracing (`X-Correlation-Id`), structured redacting JSON logger, recursive prototype-pollution & null-byte sanitizer, strict non-wildcard CORS, HMAC-SHA256 Service-to-Service auth (`X-Service-Token`), standardized `AppError` handler |

---

## 2. Strict Five-Layer Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. FRONTEND LAYER (src/platform/*, src/modules/*, src/components/*)     │
│    Typed API Client (Bearer Auth + Tenant + Correlation ID + /api/v1)   │
│    Module Lifecycle Console UI · SZ Glassed Design System               │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS + X-Correlation-Id + Bearer JWT
┌───────────────────────────────▼─────────────────────────────────────────┐
│ 2. MIDDLEWARE LAYER (server/middleware/*)                               │
│    Correlation Tracing · Security Headers & Strict CORS · JSON Limits   │
│    Input Sanitizer · Centralized Auth/RBAC Policy · Tenant Context      │
│    Standardized AppError Handler                                        │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────────────┐
│ 3. API GATEWAY & MODULE REGISTRY LAYER                                  │
│    server/gateway/ApiGateway.ts       (/api/v1/* + /api/* + discovery)  │
│    server/platform/registry/          (Lifecycle, SemVer, Migrations)   │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Hot-Swappable Module Proxy (503 Gate)
┌───────────────────────────────▼─────────────────────────────────────────┐
│ 4. INDEPENDENT BACKEND MICROSERVICES (server/microservices/*)           │
│    15 Isolated Domain Services · 39/39 (100%) Module Coverage           │
│    Inter-module communication ONLY via APIs, S2S Auth, or Event Bus     │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ ScopedModuleRepository (Bucket Guards)
┌───────────────────────────────▼─────────────────────────────────────────┐
│ 5. DATA & PLUGGABLE INFRASTRUCTURE LAYER (server/infrastructure/*)      │
│    Persistence (Postgres/Firestore/WAL) · Cache · Object Storage        │
│    Background Job Queue · Service-to-Service Auth · Structured Logger   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Independent Domain Microservices Catalogue (15 Services · 39/39 Module Coverage)

| Module ID | Domain Layer | Blueprint & Add-On IDs | Mount Prefixes | Owned Data Buckets |
|---|---|---|---|---|
| `core-platform` | `platform-core` | `auth`, `tenancy`, `rbac`, `analytics`, `reports`, `audit`, `notifications`, `documents` | `/health`, `/ready`, `/auth`, `/persistence`, `/capabilities`, `/integrations`, `/robots.txt`, `/sitemap.xml` | `platformConfigs`, `auditLogs`, `outbox` |
| `blueprint-services` | `platform-core` | `workflow`, `automation`, `domains`, `ai-core`, `ai-agents`, `ai-rag`, `developer`, `marketplace`, `security`, `white-label`, `backup` | `/platform`, `/services`, `/events`, `/rag`, `/domains`, `/ai/agent`, `/ai/approvals`, `/support/tickets/classify` | `agencies`, `agencyClients`, `agencyModulePolicies`, `clientModuleOverrides`, `blueprintModuleRecords`, `moduleCustomizations`, `canonicalEvents`, `moduleApprovalGates`, `knowledgeDocuments`, `knowledgeChunks`, `ragFeedback`, `agentApprovals`, `customDomains`, `storedObjects`, `backupSnapshots`, `platformJobs`, `rbacPolicies` |
| `ai-intelligence` | `intelligence` | *(AI gateway & usage metering)* | `/ai`, `/gemini`, `/analytics` | `aiUsage` |
| `landing-experience` | `customer-experience` | `landing-cms`, `cms`, `customization` | `/landing` | `landingConfigs`, `landingVersions` |
| `ecommerce-storefront` | `commerce-revenue` | `ecommerce` | `/ecommerce` | `ecommerceConfigs`, `ecommerceWishlists`, `ecommerceSavedCarts` |
| `booking-scheduling` | `operations-workflow` | `booking` | `/booking`, `/appointments`, `/workspace` | `bookingConfigs`, `appointments`, `calendarSyncConfigs` |
| `commerce-orders` | `commerce-revenue` | `commerce`, `sales`, `pos` | `/orders`, `/payments`, `/webhooks`, `/pos`, `/sales` | `orders`, `posShifts`, `salesQuotes`, `salesOrders`, `deliveryChallans` |
| `accounting-finance` | `finance-ledger` | `accounting`, `finance`, `billing`, `compliance` | `/accounting`, `/finance`, `/field-expenses` | `journals`, `invoices`, `invoicePayments`, `fieldExpenseClaims` |
| `crm-engagement` | `customer-engagement` | `crm`, `marketing`, `communications`, `vcards` | `/crm`, `/staff-vcards`, `/public/staff-vcards` | `customers`, `timeline`, `crmAccounts`, `crmLeads`, `crmSegments`, `crmCases`, `staffVCards`, `vcardStandards`, `vcardScanEvents` |
| `hrms-payroll` | `people-hrms` | `hrms` | `/hrms` | `employees`, `payruns`, `hrmsSecurityPolicies`, `biometricCredentials`, `terminalPunches`, `fieldVisits`, `supervisorAlerts`, `orgHierarchy`, `leavePolicies`, `leaveRequests`, `holidayCalendars` |
| `operations-projects` | `operations-workflow` | `projects`, `support` | `/tasks`, `/support`, `/workflows`, `/agreements` | `tasks`, `tickets`, `workflows`, `workflowRuns`, `agreements` |
| `inventory-procurement` | `supply-chain` | `inventory`, `procurement`, `logistics`, `qr-assets` | `/inventory`, `/procurement`, `/erp`, `/logistics` | `stockMovements`, `purchaseOrders`, `vendorBills`, `damageReturns`, `assetQrTags`, `qrMovementLogs` |
| `growth-reputation` | `growth-reputation` | `gbp`, `reviews`, `social`, `education` | `/growth`, `/marketing`, `/social`, `/lms` | `gbpLocations`, `gbpPosts`, `gbpReviews`, `gbpReviewTemplates`, `gbpReviewRules`, `gbpReviewCampaigns`, `socialPosts`, `lmsState` |
| `verticals-enterprise` | `industry-verticals` | `real-estate`, `hospitality`, `healthcare` | `/verticals` | `verticalRecords` |
| `integrations-oauth` | `integrations-gateway` | `integrations` | `/oauth`, `/admin/omnichannel`, `/search`, `/auth/callback` | *(stateless vault & OAuth orchestration)* |

---

## 4. Full Customization Capabilities

- **Landing Page (`landing-experience`)**: Brand theme, typography, announcement bar, SEO metadata, navigation/footer links, section ordering/toggling, block-level styling, versioned publish/restore snapshots, and lead-capture CRM handoff.
- **Ecommerce Storefront (`ecommerce-storefront`)**: Announcement banners, dynamic storefront copy, customizable categories & modalities, enabled currencies, coupon rules, tax & shipping zones, dynamic product customizer attribute groups, checkout rules, low-stock thresholds, wishlists, and inline Storefront Customization Studio.
- **Booking & Scheduling (`booking-scheduling`)**: Multi-branch locations, customizable service catalog (duration, fee, deposit, virtual/in-person/hybrid mode), specialist/host roster, working days/hours, slot interval & buffer times, custom intake questions, real-time availability, atomic 409 double-booking conflict protection, and public landing widget (`BookingLandingSection`).
- **All 32 Blueprint Modules + 7 Add-Ons (`blueprint-services` + `ModuleCustomizationPanel`)**: Per-module display name, description, singular/plural terminology, record code prefix, default currency, custom workflow status pipeline, dynamic custom field schemas (`text`, `number`, `date`, `select`, `checkbox`, `url`, `email`), approval thresholds, SLA targets, auto-event publishing, table density, and one-click reset.

---

## 5. Security & Governance Baseline

- **Centralized Auth & RBAC**: Every `/api/*` and `/api/v1/*` request passes through `createApiAuthPolicyMiddleware()` verifying Firebase RS256 Bearer ID tokens and role clearance (`superadmin`, `admin`, `staff`, `agency`). Only explicitly whitelisted public read/submission routes are unauthenticated; all admin customization mutations require valid authentication.
- **Service-to-Service Auth**: Internal service invocations use short-lived HMAC-SHA256 signed `X-Service-Token` headers (`issueServiceToken`, `verifyServiceToken`, `requireServiceAuth`) with audience, expiry, and scope checks.
- **Data Ownership Isolation**: `ScopedModuleRepository` enforces bucket ownership at runtime and logs denied cross-boundary attempts.
- **Input & Transport Hardening**: Recursive prototype-pollution & null-byte sanitization, explicit non-wildcard CORS allowlist, strict JSON payload limits, path-confined object storage, secret redaction in structured logs, and production-safe standardized error envelopes.

---

## 5. Running, Testing & Deploying

```bash
# Development server (port 3000)
npm run dev

# TypeScript lint check
npm run lint

# Full automated audit + microservices architecture tests
npm test
npm run test:architecture

# Production build & start
npm run build
npm start
```
