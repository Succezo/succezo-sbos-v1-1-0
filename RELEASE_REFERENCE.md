# Succezo Business OS 1.1

This is the release reference for application version **1.1.0**. The versioned HTTP API remains `/api/v1`, and existing module contract versions remain in place for compatibility.

| Topic | Current configuration |
| --- | --- |
| Runtime | Node 26.13.1 LTS is the build and deployment baseline. The package also declares support for Node 24.22.3 or later in the 24.x line. |
| Dependency source | The tables below are generated from the npm lockfile. Use `npm ci` for a repeatable install. |
| Application | Vite and React compile the frontend into `dist/`. The Express server bundle is in `dist-server/`. Start with `npm start` or the included `app.cjs` entry point. |
| Modules | The gateway registers 15 backend services covering the 39 catalog modules. The registry and module manifests describe their routes, ownership and permissions. |
| Storage | The supported server pilot uses `DB_PROVIDER=hybrid`, one process, and a persistent writable JSON store. PostgreSQL schemas and connectivity do not yet provide module persistence. Firestore still supports browser modules and authentication where configured. |
| Authentication | Configure a dedicated Firebase project, verified users and trusted signed role and workspace claims. Review and deploy the supplied Firestore rules separately. |
| Hosting | Shared hosting needs Node and Passenger with one process. Managed cloud needs one replica and a persistent volume. The VPS setup offers Docker Compose with optional Caddy 2.11.9 or a single PM2 process. |
| Health and backup | `/api/health` checks liveness and `/api/ready` checks storage mode and writability. Back up the data directory and preserve the vault key. Verify restores on a scratch volume. |
| Release status | Controlled pilot. Production acceptance still requires server database migration, branch and record permissions, live provider verification, recovery drills and load testing. |

See [Deployment guide](DEPLOYMENT_GUIDE.md), [Readiness assessment](FINAL_PRODUCTION_READINESS_REPORT.md), [API documentation](API_SPECIFICATION.md), [Module catalog](MODULE_CATALOG.md), and [Architecture standard](docs/ARCHITECTURE_STANDARD.md). Historical audit scores and design targets are recorded in their original documents.

## Verification

Run `npm run typecheck`, `npm run test:security`, `npm test`, and `npm run test:architecture`. Then run `npm run build`, `npm run test:production`, and `npm run test:e2e:booking`. Run `npm audit --audit-level=high` to check the locked dependency tree. Browser tests require Chromium.

## Configuration keys

Use the checked-in [environment template](.env.example) for settings and defaults. Set deployment secrets in the hosting environment.

`PORT`, `HOST`, `TRUSTED_PROXY_CIDRS`, `NODE_ENV`, `APP_URL`, `PUBLIC_SITE_URL`, `APP_DOMAIN`, `HOSTING_PROFILE`, `RAG_ENGINE`, `QUEUE_ENGINE`, `STORAGE_ENGINE`, `SHARED_MAX_BPS_KBPS`, `SHARED_MAX_UPLOAD_MB`, `SHARED_MAX_CONCURRENT_JOBS`, `REDIS_URL`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `SNAPSHOT_INTERVAL_MS`, `SNAPSHOT_MAX_RETENTION`, `DB_PROVIDER`, `SUCCEZO_WAL_PATH`, `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_SSL`, `PG_POOL_MAX`, `TOKEN_ENCRYPTION_KEY`, `SERVICE_AUTH_SECRET`, `CORS_ALLOWED_ORIGINS`, `LOG_LEVEL`, `MAX_JSON_BODY_LIMIT`, `MAX_URLENCODED_LIMIT`, `ALLOW_BOOTSTRAP_SUPERADMIN_EMAIL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `AI_LOCAL_ONLY`, `AI_ROUTING_POLICY`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `M365_CLIENT_ID`, `M365_CLIENT_SECRET`, `META_APP_ID`, `META_APP_SECRET`, `X_CLIENT_ID`, `LINKEDIN_CLIENT_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `PAYU_MERCHANT_KEY`, `PAYU_MERCHANT_SALT`, `MERCHANT_UPI_VPA`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `SMS_DLT_API_KEY`, `SMS_DLT_ENTITY_ID`, `SHIPROCKET_TOKEN`, `DELHIVERY_API_TOKEN`, `BLUEDART_LICENSE_KEY`, `GSP_CLIENT_ID`, `GSP_CLIENT_SECRET`, `BIOMETRIC_BRIDGE_URL`, `CCTV_GATEWAY_URL`.

## Release verification

The release passed TypeScript, the compiled build and HTTP startup checks, security boundary tests, 133 audit controls, 12 architecture checks, the Chromium booking workflow, and Docker Compose validation with the TLS proxy profile. npm reported zero known vulnerabilities for the locked dependency tree. These checks ran locally on Node 26.13.1. Hosting and live provider acceptance remain open.

## Locked stack

| Package | Version | Use |
| --- | --- | --- |
| npm | 12.2.3 | Build and deployment toolchain |
| `@google/genai` | 3.6.1 | Runtime |
| `d3` | 7.9.2 | Runtime |
| `dompurify` | 3.5.0 | Runtime |
| `dotenv` | 18.0.10 | Runtime |
| `drizzle-orm` | 0.45.4 | Runtime |
| `express` | 5.3.0 | Runtime |
| `firebase` | 13.4.0 | Runtime |
| `framer-motion` | 14.14.0 | Runtime |
| `jspdf` | 4.2.1 | Runtime |
| `jsqr` | 1.4.0 | Runtime |
| `lucide-react` | 1.80.0 | Runtime |
| `motion` | 14.14.0 | Runtime |
| `pg` | 8.23.1 | Runtime |
| `qrcode` | 1.5.4 | Runtime |
| `qrcode.react` | 4.2.0 | Runtime |
| `react` | 19.3.1 | Runtime |
| `react-dom` | 19.3.1 | Runtime |
| `recharts` | 3.11.1 | Runtime |
| `three` | 0.187.0 | Runtime |
| `@playwright/test` | 1.65.1 | Build or test |
| `@tailwindcss/vite` | 4.3.5 | Build or test |
| `@types/d3` | 7.4.3 | Build or test |
| `@types/express` | 5.0.6 | Build or test |
| `@types/node` | 26.6.10 | Build or test |
| `@types/pg` | 8.23.1 | Build or test |
| `@types/qrcode` | 1.5.6 | Build or test |
| `@types/react` | 19.3.3 | Build or test |
| `@types/react-dom` | 19.3.0 | Build or test |
| `@types/three` | 0.187.0 | Build or test |
| `@vitejs/plugin-react` | 6.3.0 | Build or test |
| `autoprefixer` | 10.7.0 | Build or test |
| `drizzle-kit` | 0.31.11 | Build or test |
| `esbuild` | 0.28.2 | Build or test |
| `tailwindcss` | 4.3.5 | Build or test |
| `tsx` | 4.23.15 | Build or test |
| `typescript` | 7.0.2 | Build or test |
| `vite` | 8.3.8 | Build or test |

## Documentation index

- [AGENT CAPABILITY REGISTRY](AGENT_CAPABILITY_REGISTRY.md)
- [AI ARCHITECTURE](AI_ARCHITECTURE.md)
- [API SPECIFICATION](API_SPECIFICATION.md)
- [APPLICATION AUDIT](APPLICATION_AUDIT.md)
- [ADR-DB-001](ARCHITECTURE_DECISIONS/ADR-DB-001.md)
- [ADR AI PROVIDER STRATEGY](ARCHITECTURE_DECISIONS/ADR_AI_PROVIDER_STRATEGY.md)
- [ADR HOSTING PORTABILITY](ARCHITECTURE_DECISIONS/ADR_HOSTING_PORTABILITY.md)
- [CHANGELOG](CHANGELOG.md)
- [DATA MIGRATION PLAN](DATA_MIGRATION_PLAN.md)
- [DATABASE ARCHITECTURE](DATABASE_ARCHITECTURE.md)
- [DEPLOYMENT GUIDE](DEPLOYMENT_GUIDE.md)
- [ARCHITECTURE RESTRUCTURE](docs/ARCHITECTURE_RESTRUCTURE.md)
- [ARCHITECTURE STANDARD](docs/ARCHITECTURE_STANDARD.md)
- [MODULE DEVELOPMENT GUIDE](docs/MODULE_DEVELOPMENT_GUIDE.md)
- [ENTITY RELATIONSHIP DIAGRAM](ENTITY_RELATIONSHIP_DIAGRAM.md)
- [FEATURE COMPLETION MATRIX](FEATURE_COMPLETION_MATRIX.md)
- [FINAL PRODUCTION READINESS REPORT](FINAL_PRODUCTION_READINESS_REPORT.md)
- [FUNCTIONAL GAP ANALYSIS](FUNCTIONAL_GAP_ANALYSIS.md)
- [IMPLEMENTATION ROADMAP](IMPLEMENTATION_ROADMAP.md)
- [INDIA LOCALIZATION AND COMPLIANCE](INDIA_LOCALIZATION_AND_COMPLIANCE.md)
- [INTEGRATION CATALOG](INTEGRATION_CATALOG.md)
- [KNOWN LIMITATIONS](KNOWN_LIMITATIONS.md)
- [MODULE CATALOG](MODULE_CATALOG.md)
- [OPERATIONS RUNBOOK](OPERATIONS_RUNBOOK.md)
- [PERFORMANCE CAPACITY REPORT](PERFORMANCE_CAPACITY_REPORT.md)
- [PRODUCT REQUIREMENTS DOCUMENT](PRODUCT_REQUIREMENTS_DOCUMENT.md)
- [README](README.md)
- [ROLE PERMISSION MATRIX](ROLE_PERMISSION_MATRIX.md)
- [SECURITY AND PRIVACY](SECURITY_AND_PRIVACY.md)
- [SYSTEM AUDIT](SYSTEM_AUDIT.md)
- [TARGET ARCHITECTURE](TARGET_ARCHITECTURE.md)
- [TESTING AND ACCEPTANCE](TESTING_AND_ACCEPTANCE.md)
- [USER ADMIN GUIDE](USER_ADMIN_GUIDE.md)
- [WORKFLOW CATALOG](WORKFLOW_CATALOG.md)
