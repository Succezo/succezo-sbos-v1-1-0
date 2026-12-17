import { persistence, type TenantScopedRecord } from '../persistence';
import type {
  CrmAccountRecord,
  CrmLeadRecord,
  CrmServiceCaseRecord,
} from './crmMicroservice';

/**
 * Normalize phone numbers to canonical last-10 digit keys (or full digits if <10)
 * so lookups match regardless of "+91", spaces, hyphens, or leading zeros.
 */
export function normalizePhoneIndexKey(raw: unknown): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function normalizeEmailIndexKey(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

export function normalizeTextIndexKey(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function tokenizeProfileText(raw: unknown): string[] {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const seen = new Set<string>();
  for (const token of cleaned.split(' ')) {
    if (token.length >= 2) {
      seen.add(token);
      // Add 3-char prefix token for fast incremental search without scanning every record
      if (token.length >= 4) {
        seen.add(token.slice(0, 3));
      }
    }
  }
  return Array.from(seen);
}

export interface TenantCrossModuleBuckets {
  tenantId: string;
  builtAt: number;
  ordersByEmail: Map<string, TenantScopedRecord[]>;
  ordersByAccountId: Map<string, TenantScopedRecord[]>;
  bookingsByEmail: Map<string, TenantScopedRecord[]>;
  bookingsByAccountId: Map<string, TenantScopedRecord[]>;
  invoicesByEmail: Map<string, TenantScopedRecord[]>;
  invoicesByAccountId: Map<string, TenantScopedRecord[]>;
  reviewsByEmail: Map<string, TenantScopedRecord[]>;
  reviewsByAccountId: Map<string, TenantScopedRecord[]>;
  ticketsByEmail: Map<string, TenantScopedRecord[]>;
  dunningByEmail: Map<string, TenantScopedRecord[]>;
  commsByEmail: Map<string, TenantScopedRecord[]>;
  timelineByCustomerId: Map<string, TenantScopedRecord[]>;
  timelineByEmail: Map<string, TenantScopedRecord[]>;
  casesByAccountId: Map<string, CrmServiceCaseRecord[]>;
  // Fallback arrays only for records lacking email & accountId (typically empty or tiny)
  unindexedOrders: TenantScopedRecord[];
  unindexedBookings: TenantScopedRecord[];
  unindexedInvoices: TenantScopedRecord[];
  unindexedReviews: TenantScopedRecord[];
  totals: {
    orders: number;
    bookings: number;
    invoices: number;
    reviews: number;
    tickets: number;
    dunning: number;
    comms: number;
    timelines: number;
    cases: number;
  };
}

interface TenantProfileIndexState {
  tenantId: string;
  fingerprint: string;
  builtAt: number;
  buildDurationMs: number;
  // CRM Account secondary indexes
  accountsById: Map<string, CrmAccountRecord>;
  accountIdByCode: Map<string, string>;
  accountIdsByEmail: Map<string, Set<string>>;
  accountIdsByPhone: Map<string, Set<string>>;
  accountIdsByCompany: Map<string, Set<string>>;
  accountIdsByToken: Map<string, Set<string>>;
  accountIdsByTerritory: Map<string, Set<string>>;
  accountIdsByLifecycleTier: Map<string, Set<string>>;
  accountIdsByOwner: Map<string, Set<string>>;
  // CRM Lead secondary indexes
  leadsById: Map<string, CrmLeadRecord>;
  leadIdsByEmail: Map<string, Set<string>>;
  leadIdsByPhone: Map<string, Set<string>>;
  leadIdsByCompany: Map<string, Set<string>>;
  leadIdsByStatus: Map<string, Set<string>>;
  // Lead-to-Cash `customers` bucket secondary indexes
  customersById: Map<string, TenantScopedRecord>;
  customerIdsByEmail: Map<string, Set<string>>;
  customerIdsByPhone: Map<string, Set<string>>;
  customerIdsByCompany: Map<string, Set<string>>;
  customerIdsByStage: Map<string, Set<string>>;
  customerIdsByToken: Map<string, Set<string>>;
}

export interface CrmProfileIndexQuery {
  email?: string;
  phone?: string;
  company?: string;
  accountCode?: string;
  territory?: string;
  lifecycleTier?: string;
  owner?: string;
  stage?: string;
  q?: string;
  limit?: number;
}

export interface CrmProfileIndexLookupResult {
  tenantId: string;
  indexStrategy: string[];
  elapsedMs: number;
  candidateCount: number;
  scannedAvoided: number;
  accounts: CrmAccountRecord[];
  customers: TenantScopedRecord[];
  leads: CrmLeadRecord[];
}

export interface CrmProfileIndexTelemetry {
  tenantId: string;
  indexedFields: string[];
  counts: {
    accounts: number;
    customers: number;
    leads: number;
    uniqueEmailKeys: number;
    uniquePhoneKeys: number;
    uniqueCompanyKeys: number;
    invertedTokens: number;
    territoryBuckets: number;
    lifecycleBuckets: number;
  };
  performance: {
    totalLookups: number;
    indexHits: number;
    hitRatePercent: number;
    rebuildCount: number;
    lastBuildDurationMs: number;
    avgLookupMs: number;
    scanRowsAvoided: number;
    crossModuleJoinBuilds: number;
    crossModuleScansAvoided: number;
  };
  lastBuiltAt: string;
}

function addToSetMap(map: Map<string, Set<string>>, key: string, value: string): void {
  if (!key || !value) return;
  let bucket = map.get(key);
  if (!bucket) {
    bucket = new Set<string>();
    map.set(key, bucket);
  }
  bucket.add(value);
}

function addToArrayMap<T>(map: Map<string, T[]>, key: string, item: T): void {
  if (!key) return;
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }
  list.push(item);
}

function intersectSets(sets: Array<Set<string>>): Set<string> {
  if (sets.length === 0) return new Set();
  const ordered = [...sets].sort((a, b) => a.size - b.size);
  const result = new Set<string>();
  for (const id of ordered[0]) {
    let allHave = true;
    for (let i = 1; i < ordered.length; i += 1) {
      if (!ordered[i].has(id)) {
        allHave = false;
        break;
      }
    }
    if (allHave) result.add(id);
  }
  return result;
}

/**
 * Tenant-Isolated Customer Profile Indexing Engine for CRM & Lead-to-Cash.
 *
 * Accelerates:
 * 1. Lead-to-Cash customer resolution by email/phone/company (O(1) hash lookup vs O(N) scan).
 * 2. CRM Account & Contact multi-field lookups (primary + secondary contact emails, normalized
 *    phone digits, accountCode, company name, territory, lifecycleTier, owner, and tokenized text).
 * 3. Single-pass Cross-Module Join Bucketing for Customer 360 & CRM Overview hydration,
 *    collapsing O(N * (Orders + Bookings + Invoices + Reviews + Tickets)) into O(N + M).
 */
class CrmCustomerProfileIndexEngine {
  private readonly tenantIndexes = new Map<string, TenantProfileIndexState>();
  private readonly statsByTenant = new Map<
    string,
    {
      totalLookups: number;
      indexHits: number;
      rebuildCount: number;
      totalLookupMs: number;
      scanRowsAvoided: number;
      crossModuleJoinBuilds: number;
      crossModuleScansAvoided: number;
    }
  >();

  private getOrInitStats(tenantId: string) {
    let s = this.statsByTenant.get(tenantId);
    if (!s) {
      s = {
        totalLookups: 0,
        indexHits: 0,
        rebuildCount: 0,
        totalLookupMs: 0,
        scanRowsAvoided: 0,
        crossModuleJoinBuilds: 0,
        crossModuleScansAvoided: 0,
      };
      this.statsByTenant.set(tenantId, s);
    }
    return s;
  }

  private computeTenantFingerprint(
    accounts: CrmAccountRecord[],
    leads: CrmLeadRecord[],
    customers: TenantScopedRecord[]
  ): string {
    const summarize = (list: Array<{ id?: string; updatedAt?: unknown }>) => {
      if (list.length === 0) return '0';
      let latest = '';
      for (let i = 0; i < list.length; i += 1) {
        const u = String(list[i].updatedAt || '');
        if (u > latest) latest = u;
      }
      return `${list.length}:${list[0]?.id || ''}:${list[list.length - 1]?.id || ''}:${latest}`;
    };
    return `${summarize(accounts)}|${summarize(leads)}|${summarize(customers)}`;
  }

  private buildIndex(
    tenantId: string,
    accounts: CrmAccountRecord[],
    leads: CrmLeadRecord[],
    customers: TenantScopedRecord[],
    fingerprint: string
  ): TenantProfileIndexState {
    const t0 = performance.now();

    const state: TenantProfileIndexState = {
      tenantId,
      fingerprint,
      builtAt: Date.now(),
      buildDurationMs: 0,
      accountsById: new Map(),
      accountIdByCode: new Map(),
      accountIdsByEmail: new Map(),
      accountIdsByPhone: new Map(),
      accountIdsByCompany: new Map(),
      accountIdsByToken: new Map(),
      accountIdsByTerritory: new Map(),
      accountIdsByLifecycleTier: new Map(),
      accountIdsByOwner: new Map(),
      leadsById: new Map(),
      leadIdsByEmail: new Map(),
      leadIdsByPhone: new Map(),
      leadIdsByCompany: new Map(),
      leadIdsByStatus: new Map(),
      customersById: new Map(),
      customerIdsByEmail: new Map(),
      customerIdsByPhone: new Map(),
      customerIdsByCompany: new Map(),
      customerIdsByStage: new Map(),
      customerIdsByToken: new Map(),
    };

    for (const acc of accounts) {
      state.accountsById.set(acc.id, acc);
      if (acc.accountCode) {
        state.accountIdByCode.set(normalizeTextIndexKey(acc.accountCode), acc.id);
      }
      addToSetMap(state.accountIdsByEmail, normalizeEmailIndexKey(acc.primaryContactEmail), acc.id);
      addToSetMap(state.accountIdsByPhone, normalizePhoneIndexKey(acc.primaryContactPhone), acc.id);
      addToSetMap(state.accountIdsByCompany, normalizeTextIndexKey(acc.companyName), acc.id);
      addToSetMap(state.accountIdsByTerritory, normalizeTextIndexKey(acc.territory), acc.id);
      addToSetMap(state.accountIdsByLifecycleTier, normalizeTextIndexKey(acc.lifecycleTier), acc.id);
      if (acc.accountOwner) {
        addToSetMap(state.accountIdsByOwner, normalizeEmailIndexKey(acc.accountOwner), acc.id);
      }

      // Index all secondary contacts on the account so Lead-to-Cash matches billing/technical contacts too
      for (const contact of acc.contacts || []) {
        addToSetMap(state.accountIdsByEmail, normalizeEmailIndexKey(contact.email), acc.id);
        addToSetMap(state.accountIdsByPhone, normalizePhoneIndexKey(contact.phone), acc.id);
        for (const tok of tokenizeProfileText(contact.fullName)) {
          addToSetMap(state.accountIdsByToken, tok, acc.id);
        }
      }

      const textTokens = tokenizeProfileText(
        [
          acc.accountCode,
          acc.companyName,
          acc.primaryContactName,
          acc.primaryContactEmail,
          acc.industry,
          acc.territory,
          ...(acc.tags || []),
        ].join(' ')
      );
      for (const tok of textTokens) {
        addToSetMap(state.accountIdsByToken, tok, acc.id);
      }
    }

    for (const lead of leads) {
      state.leadsById.set(lead.id, lead);
      addToSetMap(state.leadIdsByEmail, normalizeEmailIndexKey(lead.email), lead.id);
      addToSetMap(state.leadIdsByPhone, normalizePhoneIndexKey(lead.phone), lead.id);
      addToSetMap(state.leadIdsByCompany, normalizeTextIndexKey(lead.company), lead.id);
      addToSetMap(state.leadIdsByStatus, normalizeTextIndexKey(lead.status), lead.id);
    }

    for (const cust of customers) {
      const cid = String(cust.id);
      state.customersById.set(cid, cust);
      addToSetMap(state.customerIdsByEmail, normalizeEmailIndexKey(cust.email), cid);
      addToSetMap(state.customerIdsByPhone, normalizePhoneIndexKey(cust.phone), cid);
      addToSetMap(state.customerIdsByCompany, normalizeTextIndexKey(cust.company), cid);
      addToSetMap(state.customerIdsByStage, normalizeTextIndexKey(cust.stage || 'lead'), cid);

      const cTokens = tokenizeProfileText(
        [cust.name, cust.email, cust.company, cust.gstin, cust.tier, cust.stage].join(' ')
      );
      for (const tok of cTokens) {
        addToSetMap(state.customerIdsByToken, tok, cid);
      }
    }

    state.buildDurationMs = Number((performance.now() - t0).toFixed(3));
    const stats = this.getOrInitStats(tenantId);
    stats.rebuildCount += 1;
    this.tenantIndexes.set(tenantId, state);
    return state;
  }

  ensureTenantIndex(tenantId: string): TenantProfileIndexState {
    const accounts = persistence.listByTenant<CrmAccountRecord>('crmAccounts', tenantId);
    const leads = persistence.listByTenant<CrmLeadRecord>('crmLeads', tenantId);
    const customers = persistence.listByTenant<TenantScopedRecord>('customers', tenantId);
    const fp = this.computeTenantFingerprint(accounts, leads, customers);
    const cached = this.tenantIndexes.get(tenantId);
    if (cached && cached.fingerprint === fp) {
      return cached;
    }
    return this.buildIndex(tenantId, accounts, leads, customers, fp);
  }

  /**
   * Write-through invalidation called whenever CRM accounts, contacts, leads, or
   * Lead-to-Cash customers are mutated inside a tenant.
   */
  invalidateTenant(tenantId: string): void {
    this.tenantIndexes.delete(tenantId);
  }

  /**
   * O(1) Lead-to-Cash Customer resolution by email (primary) or normalized phone (fallback).
   * Replaces linear `persistence.listByTenant('customers', tenantId).find(...)`.
   */
  findCustomerByEmailOrPhone(
    tenantId: string,
    lookup: { email?: string; phone?: string }
  ): TenantScopedRecord | null {
    const t0 = performance.now();
    const idx = this.ensureTenantIndex(tenantId);
    const stats = this.getOrInitStats(tenantId);
    stats.totalLookups += 1;

    const emailKey = normalizeEmailIndexKey(lookup.email);
    let found: TenantScopedRecord | null = null;
    if (emailKey) {
      const ids = idx.customerIdsByEmail.get(emailKey);
      if (ids && ids.size > 0) {
        const firstId = ids.values().next().value as string;
        found = idx.customersById.get(firstId) || null;
      }
    }
    if (!found && lookup.phone) {
      const phoneKey = normalizePhoneIndexKey(lookup.phone);
      const ids = idx.customerIdsByPhone.get(phoneKey);
      if (ids && ids.size > 0) {
        const firstId = ids.values().next().value as string;
        found = idx.customersById.get(firstId) || null;
      }
    }

    if (found) stats.indexHits += 1;
    stats.scanRowsAvoided += idx.customersById.size;
    stats.totalLookupMs += performance.now() - t0;
    return found;
  }

  /**
   * O(1) indexed lookup of CRM Accounts matching email, phone, accountCode, or company.
   */
  findAccountsByProfileKey(
    tenantId: string,
    lookup: { email?: string; phone?: string; company?: string; accountCode?: string }
  ): CrmAccountRecord[] {
    const t0 = performance.now();
    const idx = this.ensureTenantIndex(tenantId);
    const stats = this.getOrInitStats(tenantId);
    stats.totalLookups += 1;

    const matchedIds = new Set<string>();
    const codeKey = normalizeTextIndexKey(lookup.accountCode);
    if (codeKey) {
      const id = idx.accountIdByCode.get(codeKey);
      if (id) matchedIds.add(id);
    }
    const emailKey = normalizeEmailIndexKey(lookup.email);
    if (emailKey) {
      idx.accountIdsByEmail.get(emailKey)?.forEach((id) => matchedIds.add(id));
    }
    const phoneKey = normalizePhoneIndexKey(lookup.phone);
    if (phoneKey) {
      idx.accountIdsByPhone.get(phoneKey)?.forEach((id) => matchedIds.add(id));
    }
    const companyKey = normalizeTextIndexKey(lookup.company);
    if (companyKey) {
      idx.accountIdsByCompany.get(companyKey)?.forEach((id) => matchedIds.add(id));
    }

    const out: CrmAccountRecord[] = [];
    matchedIds.forEach((id) => {
      const rec = idx.accountsById.get(id);
      if (rec) out.push(rec);
    });

    if (out.length > 0) stats.indexHits += 1;
    stats.scanRowsAvoided += idx.accountsById.size;
    stats.totalLookupMs += performance.now() - t0;
    return out;
  }

  /**
   * O(1) indexed lookup of qualified CRM Leads linked to a specific CRM account
   * (used by Customer 360 Dossier instead of scanning all tenant leads).
   */
  findQualifiedLeadsForAccount(tenantId: string, account: CrmAccountRecord): CrmLeadRecord[] {
    const t0 = performance.now();
    const idx = this.ensureTenantIndex(tenantId);
    const stats = this.getOrInitStats(tenantId);
    stats.totalLookups += 1;

    const qualifiedSet = idx.leadIdsByStatus.get('qualified_handed_off');
    if (!qualifiedSet || qualifiedSet.size === 0) {
      stats.scanRowsAvoided += idx.leadsById.size;
      stats.totalLookupMs += performance.now() - t0;
      return [];
    }

    const candidateIds = new Set<string>();
    const emailKeys = new Set<string>([
      normalizeEmailIndexKey(account.primaryContactEmail),
      ...(account.contacts || []).map((c) => normalizeEmailIndexKey(c.email)),
    ]);
    emailKeys.forEach((emailKey) => {
      if (!emailKey) return;
      idx.leadIdsByEmail.get(emailKey)?.forEach((id) => {
        if (qualifiedSet.has(id)) candidateIds.add(id);
      });
    });

    const companyKey = normalizeTextIndexKey(account.companyName);
    if (companyKey) {
      idx.leadIdsByCompany.get(companyKey)?.forEach((id) => {
        if (qualifiedSet.has(id)) candidateIds.add(id);
      });
    }

    const results: CrmLeadRecord[] = [];
    candidateIds.forEach((id) => {
      const lead = idx.leadsById.get(id);
      if (lead) results.push(lead);
    });

    if (results.length > 0) stats.indexHits += 1;
    stats.scanRowsAvoided += idx.leadsById.size;
    stats.totalLookupMs += performance.now() - t0;
    return results;
  }

  /**
   * Multi-field composite indexed query across CRM accounts, Lead-to-Cash customers, and CRM leads.
   */
  queryProfiles(tenantId: string, query: CrmProfileIndexQuery): CrmProfileIndexLookupResult {
    const t0 = performance.now();
    const idx = this.ensureTenantIndex(tenantId);
    const stats = this.getOrInitStats(tenantId);
    stats.totalLookups += 1;

    const limit = Math.max(1, Math.min(100, Number(query.limit) || 25));
    const strategy: string[] = [];

    // 1) Resolve CRM Accounts via set intersection of active secondary indexes
    const accountSets: Array<Set<string>> = [];
    if (query.accountCode) {
      strategy.push('idx_account_code');
      const id = idx.accountIdByCode.get(normalizeTextIndexKey(query.accountCode));
      accountSets.push(id ? new Set([id]) : new Set());
    }
    if (query.email) {
      strategy.push('idx_account_email');
      accountSets.push(idx.accountIdsByEmail.get(normalizeEmailIndexKey(query.email)) || new Set());
    }
    if (query.phone) {
      strategy.push('idx_account_phone');
      accountSets.push(idx.accountIdsByPhone.get(normalizePhoneIndexKey(query.phone)) || new Set());
    }
    if (query.company) {
      const exactKey = normalizeTextIndexKey(query.company);
      const exactSet = idx.accountIdsByCompany.get(exactKey);
      if (exactSet && exactSet.size > 0) {
        strategy.push('idx_account_company_exact');
        accountSets.push(exactSet);
      } else {
        strategy.push('idx_account_company_tokens');
        const tokens = tokenizeProfileText(query.company);
        const tokenSets = tokens.map((tok) => idx.accountIdsByToken.get(tok) || new Set<string>());
        accountSets.push(tokenSets.length > 0 ? intersectSets(tokenSets) : new Set());
      }
    }
    if (query.territory) {
      const tKey = normalizeTextIndexKey(query.territory);
      const exactTerritory = idx.accountIdsByTerritory.get(tKey);
      if (exactTerritory && exactTerritory.size > 0) {
        strategy.push('idx_account_territory_exact');
        accountSets.push(exactTerritory);
      } else {
        strategy.push('idx_account_territory_tokens');
        const tokens = tokenizeProfileText(query.territory);
        const tokenSets = tokens.map((tok) => idx.accountIdsByToken.get(tok) || new Set<string>());
        accountSets.push(tokenSets.length > 0 ? intersectSets(tokenSets) : new Set());
      }
    }
    if (query.lifecycleTier) {
      strategy.push('idx_account_lifecycle_tier');
      accountSets.push(
        idx.accountIdsByLifecycleTier.get(normalizeTextIndexKey(query.lifecycleTier)) || new Set()
      );
    }
    if (query.owner) {
      strategy.push('idx_account_owner');
      accountSets.push(idx.accountIdsByOwner.get(normalizeEmailIndexKey(query.owner)) || new Set());
    }
    if (query.q) {
      const qTrim = query.q.trim();
      const qEmail = normalizeEmailIndexKey(qTrim);
      const qPhone = normalizePhoneIndexKey(qTrim);
      const union = new Set<string>();
      if (qEmail.includes('@')) {
        strategy.push('idx_q_email');
        idx.accountIdsByEmail.get(qEmail)?.forEach((id) => union.add(id));
      }
      if (qPhone.length >= 7) {
        strategy.push('idx_q_phone');
        idx.accountIdsByPhone.get(qPhone)?.forEach((id) => union.add(id));
      }
      const codeHit = idx.accountIdByCode.get(normalizeTextIndexKey(qTrim));
      if (codeHit) {
        strategy.push('idx_q_account_code');
        union.add(codeHit);
      }
      const tokens = tokenizeProfileText(qTrim);
      if (tokens.length > 0) {
        strategy.push('idx_q_inverted_tokens');
        const tokenSets = tokens.map((tok) => idx.accountIdsByToken.get(tok) || new Set<string>());
        intersectSets(tokenSets).forEach((id) => union.add(id));
      }
      accountSets.push(union);
    }

    const accountCandidateIds =
      accountSets.length > 0
        ? intersectSets(accountSets)
        : new Set<string>(Array.from(idx.accountsById.keys()).slice(0, limit));

    const matchedAccounts: CrmAccountRecord[] = [];
    for (const id of accountCandidateIds) {
      const rec = idx.accountsById.get(id);
      if (rec) matchedAccounts.push(rec);
      if (matchedAccounts.length >= limit) break;
    }

    // 2) Resolve Lead-to-Cash `customers` via secondary indexes
    const customerSets: Array<Set<string>> = [];
    if (query.email) {
      strategy.push('idx_customer_email');
      customerSets.push(idx.customerIdsByEmail.get(normalizeEmailIndexKey(query.email)) || new Set());
    }
    if (query.phone) {
      strategy.push('idx_customer_phone');
      customerSets.push(idx.customerIdsByPhone.get(normalizePhoneIndexKey(query.phone)) || new Set());
    }
    if (query.company) {
      const exact = idx.customerIdsByCompany.get(normalizeTextIndexKey(query.company));
      if (exact && exact.size > 0) {
        customerSets.push(exact);
      } else {
        const tokens = tokenizeProfileText(query.company);
        customerSets.push(
          tokens.length > 0
            ? intersectSets(tokens.map((tok) => idx.customerIdsByToken.get(tok) || new Set<string>()))
            : new Set()
        );
      }
    }
    if (query.stage) {
      strategy.push('idx_customer_stage');
      customerSets.push(idx.customerIdsByStage.get(normalizeTextIndexKey(query.stage)) || new Set());
    }
    if (query.q) {
      const qTrim = query.q.trim();
      const union = new Set<string>();
      const qEmail = normalizeEmailIndexKey(qTrim);
      const qPhone = normalizePhoneIndexKey(qTrim);
      if (qEmail.includes('@')) {
        idx.customerIdsByEmail.get(qEmail)?.forEach((id) => union.add(id));
      }
      if (qPhone.length >= 7) {
        idx.customerIdsByPhone.get(qPhone)?.forEach((id) => union.add(id));
      }
      const tokens = tokenizeProfileText(qTrim);
      if (tokens.length > 0) {
        intersectSets(tokens.map((tok) => idx.customerIdsByToken.get(tok) || new Set<string>())).forEach(
          (id) => union.add(id)
        );
      }
      customerSets.push(union);
    }

    const customerCandidateIds =
      customerSets.length > 0
        ? intersectSets(customerSets)
        : new Set<string>(Array.from(idx.customersById.keys()).slice(0, limit));

    const matchedCustomers: TenantScopedRecord[] = [];
    for (const id of customerCandidateIds) {
      const rec = idx.customersById.get(id);
      if (rec) matchedCustomers.push(rec);
      if (matchedCustomers.length >= limit) break;
    }

    // 3) Resolve CRM Leads via email/phone/company index
    const leadIds = new Set<string>();
    if (query.email) {
      idx.leadIdsByEmail.get(normalizeEmailIndexKey(query.email))?.forEach((id) => leadIds.add(id));
    }
    if (query.phone) {
      idx.leadIdsByPhone.get(normalizePhoneIndexKey(query.phone))?.forEach((id) => leadIds.add(id));
    }
    if (query.company) {
      idx.leadIdsByCompany.get(normalizeTextIndexKey(query.company))?.forEach((id) => leadIds.add(id));
    }
    if (query.q) {
      const qEmail = normalizeEmailIndexKey(query.q);
      const qPhone = normalizePhoneIndexKey(query.q);
      if (qEmail.includes('@')) idx.leadIdsByEmail.get(qEmail)?.forEach((id) => leadIds.add(id));
      if (qPhone.length >= 7) idx.leadIdsByPhone.get(qPhone)?.forEach((id) => leadIds.add(id));
      idx.leadIdsByCompany.get(normalizeTextIndexKey(query.q))?.forEach((id) => leadIds.add(id));
    }
    const matchedLeads: CrmLeadRecord[] = [];
    for (const id of leadIds) {
      const lead = idx.leadsById.get(id);
      if (lead) matchedLeads.push(lead);
      if (matchedLeads.length >= limit) break;
    }

    const totalPool = idx.accountsById.size + idx.customersById.size + idx.leadsById.size;
    const candidateCount = matchedAccounts.length + matchedCustomers.length + matchedLeads.length;
    const scannedAvoided = Math.max(0, totalPool - candidateCount);
    const elapsedMs = Number((performance.now() - t0).toFixed(3));

    if (strategy.length > 0) stats.indexHits += 1;
    stats.scanRowsAvoided += scannedAvoided;
    stats.totalLookupMs += elapsedMs;

    return {
      tenantId,
      indexStrategy: strategy.length > 0 ? Array.from(new Set(strategy)) : ['idx_primary_snapshot'],
      elapsedMs,
      candidateCount,
      scannedAvoided,
      accounts: matchedAccounts,
      customers: matchedCustomers,
      leads: matchedLeads,
    };
  }

  /**
   * Single-pass O(M) Cross-Module Join Bucketer.
   * Replaces nested O(N * M) `persistence.listByTenant(...).filter(...)` scans across
   * orders, bookings, invoices, reviews, tickets, dunning, timeline, comms, and CRM cases.
   */
  buildTenantCrossModuleBuckets(
    tenantId: string,
    hydratedCases?: CrmServiceCaseRecord[]
  ): TenantCrossModuleBuckets {
    const orders = persistence.listByTenant<TenantScopedRecord>('orders', tenantId);
    const bookings = persistence.listByTenant<TenantScopedRecord>('appointments', tenantId);
    const invoices = persistence.listByTenant<TenantScopedRecord>('invoices', tenantId);
    const reviews = persistence.listByTenant<TenantScopedRecord>('gbpReviews', tenantId);
    const tickets = persistence.listByTenant<TenantScopedRecord>('tickets', tenantId);
    const dunning = persistence.listByTenant<TenantScopedRecord>('arDunningRecords', tenantId);
    const comms = persistence.listByTenant<TenantScopedRecord>('communicationHubData', tenantId);
    const timelines = persistence.listByTenant<TenantScopedRecord>('timeline', tenantId);
    const cases =
      hydratedCases || persistence.listByTenant<CrmServiceCaseRecord>('crmCases', tenantId);

    const buckets: TenantCrossModuleBuckets = {
      tenantId,
      builtAt: Date.now(),
      ordersByEmail: new Map(),
      ordersByAccountId: new Map(),
      bookingsByEmail: new Map(),
      bookingsByAccountId: new Map(),
      invoicesByEmail: new Map(),
      invoicesByAccountId: new Map(),
      reviewsByEmail: new Map(),
      reviewsByAccountId: new Map(),
      ticketsByEmail: new Map(),
      dunningByEmail: new Map(),
      commsByEmail: new Map(),
      timelineByCustomerId: new Map(),
      timelineByEmail: new Map(),
      casesByAccountId: new Map(),
      unindexedOrders: [],
      unindexedBookings: [],
      unindexedInvoices: [],
      unindexedReviews: [],
      totals: {
        orders: orders.length,
        bookings: bookings.length,
        invoices: invoices.length,
        reviews: reviews.length,
        tickets: tickets.length,
        dunning: dunning.length,
        comms: comms.length,
        timelines: timelines.length,
        cases: cases.length,
      },
    };

    const indexEntity = (
      list: TenantScopedRecord[],
      byEmail: Map<string, TenantScopedRecord[]>,
      byAccountId: Map<string, TenantScopedRecord[]>,
      unindexed: TenantScopedRecord[]
    ) => {
      for (const rec of list) {
        const email = normalizeEmailIndexKey(rec.customerEmail || rec.email || rec.clientEmail);
        const accId = String(rec.accountId || rec.customerId || '').trim();
        if (email) addToArrayMap(byEmail, email, rec);
        if (accId) addToArrayMap(byAccountId, accId, rec);
        if (!email && !accId) unindexed.push(rec);
      }
    };

    indexEntity(orders, buckets.ordersByEmail, buckets.ordersByAccountId, buckets.unindexedOrders);
    indexEntity(
      bookings,
      buckets.bookingsByEmail,
      buckets.bookingsByAccountId,
      buckets.unindexedBookings
    );
    indexEntity(
      invoices,
      buckets.invoicesByEmail,
      buckets.invoicesByAccountId,
      buckets.unindexedInvoices
    );
    indexEntity(
      reviews,
      buckets.reviewsByEmail,
      buckets.reviewsByAccountId,
      buckets.unindexedReviews
    );

    for (const t of tickets) {
      addToArrayMap(buckets.ticketsByEmail, normalizeEmailIndexKey(t.customerEmail || t.email), t);
    }
    for (const d of dunning) {
      addToArrayMap(buckets.dunningByEmail, normalizeEmailIndexKey(d.clientEmail || d.email), d);
    }
    for (const m of comms) {
      addToArrayMap(buckets.commsByEmail, normalizeEmailIndexKey(m.customerEmail || m.email), m);
    }
    for (const tl of timelines) {
      const cid = String(tl.customerId || '').trim();
      const email = normalizeEmailIndexKey(tl.customerEmail || tl.email);
      if (cid) addToArrayMap(buckets.timelineByCustomerId, cid, tl);
      if (email) addToArrayMap(buckets.timelineByEmail, email, tl);
    }
    for (const c of cases) {
      if (c.accountId) addToArrayMap(buckets.casesByAccountId, c.accountId, c);
    }

    const stats = this.getOrInitStats(tenantId);
    stats.crossModuleJoinBuilds += 1;
    const accountsCount = this.tenantIndexes.get(tenantId)?.accountsById.size || 1;
    const totalCrossRows =
      orders.length +
      bookings.length +
      invoices.length +
      reviews.length +
      tickets.length +
      dunning.length +
      comms.length +
      timelines.length;
    stats.crossModuleScansAvoided += Math.max(0, (accountsCount - 1) * totalCrossRows);

    return buckets;
  }

  /**
   * O(1) per-account cross-module visibility projection using pre-built buckets.
   */
  resolveAccountVisibilityFromBuckets(
    buckets: TenantCrossModuleBuckets,
    account: CrmAccountRecord
  ) {
    const emailKeys = Array.from(
      new Set(
        [account.primaryContactEmail, ...(account.contacts || []).map((c) => c.email)]
          .map((e) => normalizeEmailIndexKey(e))
          .filter(Boolean)
      )
    );
    const companyNeedle = normalizeTextIndexKey(account.companyName);

    const collectUnique = (
      byEmail: Map<string, TenantScopedRecord[]>,
      byAccountId: Map<string, TenantScopedRecord[]>,
      unindexed: TenantScopedRecord[]
    ): TenantScopedRecord[] => {
      const seen = new Map<string, TenantScopedRecord>();
      for (const rec of byAccountId.get(account.id) || []) {
        seen.set(String(rec.id), rec);
      }
      for (const email of emailKeys) {
        for (const rec of byEmail.get(email) || []) {
          seen.set(String(rec.id), rec);
        }
      }
      if (companyNeedle.length >= 4 && unindexed.length > 0) {
        for (const rec of unindexed) {
          const name = normalizeTextIndexKey(
            rec.customerName || rec.companyName || rec.clientName || rec.authorName
          );
          if (name && (name.includes(companyNeedle) || companyNeedle.includes(name))) {
            seen.set(String(rec.id), rec);
          }
        }
      }
      return Array.from(seen.values());
    };

    const orders = collectUnique(
      buckets.ordersByEmail,
      buckets.ordersByAccountId,
      buckets.unindexedOrders
    ).map((o) => ({
      id: String(o.id),
      orderNumber: String(o.orderNumber || o.id),
      totalINR: Number(o.totalINR ?? o.total ?? o.amount ?? 0),
      status: String(o.status || 'recorded'),
      createdAt: String(o.createdAt || o.updatedAt || new Date().toISOString()),
    }));

    const bookings = collectUnique(
      buckets.bookingsByEmail,
      buckets.bookingsByAccountId,
      buckets.unindexedBookings
    ).map((b) => ({
      id: String(b.id),
      title: String(b.title || b.serviceName || 'Scheduled Appointment'),
      serviceName: String(b.serviceName || b.title || 'Consultation'),
      status: String(b.status || 'scheduled'),
      date: String(b.date || b.startTime || b.createdAt || ''),
      createdAt: String(b.createdAt || b.date || new Date().toISOString()),
    }));

    const invoices = collectUnique(
      buckets.invoicesByEmail,
      buckets.invoicesByAccountId,
      buckets.unindexedInvoices
    ).map((inv) => ({
      id: String(inv.id),
      invoiceNumber: String(inv.invoiceNumber || inv.id),
      totalINR: Number(inv.totalINR ?? inv.grandTotal ?? inv.amount ?? 0),
      status: String(inv.status || 'issued'),
      createdAt: String(inv.createdAt || inv.updatedAt || new Date().toISOString()),
    }));

    const reviews = collectUnique(
      buckets.reviewsByEmail,
      buckets.reviewsByAccountId,
      buckets.unindexedReviews
    ).map((r) => ({
      id: String(r.id),
      rating: Number(r.rating ?? 5),
      comment: String(r.comment || r.text || ''),
      authorName: String(r.authorName || account.primaryContactName),
      createdAt: String(r.createdAt || r.reviewedAt || new Date().toISOString()),
    }));

    return {
      orders,
      bookings,
      invoices,
      reviews,
      counts: {
        ordersCount: orders.length,
        bookingsCount: bookings.length,
        invoicesCount: invoices.length,
        overdueInvoicesCount: invoices.filter((i) => i.status.toLowerCase() === 'overdue').length,
        negativeReviewsCount: reviews.filter((r) => r.rating <= 3).length,
      },
    };
  }

  getTelemetry(tenantId: string): CrmProfileIndexTelemetry {
    const idx = this.ensureTenantIndex(tenantId);
    const stats = this.getOrInitStats(tenantId);
    const hitRatePercent =
      stats.totalLookups > 0
        ? Number(((stats.indexHits / stats.totalLookups) * 100).toFixed(1))
        : 100;
    const avgLookupMs =
      stats.totalLookups > 0
        ? Number((stats.totalLookupMs / stats.totalLookups).toFixed(3))
        : 0;

    return {
      tenantId,
      indexedFields: [
        'accountCode',
        'primaryContactEmail',
        'contacts[].email',
        'primaryContactPhone (normalized digits)',
        'contacts[].phone',
        'companyName (exact + inverted tokens)',
        'territory',
        'lifecycleTier',
        'accountOwner',
        'customers.email',
        'customers.phone',
        'customers.company',
        'customers.stage',
        'crmLeads.email',
        'crmLeads.phone',
        'crmLeads.status',
      ],
      counts: {
        accounts: idx.accountsById.size,
        customers: idx.customersById.size,
        leads: idx.leadsById.size,
        uniqueEmailKeys: new Set([
          ...idx.accountIdsByEmail.keys(),
          ...idx.customerIdsByEmail.keys(),
          ...idx.leadIdsByEmail.keys(),
        ]).size,
        uniquePhoneKeys: new Set([
          ...idx.accountIdsByPhone.keys(),
          ...idx.customerIdsByPhone.keys(),
          ...idx.leadIdsByPhone.keys(),
        ]).size,
        uniqueCompanyKeys: new Set([
          ...idx.accountIdsByCompany.keys(),
          ...idx.customerIdsByCompany.keys(),
        ]).size,
        invertedTokens: idx.accountIdsByToken.size + idx.customerIdsByToken.size,
        territoryBuckets: idx.accountIdsByTerritory.size,
        lifecycleBuckets: idx.accountIdsByLifecycleTier.size,
      },
      performance: {
        totalLookups: stats.totalLookups,
        indexHits: stats.indexHits,
        hitRatePercent,
        rebuildCount: stats.rebuildCount,
        lastBuildDurationMs: idx.buildDurationMs,
        avgLookupMs,
        scanRowsAvoided: stats.scanRowsAvoided + stats.crossModuleScansAvoided,
        crossModuleJoinBuilds: stats.crossModuleJoinBuilds,
        crossModuleScansAvoided: stats.crossModuleScansAvoided,
      },
      lastBuiltAt: new Date(idx.builtAt).toISOString(),
    };
  }
}

export const crmProfileIndex = new CrmCustomerProfileIndexEngine();
