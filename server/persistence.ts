import { currentTenantId } from './tenantScope';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../src/db/schema';
import { DEFAULT_PRODUCTS } from '../src/data/defaultProducts';

export type DatabaseProviderMode = 'postgres' | 'firestore' | 'hybrid';

export interface TenantIdentity {
  id: string;
  tenantId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TenantScopedRecord extends TenantIdentity {
  [key: string]: unknown;
}

export interface PersistentVaultRecord {
  tenantId: string;
  provider: string;
  ciphertext: string;
  scopes: string[];
  updatedAt: string;
}

export interface PersistentOAuthSession {
  nonce: string;
  provider: string;
  uid: string;
  tenantId: string;
  origin: string;
  redirectUri: string;
  codeVerifier: string;
  createdAt: number;
  expiresAt: number;
}

export interface PersistenceHealthSnapshot {
  configuredProvider: DatabaseProviderMode;
  activeEngine: 'postgresql_drizzle' | 'firestore_rest' | 'durable_local_wal';
  postgresConnected: boolean;
  firestoreProjectConfigured: boolean;
  singleWritableAuthority: string;
  walPath: string;
  ready: boolean;
}

interface WalStoreShape {
  tenants: Record<string, TenantScopedRecord>;
  customers: Record<string, TenantScopedRecord>;
  timeline: Record<string, TenantScopedRecord>;
  appointments: Record<string, TenantScopedRecord>;
  tasks: Record<string, TenantScopedRecord>;
  tickets: Record<string, TenantScopedRecord>;
  orders: Record<string, TenantScopedRecord>;
  journals: Record<string, TenantScopedRecord>;
  stockMovements: Record<string, TenantScopedRecord>;
  posShifts: Record<string, TenantScopedRecord>;
  purchaseOrders: Record<string, TenantScopedRecord>;
  invoices: Record<string, TenantScopedRecord>;
  invoicePayments: Record<string, TenantScopedRecord>;
  workflows: Record<string, TenantScopedRecord>;
  calendarSyncConfigs: Record<string, TenantScopedRecord>;
  employees: Record<string, TenantScopedRecord>;
  payruns: Record<string, TenantScopedRecord>;
  agreements: Record<string, TenantScopedRecord>;
  hrmsSecurityPolicies: Record<string, TenantScopedRecord>;
  biometricCredentials: Record<string, TenantScopedRecord>;
  terminalPunches: Record<string, TenantScopedRecord>;
  fieldVisits: Record<string, TenantScopedRecord>;
  supervisorAlerts: Record<string, TenantScopedRecord>;
  orgHierarchy: Record<string, TenantScopedRecord>;
  leavePolicies: Record<string, TenantScopedRecord>;
  leaveRequests: Record<string, TenantScopedRecord>;
  holidayCalendars: Record<string, TenantScopedRecord>;
  salesQuotes: Record<string, TenantScopedRecord>;
  salesOrders: Record<string, TenantScopedRecord>;
  deliveryChallans: Record<string, TenantScopedRecord>;
  vendorBills: Record<string, TenantScopedRecord>;
  damageReturns: Record<string, TenantScopedRecord>;
  verticalRecords: Record<string, TenantScopedRecord>;
  assetQrTags: Record<string, TenantScopedRecord>;
  qrMovementLogs: Record<string, TenantScopedRecord>;
  fieldExpenseClaims: Record<string, TenantScopedRecord>;
  gbpLocations: Record<string, TenantScopedRecord>;
  gbpPosts: Record<string, TenantScopedRecord>;
  gbpReviews: Record<string, TenantScopedRecord>;
  gbpReviewTemplates: Record<string, TenantScopedRecord>;
  gbpReviewRules: Record<string, TenantScopedRecord>;
  gbpReviewCampaigns: Record<string, TenantScopedRecord>;
  socialPosts: Record<string, TenantScopedRecord>;
  lmsState: Record<string, TenantScopedRecord>;
  staffVCards: Record<string, TenantScopedRecord>;
  vcardStandards: Record<string, TenantScopedRecord>;
  vcardScanEvents: Record<string, TenantScopedRecord>;
  workflowRuns: Record<string, TenantScopedRecord>;
  outbox: Record<string, TenantScopedRecord>;
  auditLogs: Record<string, TenantScopedRecord>;
  aiUsage: Record<string, TenantScopedRecord>;
  knowledgeDocuments: Record<string, TenantScopedRecord>;
  knowledgeChunks: Record<string, TenantScopedRecord>;
  ragFeedback: Record<string, TenantScopedRecord>;
  agentApprovals: Record<string, TenantScopedRecord>;
  customDomains: Record<string, TenantScopedRecord>;
  storedObjects: Record<string, TenantScopedRecord>;
  backupSnapshots: Record<string, TenantScopedRecord>;
  platformConfigs: Record<string, TenantScopedRecord>;
  platformJobs: Record<string, TenantScopedRecord>;
  rbacPolicies: Record<string, TenantScopedRecord>;
  agencies: Record<string, TenantScopedRecord>;
  agencyClients: Record<string, TenantScopedRecord>;
  agencyModulePolicies: Record<string, TenantScopedRecord>;
  clientModuleOverrides: Record<string, TenantScopedRecord>;
  blueprintModuleRecords: Record<string, TenantScopedRecord>;
  canonicalEvents: Record<string, TenantScopedRecord>;
  moduleApprovalGates: Record<string, TenantScopedRecord>;
  crmAccounts: Record<string, TenantScopedRecord>;
  crmLeads: Record<string, TenantScopedRecord>;
  crmSegments: Record<string, TenantScopedRecord>;
  crmCases: Record<string, TenantScopedRecord>;
  crmSettings: Record<string, TenantScopedRecord>;
  salesPipelines: Record<string, TenantScopedRecord>;
  salesOpportunities: Record<string, TenantScopedRecord>;
  salesProposals: Record<string, TenantScopedRecord>;
  salesGovernance: Record<string, TenantScopedRecord>;
  landingConfigs: Record<string, TenantScopedRecord>;
  landingVersions: Record<string, TenantScopedRecord>;
  cmsData: Record<string, TenantScopedRecord>;
  landingCmsData: Record<string, TenantScopedRecord>;
  customizationData: Record<string, TenantScopedRecord>;
  surveysData: Record<string, TenantScopedRecord>;
  iotData: Record<string, TenantScopedRecord>;
  educationData: Record<string, TenantScopedRecord>;
  healthcareData: Record<string, TenantScopedRecord>;
  integrationHubData: Record<string, TenantScopedRecord>;
  analyticsData: Record<string, TenantScopedRecord>;
  aiServiceData: Record<string, TenantScopedRecord>;
  multiAgentData: Record<string, TenantScopedRecord>;
  hrHcmData: Record<string, TenantScopedRecord>;
  onboardingData: Record<string, TenantScopedRecord>;
  communicationHubData: Record<string, TenantScopedRecord>;
  ecommerceConfigs: Record<string, TenantScopedRecord>;
  ecommerceWishlists: Record<string, TenantScopedRecord>;
  ecommerceSavedCarts: Record<string, TenantScopedRecord>;
  ecommerceOperations: Record<string, TenantScopedRecord>;
  ecommerceSubscriptions: Record<string, TenantScopedRecord>;
  bookingConfigs: Record<string, TenantScopedRecord>;
  bookingResources: Record<string, TenantScopedRecord>;
  bookingOperations: Record<string, TenantScopedRecord>;
  moduleCustomizations: Record<string, TenantScopedRecord>;
  crossFunctionalSagas: Record<string, TenantScopedRecord>;
  stockTransferOrders: Record<string, TenantScopedRecord>;
  threeWayMatches: Record<string, TenantScopedRecord>;
  payrollGlPostings: Record<string, TenantScopedRecord>;
  arDunningRecords: Record<string, TenantScopedRecord>;
  oauthSessions: Record<string, PersistentOAuthSession>;
  credentials: Record<string, PersistentVaultRecord>;
  idempotency: Record<string, { status: number; body: unknown; expiresAt: number; requestHash?: string }>;
  tenantCatalogs: Record<string, WalStoreShape['catalogPrices']>;
  catalogPrices: Record<
    string,
    { id: string; sku: string; title: string; unitPriceINR: number; stock: number; quarantineStock?: number; gstRatePercent: number }
  >;
}

export type TenantBucketKey = keyof Omit<
  WalStoreShape,
  'tenants' | 'oauthSessions' | 'credentials' | 'idempotency' | 'catalogPrices' | 'tenantCatalogs'
>;

const DEFAULT_WAL_DIR = path.resolve(process.cwd(), '.data');
const DEFAULT_WAL_FILE = path.join(DEFAULT_WAL_DIR, 'succezo-store.json');

function resolveProviderMode(): DatabaseProviderMode {
  const raw = String(process.env.DB_PROVIDER || '').trim().toLowerCase();
  if (raw === 'postgres' || raw === 'firestore' || raw === 'hybrid') {
    return raw;
  }
  if (process.env.SQL_HOST || process.env.POSTGRES_HOST) {
    return 'postgres';
  }
  return 'hybrid';
}

function resolvePostgresPoolConfig(): ConstructorParameters<typeof Pool>[0] | null {
  const host = process.env.SQL_HOST || process.env.POSTGRES_HOST || '';
  const user = process.env.SQL_USER || process.env.POSTGRES_USER || '';
  const password = process.env.SQL_PASSWORD || process.env.POSTGRES_PASSWORD || '';
  const database = process.env.SQL_DB_NAME || process.env.POSTGRES_DB || '';
  const port = Number(process.env.SQL_PORT || process.env.POSTGRES_PORT || 5432);

  if (!host || !user || !database) {
    return null;
  }

  return {
    host,
    port,
    user,
    password,
    database,
    max: Number(process.env.PG_POOL_MAX || 20),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 3_500,
    ssl: process.env.SQL_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  };
}

class SuccezoPersistenceManager {
  private readonly mode: DatabaseProviderMode;
  private pgPool: Pool | null = null;
  private db: NodePgDatabase<typeof schema> | null = null;
  private pgHealthy = false;
  private readonly walPath: string;
  private walState: WalStoreShape;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private walDirty = false;

  constructor(walPath: string = process.env.SUCCEZO_WAL_PATH || DEFAULT_WAL_FILE) {
    this.mode = resolveProviderMode();
    this.walPath = walPath;
    this.walState = this.loadOrInitWal();
    this.initPostgresIfConfigured();
  }

  private initPostgresIfConfigured(): void {
    if (this.mode === 'firestore') return;
    const cfg = resolvePostgresPoolConfig();
    if (!cfg) return;
    try {
      this.pgPool = new Pool(cfg);
      this.db = drizzle(this.pgPool, { schema });
      void this.probePostgres();
    } catch {
      this.pgPool = null;
      this.db = null;
      this.pgHealthy = false;
    }
  }

  async probePostgres(): Promise<boolean> {
    if (!this.pgPool) {
      this.pgHealthy = false;
      return false;
    }
    try {
      await this.pgPool.query('SELECT 1');
      this.pgHealthy = true;
      return true;
    } catch {
      this.pgHealthy = false;
      return false;
    }
  }

  private loadOrInitWal(): WalStoreShape {
    const initialCatalog: WalStoreShape['catalogPrices'] = {};
    for (const p of DEFAULT_PRODUCTS) {
      initialCatalog[p.id] = {
        id: p.id,
        sku: p.sku,
        title: p.title,
        unitPriceINR: p.price,
        stock: p.stock,
        gstRatePercent: 18,
      };
    }

    const empty: WalStoreShape = {
      tenants: {
        'default-workspace': {
          id: 'default-workspace',
          tenantId: 'default-workspace',
          businessName: 'Succezo Business OS Workspace',
          industryPack: 'solo_consultant',
          operatingMode: 'solo_founder',
          defaultLocale: 'en',
          defaultCurrency: 'INR',
          timezone: 'Asia/Kolkata',
          stateCode: '29',
          aiPrivacyPolicy: 'hybrid_anonymized',
          createdAt: new Date().toISOString(),
        },
      },
      customers: {},
      timeline: {},
      appointments: {},
      tasks: {},
      tickets: {},
      orders: {},
      journals: {},
      stockMovements: {},
      posShifts: {},
      purchaseOrders: {},
      invoices: {},
      invoicePayments: {},
      workflows: {},
      calendarSyncConfigs: {},
      employees: {},
      payruns: {},
      agreements: {},
      hrmsSecurityPolicies: {},
      biometricCredentials: {},
      terminalPunches: {},
      fieldVisits: {},
      supervisorAlerts: {},
      orgHierarchy: {},
      leavePolicies: {},
      leaveRequests: {},
      holidayCalendars: {},
      salesQuotes: {},
      salesOrders: {},
      deliveryChallans: {},
      vendorBills: {},
      damageReturns: {},
      verticalRecords: {},
      assetQrTags: {},
      qrMovementLogs: {},
      fieldExpenseClaims: {},
      gbpLocations: {},
      gbpPosts: {},
      gbpReviews: {},
      gbpReviewTemplates: {},
      gbpReviewRules: {},
      gbpReviewCampaigns: {},
      socialPosts: {},
      lmsState: {},
      staffVCards: {},
      vcardStandards: {},
      vcardScanEvents: {},
      workflowRuns: {},
      outbox: {},
      auditLogs: {},
      aiUsage: {},
      knowledgeDocuments: {},
      knowledgeChunks: {},
      ragFeedback: {},
      agentApprovals: {},
      customDomains: {},
      storedObjects: {},
      backupSnapshots: {},
      platformConfigs: {},
      platformJobs: {},
      rbacPolicies: {},
      agencies: {},
      agencyClients: {},
      agencyModulePolicies: {},
      clientModuleOverrides: {},
      blueprintModuleRecords: {},
      canonicalEvents: {},
      moduleApprovalGates: {},
      crmAccounts: {},
      crmLeads: {},
      crmSegments: {},
      crmCases: {},
      crmSettings: {},
      salesPipelines: {},
      salesOpportunities: {},
      salesProposals: {},
      salesGovernance: {},
      landingConfigs: {},
      landingVersions: {},
      cmsData: {},
      landingCmsData: {},
      customizationData: {},
      surveysData: {},
      iotData: {},
      educationData: {},
      healthcareData: {},
      integrationHubData: {},
      analyticsData: {},
      aiServiceData: {},
      multiAgentData: {},
      hrHcmData: {},
      onboardingData: {},
      communicationHubData: {},
      ecommerceConfigs: {},
      ecommerceWishlists: {},
      ecommerceSavedCarts: {},
      ecommerceOperations: {},
      ecommerceSubscriptions: {},
      bookingConfigs: {},
      bookingResources: {},
      bookingOperations: {},
      moduleCustomizations: {},
      crossFunctionalSagas: {},
      stockTransferOrders: {},
      threeWayMatches: {},
      payrollGlPostings: {},
      arDunningRecords: {},
      oauthSessions: {},
      credentials: {},
      idempotency: {},
      tenantCatalogs: {},
      catalogPrices: initialCatalog,
    };

    try {
      if (fs.existsSync(this.walPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.walPath, 'utf-8')) as Partial<WalStoreShape>;
        return {
          ...empty,
          ...parsed,
          catalogPrices: { ...initialCatalog, ...(parsed.catalogPrices || {}) },
        };
      }
    } catch (error) {
      throw new Error('Unable to read the business store. Restore a verified backup before starting.', { cause: error });
    }
    return empty;
  }

  private transactionDepth = 0;

  transaction<T>(operation: () => T): T {
    if (this.transactionDepth > 0) return operation();
    const previous = structuredClone(this.walState);
    this.transactionDepth++;
    try {
      const result = operation();
      if (result instanceof Promise) throw new Error('Local transactions require synchronous operations.');
      this.flushWalNow();
      return result;
    } catch (error) {
      this.walState = previous;
      throw error;
    } finally {
      this.transactionDepth--;
    }
  }

  private flushWalNow(): void {
    const dir = path.dirname(this.walPath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const temporary = this.walPath + '.' + crypto.randomUUID() + '.tmp';
    try {
      const fd = fs.openSync(temporary, 'wx', 0o600);
      try {
        fs.writeFileSync(fd, JSON.stringify(this.walState), 'utf8');
        fs.fsyncSync(fd);
      } finally { fs.closeSync(fd); }
      fs.renameSync(temporary, this.walPath);
      this.walDirty = false;
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }

  private flushWal(): void {
    this.walDirty = true;
    if (this.transactionDepth === 0) this.flushWalNow();
  }

  private checkStorageWritable(): boolean {
    const temporary = this.walPath + '.' + crypto.randomUUID() + '.probe';
    try {
      fs.mkdirSync(path.dirname(this.walPath), { recursive: true, mode: 0o700 });
      fs.writeFileSync(temporary, '', { flag: 'wx', mode: 0o600 });
      if (fs.existsSync(this.walPath)) fs.accessSync(this.walPath, fs.constants.R_OK | fs.constants.W_OK);
      return true;
    } catch { return false; }
    finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  }

  private pruneBucketLimit(
    bucket: 'auditLogs' | 'outbox' | 'backupSnapshots',
    maxEntries: number
  ): void {
    const map = this.walState[bucket];
    const keys = Object.keys(map);
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    for (let i = 0; i < excess; i++) {
      delete map[keys[i]];
    }
  }

  getMode(): DatabaseProviderMode {
    return this.mode;
  }

  getDrizzle(): NodePgDatabase<typeof schema> | null {
    return this.db;
  }

  getPool(): Pool | null {
    return this.pgPool;
  }

  async getHealth(): Promise<PersistenceHealthSnapshot> {
    const pgOk = await this.probePostgres();
    const activeEngine = 'durable_local_wal' as const;

    return {
      configuredProvider: this.mode,
      activeEngine,
      postgresConnected: pgOk,
      firestoreProjectConfigured: Boolean(process.env.FIREBASE_PROJECT_ID || fs.existsSync(path.resolve(process.cwd(), 'firebase-applet-config.json'))),
      ready: this.checkStorageWritable() && this.mode === 'hybrid',
      singleWritableAuthority: 'Single-process local JSON snapshot. PostgreSQL connectivity does not migrate module writes.',
      walPath: this.walPath,
    };
  }

  // --------------------------------------------------------------------------
  // Tenant-Scoped Collection Helpers
  // --------------------------------------------------------------------------
  listByTenant<T extends TenantIdentity = TenantScopedRecord>(
    bucket: TenantBucketKey,
    tenantId: string
  ): T[] {
    const map = this.walState[bucket] as unknown as Record<string, T>;
    return Object.values(map || {}).filter((rec) => rec.tenantId === tenantId);
  }

  listAllInBucket<T extends TenantIdentity = TenantScopedRecord>(bucket: TenantBucketKey): T[] {
    const map = this.walState[bucket] as unknown as Record<string, T>;
    return Object.values(map || {});
  }

  upsertInTenant<T extends TenantIdentity = TenantScopedRecord>(
    bucket: TenantBucketKey,
    record: T
  ): T {
    return this.transaction(() => {
      const now = new Date().toISOString();
      const normalized: T = {
        ...record,
        createdAt: record.createdAt || now,
        updatedAt: now,
      };
      const compositeKey = `${record.tenantId}:${record.id}`;
      (this.walState[bucket] as unknown as Record<string, T>)[compositeKey] = normalized;
      if (bucket === 'backupSnapshots') {
        this.pruneBucketLimit('backupSnapshots', 100);
      }
      this.flushWal();
      return normalized;
    });
  }

  getInTenant<T extends TenantIdentity = TenantScopedRecord>(
    bucket: TenantBucketKey,
    tenantId: string,
    id: string
  ): T | null {
    const map = this.walState[bucket] as unknown as Record<string, T>;
    return (map && map[`${tenantId}:${id}`]) || null;
  }

  deleteInTenant(
    bucket: TenantBucketKey,
    tenantId: string,
    id: string
  ): boolean {
    return this.transaction(() => {
      const map = this.walState[bucket] as Record<string, TenantScopedRecord>;
      const key = `${tenantId}:${id}`;
      if (!map || !map[key]) return false;
      delete map[key];
      this.flushWal();
      return true;
    });
  }

  // --------------------------------------------------------------------------
  // Authoritative Catalogue & Immutable Stock Movement Ledger
  // --------------------------------------------------------------------------
  private getCatalog(tenantId: string) {
    if (tenantId === 'default-workspace') return this.walState.catalogPrices;
    if (!Object.hasOwn(this.walState.tenantCatalogs, tenantId)) this.walState.tenantCatalogs[tenantId] = {};
    return this.walState.tenantCatalogs[tenantId];
  }

  listCatalogItems(tenantId = currentTenantId()) {
    return Object.values(this.getCatalog(tenantId));
  }

  resolveCatalogItem(productIdOrSku: string, tenantId = currentTenantId()): {
    id: string;
    sku: string;
    title: string;
    unitPriceINR: number;
    stock: number;
    quarantineStock?: number;
    gstRatePercent: number;
  } | null {
    const catalog = this.getCatalog(tenantId);
    if (Object.hasOwn(catalog, productIdOrSku)) {
      return catalog[productIdOrSku];
    }
    const bySku = Object.values(catalog).find((i) => i.sku === productIdOrSku);
    return bySku || null;
  }

  adjustQuarantineStock(params: {
    tenantId: string;
    itemIdOrSku: string;
    deltaQuarantine: number;
    sourceRefId: string;
    actorUid: string;
    titleFallback?: string;
    unitPriceINRFallback?: number;
  }): { ok: boolean; quarantineStock?: number; item?: any; error?: string } {
    return this.transaction(() => {
      const delta = Number(params.deltaQuarantine);
      if (!Number.isFinite(delta) || delta === 0 || !Number.isInteger(delta)) {
        return { ok: false, error: 'Quarantine delta must be a non-zero integer.' };
      }
      let item = this.resolveCatalogItem(params.itemIdOrSku, params.tenantId);
      if (!item && delta > 0) {
        item = {
          id: params.itemIdOrSku,
          sku: params.itemIdOrSku,
          title: params.titleFallback || params.itemIdOrSku,
          unitPriceINR: Number(params.unitPriceINRFallback || 0),
          stock: 0,
          quarantineStock: 0,
          gstRatePercent: 18,
        };
        this.getCatalog(params.tenantId)[item.id] = item;
      }
      if (!item) return { ok: false, error: `Unknown SKU: ${params.itemIdOrSku}` };
      const nextQ = (item.quarantineStock || 0) + delta;
      if (nextQ < 0) return { ok: false, error: 'Insufficient quarantine stock.' };
      item.quarantineStock = nextQ;
      this.flushWal();
      return { ok: true, quarantineStock: nextQ, item };
    });
  }

  adjustCatalogStock(params: {
    tenantId: string;
    itemIdOrSku: string;
    deltaQuantity: number;
    movementType:
      | 'sale_reservation'
      | 'pos_sale'
      | 'purchase_receipt'
      | 'manual_in'
      | 'manual_out'
      | 'credit_return'
      | 'damage_writeoff'
      | 'purchase_return';
    sourceRefId: string;
    actorUid: string;
    unitCostINR?: number;
    notes?: string;
    titleFallback?: string;
    unitPriceINRFallback?: number;
  }): { ok: boolean; previousStock?: number; newStock?: number; item?: any; movement?: TenantScopedRecord; error?: string } {
    return this.transaction(() => {
      const delta = Number(params.deltaQuantity);
      if (!Number.isFinite(delta) || delta === 0 || !Number.isInteger(delta)) {
        return { ok: false, error: 'Stock deltaQuantity must be a non-zero integer.' };
      }
  
      let item = this.resolveCatalogItem(params.itemIdOrSku, params.tenantId);
      if (!item) {
        if (delta > 0 && params.titleFallback) {
          const newId = params.itemIdOrSku;
          item = {
            id: newId,
            sku: params.itemIdOrSku,
            title: params.titleFallback,
            unitPriceINR: Number(params.unitPriceINRFallback || params.unitCostINR || 0),
            stock: 0,
            quarantineStock: 0,
            gstRatePercent: 18,
          };
          this.getCatalog(params.tenantId)[newId] = item;
        } else {
          return { ok: false, error: `Unknown SKU or catalog item: ${params.itemIdOrSku}` };
        }
      }
  
      const previousStock = item.stock;
      const newStock = previousStock + delta;
      if (newStock < 0) {
        return {
          ok: false,
          error: `Insufficient stock for ${item.title} (${previousStock} available, requested ${Math.abs(delta)}).`,
        };
      }
  
      item.stock = newStock;
      const movement = this.upsertInTenant('stockMovements', {
        id: `mov-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
        tenantId: params.tenantId,
        itemId: item.id,
        sku: item.sku,
        title: item.title,
        previousStock,
        newStock,
        deltaQuantity: delta,
        movementType: params.movementType,
        sourceRefId: params.sourceRefId,
        unitCostINR: params.unitCostINR ?? item.unitPriceINR,
        notes: params.notes || '',
        actorUid: params.actorUid,
      });
      this.flushWal();
      return { ok: true, previousStock, newStock, item, movement };
    });
  }

  reserveCatalogStock(tenantId: string, productId: string, quantity: number, orderRef: string, actorUid: string): {
    ok: boolean;
    remainingStock?: number;
    error?: string;
  } {
    const res = this.adjustCatalogStock({
      tenantId,
      itemIdOrSku: productId,
      deltaQuantity: -Math.abs(quantity),
      movementType: 'sale_reservation',
      sourceRefId: orderRef,
      actorUid,
    });
    return {
      ok: res.ok,
      remainingStock: res.newStock,
      error: res.error,
    };
  }

  // --------------------------------------------------------------------------
  // Concurrency-Safe Appointment Slot Lock (Duration & Buffer Overlap Check)
  // --------------------------------------------------------------------------
  bookAppointmentWithSlotLock(params: {
    tenantId: string;
    branchId?: string;
    resourceId?: string;
    serviceTitle: string;
    clientName: string;
    clientEmail: string;
    customerPhone?: string;
    slotIso: string;
    durationMinutes?: number;
    bufferMinutes?: number;
    meetingLink?: string;
    meetingProvider?: string;
    notes?: string;
    estimatedFeeINR?: number;
  }): { conflict: boolean; conflictingAppointmentId?: string; appointment?: TenantScopedRecord } {
    const branchId = params.branchId || 'hq';
    const resourceId = params.resourceId || 'founder';
    const durationMinutes = Math.max(5, Number(params.durationMinutes || 45));
    const bufferMinutes = Math.max(0, Number(params.bufferMinutes || 0));
    const reqStart = Date.parse(params.slotIso);
    const reqEnd = Number.isFinite(reqStart) ? reqStart + (durationMinutes + bufferMinutes) * 60_000 : NaN;

    const existing = this.listByTenant('appointments', params.tenantId).find((a) => {
      if (a.status === 'cancelled') return false;
      if ((a.resourceId || a.assignedStaffName || 'founder') !== resourceId) return false;
      if (a.slotIso === params.slotIso) return true;
      const exStart = Date.parse(String(a.slotIso || ''));
      if (Number.isFinite(reqStart) && Number.isFinite(exStart)) {
        const exDuration = Math.max(5, Number(a.durationMinutes || a.serviceDurationMinutes || 45));
        const exEnd = exStart + (exDuration + bufferMinutes) * 60_000;
        return reqStart < exEnd && exStart < reqEnd;
      }
      return false;
    });
    if (existing) {
      return { conflict: true, conflictingAppointmentId: existing.id };
    }
    const [datePart, timePart] = String(params.slotIso).split('T');
    const appt = this.upsertInTenant('appointments', {
      id: `apt-${crypto.randomBytes(5).toString('hex')}`,
      tenantId: params.tenantId,
      branchId,
      resourceId,
      assignedStaffName: resourceId,
      serviceTitle: params.serviceTitle,
      clientName: params.clientName,
      customerName: params.clientName,
      clientEmail: params.clientEmail,
      customerEmail: params.clientEmail,
      customerPhone: params.customerPhone || '',
      appointmentDate: datePart || new Date().toISOString().split('T')[0],
      appointmentTime: (timePart || '14:00').slice(0, 5),
      slotIso: params.slotIso,
      durationMinutes,
      serviceDurationMinutes: durationMinutes,
      status: 'confirmed',
      meetingLink: params.meetingLink || '',
      meetingProvider: params.meetingProvider || 'in_person',
      notes: params.notes || '',
      estimatedFeeINR: Number(params.estimatedFeeINR || 0),
    });
    return { conflict: false, appointment: appt };
  }

  // --------------------------------------------------------------------------
  // Persistent OAuth Sessions & AES-256-GCM Credentials Vault
  // --------------------------------------------------------------------------
  saveOAuthSession(session: PersistentOAuthSession): void {
    return this.transaction(() => {
      const now = Date.now();
      for (const [k, v] of Object.entries(this.walState.oauthSessions)) {
        if (v.expiresAt <= now) delete this.walState.oauthSessions[k];
      }
      this.walState.oauthSessions[session.nonce] = session;
      this.flushWal();
    });
  }

  consumeOAuthSession(nonce: string): PersistentOAuthSession | null {
    const session = this.walState.oauthSessions[nonce];
    if (!session) return null;
    delete this.walState.oauthSessions[nonce];
    this.flushWal();
    if (session.expiresAt < Date.now()) return null;
    return session;
  }

  saveEncryptedCredential(record: PersistentVaultRecord): void {
    this.walState.credentials[`${record.tenantId}:${record.provider}`] = record;
    this.flushWal();
  }

  getEncryptedCredential(tenantId: string, provider: string): PersistentVaultRecord | null {
    return this.walState.credentials[`${tenantId}:${provider}`] || null;
  }

  hasEncryptedCredential(tenantId: string, provider: string): boolean {
    return Boolean(this.walState.credentials[`${tenantId}:${provider}`]);
  }

  // --------------------------------------------------------------------------
  // Idempotency, Outbox & Audit
  // --------------------------------------------------------------------------
  checkIdempotency(tenantId: string, operation: string, key: string): { status: number; body: unknown; requestHash?: string } | null {
    const entry = this.walState.idempotency[`${tenantId}:${operation}:${key}`];
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
      delete this.walState.idempotency[`${tenantId}:${operation}:${key}`];
      return null;
    }
    return { status: entry.status, body: entry.body, requestHash: entry.requestHash };
  }

  saveIdempotency(tenantId: string, operation: string, key: string, status: number, body: unknown, requestHash?: string): void {
    this.walState.idempotency[`${tenantId}:${operation}:${key}`] = {
      status,
      body,
      expiresAt: Date.now() + 24 * 3600 * 1000,
      requestHash,
    };
    this.flushWal();
  }

  appendAuditLog(entry: {
    tenantId: string;
    actorUid: string;
    actorRole: string;
    actorType: 'human' | 'ai' | 'workflow' | 'system';
    capabilityId: string;
    riskTier: string;
    resourceType: string;
    resourceId?: string;
    outcome: 'allowed' | 'denied' | 'pending_approval' | 'failed';
    detail?: Record<string, unknown>;
  }): void {
    this.upsertInTenant('auditLogs', {
      id: `aud-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      ...entry,
      detail: entry.detail || {},
    });
    this.pruneBucketLimit('auditLogs', 1500);
  }

  enqueueOutboxEvent(tenantId: string, eventType: string, aggregateType: string, aggregateId: string, payload: Record<string, unknown>): TenantScopedRecord {
    const rec = this.upsertInTenant('outbox', {
      id: `evt-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      tenantId,
      eventType,
      aggregateType,
      aggregateId,
      payload,
      publishedToProjector: false,
    });
    // Pending events stay available until explicitly processed and retained by policy.
    return rec;
  }

  recordAiUsage(entry: {
    tenantId: string;
    provider: string;
    modelId: string;
    taskType: string;
    estimatedTokens: number;
    latencyMs: number;
    status: string;
  }): void {
    this.upsertInTenant('aiUsage', {
      id: `aiu-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      ...entry,
    });
  }

  /**
   * Produces a deep-cloned, read-only snapshot of platform state with all
   * private credentials, OAuth sessions, idempotency tokens, and secret-bearing
   * fields strictly stripped before writing to snapshot storage.
   */
  exportSanitizedStateSnapshot(): {
    schemaVersion: string;
    capturedAt: string;
    mode: DatabaseProviderMode;
    activeEngine: PersistenceHealthSnapshot['activeEngine'];
    totalBuckets: number;
    totalRecords: number;
    catalogCount: number;
    bucketCounts: Record<string, number>;
    buckets: Record<string, Record<string, unknown>>;
    catalogPrices: WalStoreShape['catalogPrices'];
  } {
    const EXCLUDED_TOP_LEVEL_KEYS = new Set(['credentials', 'oauthSessions', 'idempotency', 'catalogPrices']);
    const SENSITIVE_KEY_RE =
      /(secret|password|passwd|token|apikey|api_key|privatekey|private_key|ciphertext|codeverifier|code_verifier|authorization|cookie|webhooksecret)/i;

    const sanitizeValue = (value: unknown, depth = 0): unknown => {
      if (depth > 8 || value === null || value === undefined) return value;
      if (typeof value !== 'object') return value;
      if (Array.isArray(value)) {
        return value.map((item) => sanitizeValue(item, depth + 1));
      }
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (SENSITIVE_KEY_RE.test(k)) {
          out[k] = '[REDACTED]';
        } else {
          out[k] = sanitizeValue(v, depth + 1);
        }
      }
      return out;
    };

    const buckets: Record<string, Record<string, unknown>> = {};
    const bucketCounts: Record<string, number> = {};
    let totalRecords = 0;

    for (const [bucketKey, bucketData] of Object.entries(this.walState)) {
      if (EXCLUDED_TOP_LEVEL_KEYS.has(bucketKey)) continue;
      if (!bucketData || typeof bucketData !== 'object') continue;
      const entries = Object.entries(bucketData as Record<string, unknown>);
      bucketCounts[bucketKey] = entries.length;
      totalRecords += entries.length;
      if (entries.length > 0) {
        buckets[bucketKey] = sanitizeValue(bucketData, 0) as Record<string, unknown>;
      }
    }

    const activeEngine: PersistenceHealthSnapshot['activeEngine'] = this.pgPool
      ? 'postgresql_drizzle'
      : this.mode === 'firestore'
      ? 'firestore_rest'
      : 'durable_local_wal';

    return {
      schemaVersion: '1.0',
      capturedAt: new Date().toISOString(),
      mode: this.mode,
      activeEngine,
      totalBuckets: Object.keys(bucketCounts).length,
      totalRecords,
      catalogCount: Object.keys(this.walState.catalogPrices || {}).length,
      bucketCounts,
      buckets,
      catalogPrices: JSON.parse(JSON.stringify(this.walState.catalogPrices || {})),
    };
  }

  async shutdown(): Promise<void> {
    if (this.walDirty || this.flushTimer) {
      this.flushWalNow();
    }
    if (this.pgPool) {
      await this.pgPool.end().catch(() => {});
    }
  }
}

export const persistence = new SuccezoPersistenceManager();
