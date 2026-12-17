import {
  deleteFounderNoteFromFirestore,
  saveComplianceItemToFirestore,
  saveFounderNoteToFirestore,
  saveProposalContractToFirestore,
  saveRetainerScheduleToFirestore,
  subscribeComplianceItems,
  subscribeFounderNotes,
  subscribeProposalsContracts,
  subscribeRetainerSchedules,
} from '../firebase/firestoreService';
import type {
  ComplianceItem,
  FounderNoteItem,
  JournalEntry,
  LedgerAccount,
  ProposalContractItem,
  RetainerSchedule,
  TenantBusinessProfile,
} from '../types';
import { authorizedFetch } from '../utils/apiClient';
import { buildInitialComplianceSchedule } from '../utils/compliancePriority';
import type { OfflineOutboxItem } from '../utils/offlineOutbox';
import type {
  IEventBridge,
  IFinanceService,
  IOperationsService,
  IPersistencePort,
} from './contracts';

const PROPOSALS_KEY = 'succezo_proposals_v1';
const RETAINERS_KEY = 'succezo_retainers_v1';
const COMPLIANCE_KEY = 'succezo_compliance_v1';
const FOUNDER_NOTES_KEY = 'succezo_founder_notes_v1';
const TASKS_LOCAL_KEY = 'succezo_tasks_v1';

/**
 * Business Operations Service Container (Proposals, Retainers, Compliance, Tasks & Founder Notes).
 * Interacts with Finance strictly through the IFinanceService interface.
 */
export class OperationsService implements IOperationsService {
  readonly serviceId = 'operations' as const;

  constructor(
    private readonly persistence: IPersistencePort,
    private readonly finance: IFinanceService,
    private readonly eventBus: IEventBridge
  ) {}

  loadInitialProposals(): ProposalContractItem[] {
    return this.persistence.readLocal<ProposalContractItem[]>(PROPOSALS_KEY, []);
  }

  loadInitialRetainers(): RetainerSchedule[] {
    return this.persistence.readLocal<RetainerSchedule[]>(RETAINERS_KEY, []);
  }

  loadInitialComplianceItems(tenantProfile: TenantBusinessProfile): ComplianceItem[] {
    const saved = this.persistence.readLocal<ComplianceItem[]>(COMPLIANCE_KEY, []);
    if (Array.isArray(saved) && saved.length > 0) return saved;
    return buildInitialComplianceSchedule(
      tenantProfile.tenantId,
      tenantProfile.entityType,
      tenantProfile.industryPack
    );
  }

  loadInitialFounderNotes(): FounderNoteItem[] {
    return this.persistence.readLocal<FounderNoteItem[]>(FOUNDER_NOTES_KEY, []);
  }

  async hydrateFromSnapshots(
    tenantId: string,
    outbox: OfflineOutboxItem[]
  ): Promise<{
    proposals?: ProposalContractItem[];
    retainers?: RetainerSchedule[];
    complianceItems?: ComplianceItem[];
    founderNotes?: FounderNoteItem[];
  }> {
    const [snapProposals, snapRetainers, snapCompliance, snapNotes] = await Promise.all([
      this.persistence.loadSnapshot<ProposalContractItem[]>(tenantId, 'proposals_contracts'),
      this.persistence.loadSnapshot<RetainerSchedule[]>(tenantId, 'retainer_schedules'),
      this.persistence.loadSnapshot<ComplianceItem[]>(tenantId, 'compliance_items'),
      this.persistence.loadSnapshot<FounderNoteItem[]>(tenantId, 'founder_notes'),
    ]);

    const result: {
      proposals?: ProposalContractItem[];
      retainers?: RetainerSchedule[];
      complianceItems?: ComplianceItem[];
      founderNotes?: FounderNoteItem[];
    } = {};

    if (snapProposals?.data) {
      result.proposals = await this.persistence.reconcileWithOutbox(
        'proposals_contracts',
        snapProposals.data,
        outbox
      );
    }
    if (snapRetainers?.data) {
      result.retainers = await this.persistence.reconcileWithOutbox(
        'retainer_schedules',
        snapRetainers.data,
        outbox
      );
    }
    if (snapCompliance?.data) {
      result.complianceItems = await this.persistence.reconcileWithOutbox(
        'compliance_items',
        snapCompliance.data,
        outbox
      );
    }
    if (snapNotes?.data) {
      result.founderNotes = await this.persistence.reconcileWithOutbox(
        'founder_notes',
        snapNotes.data,
        outbox
      );
    }
    return result;
  }

  persistLocalAndSnapshots(
    tenantId: string,
    isIdbReady: boolean,
    state: {
      proposals: ProposalContractItem[];
      retainers: RetainerSchedule[];
      complianceItems: ComplianceItem[];
      founderNotes: FounderNoteItem[];
    }
  ): void {
    this.persistence.writeLocal(PROPOSALS_KEY, state.proposals);
    this.persistence.writeLocal(RETAINERS_KEY, state.retainers);
    this.persistence.writeLocal(COMPLIANCE_KEY, state.complianceItems);
    this.persistence.writeLocal(FOUNDER_NOTES_KEY, state.founderNotes);

    if (isIdbReady) {
      void this.persistence.saveSnapshot(tenantId, 'proposals_contracts', state.proposals);
      void this.persistence.saveSnapshot(tenantId, 'retainer_schedules', state.retainers);
      void this.persistence.saveSnapshot(tenantId, 'compliance_items', state.complianceItems);
      void this.persistence.saveSnapshot(tenantId, 'founder_notes', state.founderNotes);
    }
  }

  async saveProposal(tenantId: string, docItem: ProposalContractItem): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'proposals_contracts',
      docId: docItem.id,
      tenantId,
      payload: docItem,
      remoteFn: () => saveProposalContractToFirestore(docItem),
    });
  }

  async saveRetainer(tenantId: string, retainer: RetainerSchedule): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'retainer_schedules',
      docId: retainer.id,
      tenantId,
      payload: retainer,
      remoteFn: () => saveRetainerScheduleToFirestore(retainer),
    });
  }

  async convertProposalToTaskOrInvoice(params: {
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
  }> {
    const { tenantProfile, ledgerAccounts, docItem, target, actorDisplayName, actorEmail } = params;

    if (target === 'invoice') {
      const { invoiceNumber, journalEntry } = await this.finance.createAndPersistProposalInvoice({
        tenantProfile,
        ledgerAccounts,
        docItem,
        actorEmail,
      });

      const updatedProposal: ProposalContractItem = {
        ...docItem,
        convertedToInvoiceNumber: invoiceNumber,
        updatedAt: new Date().toISOString(),
      };
      await this.saveProposal(tenantProfile.tenantId, updatedProposal);

      const convertedPayload = {
        proposalId: docItem.id,
        target: 'invoice' as const,
        referenceId: invoiceNumber,
        tenantId: tenantProfile.tenantId,
      };
      this.eventBus.emit('proposalConverted', convertedPayload, {
        sourceModule: 'operations',
        tenantId: tenantProfile.tenantId,
      });
      this.eventBus.emit('operations:proposal_converted', convertedPayload, {
        sourceModule: 'operations',
        tenantId: tenantProfile.tenantId,
      });

      return {
        updatedProposal,
        createdJournalEntry: journalEntry,
        incrementInvoiceCounter: true,
      };
    }

    let createdTaskId = `task-${Date.now()}`;
    const taskPayload = {
      id: createdTaskId,
      title: `${docItem.title} (${docItem.docNumber})`,
      description: `Deliverable converted from ${docItem.docType} ${docItem.docNumber} for ${docItem.clientName}.`,
      assigneeName: actorDisplayName || actorEmail || 'Founder',
      priority: 'High' as const,
      status: 'todo' as const,
      dueDate:
        docItem.validUntil || new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
      loggedHours: 0,
      billable: true,
      hourlyRateINR: Math.max(1500, Math.round((docItem.subtotalINR || 15000) / 10)),
      projectName: docItem.clientCompany || docItem.clientName || 'Client Delivery',
      createdAt: new Date().toISOString(),
    };

    if (this.persistence.isOnline()) {
      try {
        const taskRes = await authorizedFetch('/api/v1/tasks', {
          method: 'POST',
          headers: { 'x-tenant-id': tenantProfile.tenantId },
          body: JSON.stringify(taskPayload),
        });
        const taskJson = await taskRes.json().catch(() => ({}));
        if (taskRes.ok && taskJson?.task?.id) {
          createdTaskId = taskJson.task.id;
        }
      } catch {
        // keep fallback task id
      }
    }

    const existingTasks = this.persistence.readLocal<any[]>(TASKS_LOCAL_KEY, []);
    if (Array.isArray(existingTasks)) {
      this.persistence.writeLocal(TASKS_LOCAL_KEY, [
        { ...taskPayload, id: createdTaskId },
        ...existingTasks,
      ]);
    }

    const updatedProposal: ProposalContractItem = {
      ...docItem,
      convertedToTaskId: createdTaskId,
      updatedAt: new Date().toISOString(),
    };
    await this.saveProposal(tenantProfile.tenantId, updatedProposal);

    const convertedTaskPayload = {
      proposalId: docItem.id,
      target: 'task' as const,
      referenceId: createdTaskId,
      tenantId: tenantProfile.tenantId,
    };
    this.eventBus.emit('proposalConverted', convertedTaskPayload, {
      sourceModule: 'operations',
      tenantId: tenantProfile.tenantId,
    });
    this.eventBus.emit('operations:proposal_converted', convertedTaskPayload, {
      sourceModule: 'operations',
      tenantId: tenantProfile.tenantId,
    });

    return {
      updatedProposal,
      incrementInvoiceCounter: false,
    };
  }

  async saveComplianceItem(tenantId: string, item: ComplianceItem): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'compliance_items',
      docId: item.id,
      tenantId,
      payload: item,
      remoteFn: () => saveComplianceItemToFirestore(item),
    });
  }

  async saveFounderNote(tenantId: string, note: FounderNoteItem): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'founder_notes',
      docId: note.id,
      tenantId,
      payload: note,
      remoteFn: () => saveFounderNoteToFirestore(note),
    });
  }

  async deleteFounderNote(tenantId: string, noteId: string): Promise<void> {
    await this.persistence.deleteWithOutbox({
      collectionPath: 'founder_notes',
      docId: noteId,
      tenantId,
      remoteFn: () => deleteFounderNoteFromFirestore(noteId),
    });
  }

  subscribeCollections(
    tenantId: string,
    callbacks: {
      onProposals: (items: ProposalContractItem[]) => void;
      onRetainers: (items: RetainerSchedule[]) => void;
      onComplianceItems: (items: ComplianceItem[]) => void;
      onFounderNotes: (items: FounderNoteItem[]) => void;
    }
  ): () => void {
    const unsubs = [
      subscribeProposalsContracts(tenantId, (items) => {
        void this.persistence
          .reconcileWithOutbox('proposals_contracts', items)
          .then(callbacks.onProposals);
      }),
      subscribeRetainerSchedules(tenantId, (items) => {
        void this.persistence
          .reconcileWithOutbox('retainer_schedules', items)
          .then(callbacks.onRetainers);
      }),
      subscribeComplianceItems(tenantId, (items) => {
        void this.persistence
          .reconcileWithOutbox('compliance_items', items)
          .then(callbacks.onComplianceItems);
      }),
      subscribeFounderNotes(tenantId, (items) => {
        void this.persistence
          .reconcileWithOutbox('founder_notes', items)
          .then(callbacks.onFounderNotes);
      }),
    ];
    return () => {
      unsubs.forEach((fn) => fn());
    };
  }
}
