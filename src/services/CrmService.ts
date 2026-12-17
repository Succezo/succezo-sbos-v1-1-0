import { DEFAULT_CUSTOMERS_360 } from '../data/defaultCrm';
import {
  deleteInquiryFromFirestore,
  saveCustomerToFirestore,
  submitInquiryToFirestore,
  subscribeCustomers,
  subscribeInquiries,
  updateInquiryStatusInFirestore,
} from '../firebase/firestoreService';
import type {
  CustomerProfile360,
  CustomerTimelineEvent,
  LeadSubmission,
  OrderItem,
  SalesPipelineStage,
} from '../types';
import { formatCurrency } from '../utils/currencyFormatter';
import type { OfflineOutboxItem } from '../utils/offlineOutbox';
import type {
  CrmHydrationSnapshot,
  ICrmService,
  IEventBridge,
  IPersistencePort,
  OrderCreatedEventPayload,
} from './contracts';

const LEADS_STORAGE_KEY = 'sest_leads_v1';
const CUSTOMERS_STORAGE_KEY = 'sest_customers_360_v1';

const SAMPLE_LEADS: LeadSubmission[] = [
  {
    id: 'sample-1',
    name: 'Dr. Kavitha Subramanian',
    email: 'kavitha@coromandel-advisory.in',
    company: 'Coromandel Advisory Partners',
    interest: 'Multi-Branch PostgreSQL + GST Ledger Rollout',
    budget: 'Rs. 1,50,000 – Rs. 5,00,000',
    message:
      'Evaluating self-hosted PostgreSQL deployment with English & Tamil bilingual staff workspace.',
    submittedAt: 'Today at 09:42 AM',
    templateId: 'saas',
  },
];

/**
 * CRM & Lead Management Service Container.
 * Owns Customer 360 profiles, sales pipeline stages, timeline logs,
 * and inbound inquiry lifecycle without concrete dependencies on other domains.
 */
export class CrmService implements ICrmService {
  readonly serviceId = 'crm' as const;
  private lastEventUpdatedCustomers: CustomerProfile360[] = [];
  private readonly customerUpdateListeners = new Set<(customers: CustomerProfile360[]) => void>();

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
        'crm'
      );
    }
  }

  private handleOrderCreatedEvent(payload: OrderCreatedEventPayload): void {
    const baseCustomers =
      payload.existingCustomers && payload.existingCustomers.length > 0
        ? payload.existingCustomers
        : this.loadInitialCustomers(false);

    const updatedCustomers = this.recordStorefrontOrderCustomer({
      tenantId: payload.tenantId,
      baseCurrency: payload.baseCurrency || 'INR',
      customers: baseCustomers,
      clientName: payload.clientName,
      clientEmail: payload.clientEmail,
      shippingAddress: payload.shippingAddress,
      orderNumber: payload.orderNumber,
      serverTotal: payload.totalAmount,
      paymentMethod: payload.paymentMethod,
      lineItems: payload.lineItems.map((li) => ({ title: li.title, quantity: li.quantity })),
    });

    this.lastEventUpdatedCustomers = updatedCustomers;
    this.customerUpdateListeners.forEach((listener) => {
      try {
        listener(updatedCustomers);
      } catch {
        // isolate subscriber errors
      }
    });

    const buyerEmailLower = payload.clientEmail.trim().toLowerCase();
    const matched = updatedCustomers.find((c) => c.email.toLowerCase() === buyerEmailLower);
    if (matched) {
      this.eventBus?.emit(
        'customerUpdated',
        {
          customerId: matched.id,
          email: matched.email,
          name: matched.name,
          lifetimeValueDelta: payload.totalAmount,
          orderNumber: payload.orderNumber,
          tenantId: payload.tenantId,
          sourceEventId: payload.orderId,
        },
        {
          sourceModule: 'crm',
          tenantId: payload.tenantId,
          correlationId: payload.correlationId,
        }
      );
    }
  }

  getLastEventUpdatedCustomers(): CustomerProfile360[] {
    return [...this.lastEventUpdatedCustomers];
  }

  onCustomersAutoUpdated(listener: (customers: CustomerProfile360[]) => void): () => void {
    this.customerUpdateListeners.add(listener);
    return () => {
      this.customerUpdateListeners.delete(listener);
    };
  }

  getSampleLeads(): LeadSubmission[] {
    return SAMPLE_LEADS;
  }

  getSampleCustomers(): CustomerProfile360[] {
    return DEFAULT_CUSTOMERS_360;
  }

  loadInitialLeads(isCleanProduction: boolean): LeadSubmission[] {
    return this.persistence.readLocal<LeadSubmission[]>(
      LEADS_STORAGE_KEY,
      isCleanProduction ? [] : SAMPLE_LEADS
    );
  }

  loadInitialCustomers(isCleanProduction: boolean): CustomerProfile360[] {
    return this.persistence.readLocal<CustomerProfile360[]>(
      CUSTOMERS_STORAGE_KEY,
      isCleanProduction ? [] : DEFAULT_CUSTOMERS_360
    );
  }

  async hydrateFromSnapshots(
    tenantId: string,
    outbox: OfflineOutboxItem[]
  ): Promise<CrmHydrationSnapshot> {
    const [snapLeads, snapCustomers] = await Promise.all([
      this.persistence.loadSnapshot<LeadSubmission[]>('global', 'inquiries'),
      this.persistence.loadSnapshot<CustomerProfile360[]>(tenantId, 'customers'),
    ]);

    const result: CrmHydrationSnapshot = {};
    if (snapLeads?.data) {
      result.leads = await this.persistence.reconcileWithOutbox(
        'inquiries',
        snapLeads.data,
        outbox
      );
    }
    if (snapCustomers?.data) {
      result.customers = await this.persistence.reconcileWithOutbox(
        'customers',
        snapCustomers.data,
        outbox
      );
    }
    return result;
  }

  persistLocalAndSnapshots(
    tenantId: string,
    isIdbReady: boolean,
    state: { leads: LeadSubmission[]; customers: CustomerProfile360[] }
  ): void {
    this.persistence.writeLocal(LEADS_STORAGE_KEY, state.leads);
    this.persistence.writeLocal(CUSTOMERS_STORAGE_KEY, state.customers);
    if (isIdbReady) {
      void this.persistence.saveSnapshot('global', 'inquiries', state.leads);
      void this.persistence.saveSnapshot(tenantId, 'customers', state.customers);
    }
  }

  updateCustomerStage(
    tenantId: string,
    customers: CustomerProfile360[],
    customerId: string,
    newStage: SalesPipelineStage
  ): CustomerProfile360[] {
    const target = customers.find((c) => c.id === customerId);
    const next = customers.map((c) => (c.id === customerId ? { ...c, stage: newStage } : c));
    if (target) {
      const updated = { ...target, stage: newStage };
      void this.persistence.persistWithOutbox({
        collectionPath: 'customers',
        docId: updated.id,
        tenantId,
        payload: { ...updated, tenantId },
        remoteFn: () => saveCustomerToFirestore(updated, tenantId),
      });
    }
    return next;
  }

  addCustomerTimelineEvent(
    tenantId: string,
    customers: CustomerProfile360[],
    customerId: string,
    event: CustomerTimelineEvent
  ): CustomerProfile360[] {
    const target = customers.find((c) => c.id === customerId);
    const next = customers.map((c) =>
      c.id === customerId
        ? { ...c, timeline: [event, ...c.timeline], lastContact: 'Just now' }
        : c
    );
    if (target) {
      const updated: CustomerProfile360 = {
        ...target,
        timeline: [event, ...target.timeline],
        lastContact: 'Just now',
      };
      void this.persistence.persistWithOutbox({
        collectionPath: 'customers',
        docId: updated.id,
        tenantId,
        payload: { ...updated, tenantId },
        remoteFn: () => saveCustomerToFirestore(updated, tenantId),
      });
    }
    return next;
  }

  upsertCustomerProfile(
    tenantId: string,
    customers: CustomerProfile360[],
    updated: CustomerProfile360
  ): CustomerProfile360[] {
    const exists = customers.some((c) => c.id === updated.id || c.email === updated.email);
    const next = exists
      ? customers.map((c) => (c.id === updated.id || c.email === updated.email ? updated : c))
      : [updated, ...customers];

    void this.persistence.persistWithOutbox({
      collectionPath: 'customers',
      docId: updated.id,
      tenantId,
      payload: { ...updated, tenantId },
      remoteFn: () => saveCustomerToFirestore(updated, tenantId),
    });
    return next;
  }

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
  }): CustomerProfile360[] {
    const buyerEmailLower = params.clientEmail.trim().toLowerCase();
    const existingCustomer = params.customers.find(
      (c) => c.email.toLowerCase() === buyerEmailLower
    );
    const purchaseEvent: CustomerTimelineEvent = {
      id: `evt-order-${Date.now().toString(36)}`,
      type: 'order',
      title: `Storefront Order ${params.orderNumber}`,
      detail: `${params.lineItems.map((i) => `${i.title} ×${i.quantity}`).join(', ')} · Total ${formatCurrency(params.serverTotal)} via ${params.paymentMethod.toUpperCase()}.`,
      timestamp: 'Just now',
      actor: 'Storefront Checkout',
    };
    const resolvedCurrency: CustomerProfile360['preferredCurrency'] =
      params.baseCurrency === 'USD' ||
      params.baseCurrency === 'INR' ||
      params.baseCurrency === 'CHF' ||
      params.baseCurrency === 'EUR'
        ? params.baseCurrency
        : 'USD';

    if (existingCustomer) {
      return this.upsertCustomerProfile(params.tenantId, params.customers, {
        ...existingCustomer,
        lifetimeValue: (existingCustomer.lifetimeValue || 0) + params.serverTotal,
        lastContact: 'Just now',
        timeline: [purchaseEvent, ...(existingCustomer.timeline || [])],
      });
    }

    if (params.clientEmail.trim()) {
      return this.upsertCustomerProfile(params.tenantId, params.customers, {
        id: `cust-ord-${Date.now().toString(36)}`,
        name: params.clientName.trim() || params.clientEmail,
        email: params.clientEmail.trim(),
        phone: '',
        company: 'Direct Storefront Client',
        tier: params.serverTotal >= 100000 ? 'VIP' : 'Patron',
        lifetimeValue: params.serverTotal,
        stage: 'won',
        dealValue: params.serverTotal,
        preferredCurrency: resolvedCurrency,
        leadScore: 82,
        acquisitionSource: 'Storefront Checkout',
        address: params.shippingAddress,
        tags: ['Storefront Buyer', params.orderNumber],
        assignedStaff: 'Automated Storefront',
        notes: `Auto-created from Storefront Order ${params.orderNumber}.`,
        lastContact: 'Just now',
        deals: [],
        timeline: [purchaseEvent],
      });
    }

    return params.customers;
  }

  async submitLead(
    tenantId: string,
    leadData: Omit<LeadSubmission, 'id' | 'submittedAt'>
  ): Promise<LeadSubmission> {
    const newLead: LeadSubmission = {
      ...leadData,
      id: `lead-${Date.now()}`,
      submittedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    try {
      await submitInquiryToFirestore(leadData);
    } catch {
      await this.persistence.enqueueMutation({
        opType: 'upsert',
        collectionPath: 'inquiries',
        docId: newLead.id,
        tenantId,
        payload: { ...leadData, status: 'new', createdAt: new Date().toISOString() },
      });
    }
    return newLead;
  }

  async deleteLead(tenantId: string, leadId: string): Promise<void> {
    await this.persistence.deleteWithOutbox({
      collectionPath: 'inquiries',
      docId: leadId,
      tenantId,
      remoteFn: () => deleteInquiryFromFirestore(leadId),
    });
  }

  async updateLeadStatus(
    tenantId: string,
    leadId: string,
    status: 'new' | 'contacted' | 'closed'
  ): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'inquiries',
      docId: leadId,
      tenantId,
      payload: { status },
      remoteFn: () => updateInquiryStatusInFirestore(leadId, status),
      opType: 'update',
    });
  }

  subscribeCollections(
    tenantId: string,
    isCleanProduction: boolean,
    callbacks: {
      onLeads: (items: LeadSubmission[]) => void;
      onCustomers: (items: CustomerProfile360[]) => void;
    }
  ): () => void {
    const unsubLeads = subscribeInquiries(
      (items) => {
        void this.persistence.reconcileWithOutbox('inquiries', items).then(callbacks.onLeads);
      },
      (err) => console.warn('Inquiries sync note:', err.message)
    );

    const unsubCustomers = subscribeCustomers(
      tenantId,
      (items) => {
        this.persistence.listOutbox().then((outbox) => {
          const hasOutboxCust = outbox.some((o) => o.collectionPath === 'customers');
          if (items.length > 0 || hasOutboxCust || isCleanProduction) {
            void this.persistence
              .reconcileWithOutbox('customers', items, outbox)
              .then(callbacks.onCustomers);
          }
        });
      },
      (err) => console.warn('Customers sync note:', err.message)
    );

    return () => {
      unsubLeads();
      unsubCustomers();
    };
  }
}
