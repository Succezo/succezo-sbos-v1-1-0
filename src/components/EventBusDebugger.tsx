import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  platformEventBus,
  type CanonicalEventEnvelope,
  type DeadLetterEventEntry,
  type EventBusMetrics,
  type RegisteredEventSubscription,
} from '../platform/EventBus';

interface EventBusDebuggerProps {
  tenantId?: string;
}

function formatPreciseTime(iso: string): string {
  try {
    const d = new Date(iso);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    const ms = String(d.getMilliseconds()).padStart(3, '0');
    return `${hh}:${mm}:${ss}.${ms}`;
  } catch {
    return iso;
  }
}

export const EventBusDebugger: React.FC<EventBusDebuggerProps> = ({
  tenantId = 'default-workspace',
}) => {
  const [events, setEvents] = useState<CanonicalEventEnvelope[]>(() =>
    platformEventBus.getHistory(100)
  );
  const [subscriptions, setSubscriptions] = useState<RegisteredEventSubscription[]>(() =>
    platformEventBus.getSubscriptions()
  );
  const [deadLetters, setDeadLetters] = useState<DeadLetterEventEntry[]>(() =>
    platformEventBus.getDeadLetters()
  );
  const [metrics, setMetrics] = useState<EventBusMetrics>(() =>
    platformEventBus.getMetrics()
  );
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedEventIds, setExpandedEventIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const refreshSnapshot = useCallback(() => {
    setEvents(platformEventBus.getHistory(100));
    setSubscriptions(platformEventBus.getSubscriptions());
    setDeadLetters(platformEventBus.getDeadLetters());
    setMetrics(platformEventBus.getMetrics());
  }, []);

  // Subscribe to real-time EventBus firehose
  useEffect(() => {
    refreshSnapshot();
    const unsubscribe = platformEventBus.subscribeAll(() => {
      if (!isPaused) {
        refreshSnapshot();
      } else {
        setMetrics(platformEventBus.getMetrics());
      }
    });
    return unsubscribe;
  }, [isPaused, refreshSnapshot]);

  const knownTopics = useMemo(() => {
    const set = new Set<string>();
    subscriptions.forEach((s) => set.add(s.event));
    events.forEach((e) => set.add(e.event));
    return Array.from(set).sort();
  }, [subscriptions, events]);

  const subscribersByTopic = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const sub of subscriptions) {
      if (!map.has(sub.event)) map.set(sub.event, []);
      const list = map.get(sub.event)!;
      if (!list.includes(sub.subscriberModule)) {
        list.push(sub.subscriberModule);
      }
    }
    return map;
  }, [subscriptions]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((env) => {
      if (topicFilter !== 'all' && env.event !== topicFilter) return false;
      if (!q) return true;
      const subscriberText = env.deliveries.map((d) => d.subscriberModule).join(' ').toLowerCase();
      const payloadText = JSON.stringify(env.payload || {}).toLowerCase();
      return (
        env.event.toLowerCase().includes(q) ||
        env.sourceModule.toLowerCase().includes(q) ||
        env.correlationId.toLowerCase().includes(q) ||
        subscriberText.includes(q) ||
        payloadText.includes(q)
      );
    });
  }, [events, topicFilter, searchQuery]);

  const toggleExpand = (id: string) => {
    setExpandedEventIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyPayload = (env: CanonicalEventEnvelope) => {
    const serialized = JSON.stringify(
      {
        id: env.id,
        event: env.event,
        sourceModule: env.sourceModule,
        correlationId: env.correlationId,
        timestamp: env.timestamp,
        deliveries: env.deliveries,
        payload: env.payload,
      },
      null,
      2
    );
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(serialized);
      setCopiedId(env.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    }
  };

  const handleEmitTestOrder = () => {
    const orderNum = `ORD-DBG-${Math.floor(1000 + Math.random() * 9000)}`;
    const envelope = platformEventBus.publish(
      'orderCreated',
      {
        orderId: `ord-dbg-${Date.now().toString(36)}`,
        orderNumber: orderNum,
        tenantId,
        baseCurrency: 'INR',
        clientName: 'Ananya Sharma (Debugger Test)',
        clientEmail: 'ananya.sharma@debugger-test.in',
        shippingAddress: 'Koramangala 4th Block, Bengaluru 560034',
        paymentMethod: 'upi_qr',
        totalAmount: 17700,
        lineItems: [{ title: 'Succezo Pro ERP Seat', quantity: 1, price: 17700 }],
        actorEmail: 'admin-drawer@debugger',
      },
      {
        sourceModule: 'commerce',
        tenantId,
        idempotencyKey: `orderCreated:${tenantId}:${orderNum}`,
      }
    );
    refreshSnapshot();
    setExpandedEventIds((prev) => ({ ...prev, [envelope.id]: true }));
    setStatusMessage(
      `Dispatched 'orderCreated' (${orderNum}) to ${envelope.deliveries.length} subscriber(s).`
    );
  };

  const handleClearFeed = () => {
    platformEventBus.clearHistory();
    refreshSnapshot();
    setStatusMessage('Cleared event feed history.');
  };

  const handleReplayDlq = (id: string) => {
    const ok = platformEventBus.replayDeadLetter(id);
    refreshSnapshot();
    setStatusMessage(ok ? `Replayed DLQ entry ${id}.` : `DLQ replay failed for ${id}.`);
  };

  return (
    <div
      data-testid="event-bus-debugger"
      className="space-y-5 text-neutral-900 dark:text-neutral-100"
    >
      {/* Header */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Platform Infrastructure / Canonical Cross-Module Event Bus
          </div>
          <h3 className="text-base font-semibold text-neutral-900 dark:text-white mt-0.5">
            Live Event Bus Debugger & Subscriber Inspector
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Real-time stream of cross-module events, structured JSON payloads, subscriber delivery fan-out, and DLQ replay.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="debugger-pause-toggle"
            onClick={() => {
              const next = !isPaused;
              setIsPaused(next);
              if (!next) refreshSnapshot();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              isPaused
                ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
            }`}
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {isPaused ? 'Resume Stream' : 'Live Stream'}
          </button>

          <button
            type="button"
            data-testid="debugger-emit-order-btn"
            onClick={handleEmitTestOrder}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FF6B1A] hover:bg-[#e85d10] text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Zap className="w-3.5 h-3.5" />
            Emit Test orderCreated
          </button>

          <button
            type="button"
            data-testid="debugger-clear-btn"
            onClick={handleClearFeed}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Feed
          </button>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Events Published</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-neutral-900 dark:text-white">
            {metrics.totalPublished}
          </div>
        </div>
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Deliveries</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {metrics.totalDelivered}
          </div>
        </div>
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Active Subscribers</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-neutral-900 dark:text-white">
            {metrics.activeSubscribers}
          </div>
        </div>
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Dead-Letter Queue</div>
          <div
            className={`mt-1 text-lg font-semibold font-mono tabular-nums ${
              metrics.dlqSize > 0
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-neutral-900 dark:text-white'
            }`}
          >
            {metrics.dlqSize}
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3.5 py-2 text-xs text-neutral-700 dark:text-neutral-300 flex items-center justify-between gap-2">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs underline opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Registered Topic -> Subscribers Map */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200">
          <span className="inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Registered Subscriber Topology
          </span>
          <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            {subscribersByTopic.size} topics
          </span>
        </div>

        <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
          {Array.from(subscribersByTopic.entries()).map(([topic, mods]) => (
            <div key={topic} className="py-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setTopicFilter(topicFilter === topic ? 'all' : topic)}
                className="font-mono font-semibold text-neutral-900 dark:text-white hover:underline"
              >
                {topic}
              </button>
              <span className="font-mono text-neutral-600 dark:text-neutral-300">
                {mods.join(' · ')}
              </span>
            </div>
          ))}
          {subscribersByTopic.size === 0 && (
            <div className="py-2 text-neutral-500">No subscribers registered yet.</div>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by topic, subscriber, correlation ID, or payload..."
            className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-[#FF6B1A]/40"
          />
        </div>

        <select
          aria-label="Filter by event topic"
          value={topicFilter}
          onChange={(e) => setTopicFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-100"
        >
          <option value="all">All Event Topics ({events.length})</option>
          {knownTopics.map((topic) => (
            <option key={topic} value={topic}>
              {topic}
            </option>
          ))}
        </select>
      </div>

      {/* Real-Time Event Feed */}
      <div
        data-testid="event-bus-debugger-feed"
        className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden"
      >
        <div className="px-4 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs font-semibold text-neutral-700 dark:text-neutral-300">
          <span>Real-Time Event Feed ({filteredEvents.length})</span>
          <span className="font-mono font-normal text-neutral-500">Click any event to inspect payload</span>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <div className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
              No matching events captured
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Trigger a storefront checkout, run a module health probe, or click Emit Test orderCreated to inspect live payloads and subscriber fan-out.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-[520px] overflow-y-auto">
            {filteredEvents.map((env) => {
              const isExpanded = Boolean(expandedEventIds[env.id]);
              const subscriberModules = Array.from(
                new Set(env.deliveries.map((d) => d.subscriberModule))
              );
              return (
                <div key={env.id} className="text-xs">
                  <button
                    type="button"
                    onClick={() => toggleExpand(env.id)}
                    className="w-full px-4 py-3 text-left flex flex-wrap items-center justify-between gap-2 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      )}
                      <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400 shrink-0">
                        {formatPreciseTime(env.timestamp)}
                      </span>
                      <span className="font-mono font-semibold text-neutral-900 dark:text-white truncate">
                        {env.event}
                      </span>
                      <span className="text-neutral-400" aria-hidden="true">·</span>
                      <span className="font-mono text-neutral-600 dark:text-neutral-300 shrink-0">
                        from {env.sourceModule}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                      <span className="text-neutral-600 dark:text-neutral-300">
                        {subscriberModules.length > 0
                          ? `→ ${subscriberModules.join(', ')}`
                          : 'no subscribers'}
                      </span>
                      <span
                        className={
                          env.status === 'delivered'
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : env.status === 'failed'
                              ? 'text-rose-700 dark:text-rose-400 font-semibold'
                              : 'text-amber-700 dark:text-amber-400 font-semibold'
                        }
                      >
                        {env.status}
                      </span>
                      <span className="text-neutral-500 dark:text-neutral-400">
                        {env.totalDurationMs.toFixed(2)}ms
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-1 bg-neutral-50/70 dark:bg-neutral-950/60 border-t border-neutral-100 dark:border-neutral-800/80 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                        <span>
                          id: {env.id} · correlation: {env.correlationId} · tenant: {env.tenantId}
                          {env.idempotencyKey ? ` · key: ${env.idempotencyKey}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyPayload(env)}
                          className="inline-flex items-center gap-1 text-neutral-700 dark:text-neutral-200 hover:underline"
                        >
                          {copiedId === env.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy JSON
                            </>
                          )}
                        </button>
                      </div>

                      {/* Subscriber Delivery Breakdown */}
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                          Subscriber Modules ({env.deliveries.length})
                        </div>
                        {env.deliveries.length === 0 ? (
                          <div className="text-[11px] text-neutral-500">
                            No subscribers were listening for this event.
                          </div>
                        ) : (
                          <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
                            {env.deliveries.map((del) => (
                              <div
                                key={del.subscriberId}
                                className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"
                              >
                                <span className="font-semibold text-neutral-900 dark:text-white">
                                  {del.subscriberModule}
                                </span>
                                <span className="text-neutral-500 dark:text-neutral-400 truncate">
                                  {del.subscriberId}
                                </span>
                                <span
                                  className={
                                    del.status === 'delivered'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-rose-700 dark:text-rose-400'
                                  }
                                >
                                  {del.status} · {del.durationMs.toFixed(2)}ms
                                  {del.errorMessage ? ` (${del.errorMessage})` : ''}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Structured Event Payload */}
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                          Event Payload
                        </div>
                        <pre className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 font-mono text-[11px] text-neutral-800 dark:text-neutral-200 overflow-x-auto max-h-56 leading-relaxed">
                          {JSON.stringify(env.payload, null, 2)}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Dead-Letter Queue Section */}
      {deadLetters.length > 0 && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-neutral-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-800 dark:text-rose-300">
            <span className="inline-flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Dead-Letter Queue ({deadLetters.filter((d) => !d.replayed).length} pending)
            </span>
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
            {deadLetters.map((dlq) => (
              <div key={dlq.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold text-neutral-900 dark:text-white">
                    {dlq.event}
                  </span>{' '}
                  <span className="font-mono text-neutral-500">→ {dlq.subscriberModule}</span>
                  <div className="text-rose-700 dark:text-rose-400 text-[11px] mt-0.5">
                    {dlq.errorMessage}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={dlq.replayed}
                  onClick={() => handleReplayDlq(dlq.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  {dlq.replayed ? 'Replayed' : 'Replay'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
