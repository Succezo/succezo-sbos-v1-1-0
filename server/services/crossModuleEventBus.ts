import crypto from 'crypto';
import { EventEmitter } from 'events';
import { persistence } from '../persistence';
import {
  MODULE_MANIFEST_BY_ID,
  MODULE_OWNERSHIP_BOUNDARIES,
  ModuleOwnershipBoundary,
  ModuleServiceId,
} from '../../src/modules/moduleRegistry';
import { assertTenantModuleEntitled } from './moduleEntitlementService';
import {
  BlueprintModuleRecord,
  CanonicalEventRecord,
  createBlueprintModuleRecord,
  listBlueprintModuleRecords,
  updateBlueprintModuleRecord,
} from './blueprintDomainService';

export interface SubscriberDeliveryResult {
  subscriberName: string;
  targetModule: ModuleServiceId;
  ok: boolean;
  attempts: number;
  durationMs: number;
  targetRecordId?: string;
  syncAction?: 'created' | 'updated' | 'noop';
  error?: string;
}

export interface CrossModuleEventEnvelope extends CanonicalEventRecord {
  boundaryId?: string;
  boundaryLabel?: string;
  idempotencyKey?: string;
  sourceRecordId?: string;
  syncDepth?: number;
  visitedModules?: ModuleServiceId[];
  syncAction?: 'created' | 'updated' | 'noop';
  targetRecordId?: string;
  deliveries?: SubscriberDeliveryResult[];
  deliveredAt?: string;
  replayCount?: number;
}

export type BusReactiveEventKind =
  | 'event:delivered'
  | 'event:blocked'
  | 'event:dead_lettered'
  | 'event:replayed'
  | 'sync:materialized'
  | 'sync:updated'
  | 'sync:loop_prevented';

export interface BusReactiveEvent {
  sequence: number;
  kind: BusReactiveEventKind;
  tenantId: string;
  timestamp: string;
  event: CrossModuleEventEnvelope;
  targetRecord?: BlueprintModuleRecord;
  syncAction?: 'created' | 'updated' | 'noop';
  code?: string;
}

export interface BusObserverFilter {
  tenantId?: string;
  moduleId?: ModuleServiceId;
  sourceModule?: ModuleServiceId;
  targetModule?: ModuleServiceId;
  boundaryId?: string;
  eventPattern?: string;
  kinds?: BusReactiveEventKind[];
}

export interface PublishCrossModuleEventInput {
  tenantId: string;
  sourceModule: ModuleServiceId;
  targetModule: ModuleServiceId;
  eventType: string;
  summary: string;
  payload?: Record<string, unknown>;
  actorUid: string;
  idempotencyKey?: string;
  correlationId?: string;
  /** Optional chain tracking for multi-hop reactive synchronization & loop prevention */
  syncDepth?: number;
  visitedModules?: ModuleServiceId[];
  /** Bounded retry settings for transient subscriber failures */
  maxRetries?: number;
  retryDelayMs?: number;
  /** Optional override to skip default target record materialization in isolated unit tests */
  skipDefaultMaterializer?: boolean;
}

export type EventBusPublishResult =
  | {
      ok: true;
      httpStatus: 201 | 200;
      deduplicated: boolean;
      syncAction?: 'created' | 'updated' | 'noop';
      event: CrossModuleEventEnvelope;
      targetRecord?: BlueprintModuleRecord;
      deliveries: SubscriberDeliveryResult[];
    }
  | {
      ok: false;
      httpStatus: 403 | 409 | 502;
      code:
        | 'SOURCE_MODULE_DISABLED'
        | 'TARGET_MODULE_DISABLED'
        | 'SYNC_LOOP_PREVENTED'
        | 'SUBSCRIBER_DELIVERY_FAILED';
      error: string;
      event: CrossModuleEventEnvelope;
      deliveries: SubscriberDeliveryResult[];
    };

export interface SubscriberHandlerResult {
  targetRecord?: BlueprintModuleRecord;
  syncAction?: 'created' | 'updated' | 'noop';
}

export type EventBusSubscriberFn = (
  event: CrossModuleEventEnvelope
) => Promise<SubscriberHandlerResult | void> | SubscriberHandlerResult | void;

interface RegisteredSubscriber {
  id: string;
  name: string;
  targetModule: ModuleServiceId;
  eventPattern: string; // exact eventType, prefix wildcard 'sales.*', or '*'
  isDefaultMaterializer: boolean;
  handler: EventBusSubscriberFn;
}

export interface OwnershipDomainRouteSpec {
  boundaryId: string;
  pairLabel: string;
  sourceModule: ModuleServiceId;
  targetModule: ModuleServiceId;
  canonicalEventType: string;
  targetSubmoduleId: string;
  /** Source record statuses that automatically emit this reactive synchronization event */
  triggerStatuses: string[];
  /** Initial status assigned to synchronized target records */
  syncedTargetStatus: string;
}

/**
 * Canonical routing & reactive data-sync specifications across all 12 Section 7
 * split ownership domains plus high-frequency revenue-to-ledger handoffs (Sales -> Accounting).
 */
export const SPLIT_OWNERSHIP_EVENT_ROUTES: OwnershipDomainRouteSpec[] = [
  {
    boundaryId: 'split-crm-sales',
    pairLabel: 'CRM -> Sales',
    sourceModule: 'crm',
    targetModule: 'sales',
    canonicalEventType: 'crm.lead.qualified',
    targetSubmoduleId: 'sales.pipeline',
    triggerStatuses: ['qualified', 'handoff_ready'],
    syncedTargetStatus: 'qualified',
  },
  {
    boundaryId: 'split-sales-accounting',
    pairLabel: 'Sales -> Accounting',
    sourceModule: 'sales',
    targetModule: 'accounting',
    canonicalEventType: 'sales.deal.won',
    targetSubmoduleId: 'accounting.ar_ap',
    triggerStatuses: ['won', 'closed_won', 'completed'],
    syncedTargetStatus: 'pending_invoice',
  },
  {
    boundaryId: 'split-commerce-ecommerce',
    pairLabel: 'Commerce <-> Ecommerce',
    sourceModule: 'ecommerce',
    targetModule: 'commerce',
    canonicalEventType: 'ecommerce.checkout.submitted',
    targetSubmoduleId: 'commerce.carts_orders',
    triggerStatuses: ['submitted', 'checkout_submitted', 'paid'],
    syncedTargetStatus: 'allocated',
  },
  {
    boundaryId: 'split-dine-restaurant',
    pairLabel: 'Dine -> Food-Restaurant',
    sourceModule: 'dine',
    targetModule: 'food-restaurant',
    canonicalEventType: 'dine.order.submitted',
    targetSubmoduleId: 'food.kds_timers',
    triggerStatuses: ['submitted', 'in_service'],
    syncedTargetStatus: 'preparing',
  },
  {
    boundaryId: 'split-booking-hospitality',
    pairLabel: 'Booking -> Hospitality',
    sourceModule: 'booking',
    targetModule: 'hospitality',
    canonicalEventType: 'booking.slot.confirmed',
    targetSubmoduleId: 'hospitality.stays_folios',
    triggerStatuses: ['confirmed', 'checked_in'],
    syncedTargetStatus: 'confirmed',
  },
  {
    boundaryId: 'split-accounting-finance',
    pairLabel: 'Accounting -> Finance',
    sourceModule: 'accounting',
    targetModule: 'finance',
    canonicalEventType: 'accounting.period.closed',
    targetSubmoduleId: 'finance.budgets',
    triggerStatuses: ['closed', 'reconciled', 'completed'],
    syncedTargetStatus: 'on_track',
  },
  {
    boundaryId: 'split-inventory-commerce',
    pairLabel: 'Inventory -> Commerce',
    sourceModule: 'inventory',
    targetModule: 'commerce',
    canonicalEventType: 'inventory.stock.reserved',
    targetSubmoduleId: 'commerce.carts_orders',
    triggerStatuses: ['reserved', 'allocated'],
    syncedTargetStatus: 'allocated',
  },
  {
    boundaryId: 'split-notifications-commhub',
    pairLabel: 'Notifications -> Communication-Hub',
    sourceModule: 'notifications',
    targetModule: 'communication-hub',
    canonicalEventType: 'notifications.reply.received',
    targetSubmoduleId: 'commhub.inbox',
    triggerStatuses: ['reply_received', 'escalated'],
    syncedTargetStatus: 'open',
  },
  {
    boundaryId: 'split-cms-landing',
    pairLabel: 'CMS -> Landing-CMS',
    sourceModule: 'cms',
    targetModule: 'landing-cms',
    canonicalEventType: 'cms.content.published',
    targetSubmoduleId: 'landing.builder',
    triggerStatuses: ['published'],
    syncedTargetStatus: 'published',
  },
  {
    boundaryId: 'split-ai-multiagent',
    pairLabel: 'AI-Service -> Multi-Agent',
    sourceModule: 'ai-service',
    targetModule: 'multi-agent',
    canonicalEventType: 'ai.plan.generated',
    targetSubmoduleId: 'agents.workflows',
    triggerStatuses: ['planned', 'dispatched'],
    syncedTargetStatus: 'awaiting_approval',
  },
  {
    boundaryId: 'split-database-storage',
    pairLabel: 'Database -> Storage',
    sourceModule: 'database',
    targetModule: 'storage',
    canonicalEventType: 'database.snapshot.exported',
    targetSubmoduleId: 'storage.objects',
    triggerStatuses: ['exported', 'archived'],
    syncedTargetStatus: 'stored',
  },
  {
    boundaryId: 'split-reviews-gbp',
    pairLabel: 'Reviews -> GBP',
    sourceModule: 'reviews',
    targetModule: 'gbp',
    canonicalEventType: 'reviews.reply.approved',
    targetSubmoduleId: 'gbp.posts_seo',
    triggerStatuses: ['approved'],
    syncedTargetStatus: 'published',
  },
  {
    boundaryId: 'split-analytics-domains',
    pairLabel: 'Analytics -> Domain Modules',
    sourceModule: 'analytics',
    targetModule: 'projects',
    canonicalEventType: 'analytics.kpi.anomaly_detected',
    targetSubmoduleId: 'projects.tasks_views',
    triggerStatuses: ['anomaly', 'alert', 'escalated'],
    syncedTargetStatus: 'open',
  },
  // Universal Business Cross-Module Automation & GBP Review Management Routes
  {
    boundaryId: 'gbp-to-reviews',
    pairLabel: 'GBP -> Reviews',
    sourceModule: 'gbp',
    targetModule: 'reviews',
    canonicalEventType: 'gbp.review.synced',
    targetSubmoduleId: 'reviews.intake',
    triggerStatuses: ['published', 'synced'],
    syncedTargetStatus: 'active',
  },
  {
    boundaryId: 'gbp-to-crm',
    pairLabel: 'GBP -> CRM',
    sourceModule: 'gbp',
    targetModule: 'crm',
    canonicalEventType: 'gbp.reviewer.linked_crm',
    targetSubmoduleId: 'crm.contacts_360',
    triggerStatuses: ['crm_linked'],
    syncedTargetStatus: 'active',
  },
  {
    boundaryId: 'gbp-to-support',
    pairLabel: 'GBP -> Support',
    sourceModule: 'gbp',
    targetModule: 'support',
    canonicalEventType: 'gbp.review.escalated_support',
    targetSubmoduleId: 'support.ticketing',
    triggerStatuses: ['escalated'],
    syncedTargetStatus: 'open',
  },
  {
    boundaryId: 'gbp-to-cms',
    pairLabel: 'GBP -> CMS',
    sourceModule: 'gbp',
    targetModule: 'cms',
    canonicalEventType: 'gbp.review.promoted_cms',
    targetSubmoduleId: 'cms.pages_blocks',
    triggerStatuses: ['promoted'],
    syncedTargetStatus: 'published',
  },
  {
    boundaryId: 'gbp-to-notifications',
    pairLabel: 'GBP -> Notifications',
    sourceModule: 'gbp',
    targetModule: 'notifications',
    canonicalEventType: 'gbp.review.critical_alert',
    targetSubmoduleId: 'notifications.channels',
    triggerStatuses: ['critical_alert'],
    syncedTargetStatus: 'queued',
  },
  {
    boundaryId: 'commerce-to-inventory',
    pairLabel: 'Commerce -> Inventory',
    sourceModule: 'commerce',
    targetModule: 'inventory',
    canonicalEventType: 'commerce.order.paid',
    targetSubmoduleId: 'inventory.stock_ledger',
    triggerStatuses: ['paid'],
    syncedTargetStatus: 'reserved',
  },
  {
    boundaryId: 'commerce-to-accounting',
    pairLabel: 'Commerce -> Accounting',
    sourceModule: 'commerce',
    targetModule: 'accounting',
    canonicalEventType: 'commerce.order.settled',
    targetSubmoduleId: 'accounting.journals',
    triggerStatuses: ['settled', 'fulfilled'],
    syncedTargetStatus: 'posted',
  },
  {
    boundaryId: 'booking-to-notifications',
    pairLabel: 'Booking -> Notifications',
    sourceModule: 'booking',
    targetModule: 'notifications',
    canonicalEventType: 'booking.reminder.scheduled',
    targetSubmoduleId: 'notifications.channels',
    triggerStatuses: ['reminder_queued'],
    syncedTargetStatus: 'scheduled',
  },
  {
    boundaryId: 'hr-to-onboarding',
    pairLabel: 'HR / HCM -> Onboarding',
    sourceModule: 'hr-hcm',
    targetModule: 'onboarding',
    canonicalEventType: 'hr.employee.hired',
    targetSubmoduleId: 'onboarding.checklists',
    triggerStatuses: ['hired', 'offer_accepted'],
    syncedTargetStatus: 'in_progress',
  },
  {
    boundaryId: 'projects-to-accounting',
    pairLabel: 'Projects -> Accounting',
    sourceModule: 'projects',
    targetModule: 'accounting',
    canonicalEventType: 'projects.milestone.billable',
    targetSubmoduleId: 'accounting.ar_ap',
    triggerStatuses: ['billable', 'milestone_approved'],
    syncedTargetStatus: 'pending_invoice',
  },
  {
    boundaryId: 'surveys-to-reviews',
    pairLabel: 'Surveys -> Reviews',
    sourceModule: 'surveys',
    targetModule: 'reviews',
    canonicalEventType: 'surveys.nps.promoter',
    targetSubmoduleId: 'reviews.intake',
    triggerStatuses: ['promoter'],
    syncedTargetStatus: 'invited',
  },
  {
    boundaryId: 'iot-to-notifications',
    pairLabel: 'IoT -> Notifications',
    sourceModule: 'iot',
    targetModule: 'notifications',
    canonicalEventType: 'iot.alert.triggered',
    targetSubmoduleId: 'notifications.channels',
    triggerStatuses: ['alert', 'critical'],
    syncedTargetStatus: 'queued',
  },
  {
    boundaryId: 'education-to-accounting',
    pairLabel: 'Education -> Accounting',
    sourceModule: 'education',
    targetModule: 'accounting',
    canonicalEventType: 'education.enrollment.confirmed',
    targetSubmoduleId: 'accounting.ar_ap',
    triggerStatuses: ['enrolled'],
    syncedTargetStatus: 'pending_invoice',
  },
  {
    boundaryId: 'healthcare-to-accounting',
    pairLabel: 'Healthcare -> Accounting',
    sourceModule: 'healthcare',
    targetModule: 'accounting',
    canonicalEventType: 'healthcare.encounter.billed',
    targetSubmoduleId: 'accounting.ar_ap',
    triggerStatuses: ['billed'],
    syncedTargetStatus: 'pending_invoice',
  },
];

export function matchesEventPattern(pattern: string, eventType: string): boolean {
  if (pattern === '*' || pattern === eventType) return true;
  if (pattern.endsWith('.*')) {
    const prefix = pattern.slice(0, -1); // retains trailing dot
    return eventType.startsWith(prefix);
  }
  return false;
}

export function resolveOwnershipBoundary(
  sourceModule: ModuleServiceId,
  targetModule: ModuleServiceId
): ModuleOwnershipBoundary | undefined {
  return MODULE_OWNERSHIP_BOUNDARIES.find(
    (b) =>
      (b.leftModuleId === sourceModule && b.rightModuleId === targetModule) ||
      (b.leftModuleId === targetModule && b.rightModuleId === sourceModule)
  );
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MAX_SYNC_DEPTH = 5;

/**
 * Centralized Reactive Cross-Module Event Bus for microservices-in-monolith communication.
 *
 * Capabilities:
 * - Enforces HTTP 403 entitlement checks on BOTH source and target microservices per tenant.
 * - Reactive observable stream (`observe`) for real-time SSE & intra-service data synchronization.
 * - Event-driven idempotent data synchronization (creates or reconciles/updates target records
 *   using `sourceRecordId` + `boundaryId` without creating duplicates).
 * - Multi-hop reactive chain support with cycle & depth loop protection (`SYNC_LOOP_PREVENTED`).
 * - Bounded retry for transient subscriber errors before Dead-Letter Queue (DLQ) capture + replay.
 * - Per-tenant `idempotencyKey` deduplication and persistent multi-tenant WAL audit logging.
 */
export class CrossModuleEventBus {
  private subscribers: RegisteredSubscriber[] = [];
  private idempotencyIndex = new Map<
    string,
    {
      event: CrossModuleEventEnvelope;
      targetRecord?: BlueprintModuleRecord;
      syncAction?: 'created' | 'updated' | 'noop';
    }
  >();
  private deadLetters = new Map<string, CrossModuleEventEnvelope>();
  private reactiveEmitter = new EventEmitter();
  private sequenceCounter = 0;
  private syncedRecordsCreated = 0;
  private syncedRecordsUpdated = 0;
  private activeObserverCount = 0;

  constructor(registerDefaults = true) {
    this.reactiveEmitter.setMaxListeners(250);
    if (registerDefaults) {
      this.registerDefaultOwnershipMaterializers();
    }
  }

  private emitReactivePacket(
    kind: BusReactiveEventKind,
    event: CrossModuleEventEnvelope,
    options?: {
      targetRecord?: BlueprintModuleRecord;
      syncAction?: 'created' | 'updated' | 'noop';
      code?: string;
    }
  ): BusReactiveEvent {
    this.sequenceCounter += 1;
    const packet: BusReactiveEvent = {
      sequence: this.sequenceCounter,
      kind,
      tenantId: event.tenantId,
      timestamp: new Date().toISOString(),
      event,
      targetRecord: options?.targetRecord,
      syncAction: options?.syncAction,
      code: options?.code,
    };
    this.reactiveEmitter.emit('bus:packet', packet);
    return packet;
  }

  /**
   * Subscribes to the live reactive stream of bus packets (used by SSE endpoints,
   * cross-module sync projections, and reactive unit tests).
   */
  public observe(
    filter: BusObserverFilter,
    listener: (packet: BusReactiveEvent) => void
  ): () => void {
    const wrapped = (packet: BusReactiveEvent) => {
      if (filter.tenantId && packet.tenantId !== filter.tenantId) return;
      if (
        filter.moduleId &&
        packet.event.sourceModule !== filter.moduleId &&
        packet.event.targetModule !== filter.moduleId
      ) {
        return;
      }
      if (filter.sourceModule && packet.event.sourceModule !== filter.sourceModule) return;
      if (filter.targetModule && packet.event.targetModule !== filter.targetModule) return;
      if (filter.boundaryId && packet.event.boundaryId !== filter.boundaryId) return;
      if (filter.eventPattern && !matchesEventPattern(filter.eventPattern, packet.event.eventType)) {
        return;
      }
      if (filter.kinds && filter.kinds.length > 0 && !filter.kinds.includes(packet.kind)) {
        return;
      }
      try {
        listener(packet);
      } catch {
        // Isolate observer callback errors from bus delivery pipeline
      }
    };

    this.activeObserverCount += 1;
    this.reactiveEmitter.on('bus:packet', wrapped);
    let disposed = false;
    return () => {
      if (disposed) return;
      disposed = true;
      this.activeObserverCount = Math.max(0, this.activeObserverCount - 1);
      this.reactiveEmitter.off('bus:packet', wrapped);
    };
  }

  public subscribe(
    targetModule: ModuleServiceId,
    eventPattern: string,
    handler: EventBusSubscriberFn,
    options?: { name?: string; isDefaultMaterializer?: boolean }
  ): () => void {
    const sub: RegisteredSubscriber = {
      id: `sub:${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      name: options?.name || `${targetModule}:${eventPattern}`,
      targetModule,
      eventPattern,
      isDefaultMaterializer: Boolean(options?.isDefaultMaterializer),
      handler,
    };
    this.subscribers.push(sub);
    return () => {
      this.subscribers = this.subscribers.filter((s) => s.id !== sub.id);
    };
  }

  public listSubscribers(targetModule?: ModuleServiceId): Array<{
    id: string;
    name: string;
    targetModule: ModuleServiceId;
    eventPattern: string;
    isDefaultMaterializer: boolean;
  }> {
    return this.subscribers
      .filter((s) => !targetModule || s.targetModule === targetModule)
      .map((s) => ({
        id: s.id,
        name: s.name,
        targetModule: s.targetModule,
        eventPattern: s.eventPattern,
        isDefaultMaterializer: s.isDefaultMaterializer,
      }));
  }

  /**
   * Idempotent Event-Driven Data Synchronization helper:
   * - If `sourceRecordId` is provided in payload and a target record already exists for
   *   `(tenantId, targetModule, sourceRecordId, boundaryId)`, reconciles & updates it cleanly
   *   while incrementing `syncVersion` (zero duplicate rows).
   * - Otherwise creates a new linked target record in the target microservice's persistent store.
   */
  public materializeOrSyncTargetRecord(params: {
    event: CrossModuleEventEnvelope;
    targetSubmoduleId?: string;
    syncedTargetStatus?: string;
    routeLabel?: string;
  }): SubscriberHandlerResult {
    const { event, targetSubmoduleId, syncedTargetStatus, routeLabel } = params;
    const sourceRecordId =
      event.sourceRecordId ||
      (typeof event.payload?.sourceRecordId === 'string'
        ? (event.payload.sourceRecordId as string)
        : typeof event.payload?.entityId === 'string'
          ? (event.payload.entityId as string)
          : undefined);
    const amount =
      typeof event.payload?.amount === 'number' ? (event.payload.amount as number) : undefined;
    const currency =
      typeof event.payload?.currency === 'string' ? (event.payload.currency as string) : undefined;
    const label =
      routeLabel ||
      event.boundaryLabel ||
      `${MODULE_MANIFEST_BY_ID[event.sourceModule]?.shortName || event.sourceModule} -> ${
        MODULE_MANIFEST_BY_ID[event.targetModule]?.shortName || event.targetModule
      }`;
    const now = new Date().toISOString();

    if (sourceRecordId) {
      const existingRows = listBlueprintModuleRecords(event.tenantId, event.targetModule);
      const matched = existingRows.find(
        (r) =>
          r.metrics?.sourceRecordId === sourceRecordId &&
          (!event.boundaryId || r.metrics?.syncBoundaryId === event.boundaryId)
      );

      if (matched) {
        const prevVersion =
          typeof matched.metrics?.syncVersion === 'number'
            ? (matched.metrics.syncVersion as number)
            : 1;
        const nextVersion = prevVersion + 1;
        const updated = updateBlueprintModuleRecord({
          tenantId: event.tenantId,
          moduleId: event.targetModule,
          recordId: matched.id,
          patch: {
            title: event.summary,
            subtitle: `Synced v${nextVersion} [${label}] · ${event.eventType} · ${event.correlationId}`,
            status: syncedTargetStatus || matched.status || 'handoff_received',
            amount: amount !== undefined ? amount : matched.amount,
            metrics: {
              ...(matched.metrics || {}),
              sourceRecordId,
              sourceModule: event.sourceModule,
              syncBoundaryId: event.boundaryId || '',
              syncVersion: nextVersion,
              lastEventId: event.id,
              lastCorrelationId: event.correlationId,
              syncedAt: now,
            },
          },
          actorUid: event.actorUid,
        });

        if (updated) {
          this.syncedRecordsUpdated += 1;
          return { targetRecord: updated, syncAction: 'updated' };
        }
      }
    }

    const created = createBlueprintModuleRecord({
      tenantId: event.tenantId,
      moduleId: event.targetModule,
      submoduleId: targetSubmoduleId,
      title: event.summary,
      subtitle: `Event Bus [${label}] · ${event.eventType} · ${event.correlationId}`,
      status: syncedTargetStatus || 'handoff_received',
      priority: 'high',
      owner: event.actorUid,
      amount,
      currency,
      metrics: {
        ...(sourceRecordId ? { sourceRecordId } : {}),
        sourceModule: event.sourceModule,
        syncBoundaryId: event.boundaryId || '',
        syncVersion: 1,
        lastEventId: event.id,
        lastCorrelationId: event.correlationId,
        syncedAt: now,
      },
      actorUid: event.actorUid,
    });

    if (!created.ok) {
      throw new Error(created.error);
    }

    this.syncedRecordsCreated += 1;
    return { targetRecord: created.record, syncAction: 'created' };
  }

  public registerDefaultOwnershipMaterializers(): void {
    // Remove any existing default materializers before re-registering
    this.subscribers = this.subscribers.filter((s) => !s.isDefaultMaterializer);

    // Register idempotent data-sync projectors for all 12 split ownership boundaries + Sales -> Accounting
    for (const route of SPLIT_OWNERSHIP_EVENT_ROUTES) {
      this.subscribe(
        route.targetModule,
        route.canonicalEventType,
        (event) =>
          this.materializeOrSyncTargetRecord({
            event,
            targetSubmoduleId: route.targetSubmoduleId,
            syncedTargetStatus: route.syncedTargetStatus,
            routeLabel: route.pairLabel,
          }),
        {
          name: `boundary-sync-projector:${route.boundaryId}`,
          isDefaultMaterializer: true,
        }
      );
    }
  }

  /**
   * Reactive Record-Lifecycle Bridge:
   * Automatically evaluates whether a domain record mutation (create or status/field update)
   * crosses one of the 12 split ownership boundaries (e.g., Sales deal -> won => Accounting AR)
   * and publishes the synchronized event onto the bus.
   */
  public async syncRecordChange(params: {
    record: BlueprintModuleRecord;
    actorUid: string;
    previousStatus?: string;
    isUpdate?: boolean;
  }): Promise<EventBusPublishResult[]> {
    const { record, actorUid, previousStatus, isUpdate } = params;
    const normalizedStatus = (record.status || '').toLowerCase();
    const matchingRoutes = SPLIT_OWNERSHIP_EVENT_ROUTES.filter(
      (route) =>
        route.sourceModule === record.moduleId &&
        route.triggerStatuses.includes(normalizedStatus)
    );

    if (matchingRoutes.length === 0) return [];

    // Avoid re-emitting if an update didn't enter a trigger status AND didn't change a synced source record
    const results: EventBusPublishResult[] = [];
    for (const route of matchingRoutes) {
      const enteredTrigger = !previousStatus || previousStatus.toLowerCase() !== normalizedStatus;
      if (!enteredTrigger && !isUpdate) continue;

      const summary = `${record.code}: ${record.title}`;
      const res = await this.publish({
        tenantId: record.tenantId,
        sourceModule: route.sourceModule,
        targetModule: route.targetModule,
        eventType: route.canonicalEventType,
        summary,
        payload: {
          sourceRecordId: record.id,
          sourceCode: record.code,
          sourceStatus: record.status,
          amount: record.amount,
          currency: record.currency,
          owner: record.owner,
          reactiveTrigger: isUpdate ? 'record_updated' : 'record_created',
        },
        actorUid,
      });
      results.push(res);
    }

    return results;
  }

  public async publish(input: PublishCrossModuleEventInput): Promise<EventBusPublishResult> {
    const now = new Date().toISOString();
    const tenantId = (input.tenantId || 'default-workspace').trim() || 'default-workspace';
    const sourceRecordId =
      typeof input.payload?.sourceRecordId === 'string'
        ? (input.payload.sourceRecordId as string)
        : typeof input.payload?.entityId === 'string'
          ? (input.payload.entityId as string)
          : undefined;

    // 1. Idempotency check
    if (input.idempotencyKey) {
      const idemKey = `${tenantId}:${input.sourceModule}:${input.targetModule}:${input.idempotencyKey}`;
      const existing = this.idempotencyIndex.get(idemKey);
      if (existing) {
        return {
          ok: true,
          httpStatus: 200,
          deduplicated: true,
          syncAction: existing.syncAction || 'noop',
          event: existing.event,
          targetRecord: existing.targetRecord,
          deliveries: existing.event.deliveries || [],
        };
      }
    }

    const correlationId = input.correlationId || `corr-${crypto.randomBytes(4).toString('hex')}`;
    const syncDepth = typeof input.syncDepth === 'number' ? input.syncDepth : 0;
    const visitedModules: ModuleServiceId[] = Array.isArray(input.visitedModules)
      ? [...input.visitedModules]
      : [input.sourceModule];

    const boundary = resolveOwnershipBoundary(input.sourceModule, input.targetModule);
    const routeSpec = SPLIT_OWNERSHIP_EVENT_ROUTES.find(
      (r) =>
        r.sourceModule === input.sourceModule && r.targetModule === input.targetModule
    );
    const boundaryId = boundary?.id || routeSpec?.boundaryId;
    const boundaryLabel = boundary?.pairLabel || routeSpec?.pairLabel;

    // 1b. Reactive Cycle / Infinite Sync Loop Guard
    if (
      syncDepth >= MAX_SYNC_DEPTH ||
      (visitedModules.includes(input.targetModule) && input.targetModule !== input.sourceModule)
    ) {
      const loopBlockedEvent: CrossModuleEventEnvelope = {
        id: `evt:${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
        tenantId,
        correlationId,
        boundaryId,
        boundaryLabel,
        idempotencyKey: input.idempotencyKey,
        sourceRecordId,
        syncDepth,
        visitedModules,
        eventType: input.eventType,
        sourceModule: input.sourceModule,
        targetModule: input.targetModule,
        summary: input.summary,
        payload: input.payload || {},
        status: 'queued',
        actorUid: input.actorUid,
        deliveries: [],
        createdAt: now,
      };
      persistence.upsertInTenant('canonicalEvents', loopBlockedEvent as any);
      this.emitReactivePacket('sync:loop_prevented', loopBlockedEvent, {
        code: 'SYNC_LOOP_PREVENTED',
      });
      persistence.appendAuditLog({
        tenantId,
        actorUid: input.actorUid,
        actorRole: 'operator',
        actorType: 'system',
        capabilityId: 'platform.event_bus.publish',
        riskTier: 'tier_2_reversible_write',
        resourceType: 'CrossModuleEvent',
        resourceId: loopBlockedEvent.id,
        outcome: 'denied',
        detail: {
          code: 'SYNC_LOOP_PREVENTED',
          syncDepth,
          visitedModules,
          sourceModule: input.sourceModule,
          targetModule: input.targetModule,
          eventType: input.eventType,
        },
      });
      return {
        ok: false,
        httpStatus: 409,
        code: 'SYNC_LOOP_PREVENTED',
        error: `Prevented recursive cross-module sync loop into '${input.targetModule}' (depth=${syncDepth}, visited=${visitedModules.join(' -> ')}).`,
        event: loopBlockedEvent,
        deliveries: [],
      };
    }

    // 2. Enforce 403 Access-Gate on SOURCE microservice
    const sourceEntitlement = assertTenantModuleEntitled(tenantId, input.sourceModule);
    if (!sourceEntitlement.allowed) {
      const blockedEvent: CrossModuleEventEnvelope = {
        id: `evt:${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
        tenantId,
        correlationId,
        boundaryId,
        boundaryLabel,
        idempotencyKey: input.idempotencyKey,
        sourceRecordId,
        syncDepth,
        visitedModules,
        eventType: input.eventType,
        sourceModule: input.sourceModule,
        targetModule: input.targetModule,
        summary: input.summary,
        payload: input.payload || {},
        status: 'blocked_target_disabled',
        actorUid: input.actorUid,
        deliveries: [],
        createdAt: now,
      };
      persistence.upsertInTenant('canonicalEvents', blockedEvent as any);
      this.deadLetters.set(blockedEvent.id, blockedEvent);
      this.emitReactivePacket('event:blocked', blockedEvent, {
        code: 'SOURCE_MODULE_DISABLED',
      });
      persistence.appendAuditLog({
        tenantId,
        actorUid: input.actorUid,
        actorRole: 'operator',
        actorType: 'system',
        capabilityId: 'platform.event_bus.publish',
        riskTier: 'tier_2_reversible_write',
        resourceType: 'CrossModuleEvent',
        resourceId: blockedEvent.id,
        outcome: 'denied',
        detail: {
          code: 'SOURCE_MODULE_DISABLED',
          sourceModule: input.sourceModule,
          targetModule: input.targetModule,
          eventType: input.eventType,
        },
      });
      return {
        ok: false,
        httpStatus: 403,
        code: 'SOURCE_MODULE_DISABLED',
        error:
          sourceEntitlement.reason ||
          `Source module '${input.sourceModule}' is disabled for tenant '${tenantId}'.`,
        event: blockedEvent,
        deliveries: [],
      };
    }

    // 3. Enforce 403 Access-Gate on TARGET microservice
    const targetEntitlement = assertTenantModuleEntitled(tenantId, input.targetModule);
    if (!targetEntitlement.allowed) {
      const blockedEvent: CrossModuleEventEnvelope = {
        id: `evt:${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
        tenantId,
        correlationId,
        boundaryId,
        boundaryLabel,
        idempotencyKey: input.idempotencyKey,
        sourceRecordId,
        syncDepth,
        visitedModules,
        eventType: input.eventType,
        sourceModule: input.sourceModule,
        targetModule: input.targetModule,
        summary: input.summary,
        payload: input.payload || {},
        status: 'blocked_target_disabled',
        actorUid: input.actorUid,
        deliveries: [],
        createdAt: now,
      };
      persistence.upsertInTenant('canonicalEvents', blockedEvent as any);
      this.deadLetters.set(blockedEvent.id, blockedEvent);
      this.emitReactivePacket('event:blocked', blockedEvent, {
        code: 'TARGET_MODULE_DISABLED',
      });
      persistence.appendAuditLog({
        tenantId,
        actorUid: input.actorUid,
        actorRole: 'operator',
        actorType: 'system',
        capabilityId: 'platform.event_bus.publish',
        riskTier: 'tier_2_reversible_write',
        resourceType: 'CrossModuleEvent',
        resourceId: blockedEvent.id,
        outcome: 'denied',
        detail: {
          code: 'TARGET_MODULE_DISABLED',
          sourceModule: input.sourceModule,
          targetModule: input.targetModule,
          eventType: input.eventType,
        },
      });
      return {
        ok: false,
        httpStatus: 403,
        code: 'TARGET_MODULE_DISABLED',
        error:
          targetEntitlement.reason ||
          `Target module '${input.targetModule}' is disabled for tenant '${tenantId}'.`,
        event: blockedEvent,
        deliveries: [],
      };
    }

    // 4. Construct Event Envelope & Resolve Subscribers
    const nextVisited: ModuleServiceId[] = visitedModules.includes(input.targetModule)
      ? visitedModules
      : [...visitedModules, input.targetModule];

    const envelope: CrossModuleEventEnvelope = {
      id: `evt:${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      tenantId,
      correlationId,
      boundaryId,
      boundaryLabel,
      idempotencyKey: input.idempotencyKey,
      sourceRecordId,
      syncDepth: syncDepth + 1,
      visitedModules: nextVisited,
      eventType: input.eventType,
      sourceModule: input.sourceModule,
      targetModule: input.targetModule,
      summary: input.summary,
      payload: input.payload || {},
      status: 'delivered',
      actorUid: input.actorUid,
      deliveries: [],
      createdAt: now,
      deliveredAt: now,
    };

    const matchedSubscribers = this.subscribers.filter(
      (s) =>
        s.targetModule === input.targetModule &&
        matchesEventPattern(s.eventPattern, input.eventType) &&
        (!input.skipDefaultMaterializer || !s.isDefaultMaterializer)
    );

    const maxRetries = Math.max(0, Math.min(5, input.maxRetries ?? 2));
    const retryDelayMs = Math.max(0, Math.min(250, input.retryDelayMs ?? 10));

    const deliveries: SubscriberDeliveryResult[] = [];
    let materializedRecord: BlueprintModuleRecord | undefined;
    let resolvedSyncAction: 'created' | 'updated' | 'noop' | undefined;
    let firstError: string | null = null;

    for (const sub of matchedSubscribers) {
      const startedAt = Date.now();
      let attempts = 0;
      let succeeded = false;
      let lastErrMsg = '';
      let subResult: SubscriberHandlerResult | void = undefined;

      while (attempts <= maxRetries) {
        attempts += 1;
        try {
          subResult = await sub.handler(envelope);
          succeeded = true;
          break;
        } catch (err: any) {
          lastErrMsg = err?.message || 'Subscriber delivery failed';
          if (attempts <= maxRetries) {
            await sleep(retryDelayMs * attempts);
          }
        }
      }

      if (succeeded) {
        if (subResult && subResult.targetRecord && !materializedRecord) {
          materializedRecord = subResult.targetRecord;
          resolvedSyncAction = subResult.syncAction || 'created';
        }
        deliveries.push({
          subscriberName: sub.name,
          targetModule: sub.targetModule,
          ok: true,
          attempts,
          durationMs: Math.max(0, Date.now() - startedAt),
          targetRecordId: subResult?.targetRecord?.id,
          syncAction: subResult?.syncAction,
        });
      } else {
        if (!firstError) firstError = lastErrMsg;
        deliveries.push({
          subscriberName: sub.name,
          targetModule: sub.targetModule,
          ok: false,
          attempts,
          durationMs: Math.max(0, Date.now() - startedAt),
          error: lastErrMsg,
        });
      }
    }

    // Fallback idempotent data-sync materializer if no explicit default materializer matched
    if (
      !firstError &&
      !materializedRecord &&
      !input.skipDefaultMaterializer &&
      MODULE_MANIFEST_BY_ID[input.targetModule]
    ) {
      const startedAt = Date.now();
      try {
        const res = this.materializeOrSyncTargetRecord({ event: envelope });
        materializedRecord = res.targetRecord;
        resolvedSyncAction = res.syncAction;
        deliveries.push({
          subscriberName: `default-sync-projector:${input.targetModule}`,
          targetModule: input.targetModule,
          ok: true,
          attempts: 1,
          durationMs: Math.max(0, Date.now() - startedAt),
          targetRecordId: res.targetRecord?.id,
          syncAction: res.syncAction,
        });
      } catch (err: any) {
        const msg = err?.message || 'Fallback materialization failed';
        firstError = msg;
        deliveries.push({
          subscriberName: `default-sync-projector:${input.targetModule}`,
          targetModule: input.targetModule,
          ok: false,
          attempts: 1,
          durationMs: Math.max(0, Date.now() - startedAt),
          error: msg,
        });
      }
    }

    envelope.deliveries = deliveries;
    envelope.syncAction = resolvedSyncAction;
    envelope.targetRecordId = materializedRecord?.id;

    if (firstError) {
      envelope.status = 'queued';
      persistence.upsertInTenant('canonicalEvents', envelope as any);
      this.deadLetters.set(envelope.id, envelope);
      this.emitReactivePacket('event:dead_lettered', envelope, {
        code: 'SUBSCRIBER_DELIVERY_FAILED',
      });
      return {
        ok: false,
        httpStatus: 502,
        code: 'SUBSCRIBER_DELIVERY_FAILED',
        error: firstError,
        event: envelope,
        deliveries,
      };
    }

    persistence.upsertInTenant('canonicalEvents', envelope as any);
    if (input.idempotencyKey) {
      const idemKey = `${tenantId}:${input.sourceModule}:${input.targetModule}:${input.idempotencyKey}`;
      this.idempotencyIndex.set(idemKey, {
        event: envelope,
        targetRecord: materializedRecord,
        syncAction: resolvedSyncAction,
      });
    }

    // Emit reactive stream packets for live UI & inter-service synchronization
    this.emitReactivePacket('event:delivered', envelope, {
      targetRecord: materializedRecord,
      syncAction: resolvedSyncAction,
    });
    if (materializedRecord) {
      this.emitReactivePacket(
        resolvedSyncAction === 'updated' ? 'sync:updated' : 'sync:materialized',
        envelope,
        {
          targetRecord: materializedRecord,
          syncAction: resolvedSyncAction,
        }
      );
    }

    persistence.appendAuditLog({
      tenantId,
      actorUid: input.actorUid,
      actorRole: 'operator',
      actorType: 'system',
      capabilityId: 'platform.event_bus.publish',
      riskTier: 'tier_2_reversible_write',
      resourceType: 'CrossModuleEvent',
      resourceId: envelope.id,
      outcome: 'allowed',
      detail: {
        correlationId,
        boundaryId,
        sourceModule: input.sourceModule,
        targetModule: input.targetModule,
        eventType: input.eventType,
        syncAction: resolvedSyncAction || 'noop',
        deliveryCount: deliveries.length,
        targetRecordId: materializedRecord?.id,
      },
    });

    return {
      ok: true,
      httpStatus: 201,
      deduplicated: false,
      syncAction: resolvedSyncAction,
      event: envelope,
      targetRecord: materializedRecord,
      deliveries,
    };
  }

  public listDeadLetters(tenantId: string): CrossModuleEventEnvelope[] {
    return Array.from(this.deadLetters.values())
      .filter((e) => e.tenantId === tenantId)
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  }

  public async replayDeadLetterEvent(
    tenantId: string,
    eventId: string,
    actorUid: string
  ): Promise<
    | EventBusPublishResult
    | { ok: false; httpStatus: 404; code: 'EVENT_NOT_FOUND'; error: string }
  > {
    const existing =
      this.deadLetters.get(eventId) ||
      persistence.getInTenant<CrossModuleEventEnvelope>('canonicalEvents', tenantId, eventId);
    if (!existing || existing.tenantId !== tenantId) {
      return {
        ok: false,
        httpStatus: 404,
        code: 'EVENT_NOT_FOUND',
        error: `Dead-letter event '${eventId}' was not found for tenant '${tenantId}'.`,
      };
    }

    const replayResult = await this.publish({
      tenantId,
      sourceModule: existing.sourceModule,
      targetModule: existing.targetModule,
      eventType: existing.eventType,
      summary: existing.summary,
      correlationId: existing.correlationId,
      payload: {
        ...(existing.payload || {}),
        replayedFromEventId: existing.id,
      },
      actorUid,
    });

    if (replayResult.ok) {
      replayResult.event.replayCount = (existing.replayCount || 0) + 1;
      persistence.upsertInTenant('canonicalEvents', replayResult.event as any);
      this.deadLetters.delete(eventId);
      this.emitReactivePacket('event:replayed', replayResult.event, {
        targetRecord: replayResult.targetRecord,
        syncAction: replayResult.syncAction,
      });
    }
    return replayResult;
  }

  public getMetrics(tenantId: string) {
    const events = persistence
      .listByTenant<CrossModuleEventEnvelope>('canonicalEvents', tenantId)
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
    const delivered = events.filter((e) => e.status === 'delivered').length;
    const blocked403 = events.filter((e) => e.status === 'blocked_target_disabled').length;
    const queuedOrDeadLetter = events.filter((e) => e.status === 'queued').length;
    const deadLetters = this.listDeadLetters(tenantId);

    return {
      tenantId,
      totalEvents: events.length,
      deliveredCount: delivered,
      blocked403Count: blocked403,
      deadLetterCount: deadLetters.length,
      queuedCount: queuedOrDeadLetter,
      syncedRecordsCreated: this.syncedRecordsCreated,
      syncedRecordsUpdated: this.syncedRecordsUpdated,
      activeObservers: this.activeObserverCount,
      streamSequence: this.sequenceCounter,
      registeredSubscribers: this.subscribers.length,
      configuredSplitRoutes: SPLIT_OWNERSHIP_EVENT_ROUTES.length,
      ownershipBoundariesCount: MODULE_OWNERSHIP_BOUNDARIES.length,
      deadLetters: deadLetters.slice(0, 20),
      recentEvents: events.slice(0, 30),
    };
  }
}

export const crossModuleEventBus = new CrossModuleEventBus(true);
