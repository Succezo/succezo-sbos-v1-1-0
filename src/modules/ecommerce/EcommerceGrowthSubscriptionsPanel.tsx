import React, { useState } from 'react';
import {
  Activity,
  Cloud,
  FlaskConical,
  KeyRound,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type { EcommerceOverviewSnapshot } from './ecommerceTypes';

interface Props {
  snapshot: EcommerceOverviewSnapshot;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const EcommerceGrowthSubscriptionsPanel: React.FC<Props> = ({
  snapshot,
  onRefresh,
  onNotify,
}) => {
  // New A/B Experiment
  const [expName, setExpName] = useState('');
  const [expSurface, setExpSurface] = useState<'landing_page' | 'checkout' | 'product_detail'>('checkout');

  // Headless Token + CDN
  const [tokLabel, setTokLabel] = useState('');
  const [newSecretOnce, setNewSecretOnce] = useState<string | null>(null);
  const [headlessProbe, setHeadlessProbe] = useState<string | null>(null);
  const [catalogTtl, setCatalogTtl] = useState(snapshot.cdnConfig.catalogTtlSeconds);
  const [swrSec, setSwrSec] = useState(snapshot.cdnConfig.staleWhileRevalidateSeconds);

  // Subscription Policy & New Subscription
  const [policy, setPolicy] = useState(snapshot.subscriptionPolicy);
  const [subName, setSubName] = useState('');
  const [subEmail, setSubEmail] = useState('');
  const [subProductId, setSubProductId] = useState(snapshot.catalog[0]?.id || '');
  const [subInterval, setSubInterval] = useState<'weekly' | 'monthly' | 'quarterly' | 'annual'>('monthly');

  const createExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expName.trim()) return;
    const resp = await authorizedFetch('/api/services/ecommerce/subscriptions/experiments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: expName.trim(), surface: expSurface }),
    });
    if (resp.ok) {
      setExpName('');
      onNotify('A/B experiment launched.');
      await onRefresh();
    }
  };

  const recordExpEvent = async (
    expId: string,
    variant: 'A' | 'B',
    eventType: 'impression' | 'conversion'
  ) => {
    await authorizedFetch(`/api/services/ecommerce/subscriptions/experiments/${expId}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variant, eventType, revenueINR: eventType === 'conversion' ? 45000 : 0 }),
    });
    await onRefresh();
  };

  const createHeadlessToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokLabel.trim()) return;
    const resp = await authorizedFetch('/api/services/ecommerce/subscriptions/headless/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: tokLabel.trim() }),
    });
    const data = await resp.json();
    if (resp.ok) {
      setTokLabel('');
      setNewSecretOnce(data.plainTextPreviewOnce || null);
      onNotify('Headless Storefront API key generated.');
      await onRefresh();
    }
  };

  const deleteToken = async (id: string) => {
    await authorizedFetch(`/api/services/ecommerce/subscriptions/headless/tokens/${id}`, {
      method: 'DELETE',
    });
    onNotify('Headless token revoked.');
    await onRefresh();
  };

  const probeHeadlessEndpoint = async () => {
    const resp = await authorizedFetch('/api/services/ecommerce/headless/catalog');
    const cc = resp.headers.get('cache-control') || 'none';
    const etag = resp.headers.get('etag') || 'none';
    const ver = resp.headers.get('x-cdn-cache-version') || '1';
    const data = await resp.json();
    setHeadlessProbe(
      `HTTP ${resp.status} · items=${data.items?.length ?? 0} · Cache-Control: ${cc} · ETag: ${etag} · CDN v${ver}`
    );
  };

  const saveCdnConfig = async () => {
    const resp = await authorizedFetch('/api/services/ecommerce/subscriptions/cdn', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        catalogTtlSeconds: catalogTtl,
        staleWhileRevalidateSeconds: swrSec,
      }),
    });
    if (resp.ok) {
      onNotify('CDN edge caching TTLs updated.');
      await onRefresh();
    }
  };

  const purgeCdn = async (scope: 'all' | 'catalog' | 'navigation' | 'seo') => {
    const resp = await authorizedFetch('/api/services/ecommerce/subscriptions/cdn/purge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope, reason: `Manual ${scope} edge cache purge` }),
    });
    if (resp.ok) {
      onNotify(`CDN cache purged for scope "${scope}" (version incremented).`);
      await onRefresh();
    }
  };

  const savePolicy = async () => {
    const resp = await authorizedFetch('/api/services/ecommerce/subscriptions/policy', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(policy),
    });
    if (resp.ok) {
      onNotify('Renewal, pause, cancellation & payment retry policy saved.');
      await onRefresh();
    }
  };

  const createSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim() || !subEmail.trim()) return;
    const resp = await authorizedFetch('/api/services/ecommerce/subscriptions/plans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: subName.trim(),
        customerEmail: subEmail.trim(),
        productId: subProductId,
        interval: subInterval,
      }),
    });
    if (resp.ok) {
      setSubName('');
      setSubEmail('');
      onNotify('Recurring subscription created.');
      await onRefresh();
    }
  };

  const runSubAction = async (
    subId: string,
    action: 'pause' | 'resume' | 'cancel' | 'renew',
    pauseDays = 14
  ) => {
    const resp = await authorizedFetch(`/api/services/ecommerce/subscriptions/plans/${subId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, pauseDays }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      onNotify(`Policy blocked (${data.code || resp.status}): ${data.error}`);
      return;
    }
    onNotify(data.policyNote || `Subscription ${action} completed.`);
    await onRefresh();
  };

  const runPaymentRetry = async (subId: string, mode: 'simulate_failure' | 'retry_charge') => {
    const resp = await authorizedFetch(`/api/services/ecommerce/subscriptions/plans/${subId}/payment-retry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
    if (resp.ok) {
      onNotify(
        mode === 'simulate_failure'
          ? 'Payment failure recorded & dunning retry scheduled.'
          : 'Smart payment retry succeeded & subscription recovered.'
      );
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      {/* Row 1: A/B Testing + Funnel Analytics */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#FF6B1A]" />
              A/B Testing (Landing Pages & Checkout)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Controlled traffic splits, live conversion rate comparison, and statistical lift
            </p>
          </div>

          <form onSubmit={(e) => void createExperiment(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <input
              placeholder="New experiment hypothesis..."
              value={expName}
              onChange={(e) => setExpName(e.target.value)}
              className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <select
              value={expSurface}
              onChange={(e) => setExpSurface(e.target.value as any)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="landing_page">Landing Page</option>
              <option value="checkout">Checkout Flow</option>
              <option value="product_detail">Product Detail</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Launch Test
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {snapshot.abExperiments.map((exp) => (
              <div key={exp.id} className="py-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{exp.name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {exp.surface} · {exp.status} · Split {exp.trafficSplitPercent}/{100 - exp.trafficSplitPercent}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-xs font-semibold text-teal-700 dark:text-teal-300">
                    Lift {exp.metrics.relativeLiftPercent >= 0 ? '+' : ''}
                    {exp.metrics.relativeLiftPercent}% · {exp.metrics.confidencePercent}% conf · Winner:{' '}
                    {exp.metrics.winningVariant}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{exp.variantA.name}</div>
                      <div className="font-mono tabular-nums text-slate-500">
                        {exp.variantA.conversions}/{exp.variantA.impressions} ({exp.metrics.conversionRateA}%)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void recordExpEvent(exp.id, 'A', 'conversion')}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                    >
                      +Conv A
                    </button>
                  </div>
                  <div className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{exp.variantB.name}</div>
                      <div className="font-mono tabular-nums text-slate-500">
                        {exp.variantB.conversions}/{exp.variantB.impressions} ({exp.metrics.conversionRateB}%)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void recordExpEvent(exp.id, 'B', 'conversion')}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                    >
                      +Conv B
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="xl:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#FF6B1A]" />
              Funnel Analytics
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              End-to-end conversion {snapshot.funnelAnalytics.overallCheckoutConversionPercent}% · Cart-to-Checkout{' '}
              {snapshot.funnelAnalytics.cartToCheckoutPercent}%
            </p>
          </div>
          <div className="space-y-3 text-xs">
            {snapshot.funnelAnalytics.steps.map((step) => (
              <div key={step.step} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{step.label}</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {step.count} · {step.stepConversionPercent}% step · -{step.dropOffPercent}% drop
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#FF6B1A] rounded-full"
                    style={{ width: `${Math.max(4, step.overallConversionPercent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 2: Headless Storefront APIs + CDN & Edge Caching */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#FF6B1A]" />
                Headless Storefront APIs
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scoped API tokens for Next.js / mobile storefronts (`/headless/catalog`, `/navigation`, `/seo`)
              </p>
            </div>
            <button
              type="button"
              onClick={() => void probeHeadlessEndpoint()}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Test Headless API
            </button>
          </div>

          <form onSubmit={(e) => void createHeadlessToken(e)} className="flex gap-2 text-xs">
            <input
              placeholder="Storefront client label (e.g. iOS Native App)"
              value={tokLabel}
              onChange={(e) => setTokLabel(e.target.value)}
              className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              Issue Key
            </button>
          </form>

          {newSecretOnce && (
            <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-[11px] font-mono break-all">
              Copy now (shown once): {newSecretOnce}
            </div>
          )}
          {headlessProbe && (
            <div className="p-2.5 rounded-lg bg-slate-950 text-emerald-300 text-[11px] font-mono break-all">
              {headlessProbe}
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {snapshot.headlessTokens.map((t) => (
              <div key={t.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">{t.label}</div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {t.prefix}… · {t.rateLimitRpm} rpm · {t.scopes.join(', ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteToken(t.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label={`Revoke ${t.label}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#FF6B1A]" />
                CDN & Edge Caching Support
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {snapshot.cdnConfig.providerLabel} · Cache Version{' '}
                <span className="font-mono tabular-nums">v{snapshot.cdnConfig.cacheVersion}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void purgeCdn('all')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Purge Edge Cache
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300">Catalog TTL (sec)</span>
              <input
                type="number"
                value={catalogTtl}
                onChange={(e) => setCatalogTtl(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300">Stale-While-Revalidate (sec)</span>
              <input
                type="number"
                value={swrSec}
                onChange={(e) => setSwrSec(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void saveCdnConfig()}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              Save TTL Policy
            </button>
            <button
              type="button"
              onClick={() => void purgeCdn('catalog')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              Purge Catalog Only
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px] max-h-32 overflow-y-auto">
            {snapshot.cdnConfig.purgeHistory.map((p) => (
              <div key={p.id} className="py-1.5 text-slate-600 dark:text-slate-300">
                <strong className="font-mono text-slate-900 dark:text-white">{p.scope}</strong> · {p.reason} ·{' '}
                {p.purgedBy}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 3: Subscriptions, Renewal/Pause/Cancel Policy & Payment Retry Management */}
      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Repeat className="w-4 h-4 text-[#FF6B1A]" />
              Subscriptions, Renewal / Pause / Cancellation Policies & Payment Retry Management
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active MRR ₹{snapshot.kpis.activeMrrINR.toLocaleString('en-IN')} · Max pause {policy.maxPauseDays}d ·
              Dunning retries up to {policy.maxPaymentRetries}x ({policy.dunningScheduleDays.join(', ')}d)
            </p>
          </div>
          <button
            type="button"
            onClick={() => void savePolicy()}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Save Policy Rules
          </button>
        </div>

        {/* Policy Settings */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-slate-300">Max Pause Days</span>
            <input
              type="number"
              value={policy.maxPauseDays}
              onChange={(e) => setPolicy({ ...policy, maxPauseDays: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-slate-300">Cancel Notice (Days)</span>
            <input
              type="number"
              value={policy.cancellationNoticeDays}
              onChange={(e) => setPolicy({ ...policy, cancellationNoticeDays: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-slate-300">Grace Period (Days)</span>
            <input
              type="number"
              value={policy.gracePeriodDays}
              onChange={(e) => setPolicy({ ...policy, gracePeriodDays: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-slate-300">Max Payment Retries</span>
            <input
              type="number"
              value={policy.maxPaymentRetries}
              onChange={(e) => setPolicy({ ...policy, maxPaymentRetries: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
            />
          </label>
        </div>

        {/* Create Recurring Subscription */}
        <form onSubmit={(e) => void createSubscription(e)} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
          <input
            placeholder="Subscriber name"
            value={subName}
            onChange={(e) => setSubName(e.target.value)}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <input
            placeholder="Billing email"
            value={subEmail}
            onChange={(e) => setSubEmail(e.target.value)}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <select
            value={subProductId}
            onChange={(e) => setSubProductId(e.target.value)}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            {snapshot.catalog.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <select
            value={subInterval}
            onChange={(e) => setSubInterval(e.target.value as any)}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="annual">Annual</option>
          </select>
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
          >
            Start Subscription
          </button>
        </form>

        {/* Active Subscriptions & Dunning Table */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {snapshot.subscriptions.map((sub) => (
            <div key={sub.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-semibold text-slate-900 dark:text-white">
                  <span className="font-mono text-[#FF6B1A] mr-1.5">{sub.subscriptionCode}</span>
                  {sub.customerName} — {sub.productTitle}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  ₹{sub.amountINR.toLocaleString('en-IN')}/{sub.interval} · Status: {sub.status} · Cycle #
                  {sub.billingCycleCount} · Next: {sub.nextBillingDate} · Dunning: {sub.paymentRetry.dunningStatus} (
                  {sub.paymentRetry.failedAttempts}/{sub.paymentRetry.maxAttempts} fails)
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {sub.status === 'active' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void runSubAction(sub.id, 'renew')}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Renew
                    </button>
                    <button
                      type="button"
                      onClick={() => void runSubAction(sub.id, 'pause', 14)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Pause 14d
                    </button>
                    <button
                      type="button"
                      onClick={() => void runPaymentRetry(sub.id, 'simulate_failure')}
                      className="px-2.5 py-1 rounded border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
                    >
                      Simulate Fail
                    </button>
                  </>
                )}
                {sub.status === 'paused' && (
                  <button
                    type="button"
                    onClick={() => void runSubAction(sub.id, 'resume')}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    Resume
                  </button>
                )}
                {sub.status === 'past_due' && (
                  <button
                    type="button"
                    onClick={() => void runPaymentRetry(sub.id, 'retry_charge')}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    Run Smart Retry
                  </button>
                )}
                {sub.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => void runSubAction(sub.id, 'cancel')}
                    className="px-2.5 py-1 rounded border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
