# Data Migration Plan & Schema Cutover Guide

## 1. Zero-Loss Cutover Principles

- **Clean Install Default**: Fresh deployments do not depend on sample luxury records. `npx tsx scripts/migrate-db.ts --clean-install` seeds only statutory GST Chart of Accounts (`16` accounts), India State GST Master (`10` state codes), and baseline catalog metadata.
- **Non-Destructive Firestore -> PostgreSQL/WAL Verification**: `npx tsx scripts/migrate-db.ts --migrate-firestore --dry-run [--source export.json]` validates datasets read-only without mutating or deleting source collections.

## 2. Automated Pre-Flight Integrity Checks (`scripts/migrate-db.ts`)

1. **Duplicate Identity Normalization**: Detects duplicate normalized customer `email` (lowercase trimmed) and `gstin` (uppercase trimmed) before Postgres unique constraints are enforced.
2. **Referential Integrity**: Flags any `orders` referencing a missing `customerId`.
3. **Accounting Invariants**: Verifies `Math.round(totalDebit * 100) === Math.round(totalCredit * 100)` across migrated `journals`.
4. **Checksum Parity**: Emits deterministic `SHA-256` digest over `{ customers, orders, journals }` for pre- and post-import reconciliation.

## 3. PostgreSQL Schema Push (`Drizzle ORM`)

```bash
# 1. Verify Drizzle SQL schema generation
npm run db:generate

# 2. Apply schema against configured SQL_HOST / POSTGRES_HOST
npx drizzle-kit push --config=src/db/drizzle.config.ts

# 3. Bootstrap statutory reference data & validate migration dry-run
npx tsx scripts/migrate-db.ts --clean-install
npx tsx scripts/migrate-db.ts --migrate-firestore --dry-run
```

## 4. Rollback Plan

- Set `DB_PROVIDER=firestore` (or restore previous WAL snapshot `.data/succezo-store.json` + PostgreSQL `pg_dump`) without deleting Firestore collections during the 14-day shadow read verification window.
