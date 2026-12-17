# Database Architecture — Succezo Business OS

Succezo Business OS supports deployment-time persistence selection via `DB_PROVIDER=postgres | firestore | hybrid` in `server/persistence.ts`:

## 1. Supported Persistence Topologies

1. **`postgres` (Relational Core via Drizzle ORM & `pg`)**:
   - Schema defined in `src/db/schema.ts` and `src/db/drizzle.config.ts`.
   - Core tables: `tenants`, `customers`, `customer_timeline`, `appointments` (slot-lock uniqueness), `tasks`, `support_tickets`, `orders`, `journals`, `stock_movements`, `workflow_runs`, `outbox_events`, `audit_logs`, `ai_usage`, `oauth_sessions`, `encrypted_credentials`, `idempotency_keys`.
   - Works identically against **managed Cloud SQL** or **self-hosted PostgreSQL 16** (`docker-compose.yml`).
2. **`firestore` (Document Store)**:
   - Real-time tenant collections protected by `firestore.rules` with server-side RS256 token verification (`server/security.ts`).
3. **`hybrid` (Default when `SQL_HOST` is unset)**:
   - PostgreSQL (or atomic local WAL `.data/succezo-store.json` when PostgreSQL is not provisioned) acts as the single writable authority for transactional ledgers, stock reservations, slot locks, idempotency, and encrypted credentials, while emitting `outbox_events` for real-time Firestore read projections.

## 2. Referential Integrity & Anti-Tampering Invariants

- Checkout totals and GST taxes (`CGST`/`SGST` vs `IGST`) are recomputed server-side from catalog records (`server/accounting.ts`).
- Appointment slots enforce conflict detection (`409 Conflict` on double booking of `(tenantId, resourceId, slotIso)`).
- Double-entry journals enforce paise-exact `SUM(debit) === SUM(credit)` on both client and server.
