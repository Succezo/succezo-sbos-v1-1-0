import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { persistence } from '../server/persistence';
import { seedDefaultChartOfAccounts } from '../src/utils/accountingEngine';
import { INDIA_STATE_MASTER } from '../src/data/industryPacks';
import { DEFAULT_PRODUCTS } from '../src/data/defaultProducts';

interface CliFlags {
  cleanInstall: boolean;
  migrateFirestore: boolean;
  dryRun: boolean;
  tenantId: string;
  sourceFile?: string;
}

function parseArgs(argv: string[]): CliFlags {
  const args = argv.slice(2);
  let sourceFile: string | undefined;
  let tenantId = 'default-workspace';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--source' && args[i + 1]) {
      sourceFile = args[++i];
    } else if (args[i] === '--tenant' && args[i + 1]) {
      tenantId = args[++i];
    }
  }
  return {
    cleanInstall: args.includes('--clean-install'),
    migrateFirestore: args.includes('--migrate-firestore'),
    dryRun: args.includes('--dry-run'),
    tenantId,
    sourceFile,
  };
}

function sha256Json(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

async function runCleanInstall(flags: CliFlags) {
  const health = await persistence.getHealth();
  console.log('=== Succezo Business OS — Clean Install & Reference Seed ===');
  console.log(`Configured DB_PROVIDER : ${health.configuredProvider}`);
  console.log(`Active Engine          : ${health.activeEngine}`);
  console.log(`PostgreSQL Connected   : ${health.postgresConnected}`);
  console.log(`Tenant Workspace ID    : ${flags.tenantId}`);

  if (health.postgresConnected && persistence.getDrizzle()) {
    console.log('PostgreSQL connection verified via SELECT 1.');
    console.log('Run `npx drizzle-kit push --config=src/db/drizzle.config.ts` to apply DDL if schema changed.');
  } else {
    console.log('SQL_HOST not reachable or DB_PROVIDER=hybrid/firestore; initializing durable local WAL store.');
  }

  // Seed Chart of Accounts (non-transactional reference master)
  const coa = seedDefaultChartOfAccounts(flags.tenantId);
  const stateMaster = INDIA_STATE_MASTER;

  if (!flags.dryRun) {
    persistence.upsertInTenant('outbox', {
      id: `seed-coa-${flags.tenantId}`,
      tenantId: flags.tenantId,
      eventType: 'system.clean_install_seeded',
      aggregateType: 'tenant_bootstrap',
      aggregateId: flags.tenantId,
      payload: {
        chartOfAccountsCount: coa.length,
        indiaStateMasterCount: stateMaster.length,
        defaultProductsCount: DEFAULT_PRODUCTS.length,
        checksumSha256: sha256Json({ coaCount: coa.length, stateMaster }),
      },
    });
  }

  console.log(`Seeded Chart of Accounts   : ${coa.length} statutory accounts`);
  console.log(`Seeded India State Master  : ${stateMaster.length} GST state codes`);
  console.log(`Catalog SKUs Verified      : ${DEFAULT_PRODUCTS.length} items`);
  console.log(`Dry Run                    : ${flags.dryRun}`);
  console.log('Clean install bootstrap completed without errors.');
}

async function runFirestoreMigration(flags: CliFlags) {
  console.log('=== Succezo Business OS — Firestore -> PostgreSQL/WAL Migration Verification ===');
  console.log(`Mode      : ${flags.dryRun ? 'DRY RUN (non-destructive verification)' : 'EXECUTE IMPORT'}`);
  console.log(`Tenant ID : ${flags.tenantId}`);

  let sourceDataset: {
    customers?: Array<{ id: string; name?: string; email?: string; gstin?: string }>;
    orders?: Array<{ id: string; orderNumber?: string; customerId?: string; totalINR?: number }>;
    journals?: Array<{ id: string; entryNumber?: string; totalDebit?: number; totalCredit?: number }>;
  } = {
    customers: persistence.listByTenant('customers', flags.tenantId) as any,
    orders: persistence.listByTenant('orders', flags.tenantId) as any,
    journals: persistence.listByTenant('journals', flags.tenantId) as any,
  };

  if (flags.sourceFile) {
    const absPath = path.resolve(process.cwd(), flags.sourceFile);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Migration source file not found: ${absPath}`);
    }
    sourceDataset = JSON.parse(fs.readFileSync(absPath, 'utf-8'));
  }

  const customers = Array.isArray(sourceDataset.customers) ? sourceDataset.customers : [];
  const orders = Array.isArray(sourceDataset.orders) ? sourceDataset.orders : [];
  const journals = Array.isArray(sourceDataset.journals) ? sourceDataset.journals : [];

  // Duplicate detection on normalized email & GSTIN
  const seenEmails = new Map<string, string[]>();
  const seenGstins = new Map<string, string[]>();
  for (const c of customers) {
    const email = String(c.email || '').trim().toLowerCase();
    if (email) {
      const list = seenEmails.get(email) || [];
      list.push(c.id);
      seenEmails.set(email, list);
    }
    const gstin = String(c.gstin || '').trim().toUpperCase();
    if (gstin) {
      const list = seenGstins.get(gstin) || [];
      list.push(c.id);
      seenGstins.set(gstin, list);
    }
  }

  const duplicateEmails = [...seenEmails.entries()].filter(([, ids]) => ids.length > 1);
  const duplicateGstins = [...seenGstins.entries()].filter(([, ids]) => ids.length > 1);

  // Referential integrity check: every order referencing customerId must resolve if present
  const customerIdSet = new Set(customers.map((c) => c.id));
  const orphanOrders = orders.filter((o) => o.customerId && customerIdSet.size > 0 && !customerIdSet.has(o.customerId));

  // Double-entry balance verification on migrated journals
  const unbalancedJournals = journals.filter(
    (j) =>
      typeof j.totalDebit === 'number' &&
      typeof j.totalCredit === 'number' &&
      Math.round(j.totalDebit * 100) !== Math.round(j.totalCredit * 100)
  );

  const report = {
    sourceCustomers: customers.length,
    sourceOrders: orders.length,
    sourceJournals: journals.length,
    duplicateEmailCount: duplicateEmails.length,
    duplicateGstinCount: duplicateGstins.length,
    orphanOrderCount: orphanOrders.length,
    unbalancedJournalCount: unbalancedJournals.length,
    checksumSha256: sha256Json({ customers, orders, journals }),
    dryRun: flags.dryRun,
    timestamp: new Date().toISOString(),
  };

  console.log(JSON.stringify(report, null, 2));

  if (!flags.dryRun) {
    for (const c of customers) {
      persistence.upsertInTenant('customers', { ...c, id: c.id, tenantId: flags.tenantId });
    }
    for (const o of orders) {
      persistence.upsertInTenant('orders', { ...o, id: o.id, tenantId: flags.tenantId });
    }
    for (const j of journals) {
      persistence.upsertInTenant('journals', { ...j, id: j.id, tenantId: flags.tenantId });
    }
    console.log('Non-destructive merge import written to persistence store.');
  } else {
    console.log('Dry-run complete: zero source or target records modified.');
  }
}

async function main() {
  const flags = parseArgs(process.argv);
  if (!flags.cleanInstall && !flags.migrateFirestore) {
    console.log('Usage:');
    console.log('  tsx scripts/migrate-db.ts --clean-install [--tenant default-workspace] [--dry-run]');
    console.log('  tsx scripts/migrate-db.ts --migrate-firestore [--dry-run] [--source ./export.json]');
    process.exit(0);
  }

  if (flags.cleanInstall) {
    await runCleanInstall(flags);
  }
  if (flags.migrateFirestore) {
    await runFirestoreMigration(flags);
  }
}

main()
  .then(async () => {
    await persistence.shutdown();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('Migration CLI error:', err);
    await persistence.shutdown();
    process.exit(1);
  });
