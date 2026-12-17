# ADR-DB-001: Selectable Database Provider Architecture (`postgres | firestore | hybrid`)

- **Status**: Accepted & Implemented
- **Date**: 2026-11-14
- **Context**: Succezo Business OS runs across self-hosted Docker Compose environments, Cloud SQL / managed PostgreSQL, and Firebase Firestore hosting environments. Relying exclusively on browser `localStorage` or uncoordinated multi-master writes causes tenant drift, price tampering risk, and broken statutory ledger invariants.

## Decision

Implement a single backend persistence boundary (`server/persistence.ts` -> `SuccezoPersistenceManager`) controlled at deployment time via `DB_PROVIDER`:

1. **`DB_PROVIDER=postgres`**: Primary relational authority using PostgreSQL 16 (`pg.Pool` bounded to `PG_POOL_MAX=20`) + Drizzle ORM schema (`src/db/schema.ts`: `tenants`, `customers`, `customer_timeline`, `appointments`, `tasks`, `support_tickets`, `orders`, `journals`, `stock_movements`, `workflow_runs`, `outbox_events`, `audit_logs`, `ai_usage`, `oauth_sessions`, `encrypted_credentials`, `idempotency_keys`). Supports both managed Cloud SQL (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`) and self-hosted Docker Compose Postgres (`postgres:16-alpine`).
2. **`DB_PROVIDER=firestore`**: Firestore backend mode for Firebase-only deployments, storing canonical encrypted OAuth state/credentials and tenant operational records through authenticated endpoints and Firestore listeners.
3. **`DB_PROVIDER=hybrid` (Default when `SQL_HOST` unset)**: PostgreSQL (or durable atomic WAL file `.data/succezo-store.json` when no SQL socket is present) owns transactional core writes (`orders`, `journals`, `stock_movements`, `appointments` slot locks, `idempotency`, `auditLogs`, `oauthSessions`, `credentials`) and records `outbox_events` (`publishedToProjector: false`) for real-time Firestore read projections without dual-master write conflicts.

## Verification

- `npx tsx scripts/migrate-db.ts --clean-install` seeds statutory CoA (`16` accounts) and India GST State Master (`10` codes) without dropping data.
- `npx tsx scripts/migrate-db.ts --migrate-firestore --dry-run` verifies referential integrity, duplicate emails/GSTINs, and double-entry balance invariants (`SHA-256` checksum output).
- Automated tests `11` and `14` verify authoritative catalog price lookup, atomic stock reservation, and duplicate appointment slot lock conflict (`409` / `{ conflict: true }`).
