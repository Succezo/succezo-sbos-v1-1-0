import { useEffect, useRef, useState } from 'react';
import { authorizedFetch } from './apiClient';
import { ModuleServiceId } from '../modules/moduleRegistry';

export interface CrossModuleEventPacket {
  sequence: number;
  kind:
    | 'event:delivered'
    | 'event:blocked'
    | 'event:dead_lettered'
    | 'event:replayed'
    | 'sync:materialized'
    | 'sync:updated'
    | 'sync:loop_prevented';
  tenantId: string;
  timestamp: string;
  syncAction?: 'created' | 'updated' | 'noop';
  code?: string;
  event: {
    id: string;
    tenantId: string;
    correlationId: string;
    boundaryId?: string;
    boundaryLabel?: string;
    eventType: string;
    sourceModule: ModuleServiceId;
    targetModule: ModuleServiceId;
    summary: string;
    status: 'delivered' | 'blocked_target_disabled' | 'queued';
    syncAction?: 'created' | 'updated' | 'noop';
    targetRecordId?: string;
    actorUid: string;
    createdAt: string;
  };
  targetRecord?: {
    id: string;
    code: string;
    title: string;
    moduleId: ModuleServiceId;
    status: string;
  };
}

export interface EventBusLiveMetrics {
  tenantId: string;
  totalEvents: number;
  deliveredCount: number;
  blocked403Count: number;
  deadLetterCount: number;
  queuedCount: number;
  syncedRecordsCreated: number;
  syncedRecordsUpdated: number;
  activeObservers: number;
  streamSequence: number;
  registeredSubscribers: number;
  configuredSplitRoutes: number;
  ownershipBoundariesCount: number;
  deadLetters?: Array<CrossModuleEventPacket['event']>;
  recentEvents?: Array<CrossModuleEventPacket['event']>;
}

export type EventStreamConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting';

export interface UseCrossModuleEventStreamOptions {
  tenantId?: string;
  moduleId?: ModuleServiceId;
  enabled?: boolean;
  onEvent?: (packet: CrossModuleEventPacket) => void;
  onInitMetrics?: (metrics: EventBusLiveMetrics) => void;
}

/**
 * Reactive SSE client hook for the Centralized Cross-Module Event Bus.
 * Uses `authorizedFetch` streaming so Firebase Auth tokens & `X-Tenant-ID` headers
 * are preserved across reconnects without relying on unauthenticated `EventSource`.
 */
export function useCrossModuleEventStream(options: UseCrossModuleEventStreamOptions) {
  const { tenantId, moduleId, enabled = true, onEvent, onInitMetrics } = options;
  const [connectionState, setConnectionState] = useState<EventStreamConnectionState>('idle');
  const [livePackets, setLivePackets] = useState<CrossModuleEventPacket[]>([]);
  const [lastMetrics, setLastMetrics] = useState<EventBusLiveMetrics | null>(null);

  const onEventRef = useRef(onEvent);
  const onInitMetricsRef = useRef(onInitMetrics);
  onEventRef.current = onEvent;
  onInitMetricsRef.current = onInitMetrics;

  useEffect(() => {
    if (!enabled) {
      setConnectionState('idle');
      return;
    }

    let cancelled = false;
    let activeAbort: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = async () => {
      if (cancelled) return;
      setConnectionState(attempt === 0 ? 'connecting' : 'reconnecting');

      const controller = new AbortController();
      activeAbort = controller;

      try {
        const qs = moduleId ? `?moduleId=${encodeURIComponent(moduleId)}` : '';
        const headers: Record<string, string> = { Accept: 'text/event-stream' };
        if (tenantId) {
          headers['X-Tenant-ID'] = tenantId;
        }

        const resp = await authorizedFetch(`/api/services/platform/event-bus/stream${qs}`, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });

        if (!resp.ok || !resp.body) {
          throw new Error(`HTTP ${resp.status}`);
        }

        attempt = 0;
        if (!cancelled) {
          setConnectionState('connected');
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';

          for (const frame of frames) {
            const trimmed = frame.trim();
            if (!trimmed || trimmed.startsWith(':')) continue;

            let eventName = 'message';
            const dataLines: string[] = [];
            for (const line of trimmed.split('\n')) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }
            if (dataLines.length === 0) continue;

            try {
              const parsed = JSON.parse(dataLines.join('\n'));
              if (eventName === 'init' && parsed?.metrics) {
                setLastMetrics(parsed.metrics as EventBusLiveMetrics);
                onInitMetricsRef.current?.(parsed.metrics as EventBusLiveMetrics);
              } else if (eventName === 'bus_event' && parsed?.event) {
                const packet = parsed as CrossModuleEventPacket;
                setLivePackets((prev) => [packet, ...prev].slice(0, 30));
                onEventRef.current?.(packet);
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
      }

      if (!cancelled) {
        attempt += 1;
        const backoffMs = Math.min(15000, 1500 * Math.pow(1.6, Math.min(attempt, 6)));
        setConnectionState('reconnecting');
        reconnectTimer = setTimeout(() => {
          void connect();
        }, backoffMs);
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (activeAbort) activeAbort.abort();
    };
  }, [tenantId, moduleId, enabled]);

  return {
    connectionState,
    livePackets,
    lastMetrics,
  };
}
