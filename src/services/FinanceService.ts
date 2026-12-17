import {
  markJournalReversedInFirestore,
  saveBankTransactionToFirestore,
  saveExpenseToFirestore,
  saveJournalEntryToFirestore,
  saveLedgerAccountToFirestore,
  subscribeBankTransactions,
  subscribeExpenses,
  subscribeJournalEntries,
  subscribeLedgerAccounts,
} from '../firebase/firestoreService';
import type {
  BankStatementTx,
  ExpenseRecord,
  FinancialStatementsSnapshot,
  JournalEntry,
  LedgerAccount,
  ProposalContractItem,
  TenantBusinessProfile,
} from '../types';
import {
  computeFinancialStatements,
  createInvoiceJournalEntry,
  seedDefaultChartOfAccounts,
} from '../utils/accountingEngine';
import { authorizedFetch } from '../utils/apiClient';
import type { OfflineOutboxItem } from '../utils/offlineOutbox';
import type {
  FinanceHydrationSnapshot,
  IEventBridge,
  IFinanceService,
  IPersistencePort,
  OrderCreatedEventPayload,
} from './contracts';

const LEDGER_ACCOUNTS_KEY = 'succezo_ledger_accounts_v1';
const JOURNAL_ENTRIES_KEY = 'succezo_journal_entries_v1';
const EXPENSES_KEY = 'succezo_expenses_v1';
const BANK_TXS_KEY = 'succezo_bank_txs_v1';

/**
 * Finance & Double-Entry Accounting Service Container.
 * Owns Chart of Accounts, journal entries, reversals, expenses, bank reconciliation,
 * financial statement rollups, and GST invoice journal generation.
 */
export class FinanceService implements IFinanceService {
  readonly serviceId = 'finance' as const;
  private readonly autoPostedOrderJournals: JournalEntry[] = [];
  private readonly autoJournalListeners = new Set<(entry: JournalEntry) => void>();

  constructor(
    private readonly persistence: IPersistencePort,
    private readonly eventBus?: IEventBridge
  ) {
    if (this.eventBus) {
      this.eventBus.on(
        'orderCreated',
        (payload) => {
          this.handleOrderCreatedEvent(payload);
        },
        'finance'
      );
    }
  }

  private handleOrderCreatedEvent(payload: OrderCreatedEventPayload): void {
    const accounts =
      payload.ledgerAccounts && payload.ledgerAccounts.length > 0
        ? payload.ledgerAccounts
        : this.loadInitialLedgerAccounts(payload.tenantId);

    const grossTotal = Number.isFinite(payload.totalAmount) && payload.totalAmount > 0
      ? payload.totalAmount
      : 0;
    const subtotalINR = Math.round((grossTotal / 1.18 + Number.EPSILON) * 100) / 100;
    const gstAmountINR = Math.round((grossTotal - subtotalINR + Number.EPSILON) * 100) / 100;
    const invoiceNumber = `INV-${payload.orderNumber}`;

    const journalEntry = createInvoiceJournalEntry({
      tenantId: payload.tenantId,
      accounts,
      invoiceNumber,
      entryDate: new Date().toISOString().slice(0, 10),
      clientName: payload.clientName || 'Storefront Buyer',
      subtotalINR,
      gstAmountINR,
      isPaid:
        payload.paymentMethod !== 'allocation_escrow' &&
        payload.paymentMethod !== 'wire',
      createdBy: payload.actorEmail || 'event-bus:finance',
    });

    this.autoPostedOrderJournals.unshift(journalEntry);
    if (this.autoPostedOrderJournals.length > 100) {
      this.autoPostedOrderJournals.length = 100;
    }

    void this.saveJournalEntry(payload.tenantId, journalEntry);
    this.autoJournalListeners.forEach((listener) => {
      try {
        listener(journalEntry);
      } catch {
        // isolate UI subscriber errors
      }
    });

    this.eventBus?.emit(
      'invoicePosted',
      {
        invoiceNumber,
        journalEntryId: journalEntry.id,
        orderNumber: payload.orderNumber,
        tenantId: payload.tenantId,
        totalAmount: grossTotal,
        clientName: payload.clientName,
        sourceEventId: payload.orderId,
      },
      {
        sourceModule: 'finance',
        tenantId: payload.tenantId,
        correlationId: payload.correlationId,
      }
    );
  }

  getAutoPostedOrderJournals(): JournalEntry[] {
    return [...this.autoPostedOrderJournals];
  }

  onOrderJournalAutoPosted(listener: (entry: JournalEntry) => void): () => void {
    this.autoJournalListeners.add(listener);
    return () => {
      this.autoJournalListeners.delete(listener);
    };
  }

  loadInitialLedgerAccounts(tenantId: string): LedgerAccount[] {
    return this.persistence.readLocal<LedgerAccount[]>(
      LEDGER_ACCOUNTS_KEY,
      seedDefaultChartOfAccounts(tenantId)
    );
  }

  loadInitialJournalEntries(): JournalEntry[] {
    return this.persistence.readLocal<JournalEntry[]>(JOURNAL_ENTRIES_KEY, []);
  }

  loadInitialExpenses(): ExpenseRecord[] {
    return this.persistence.readLocal<ExpenseRecord[]>(EXPENSES_KEY, []);
  }

  loadInitialBankTransactions(): BankStatementTx[] {
    return this.persistence.readLocal<BankStatementTx[]>(BANK_TXS_KEY, []);
  }

  async hydrateFromSnapshots(
    tenantId: string,
    outbox: OfflineOutboxItem[]
  ): Promise<FinanceHydrationSnapshot> {
    const [snapAccs, snapJournals, snapExpenses, snapBankTxs] = await Promise.all([
      this.persistence.loadSnapshot<LedgerAccount[]>(tenantId, 'ledger_accounts'),
      this.persistence.loadSnapshot<JournalEntry[]>(tenantId, 'ledger_entries'),
      this.persistence.loadSnapshot<ExpenseRecord[]>(tenantId, 'expenses'),
      this.persistence.loadSnapshot<BankStatementTx[]>(tenantId, 'bank_transactions'),
    ]);

    const result: FinanceHydrationSnapshot = {};
    if (snapAccs?.data) {
      result.ledgerAccounts = await this.persistence.reconcileWithOutbox(
        'ledger_accounts',
        snapAccs.data,
        outbox
      );
    }
    if (snapJournals?.data) {
      result.journalEntries = await this.persistence.reconcileWithOutbox(
        'ledger_entries',
        snapJournals.data,
        outbox
      );
    }
    if (snapExpenses?.data) {
      result.expenses = await this.persistence.reconcileWithOutbox(
        'expenses',
        snapExpenses.data,
        outbox
      );
    }
    if (snapBankTxs?.data) {
      result.bankTransactions = await this.persistence.reconcileWithOutbox(
        'bank_transactions',
        snapBankTxs.data,
        outbox
      );
    }
    return result;
  }

  persistLocalAndSnapshots(
    tenantId: string,
    isIdbReady: boolean,
    state: {
      ledgerAccounts: LedgerAccount[];
      journalEntries: JournalEntry[];
      expenses: ExpenseRecord[];
      bankTransactions: BankStatementTx[];
    }
  ): void {
    this.persistence.writeLocal(LEDGER_ACCOUNTS_KEY, state.ledgerAccounts);
    this.persistence.writeLocal(JOURNAL_ENTRIES_KEY, state.journalEntries);
    this.persistence.writeLocal(EXPENSES_KEY, state.expenses);
    this.persistence.writeLocal(BANK_TXS_KEY, state.bankTransactions);

    if (isIdbReady) {
      void this.persistence.saveSnapshot(tenantId, 'ledger_accounts', state.ledgerAccounts);
      void this.persistence.saveSnapshot(tenantId, 'ledger_entries', state.journalEntries);
      void this.persistence.saveSnapshot(tenantId, 'expenses', state.expenses);
      void this.persistence.saveSnapshot(tenantId, 'bank_transactions', state.bankTransactions);
    }
  }

  computeStatements(accounts: LedgerAccount[], entries: JournalEntry[]): FinancialStatementsSnapshot {
    return computeFinancialStatements(accounts, entries);
  }

  async saveAccount(tenantId: string, account: LedgerAccount): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'ledger_accounts',
      docId: account.id,
      tenantId,
      payload: account,
      remoteFn: () => saveLedgerAccountToFirestore(account),
    });
  }

  async saveJournalEntry(tenantId: string, entry: JournalEntry): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'ledger_entries',
      docId: entry.id,
      tenantId,
      payload: entry,
      remoteFn: () => saveJournalEntryToFirestore(entry),
    });
  }

  async reverseJournalEntry(
    tenantId: string,
    original: JournalEntry,
    reversal: JournalEntry
  ): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'ledger_entries',
      docId: reversal.id,
      tenantId,
      payload: reversal,
      remoteFn: () => saveJournalEntryToFirestore(reversal),
    });
    await this.persistence.persistWithOutbox({
      collectionPath: 'ledger_entries',
      docId: original.id,
      tenantId,
      payload: { status: 'reversed', reversedEntryId: reversal.id },
      remoteFn: () => markJournalReversedInFirestore(original.id, reversal.id),
      opType: 'update',
    });
  }

  async saveExpense(
    tenantId: string,
    expense: ExpenseRecord,
    autoJournal?: JournalEntry
  ): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'expenses',
      docId: expense.id,
      tenantId,
      payload: expense,
      remoteFn: () => saveExpenseToFirestore(expense),
    });
    if (autoJournal) {
      await this.saveJournalEntry(tenantId, autoJournal);
    }
  }

  async importBankTransactions(tenantId: string, txs: BankStatementTx[]): Promise<void> {
    for (const tx of txs) {
      await this.persistence.persistWithOutbox({
        collectionPath: 'bank_transactions',
        docId: tx.id,
        tenantId,
        payload: tx,
        remoteFn: () => saveBankTransactionToFirestore(tx),
      });
    }
  }

  async updateBankTransaction(tenantId: string, tx: BankStatementTx): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'bank_transactions',
      docId: tx.id,
      tenantId,
      payload: tx,
      remoteFn: () => saveBankTransactionToFirestore(tx),
    });
  }

  async createAndPersistProposalInvoice(params: {
    tenantProfile: TenantBusinessProfile;
    ledgerAccounts: LedgerAccount[];
    docItem: ProposalContractItem;
    actorEmail: string;
  }): Promise<{ invoiceNumber: string; journalEntry: JournalEntry }> {
    const { tenantProfile, ledgerAccounts, docItem, actorEmail } = params;
    const invoiceNumber = `${tenantProfile.invoicePrefix || 'INV-'}${String(
      tenantProfile.nextInvoiceNumber || 1
    ).padStart(4, '0')}`;
    const gstAmount =
      Math.round((docItem.totalINR - docItem.subtotalINR + Number.EPSILON) * 100) / 100;

    const journalEntry = createInvoiceJournalEntry({
      tenantId: tenantProfile.tenantId,
      accounts: ledgerAccounts,
      invoiceNumber,
      entryDate: new Date().toISOString().slice(0, 10),
      clientName: docItem.clientName,
      subtotalINR: docItem.subtotalINR,
      gstAmountINR: gstAmount,
      isPaid: false,
      createdBy: actorEmail || 'founder',
    });

    await this.saveJournalEntry(tenantProfile.tenantId, journalEntry);

    if (this.persistence.isOnline()) {
      authorizedFetch('/api/finance/invoices', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantProfile.tenantId },
        body: JSON.stringify({
          invoiceNumber,
          clientName: docItem.clientName,
          clientEmail: docItem.clientEmail,
          issueDate: new Date().toISOString().slice(0, 10),
          dueDate:
            docItem.validUntil ||
            new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
          notes: `Converted from ${docItem.docType.toUpperCase()} ${docItem.docNumber}: ${docItem.title}`,
          items:
            Array.isArray(docItem.deliverables) && docItem.deliverables.length > 0
              ? [
                  {
                    description: `${docItem.title} — ${docItem.deliverables.join(', ')}`,
                    hsnSac: '998314',
                    quantity: 1,
                    unitPriceINR: docItem.subtotalINR,
                    taxRatePercent: docItem.gstRatePercent ?? 18,
                  },
                ]
              : [
                  {
                    description:
                      docItem.title || `${docItem.docType.toUpperCase()} ${docItem.docNumber}`,
                    hsnSac: '998314',
                    quantity: 1,
                    unitPriceINR: docItem.subtotalINR,
                    taxRatePercent: docItem.gstRatePercent ?? 18,
                  },
                ],
        }),
      }).catch(() => {});
    }

    return { invoiceNumber, journalEntry };
  }

  subscribeCollections(
    tenantId: string,
    callbacks: {
      onLedgerAccounts: (items: LedgerAccount[]) => void;
      onJournalEntries: (items: JournalEntry[]) => void;
      onExpenses: (items: ExpenseRecord[]) => void;
      onBankTransactions: (items: BankStatementTx[]) => void;
    }
  ): () => void {
    const unsubs = [
      subscribeLedgerAccounts(tenantId, (accs) => {
        if (accs.length > 0) {
          void this.persistence
            .reconcileWithOutbox('ledger_accounts', accs)
            .then(callbacks.onLedgerAccounts);
        }
      }),
      subscribeJournalEntries(tenantId, (items) => {
        void this.persistence
          .reconcileWithOutbox('ledger_entries', items)
          .then(callbacks.onJournalEntries);
      }),
      subscribeExpenses(tenantId, (items) => {
        void this.persistence
          .reconcileWithOutbox('expenses', items)
          .then(callbacks.onExpenses);
      }),
      subscribeBankTransactions(tenantId, (items) => {
        void this.persistence
          .reconcileWithOutbox('bank_transactions', items)
          .then(callbacks.onBankTransactions);
      }),
    ];
    return () => {
      unsubs.forEach((fn) => fn());
    };
  }
}
