import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Compass,
  GitBranch,
  Layout,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type { ModuleServiceId } from '../moduleRegistry';
import type { EcommerceOverviewSnapshot } from './ecommerceTypes';
import { EcommerceStorefrontStudioPanel } from './EcommerceStorefrontStudioPanel';
import { EcommerceDiscoveryComparePanel } from './EcommerceDiscoveryComparePanel';
import { EcommerceCheckoutPortalPanel } from './EcommerceCheckoutPortalPanel';
import { EcommerceGrowthSubscriptionsPanel } from './EcommerceGrowthSubscriptionsPanel';

interface EcommerceMicroserviceModuleProps {
  tenantId: string;
  enabledSubmodules: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

type EcommerceTabId = 'storefront' | 'discovery' | 'checkout_portal' | 'growth_subscriptions';

export const EcommerceMicroserviceModule: React.FC<EcommerceMicroserviceModuleProps> = ({
  tenantId,
  enabledSubmodules,
  onNavigateModule,
}) => {
  const [snapshot, setSnapshot] = useState<EcommerceOverviewSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<EcommerceTabId>('discovery');
  const [notice, setNotice] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    try {
      setError(null);
      const resp = await authorizedFetch('/api/services/ecommerce/overview');
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error || `Unable to load Ecommerce microservice (HTTP ${resp.status}).`);
        return;
      }
      setSnapshot(data as EcommerceOverviewSnapshot);
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch Ecommerce workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot, tenantId]);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((cur) => (cur === msg ? null : cur));
    }, 5000);
  };

  if (loading && !snapshot) {
    return (
      <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 text-center text-xs text-slate-500">
        Loading Ecommerce (#04) Digital Storefront & Self-Service Purchasing Workspace...
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="p-6 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 space-y-2 text-xs">
        <div className="font-semibold text-red-700 dark:text-red-300">Ecommerce Service Error</div>
        <div className="text-red-600 dark:text-red-400">{error || 'No snapshot available.'}</div>
        <button
          type="button"
          onClick={() => void loadSnapshot()}
          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const tabs: Array<{ id: EcommerceTabId; label: string; subId: string; icon: React.ReactNode }> = [
    {
      id: 'discovery',
      label: 'Catalog, Search, Compare & Carts',
      subId: 'ecommerce.discovery',
      icon: <Compass className="w-3.5 h-3.5" />,
    },
    {
      id: 'storefront',
      label: 'Storefront, Nav, SEO, i18n & Consent',
      subId: 'ecommerce.storefront',
      icon: <Layout className="w-3.5 h-3.5" />,
    },
    {
      id: 'checkout_portal',
      label: 'Checkout, Fraud, Diagnostics & Portal',
      subId: 'ecommerce.checkout_portal',
      icon: <ShoppingBag className="w-3.5 h-3.5" />,
    },
    {
      id: 'growth_subscriptions',
      label: 'A/B, Funnel, Headless, CDN & Subscriptions',
      subId: 'ecommerce.subscriptions',
      icon: <Activity className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div data-testid="ecommerce-microservice-module" className="space-y-5">
      {/* Domain Isolation Contract Strip */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <GitBranch className="w-3.5 h-3.5 text-[#FF6B1A]" />
            <span>Ecommerce (#04) Digital Storefront · Connected to Centralized Commerce (#01)</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Owns responsive storefront discovery, faceted search, wishlists, checkout UX, customer portal,
            headless CDN & subscriptions. Delegates authoritative pricing & order orchestration to{' '}
            <button
              type="button"
              onClick={() => onNavigateModule?.('commerce')}
              className="underline font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Commerce (#01)
            </button>{' '}
            via <span className="font-mono">ecommerce.checkout.submitted</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSnapshot()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF6B1A] cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Catalog SKUs</div>
          <div className="text-lg font-mono tabular-nums font-bold text-slate-900 dark:text-white">
            {snapshot.kpis.catalogProductCount}
          </div>
          <div className="text-[11px] text-slate-500">
            {snapshot.kpis.wishlistCount} wished · {snapshot.kpis.savedCartCount} in cart
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Funnel Conversion</div>
          <div className="text-lg font-mono tabular-nums font-bold text-slate-900 dark:text-white">
            {snapshot.kpis.conversionRatePercent}%
          </div>
          <div className="text-[11px] text-slate-500">
            {snapshot.kpis.activeExperiments} live A/B test(s)
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Recoverable Carts</div>
          <div className="text-lg font-mono tabular-nums font-bold text-slate-900 dark:text-white">
            ₹{snapshot.kpis.abandonedCartValueINR.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500">
            {snapshot.cartRecoveries.length} tracked session(s)
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Checkout Diagnostics</div>
          <div className="text-lg font-mono tabular-nums font-bold text-slate-900 dark:text-white">
            {snapshot.kpis.unresolvedDiagnostics}
          </div>
          <div className="text-[11px] text-slate-500">
            {snapshot.kpis.blockedFraudCount} fraud/bot flagged
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Recurring MRR</div>
          <div className="text-lg font-mono tabular-nums font-bold text-slate-900 dark:text-white">
            ₹{snapshot.kpis.activeMrrINR.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500">
            {snapshot.kpis.activeSubscriptions} active · {snapshot.kpis.retryingPayments} retrying
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">CDN & Consent</div>
          <div className="text-lg font-mono tabular-nums font-bold text-slate-900 dark:text-white">
            v{snapshot.cdnConfig.cacheVersion}
          </div>
          <div className="text-[11px] text-slate-500">
            Personalization {snapshot.consent.personalization ? 'On' : 'Off'}
          </div>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg border border-teal-300 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/40 text-xs font-medium text-teal-900 dark:text-teal-200">
          {notice}
        </div>
      )}

      {/* Segmented Submodule Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
        {tabs.map((tab) => {
          const disabled =
            enabledSubmodules.length > 0 && !enabledSubmodules.includes(tab.subId);
          return (
            <button
              key={tab.id}
              type="button"
              disabled={disabled}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Submodule Workspace */}
      {activeTab === 'discovery' && (
        <EcommerceDiscoveryComparePanel
          snapshot={snapshot}
          onRefresh={loadSnapshot}
          onNotify={notify}
        />
      )}
      {activeTab === 'storefront' && (
        <EcommerceStorefrontStudioPanel
          snapshot={snapshot}
          onRefresh={loadSnapshot}
          onNotify={notify}
        />
      )}
      {activeTab === 'checkout_portal' && (
        <EcommerceCheckoutPortalPanel
          snapshot={snapshot}
          onRefresh={loadSnapshot}
          onNotify={notify}
        />
      )}
      {activeTab === 'growth_subscriptions' && (
        <EcommerceGrowthSubscriptionsPanel
          snapshot={snapshot}
          onRefresh={loadSnapshot}
          onNotify={notify}
        />
      )}
    </div>
  );
};
