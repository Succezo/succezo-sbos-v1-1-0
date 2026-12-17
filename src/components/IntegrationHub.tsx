import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Globe, X, CheckCircle2, AlertTriangle, ShieldAlert, KeyRound } from 'lucide-react';
import { IntegrationConnectorHealth } from '../types';
import { authorizedFetch } from '../utils/apiClient';

interface IntegrationHubProps {
  accentColor?: string;
  onClose?: () => void;
}

export const IntegrationHub: React.FC<IntegrationHubProps> = ({
  accentColor = '#d97706',
  onClose,
}) => {
  const [connectors, setConnectors] = useState<IntegrationConnectorHealth[]>([]);
  const [summary, setSummary] = useState<{
    configuredCount: number;
    unconfiguredCount: number;
    sandboxCount: number;
    checkedAt: string;
  } | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [isPinging, setIsPinging] = useState(false);

  const runRealHealthProbe = useCallback(async () => {
    setIsPinging(true);
    try {
      const res = await authorizedFetch('/api/integrations/health');
      const data = await res.json();
      if (!res.ok) {
        setStatusBanner({
          type: 'err',
          text: data?.error || `Health probe denied (HTTP ${res.status}). Sign in as staff/admin to inspect live backend connector health.`,
        });
        return;
      }
      if (Array.isArray(data.connectors)) {
        setConnectors(data.connectors);
        setSummary(data.summary || null);
        const configured = data.summary?.configuredCount ?? 0;
        const total = data.connectors.length;
        setStatusBanner({
          type: configured > 0 ? 'ok' : 'warn',
          text: `Live backend probe complete: ${configured}/${total} connectors have active server configuration. Unconfigured connectors remain in sandbox/disabled state.`,
        });
      }
    } catch (err: any) {
      setStatusBanner({
        type: 'err',
        text: err?.message || 'Unable to reach /api/integrations/health.',
      });
    } finally {
      setIsPinging(false);
    }
  }, []);

  useEffect(() => {
    runRealHealthProbe();
  }, [runRealHealthProbe]);

  const getBadgeProps = (status: IntegrationConnectorHealth['status']) => {
    switch (status) {
      case 'configured_verified':
        return {
          label: 'Verified Live',
          cls: 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-400',
          dot: 'bg-emerald-600 dark:bg-emerald-400',
        };
      case 'configured_unverified':
        return {
          label: 'Env Configured',
          cls: 'bg-sky-50 dark:bg-sky-950/70 border-sky-300 dark:border-sky-700/50 text-sky-700 dark:text-sky-300',
          dot: 'bg-sky-600 dark:bg-sky-400',
        };
      case 'sandbox_mode':
        return {
          label: 'Sandbox Mode',
          cls: 'bg-amber-50 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700/50 text-amber-800 dark:text-amber-300',
          dot: 'bg-amber-500',
        };
      case 'error':
        return {
          label: 'Probe Failed',
          cls: 'bg-rose-50 dark:bg-rose-950/70 border-rose-300 dark:border-rose-700/50 text-rose-700 dark:text-rose-400',
          dot: 'bg-rose-600',
        };
      case 'not_configured':
      default:
        return {
          label: 'Not Configured',
          cls: 'bg-neutral-100 dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400',
          dot: 'bg-neutral-400',
        };
    }
  };

  return (
    <div className="bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 rounded-xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="px-2 py-0.5 rounded text-[10px] font-mono tracking-widest uppercase font-semibold"
              style={{ backgroundColor: `${accentColor}20`, color: accentColor }}
            >
              Connector Telemetry
            </span>
            <h2 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-neutral-100">
              Integrations &amp; Credentials Health Matrix
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Honest environment &amp; OAuth health status across Gemini AI, Razorpay, Cashfree, WhatsApp Cloud API, Courier APIs, and Biometric hardware.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={runRealHealthProbe}
            disabled={isPinging}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-neutral-950 transition-all cursor-pointer shadow-sm hover:opacity-90 disabled:opacity-60"
            style={{ backgroundColor: accentColor }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`} />
            {isPinging ? 'Probing Backend...' : 'Probe Server Health'}
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-neutral-500 font-mono uppercase text-[10px]">Configured</div>
            <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {summary.configuredCount}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-neutral-500 font-mono uppercase text-[10px]">Sandbox / Bridge</div>
            <div className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {summary.sandboxCount}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-neutral-500 font-mono uppercase text-[10px]">Missing Creds</div>
            <div className="text-lg font-bold font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
              {summary.unconfiguredCount}
            </div>
          </div>
        </div>
      )}

      {statusBanner && (
        <div
          className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
            statusBanner.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700/40 text-emerald-800 dark:text-emerald-300'
              : statusBanner.type === 'warn'
              ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700/40 text-amber-800 dark:text-amber-300'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700/40 text-rose-800 dark:text-rose-300'
          }`}
        >
          {statusBanner.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : statusBanner.type === 'warn' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {connectors.map((conn) => {
          const badge = getBadgeProps(conn.status);
          return (
            <div
              key={conn.id}
              className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                    {conn.category}
                  </span>
                  <h3 className="font-semibold text-sm text-neutral-950 dark:text-neutral-100">{conn.name}</h3>
                </div>
                <span className={`flex items-center gap-1.5 text-[10px] font-mono px-2 py-0.5 rounded border font-semibold whitespace-nowrap ${badge.cls}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                  {badge.label}
                </span>
              </div>

              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">{conn.description}</p>

              <div className="space-y-1.5 pt-2 border-t border-neutral-200 dark:border-neutral-800/80 text-[11px] font-mono">
                <div className="text-neutral-500 truncate" title={conn.endpoint}>
                  Endpoint: <span className="text-neutral-800 dark:text-neutral-300">{conn.endpoint}</span>
                </div>
                <div className="text-neutral-700 dark:text-neutral-300">{conn.detail}</div>
                {conn.missingEnvVars.length > 0 && (
                  <div className="flex items-start gap-1.5 text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300/60 dark:border-amber-800/40 rounded px-2 py-1">
                    <KeyRound className="w-3 h-3 shrink-0 mt-0.5" />
                    <span>Required env: {conn.missingEnvVars.join(', ')}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-neutral-50 dark:bg-neutral-900/30 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 text-xs space-y-1.5">
        <h4 className="font-semibold text-neutral-900 dark:text-neutral-200 flex items-center gap-2">
          <Globe className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          Webhook &amp; Hardware Architecture Policy
        </h4>
        <p className="text-neutral-600 dark:text-neutral-400">
          Connectors never report verified status without live server environment credentials or persisted encrypted OAuth tokens. Inbound webhooks hit{' '}
          <code className="text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-neutral-900 px-1.5 py-0.5 rounded font-mono">/api/webhooks/listener</code>{' '}
          with raw HMAC-SHA256 verification when secrets are configured. Biometric attendance sync requires an external on-premise LAN TCP agent bridge.
        </p>
      </div>
    </div>
  );
};
