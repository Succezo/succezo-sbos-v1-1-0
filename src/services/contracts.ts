import type {
  BankStatementTx,
  BlogPost,
  BrandingConfig,
  CartItem,
  ComplianceItem,
  CustomerProfile360,
  CustomerTimelineEvent,
  DynamicUiElementsState,
  ExpenseRecord,
  FinancialStatementsSnapshot,
  FounderNoteItem,
  JournalEntry,
  LeadSubmission,
  LedgerAccount,
  MarketingIntegrationConfig,
  OrderItem,
  ProductItem,
  ProposalContractItem,
  RetainerSchedule,
  SalesPipelineStage,
  SectionVisibility,
  SiteTemplateConfig,
  TenantBusinessProfile,
  UserRole,
  WorkspaceDataMode,
} from '../types';
import type { PublicProductSharePayload } from '../utils/barcodeQrEngine';
import type { PublicVCardSharePayload } from '../utils/staffVCardEngine';
import type { DevStressTestInjectPayload } from '../components/DevStressTestPanel';
import type { StressTestBenchmarkResult } from '../utils/stressTestGenerator';
import type { OfflineOutboxItem } from '../utils/offlineOutbox';

export type DomainServiceId =
  | 'auth-tenant'
  | 'finance'
  | 'crm'
  | 'commerce'
  | 'lms'
  | 'site-cms'
  | 'operations'
  | 'stress-test';

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export interface AuthSessionSnapshot {
  tenantId?: string;
  user: AuthUserSummary | null;
  firestoreRole: UserRole | null;
  activeRole: UserRole;
  isAdminLoggedIn: boolean;
}

export interface OrderCreatedEventPayload {
  orderId: string;
  orderNumber: string;
  tenantId: string;
  baseCurrency: string;
  clientName: string;
  clientEmail: string;
  shippingAddress: string;
  paymentMethod: OrderItem['paymentMethod'];
  totalAmount: number;
  lineItems: Array<{ productId?: string; title: string; quantity: number; price?: number }>;
  existingCustomers?: CustomerProfile360[];
  ledgerAccounts?: LedgerAccount[];
  actorEmail?: string;
  correlationId?: string;
}

export interface InvoicePostedEventPayload {
  invoiceNumber: string;
  journalEntryId: string;
  orderNumber?: string;
  tenantId: string;
  totalAmount: number;
  clientName: string;
  sourceEventId?: string;
}

export interface CustomerUpdatedEventPayload {
  customerId: string;
  email: string;
  name: string;
  lifetimeValueDelta: number;
  orderNumber?: string;
  tenantId: string;
  sourceEventId?: string;
}

export interface DomainEventPayloadMap {
  orderCreated: OrderCreatedEventPayload;
  invoicePosted: InvoicePostedEventPayload;
  customerUpdated: CustomerUpdatedEventPayload;
  proposalConverted: {
    proposalId: string;
    target: 'task' | 'invoice';
    referenceId: string;
    tenantId: string;
  };
  moduleHealthChecked: {
    moduleId: string;
    healthy: boolean;
    latencyMs: number;
    checkedAt: string;
  };
  'auth:session_changed': AuthSessionSnapshot;
  'commerce:order_placed': {
    order: OrderItem;
    tenantId: string;
    baseCurrency: string;
  };
  'operations:proposal_converted': {
    proposalId: string;
    target: 'task' | 'invoice';
    referenceId: string;
    tenantId: string;
  };
  'module:lifecycle_changed': {
    moduleId: string;
    status: string;
  };
}

export type DomainEventName = keyof DomainEventPayloadMap;

export interface IEventBridge {
  emit<K extends DomainEventName>(
    event: K,
    payload: DomainEventPayloadMap[K],
    meta?: { sourceModule?: string; tenantId?: string; correlationId?: string; idempotencyKey?: string }
  ): void;
  on<K extends DomainEventName>(
    event: K,
    handler: (payload: DomainEventPayloadMap[K]) => void,
    subscriberModule?: string
  ): () => void;
}

export interface IPersistencePort {
  isOnline(): boolean;
  hasAuthenticatedSession(): boolean;
  readLocal<T>(key: string, fallback: T): T;
  writeLocal<T>(key: string, value: T): void;
  loadSnapshot<T>(scope: string, key: string): Promise<{ data: T } | null>;
  saveSnapshot<T>(scope: string, key: string, data: T): Promise<void>;
  listOutbox(): Promise<OfflineOutboxItem[]>;
  flushOutbox(): Promise<void>;
  removeOutboxMutation(id: string): Promise<void>;
  enqueueMutation(input: {
    opType: 'upsert' | 'update' | 'delete';
    collectionPath: string;
    docId: string;
    tenantId: string;
    payload?: unknown;
  }): Promise<void>;
  persistWithOutbox(params: {
    collectionPath: string;
    docId: string;
    tenantId: string;
    payload: unknown;
    remoteFn: () => Promise<void>;
    opType?: 'upsert' | 'update';
  }): Promise<void>;
  deleteWithOutbox(params: {
    collectionPath: string;
    docId: string;
    tenantId: string;
    remoteFn: () => Promise<void>;
  }): Promise<void>;
  reconcileWithOutbox<T extends Record<string, any>>(
    collectionPath: string,
    remoteItems: T[],
    outboxItems?: OfflineOutboxItem[]
  ): Promise<T[]>;
}

export interface IAuthTenantService {
  readonly serviceId: 'auth-tenant';
  getSuperAdminEmail(): string;
  isStaffRole(role: UserRole | null | undefined): boolean;
  canSwitchRole(firestoreRole: UserRole | null, userEmail?: string | null): boolean;
  createDefaultTenantProfile(tenantId: string): TenantBusinessProfile;
  loadInitialTenantProfile(): TenantBusinessProfile;
  persistTenantLocal(profile: TenantBusinessProfile): void;
  saveTenantProfile(profile: TenantBusinessProfile): Promise<TenantBusinessProfile>;
  buildModeSwitchResult(
    profile: TenantBusinessProfile,
    mode: WorkspaceDataMode,
    current: { orders: OrderItem[]; leads: LeadSubmission[]; customers: CustomerProfile360[] }
  ): {
    profile: TenantBusinessProfile;
    orders: OrderItem[];
    leads: LeadSubmission[];
    customers: CustomerProfile360[];
  };
  subscribeAuthState(onChange: (snapshot: AuthSessionSnapshot) => void): () => void;
  subscribeTenantProfile(
    tenantId: string,
    onUpdate: (profile: TenantBusinessProfile) => void,
    onError?: (err: Error) => void
  ): () => void;
  signInWithGoogle(): Promise<void>;
  signOut(): Promise<void>;
}

export interface FinanceHydrationSnapshot {
  ledgerAccounts?: LedgerAccount[];
  journalEntries?: JournalEntry[];
  expenses?: ExpenseRecord[];
  bankTransactions?: BankStatementTx[];
}

export interface IFinanceService {
  readonly serviceId: 'finance';
  loadInitialLedgerAccounts(tenantId: string): LedgerAccount[];
  loadInitialJournalEntries(): JournalEntry[];
  loadInitialExpenses(): ExpenseRecord[];
  loadInitialBankTransactions(): BankStatementTx[];
  hydrateFromSnapshots(tenantId: string, outbox: OfflineOutboxItem[]): Promise<FinanceHydrationSnapshot>;
  persistLocalAndSnapshots(
    tenantId: string,
    isIdbReady: boolean,
    state: {
      ledgerAccounts: LedgerAccount[];
      journalEntries: JournalEntry[];
      expenses: ExpenseRecord[];
      bankTransactions: BankStatementTx[];
    }
  ): void;
  computeStatements(accounts: LedgerAccount[], entries: JournalEntry[]): FinancialStatementsSnapshot;
  saveAccount(tenantId: string, account: LedgerAccount): Promise<void>;
  saveJournalEntry(tenantId: string, entry: JournalEntry): Promise<void>;
  reverseJournalEntry(tenantId: string, original: JournalEntry, reversal: JournalEntry): Promise<void>;
  saveExpense(tenantId: string, expense: ExpenseRecord, autoJournal?: JournalEntry): Promise<void>;
  importBankTransactions(tenantId: string, txs: BankStatementTx[]): Promise<void>;
  updateBankTransaction(tenantId: string, tx: BankStatementTx): Promise<void>;
  createAndPersistProposalInvoice(params: {
    tenantProfile: TenantBusinessProfile;
    ledgerAccounts: LedgerAccount[];
    docItem: ProposalContractItem;
    actorEmail: string;
  }): Promise<{ invoiceNumber: string; journalEntry: JournalEntry }>;
  subscribeCollections(
    tenantId: string,
    callbacks: {
      onLedgerAccounts: (items: LedgerAccount[]) => void;
      onJournalEntries: (items: JournalEntry[]) => void;
      onExpenses: (items: ExpenseRecord[]) => void;
      onBankTransactions: (items: BankStatementTx[]) => void;
    }
  ): () => void;
  getAutoPostedOrderJournals?(): JournalEntry[];
  onOrderJournalAutoPosted?(listener: (entry: JournalEntry) => void): () => void;
}

export interface CrmHydrationSnapshot {
  customers?: CustomerProfile360[];
  leads?: LeadSubmission[];
}

export interface ICrmService {
  readonly serviceId: 'crm';
  getSampleLeads(): LeadSubmission[];
  getSampleCustomers(): CustomerProfile360[];
  loadInitialLeads(isCleanProduction: boolean): LeadSubmission[];
  loadInitialCustomers(isCleanProduction: boolean): CustomerProfile360[];
  hydrateFromSnapshots(tenantId: string, outbox: OfflineOutboxItem[]): Promise<CrmHydrationSnapshot>;
  persistLocalAndSnapshots(
    tenantId: string,
    isIdbReady: boolean,
    state: { leads: LeadSubmission[]; customers: CustomerProfile360[] }
  ): void;
  updateCustomerStage(
    tenantId: string,
    customers: CustomerProfile360[],
    customerId: string,
    newStage: SalesPipelineStage
  ): CustomerProfile360[];
  addCustomerTimelineEvent(
    tenantId: string,
    customers: CustomerProfile360[],
    customerId: string,
    event: CustomerTimelineEvent
  ): CustomerProfile360[];
  upsertCustomerProfile(
    tenantId: string,
    customers: CustomerProfile360[],
    updated: CustomerProfile360
  ): CustomerProfile360[];
  recordStorefrontOrderCustomer(params: {
    tenantId: string;
    baseCurrency: string;
    customers: CustomerProfile360[];
    clientName: string;
    clientEmail: string;
    shippingAddress: string;
    orderNumber: string;
    serverTotal: number;
    paymentMethod: OrderItem['paymentMethod'];
    lineItems: Array<{ title: string; quantity: number }>;
  }): CustomerProfile360[];
  submitLead(
    tenantId: string,
    leadData: Omit<LeadSubmission, 'id' | 'submittedAt'>
  ): Promise<LeadSubmission>;
  deleteLead(tenantId: string, leadId: string): Promise<void>;
  updateLeadStatus(
    tenantId: string,
    leadId: string,
    status: 'new' | 'contacted' | 'closed'
  ): Promise<void>;
  subscribeCollections(
    tenantId: string,
    isCleanProduction: boolean,
    callbacks: {
      onLeads: (items: LeadSubmission[]) => void;
      onCustomers: (items: CustomerProfile360[]) => void;
    }
  ): () => void;
  getLastEventUpdatedCustomers?(): CustomerProfile360[];
  onCustomersAutoUpdated?(listener: (customers: CustomerProfile360[]) => void): () => void;
}

export interface CheckoutOrderInput {
  clientName: string;
  clientEmail: string;
  shippingAddress: string;
  shippingPincode?: string;
  paymentMethod: OrderItem['paymentMethod'];
  discountCode?: string;
  discountPercent?: number;
}

export interface CheckoutExecutionResult {
  order: OrderItem;
  orderNumber: string;
  updatedProducts: ProductItem[];
  updatedCustomers: CustomerProfile360[];
}

export interface ICommerceService {
  readonly serviceId: 'commerce';
  getSampleOrders(): OrderItem[];
  loadInitialProducts(): ProductItem[];
  loadInitialCart(): CartItem[];
  loadInitialOrders(isCleanProduction: boolean): OrderItem[];
  hydrateFromSnapshots(outbox: OfflineOutboxItem[]): Promise<{
    products?: ProductItem[];
    orders?: OrderItem[];
  }>;
  persistLocalAndSnapshots(
    isIdbReady: boolean,
    state: { products: ProductItem[]; cart: CartItem[]; orders: OrderItem[] }
  ): void;
  addToCart(cart: CartItem[], product: ProductItem): CartItem[];
  updateCartQuantity(cart: CartItem[], productId: string, quantity: number): CartItem[];
  removeFromCart(cart: CartItem[], productId: string): CartItem[];
  updateProductStock(
    tenantId: string,
    products: ProductItem[],
    productId: string,
    newStock: number
  ): ProductItem[];
  updateOrderStatus(
    tenantId: string,
    orders: OrderItem[],
    orderId: string,
    status: OrderItem['status'],
    tracking?: string,
    carrier?: string
  ): OrderItem[];
  executeCheckout(params: {
    tenantProfile: TenantBusinessProfile;
    cart: CartItem[];
    products: ProductItem[];
    customers: CustomerProfile360[];
    marketingConfig: MarketingIntegrationConfig;
    orderData: CheckoutOrderInput;
  }): Promise<CheckoutExecutionResult>;
  subscribePublicCatalog(onProducts: (items: ProductItem[]) => void): () => void;
  subscribeOrders(
    isStaffMember: boolean,
    onOrders: (items: OrderItem[]) => void
  ): () => void;
}

export interface LmsCourseSummary {
  id: string;
  title: string;
  category: string;
  lessonsCount: number;
  enrolledCount: number;
  completionRate: number;
}

export interface LmsStateSnapshot {
  tenantId: string;
  courses: LmsCourseSummary[];
  activeEnrollments: number;
  completedLessonsByCourse: Record<string, string[]>;
  lastSyncedAt: string;
}

export interface ILmsService {
  readonly serviceId: 'lms';
  loadState(tenantId: string): LmsStateSnapshot;
  fetchRemoteState(tenantId: string): Promise<LmsStateSnapshot>;
  markLessonCompleted(tenantId: string, courseId: string, lessonId: string): LmsStateSnapshot;
  enrollLearner(tenantId: string, courseId: string): LmsStateSnapshot;
  getCompletionPercent(tenantId: string, courseId: string): number;
}

export interface ISiteCmsService {
  readonly serviceId: 'site-cms';
  getDefaultSections(): SectionVisibility[];
  loadInitialTemplates(): Record<string, SiteTemplateConfig>;
  loadInitialSections(): SectionVisibility[];
  loadInitialDynamicUi(): DynamicUiElementsState;
  loadInitialBlogPosts(): BlogPost[];
  loadInitialMarketingConfig(): MarketingIntegrationConfig;
  loadInitialAiChatEnabled(): boolean;
  saveAiChatEnabled(enabled: boolean): void;
  loadInitialAutoSyncCloudEnabled(): boolean;
  saveAutoSyncCloudEnabled(enabled: boolean): void;
  resolveInitialUrlQuery(
    products: ProductItem[],
    templates: Record<string, SiteTemplateConfig>,
    templateId: string,
    tenantProfile: TenantBusinessProfile
  ): {
    prefilledInterest: string;
    sharedPublicVCard: PublicVCardSharePayload | null;
    sharedPublicProduct: PublicProductSharePayload | null;
  };
  clearUrlSearchParams(keys: string[]): void;
  hydrateFromSnapshots(
    templateId: string,
    outbox: OfflineOutboxItem[]
  ): Promise<{
    templates?: Record<string, SiteTemplateConfig>;
    sections?: SectionVisibility[];
    dynamicUiState?: DynamicUiElementsState;
    blogPosts?: BlogPost[];
    marketingConfig?: MarketingIntegrationConfig;
  }>;
  persistSiteState(
    tenantId: string,
    isIdbReady: boolean,
    state: {
      templates: Record<string, SiteTemplateConfig>;
      sections: SectionVisibility[];
      dynamicUiState: DynamicUiElementsState;
      blogPosts: BlogPost[];
      marketingConfig: MarketingIntegrationConfig;
    }
  ): void;
  syncSiteConfig(tenantId: string, templateId: string, config: SiteTemplateConfig): Promise<void>;
  publishSiteConfigWithSections(
    tenantId: string,
    templateId: string,
    config: SiteTemplateConfig,
    sections: SectionVisibility[]
  ): Promise<void>;
  syncLandingBranding(
    isAdminLoggedIn: boolean,
    branding: BrandingConfig,
    themeMode: 'dark' | 'light'
  ): Promise<void>;
  syncLandingSections(isAdminLoggedIn: boolean, sections: SectionVisibility[]): Promise<void>;
  addBlogPost(tenantId: string, post: BlogPost): void;
  deleteBlogPost(tenantId: string, id: string): void;
  subscribePublicContent(
    templateId: string,
    isCleanProduction: boolean,
    callbacks: {
      onBlogPosts: (items: BlogPost[]) => void;
      onSiteConfig: (config: SiteTemplateConfig) => void;
    }
  ): () => void;
}

export interface IOperationsService {
  readonly serviceId: 'operations';
  loadInitialProposals(): ProposalContractItem[];
  loadInitialRetainers(): RetainerSchedule[];
  loadInitialComplianceItems(tenantProfile: TenantBusinessProfile): ComplianceItem[];
  loadInitialFounderNotes(): FounderNoteItem[];
  hydrateFromSnapshots(tenantId: string, outbox: OfflineOutboxItem[]): Promise<{
    proposals?: ProposalContractItem[];
    retainers?: RetainerSchedule[];
    complianceItems?: ComplianceItem[];
    founderNotes?: FounderNoteItem[];
  }>;
  persistLocalAndSnapshots(
    tenantId: string,
    isIdbReady: boolean,
    state: {
      proposals: ProposalContractItem[];
      retainers: RetainerSchedule[];
      complianceItems: ComplianceItem[];
      founderNotes: FounderNoteItem[];
    }
  ): void;
  saveProposal(tenantId: string, docItem: ProposalContractItem): Promise<void>;
  saveRetainer(tenantId: string, retainer: RetainerSchedule): Promise<void>;
  convertProposalToTaskOrInvoice(params: {
    tenantProfile: TenantBusinessProfile;
    ledgerAccounts: LedgerAccount[];
    docItem: ProposalContractItem;
    target: 'task' | 'invoice';
    actorDisplayName: string;
    actorEmail: string;
  }): Promise<{
    updatedProposal: ProposalContractItem;
    createdJournalEntry?: JournalEntry;
    incrementInvoiceCounter: boolean;
  }>;
  saveComplianceItem(tenantId: string, item: ComplianceItem): Promise<void>;
  saveFounderNote(tenantId: string, note: FounderNoteItem): Promise<void>;
  deleteFounderNote(tenantId: string, noteId: string): Promise<void>;
  subscribeCollections(
    tenantId: string,
    callbacks: {
      onProposals: (items: ProposalContractItem[]) => void;
      onRetainers: (items: RetainerSchedule[]) => void;
      onComplianceItems: (items: ComplianceItem[]) => void;
      onFounderNotes: (items: FounderNoteItem[]) => void;
    }
  ): () => void;
}

export interface IStressTestService {
  readonly serviceId: 'stress-test';
  inject(params: {
    tenantId: string;
    payload: DevStressTestInjectPayload;
    currentEntries: JournalEntry[];
    currentProducts: ProductItem[];
    currentAccounts: LedgerAccount[];
    onLiveProductUpdate: (product: ProductItem) => void;
  }): Promise<{
    result: StressTestBenchmarkResult;
    nextEntries: JournalEntry[];
    nextProducts: ProductItem[];
    nextAccounts: LedgerAccount[];
  }>;
  purge(params: {
    tenantId: string;
    currentEntries: JournalEntry[];
    currentProducts: ProductItem[];
    currentAccounts: LedgerAccount[];
  }): Promise<{
    result: StressTestBenchmarkResult;
    cleanedEntries: JournalEntry[];
    cleanedProducts: ProductItem[];
    cleanedAccounts: LedgerAccount[];
  }>;
}

export interface IServiceContainer {
  readonly persistence: IPersistencePort;
  readonly eventBus: IEventBridge;
  readonly authTenant: IAuthTenantService;
  readonly finance: IFinanceService;
  readonly crm: ICrmService;
  readonly commerce: ICommerceService;
  readonly lms: ILmsService;
  readonly siteCms: ISiteCmsService;
  readonly operations: IOperationsService;
  readonly stressTest: IStressTestService;
  getDomainService<K extends DomainServiceId>(id: K): unknown;
}
