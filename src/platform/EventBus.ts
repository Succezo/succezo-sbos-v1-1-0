import type {
  AuthSessionSnapshot,
  DomainEventName,
  DomainEventPayloadMap,
  IEventBridge,
  OrderCreatedEventPayload,
} from '../services/contracts';

export interface CanonicalEventMeta {
  sourceModule: string;
  tenantId?: string;
  correlationId?: string;
  idempotencyKey?: string;
}

export interface EventDeliveryRecord {
  subscriberModule: string;
  subscriberId: string;
  status: 'delivered' | 'failed';
  durationMs: number;
  errorMessage?: string;
}

export interface CanonicalEventEnvelope<K extends DomainEventName = DomainEventName> {
  id: string;
  event: K;
  payload: DomainEventPayloadMap[K];
  sourceModule: string;
  tenantId: string;
  correlationId: string;
  idempotencyKey?: string;
  timestamp: string;
  deliveries: EventDeliveryRecord[];
  totalDurationMs: number;
  status: 'delivered' | 'partial' | 'failed' | 'no_subscribers' | 'deduplicated';
}

export interface DeadLetterEventEntry {
  id: string;
  eventId: string;
  event: DomainEventName;
  payload: unknown;
  sourceModule: string;
  tenantId: string;
  correlationId: string;
  subscriberModule: string;
  subscriberId: string;
  errorMessage: string;
  failedAt: string;
  replayed: boolean;
}

export interface RegisteredEventSubscription {
  id: string;
  event: DomainEventName;
  subscriberModule: string;
  registeredAt: string;
}

export interface EventBusMetrics {
  totalPublished: number;
  totalDelivered: number;
  totalFailed: number;
  deduplicatedCount: number;
  dlqSize: number;
  activeSubscribers: number;
  eventsByType: Record<string, number>;
}

export interface SubscribeOptions {
  subscriberModule: string;
  subscriberId?: string;
}

interface InternalSubscriber {
  id: string;
  event: DomainEventName;
  subscriberModule: string;
  registeredAt: string;
  handler: (payload: any, envelope: CanonicalEventEnvelope<any>) => void;
}

export interface ICanonicalEventBus extends IEventBridge {
  publish<K extends DomainEventName>(
    event: K,
    payload: DomainEventPayloadMap[K],
    meta?: Partial<CanonicalEventMeta>
  ): CanonicalEventEnvelope<K>;
  subscribe<K extends DomainEventName>(
    event: K,
    handler: (payload: DomainEventPayloadMap[K], envelope: CanonicalEventEnvelope<K>) => void,
    options: SubscribeOptions
  ): () => void;
  subscribeAll(listener: (envelope: CanonicalEventEnvelope) => void): () => void;
  getHistory(limit?: number): CanonicalEventEnvelope[];
  getSubscriptions(): RegisteredEventSubscription[];
  getDeadLetters(): DeadLetterEventEntry[];
  replayDeadLetter(deadLetterId: string): boolean;
  getMetrics(): EventBusMetrics;
  clearHistory(): void;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function generateEventId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Canonical Cross-Module Event Bus
 *
 * Central platform infrastructure enabling decoupled pub/sub communication across
 * domain services (Commerce, Finance, CRM, Operations, LMS, Site CMS, ModuleRegistry)
 * with zero concrete cross-module imports.
 *
 * Features:
 *  - Strongly typed canonical events (`orderCreated`, `invoicePosted`, `customerUpdated`, etc.)
 *  - Subscriber fault isolation & Dead-Letter Queue (DLQ) with one-click replay
 *  - Optional idempotency-key deduplication
 *  - Live observability stream (`subscribeAll`) + bounded delivery history & metrics
 */
export class CanonicalEventBus implements ICanonicalEventBus {
  private readonly subscribersByEvent = new Map<DomainEventName, Map<string, InternalSubscriber>>();
  private readonly allListeners = new Set<(envelope: CanonicalEventEnvelope) => void>();
  private readonly history: CanonicalEventEnvelope[] = [];
  private readonly deadLetters: DeadLetterEventEntry[] = [];
  private readonly processedIdempotencyKeys = new Set<string>();
  private readonly maxHistorySize: number;

  private totalPublished = 0;
  private totalDelivered = 0;
  private totalFailed = 0;
  private deduplicatedCount = 0;
  private readonly eventsByType: Record<string, number> = {};

  constructor(options?: { maxHistorySize?: number }) {
    this.maxHistorySize = options?.maxHistorySize ?? 200;
  }

  subscribe<K extends DomainEventName>(
    event: K,
    handler: (payload: DomainEventPayloadMap[K], envelope: CanonicalEventEnvelope<K>) => void,
    options: SubscribeOptions
  ): () => void {
    if (!this.subscribersByEvent.has(event)) {
      this.subscribersByEvent.set(event, new Map());
    }
    const bucket = this.subscribersByEvent.get(event)!;
    const subId = options.subscriberId || `${options.subscriberModule}:${event}:${generateEventId('sub')}`;

    bucket.set(subId, {
      id: subId,
      event,
      subscriberModule: options.subscriberModule,
      registeredAt: new Date().toISOString(),
      handler,
    });

    return () => {
      bucket.delete(subId);
      if (bucket.size === 0) {
        this.subscribersByEvent.delete(event);
      }
    };
  }

  on<K extends DomainEventName>(
    event: K,
    handler: (payload: DomainEventPayloadMap[K]) => void,
    subscriberModule = 'anonymous'
  ): () => void {
    return this.subscribe(
      event,
      (payload) => {
        handler(payload);
      },
      { subscriberModule }
    );
  }

  publish<K extends DomainEventName>(
    event: K,
    payload: DomainEventPayloadMap[K],
    meta?: Partial<CanonicalEventMeta>
  ): CanonicalEventEnvelope<K> {
    const start = nowMs();
    const id = generateEventId('evt');
    const sourceModule = meta?.sourceModule || 'platform';
    const payloadRecord =
      typeof payload === 'object' && payload !== null
        ? (payload as unknown as Record<string, unknown>)
        : null;
    const tenantId =
      meta?.tenantId ||
      (payloadRecord && 'tenantId' in payloadRecord
        ? String(payloadRecord.tenantId || 'global')
        : 'global');
    const correlationId =
      meta?.correlationId ||
      (payloadRecord && 'correlationId' in payloadRecord
        ? String(payloadRecord.correlationId || id)
        : id);
    const idempotencyKey = meta?.idempotencyKey;

    if (idempotencyKey && this.processedIdempotencyKeys.has(idempotencyKey)) {
      this.deduplicatedCount += 1;
      const dedupEnvelope: CanonicalEventEnvelope<K> = {
        id,
        event,
        payload,
        sourceModule,
        tenantId,
        correlationId,
        idempotencyKey,
        timestamp: new Date().toISOString(),
        deliveries: [],
        totalDurationMs: 0,
        status: 'deduplicated',
      };
      this.recordEnvelope(dedupEnvelope);
      return dedupEnvelope;
    }

    if (idempotencyKey) {
      this.processedIdempotencyKeys.add(idempotencyKey);
      if (this.processedIdempotencyKeys.size > 1000) {
        const firstKey = this.processedIdempotencyKeys.values().next().value;
        if (firstKey) this.processedIdempotencyKeys.delete(firstKey);
      }
    }

    this.totalPublished += 1;
    this.eventsByType[event] = (this.eventsByType[event] || 0) + 1;

    const envelope: CanonicalEventEnvelope<K> = {
      id,
      event,
      payload,
      sourceModule,
      tenantId,
      correlationId,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      timestamp: new Date().toISOString(),
      deliveries: [],
      totalDurationMs: 0,
      status: 'no_subscribers',
    };

    const bucket = this.subscribersByEvent.get(event);
    if (bucket && bucket.size > 0) {
      let succeeded = 0;
      let failed = 0;

      for (const sub of bucket.values()) {
        const subStart = nowMs();
        try {
          sub.handler(payload, envelope);
          const durationMs = Math.max(0.01, Math.round((nowMs() - subStart) * 100) / 100);
          envelope.deliveries.push({
            subscriberModule: sub.subscriberModule,
            subscriberId: sub.id,
            status: 'delivered',
            durationMs,
          });
          succeeded += 1;
          this.totalDelivered += 1;
        } catch (err) {
          const durationMs = Math.max(0.01, Math.round((nowMs() - subStart) * 100) / 100);
          const errorMessage = err instanceof Error ? err.message : String(err);
          envelope.deliveries.push({
            subscriberModule: sub.subscriberModule,
            subscriberId: sub.id,
            status: 'failed',
            durationMs,
            errorMessage,
          });
          failed += 1;
          this.totalFailed += 1;

          this.deadLetters.unshift({
            id: generateEventId('dlq'),
            eventId: id,
            event,
            payload,
            sourceModule,
            tenantId,
            correlationId,
            subscriberModule: sub.subscriberModule,
            subscriberId: sub.id,
            errorMessage,
            failedAt: new Date().toISOString(),
            replayed: false,
          });
          if (this.deadLetters.length > 100) {
            this.deadLetters.length = 100;
          }
        }
      }

      if (failed === 0 && succeeded > 0) {
        envelope.status = 'delivered';
      } else if (succeeded > 0 && failed > 0) {
        envelope.status = 'partial';
      } else if (failed > 0) {
        envelope.status = 'failed';
      }
    }

    envelope.totalDurationMs = Math.max(0.01, Math.round((nowMs() - start) * 100) / 100);
    this.recordEnvelope(envelope);
    return envelope;
  }

  emit<K extends DomainEventName>(
    event: K,
    payload: DomainEventPayloadMap[K],
    meta?: Partial<CanonicalEventMeta>
  ): void {
    this.publish(event, payload, meta);
  }

  private recordEnvelope(envelope: CanonicalEventEnvelope<any>): void {
    this.history.unshift(envelope);
    if (this.history.length > this.maxHistorySize) {
      this.history.length = this.maxHistorySize;
    }
    this.allListeners.forEach((listener) => {
      try {
        listener(envelope);
      } catch {
        // isolate observer failures
      }
    });
  }

  subscribeAll(listener: (envelope: CanonicalEventEnvelope) => void): () => void {
    this.allListeners.add(listener);
    return () => {
      this.allListeners.delete(listener);
    };
  }

  getHistory(limit = 50): CanonicalEventEnvelope[] {
    return this.history.slice(0, Math.max(1, limit));
  }

  getSubscriptions(): RegisteredEventSubscription[] {
    const list: RegisteredEventSubscription[] = [];
    for (const bucket of this.subscribersByEvent.values()) {
      for (const sub of bucket.values()) {
        list.push({
          id: sub.id,
          event: sub.event,
          subscriberModule: sub.subscriberModule,
          registeredAt: sub.registeredAt,
        });
      }
    }
    return list;
  }

  getDeadLetters(): DeadLetterEventEntry[] {
    return [...this.deadLetters];
  }

  replayDeadLetter(deadLetterId: string): boolean {
    const entry = this.deadLetters.find((d) => d.id === deadLetterId && !d.replayed);
    if (!entry) return false;
    const bucket = this.subscribersByEvent.get(entry.event);
    const sub = bucket?.get(entry.subscriberId);
    if (!sub) return false;

    try {
      const replayEnvelope: CanonicalEventEnvelope<any> = {
        id: generateEventId('replay'),
        event: entry.event,
        payload: entry.payload,
        sourceModule: entry.sourceModule,
        tenantId: entry.tenantId,
        correlationId: entry.correlationId,
        timestamp: new Date().toISOString(),
        deliveries: [],
        totalDurationMs: 0,
        status: 'delivered',
      };
      sub.handler(entry.payload, replayEnvelope);
      entry.replayed = true;
      this.totalDelivered += 1;
      replayEnvelope.deliveries.push({
        subscriberModule: sub.subscriberModule,
        subscriberId: sub.id,
        status: 'delivered',
        durationMs: 0.1,
      });
      this.recordEnvelope(replayEnvelope);
      return true;
    } catch (err) {
      entry.errorMessage = err instanceof Error ? err.message : String(err);
      return false;
    }
  }

  getMetrics(): EventBusMetrics {
    let activeSubscribers = 0;
    for (const bucket of this.subscribersByEvent.values()) {
      activeSubscribers += bucket.size;
    }
    return {
      totalPublished: this.totalPublished,
      totalDelivered: this.totalDelivered,
      totalFailed: this.totalFailed,
      deduplicatedCount: this.deduplicatedCount,
      dlqSize: this.deadLetters.filter((d) => !d.replayed).length,
      activeSubscribers,
      eventsByType: { ...this.eventsByType },
    };
  }

  clearHistory(): void {
    this.history.length = 0;
  }
}

export const platformEventBus = new CanonicalEventBus();

export type { AuthSessionSnapshot, OrderCreatedEventPayload };
