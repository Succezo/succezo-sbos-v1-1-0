import React, { useState } from 'react';
import { Globe, Layout, Plus, Save, ShieldCheck, Sliders, Trash2 } from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type { EcommerceOverviewSnapshot } from './ecommerceTypes';

interface Props {
  snapshot: EcommerceOverviewSnapshot;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const EcommerceStorefrontStudioPanel: React.FC<Props> = ({
  snapshot,
  onRefresh,
  onNotify,
}) => {
  // Storefront Builder state (synced live with ecommerceConfigs)
  const [headline, setHeadline] = useState(snapshot.storefrontConfig.storefrontHeadline);
  const [kicker, setKicker] = useState(snapshot.storefrontConfig.storefrontKicker);
  const [subheadline, setSubheadline] = useState(snapshot.storefrontConfig.storefrontSubheadline);
  const [bannerEnabled, setBannerEnabled] = useState(snapshot.storefrontConfig.announcementBanner.enabled);
  const [bannerText, setBannerText] = useState(snapshot.storefrontConfig.announcementBanner.text);
  const [primaryCta, setPrimaryCta] = useState(snapshot.storefrontConfig.checkout.primaryCtaLabel);
  const [guestCheckout, setGuestCheckout] = useState(snapshot.storefrontConfig.checkout.allowGuestCheckout);

  // Navigation Manager
  const [navLabel, setNavLabel] = useState('');
  const [navSlot, setNavSlot] = useState<'header' | 'mega_menu' | 'footer'>('header');
  const [navTarget, setNavTarget] = useState('');

  // Merchandising Rule
  const [ruleName, setRuleName] = useState('');
  const [ruleType, setRuleType] = useState<'pin_sku' | 'boost_category' | 'bury_out_of_stock' | 'boost_tag'>('boost_category');
  const [ruleTarget, setRuleTarget] = useState('');
  const [ruleWeight, setRuleWeight] = useState(120);

  // SEO Management
  const [seoTemplate, setSeoTemplate] = useState(snapshot.seo.metaTitleTemplate);
  const [seoDesc, setSeoDesc] = useState(snapshot.seo.defaultMetaDescription);
  const [seoCanonical, setSeoCanonical] = useState(snapshot.seo.canonicalBaseUrl);
  const [seoRobots, setSeoRobots] = useState(snapshot.seo.robotsPolicy);
  const [seoStructured, setSeoStructured] = useState(snapshot.seo.structuredDataEnabled);

  // Localization
  const [defaultLocale, setDefaultLocale] = useState(snapshot.localization.defaultLocale);
  const [defaultCurrency, setDefaultCurrency] = useState(snapshot.localization.defaultCurrency);

  // Accessibility & Consent
  const [a11y, setA11y] = useState(snapshot.accessibility);
  const [consent, setConsent] = useState(snapshot.consent);
  const [busy, setBusy] = useState(false);

  const saveStorefront = async () => {
    setBusy(true);
    try {
      const resp = await authorizedFetch('/api/services/ecommerce/storefront/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storefrontKicker: kicker,
          storefrontHeadline: headline,
          storefrontSubheadline: subheadline,
          announcementBanner: { enabled: bannerEnabled, text: bannerText },
          checkout: { primaryCtaLabel: primaryCta, allowGuestCheckout: guestCheckout },
        }),
      });
      if (resp.ok) {
        onNotify('Storefront Builder saved & synced with public storefront.');
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const addNavLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!navLabel.trim()) return;
    const resp = await authorizedFetch('/api/services/ecommerce/storefront/navigation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        label: navLabel.trim(),
        slot: navSlot,
        targetType: navTarget.startsWith('/') ? 'page' : 'category',
        targetValue: navTarget.trim() || 'all',
      }),
    });
    if (resp.ok) {
      setNavLabel('');
      setNavTarget('');
      onNotify('Navigation link added.');
      await onRefresh();
    }
  };

  const removeNavLink = async (id: string) => {
    await authorizedFetch(`/api/services/ecommerce/storefront/navigation/${id}`, { method: 'DELETE' });
    onNotify('Navigation item removed.');
    await onRefresh();
  };

  const addMerchRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim() || !ruleTarget.trim()) return;
    const resp = await authorizedFetch('/api/services/ecommerce/storefront/merchandising', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: ruleName.trim(),
        ruleType,
        targetValue: ruleTarget.trim(),
        weightDelta: Number(ruleWeight) || 100,
      }),
    });
    if (resp.ok) {
      setRuleName('');
      setRuleTarget('');
      onNotify('Merchandising rule created and applied to live catalog ranking.');
      await onRefresh();
    }
  };

  const toggleMerchRule = async (id: string, active: boolean) => {
    await authorizedFetch(`/api/services/ecommerce/storefront/merchandising/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !active }),
    });
    await onRefresh();
  };

  const saveSeo = async () => {
    setBusy(true);
    try {
      const resp = await authorizedFetch('/api/services/ecommerce/storefront/seo', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metaTitleTemplate: seoTemplate,
          defaultMetaDescription: seoDesc,
          canonicalBaseUrl: seoCanonical,
          robotsPolicy: seoRobots,
          structuredDataEnabled: seoStructured,
        }),
      });
      if (resp.ok) {
        onNotify('SEO metadata & Schema.org structured product data updated.');
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const saveLocalization = async () => {
    setBusy(true);
    try {
      const resp = await authorizedFetch('/api/services/ecommerce/storefront/localization', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaultLocale, defaultCurrency }),
      });
      if (resp.ok) {
        onNotify(`Localization saved (${defaultLocale} · ${defaultCurrency}).`);
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const saveA11yConsent = async (nextConsent = consent, nextA11y = a11y) => {
    setBusy(true);
    try {
      const resp = await authorizedFetch('/api/services/ecommerce/storefront/accessibility-consent', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessibility: nextA11y, consent: nextConsent }),
      });
      if (resp.ok) {
        onNotify(
          nextConsent.personalization
            ? 'Accessibility & Consent saved (personalized recommendations enabled).'
            : 'Accessibility & Consent saved (personalization revoked — generic recommendations active).'
        );
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Storefront Builder + Navigation Management */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Layout className="w-4 h-4 text-[#FF6B1A]" />
                Storefront Builder
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Responsive presentation synced directly to live storefront configuration
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveStorefront()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              Save Storefront
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Section Kicker</span>
              <input
                value={kicker}
                onChange={(e) => setKicker(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Primary Add-to-Bag CTA</span>
              <input
                value={primaryCta}
                onChange={(e) => setPrimaryCta(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Storefront Headline</span>
              <input
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Storefront Subheadline</span>
              <textarea
                rows={2}
                value={subheadline}
                onChange={(e) => setSubheadline(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Slim Announcement Banner</span>
              <input
                value={bannerText}
                onChange={(e) => setBannerText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={bannerEnabled}
                onChange={(e) => setBannerEnabled(e.target.checked)}
                className="accent-[#FF6B1A]"
              />
              Show promotional announcement banner
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={guestCheckout}
                onChange={(e) => setGuestCheckout(e.target.checked)}
                className="accent-[#FF6B1A]"
              />
              Allow self-service guest checkout
            </label>
          </div>
        </section>

        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Navigation Management
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Header, mega-menu, and footer storefront links ({snapshot.navigation.length} configured)
            </p>
          </div>

          <form onSubmit={(e) => void addNavLink(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <input
              placeholder="Link label"
              value={navLabel}
              onChange={(e) => setNavLabel(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <select
              value={navSlot}
              onChange={(e) => setNavSlot(e.target.value as any)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="header">Header</option>
              <option value="mega_menu">Mega Menu</option>
              <option value="footer">Footer</option>
            </select>
            <input
              placeholder="Target (e.g. horology or /faq)"
              value={navTarget}
              onChange={(e) => setNavTarget(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Link
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-56 overflow-y-auto">
            {snapshot.navigation.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-white truncate">{item.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {item.slot} · {item.targetType} / <span className="font-mono">{item.targetValue}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void removeNavLink(item.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label={`Remove ${item.label}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 2: Merchandising Rules + Localization */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#FF6B1A]" />
              Merchandising Rules
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pin flagship SKUs, boost categories or tags, and automatically bury out-of-stock products
            </p>
          </div>

          <form onSubmit={(e) => void addMerchRule(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <input
              placeholder="Rule name"
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <select
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value as any)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="pin_sku">Pin SKU</option>
              <option value="boost_category">Boost Category</option>
              <option value="boost_tag">Boost Tag</option>
              <option value="bury_out_of_stock">Bury Out-of-Stock</option>
            </select>
            <input
              placeholder="Target SKU / Category"
              value={ruleTarget}
              onChange={(e) => setRuleTarget(e.target.value)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                value={ruleWeight}
                onChange={(e) => setRuleWeight(Number(e.target.value))}
                className="w-20 px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono tabular-nums"
              />
              <button
                type="submit"
                className="flex-1 px-2.5 py-2 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                Add
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {snapshot.merchandisingRules.map((rule) => (
              <div key={rule.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">{rule.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {rule.ruleType} · target <span className="font-mono">{rule.targetValue}</span> · delta{' '}
                    <span className="font-mono tabular-nums">+{rule.weightDelta}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleMerchRule(rule.id, rule.active)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer border ${
                    rule.active
                      ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {rule.active ? 'Active' : 'Paused'}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#FF6B1A]" />
                Localization (Languages & Multi-Currency)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {snapshot.localization.enabledLocales.length} locales · {snapshot.localization.enabledCurrencies.length} currencies
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveLocalization()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Save Locale
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Default Language / Locale</span>
              <select
                value={defaultLocale}
                onChange={(e) => setDefaultLocale(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {snapshot.localization.enabledLocales.map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    {loc.label} ({loc.code})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Default Currency</span>
              <select
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {snapshot.localization.enabledCurrencies.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
            {Object.entries(snapshot.localization.exchangeRates).map(([cur, rate]) => (
              <div
                key={cur}
                className="px-3 py-2 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60"
              >
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{cur} / INR</div>
                <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                  {rate}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 3: SEO Management + Accessibility & Consent Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                SEO Management & Structured Product Data (JSON-LD)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Meta templates, canonical URLs, robots directives, and Schema.org Offer markup
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveSeo()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Save SEO
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Meta Title Template</span>
              <input
                value={seoTemplate}
                onChange={(e) => setSeoTemplate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Canonical Base URL</span>
              <input
                value={seoCanonical}
                onChange={(e) => setSeoCanonical(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Default Meta Description</span>
              <textarea
                rows={2}
                value={seoDesc}
                onChange={(e) => setSeoDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300 font-medium">Robots Directive</span>
              <select
                value={seoRobots}
                onChange={(e) => setSeoRobots(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="index,follow">index,follow</option>
                <option value="noindex,follow">noindex,follow</option>
                <option value="noindex,nofollow">noindex,nofollow</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-5 cursor-pointer text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={seoStructured}
                onChange={(e) => setSeoStructured(e.target.checked)}
                className="accent-[#FF6B1A]"
              />
              Emit Schema.org Product JSON-LD
            </label>
          </div>

          {snapshot.seoJsonLdPreview && (
            <pre className="p-3 rounded-lg bg-slate-950 text-emerald-300 text-[11px] font-mono overflow-x-auto max-h-40">
              {JSON.stringify(snapshot.seoJsonLdPreview, null, 2)}
            </pre>
          )}
        </section>

        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#FF6B1A]" />
                Accessibility (WCAG AA) & Customer Consent Controls
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Alt-text compliance {a11y.altTextCompliancePercent}% · Min touch target {a11y.minimumTouchTargetPx}px · Personalization consent gates recommendations
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveA11yConsent()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Save Controls
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2.5">
              <div className="font-semibold text-slate-800 dark:text-slate-200">WCAG Accessibility</div>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={a11y.highContrastFocus}
                  onChange={(e) => setA11y({ ...a11y, highContrastFocus: e.target.checked })}
                  className="accent-[#FF6B1A]"
                />
                Visible high-contrast focus rings
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={a11y.reducedMotionDefault}
                  onChange={(e) => setA11y({ ...a11y, reducedMotionDefault: e.target.checked })}
                  className="accent-[#FF6B1A]"
                />
                Honor prefers-reduced-motion
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={a11y.skipToContentEnabled}
                  onChange={(e) => setA11y({ ...a11y, skipToContentEnabled: e.target.checked })}
                  className="accent-[#FF6B1A]"
                />
                Skip-to-main-content landmark
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={a11y.ariaLiveCartAnnouncements}
                  onChange={(e) => setA11y({ ...a11y, ariaLiveCartAnnouncements: e.target.checked })}
                  className="accent-[#FF6B1A]"
                />
                ARIA live cart count announcements
              </label>
            </div>

            <div className="space-y-2.5">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Customer Consent Registry</div>
              <label className="flex items-center gap-2 text-slate-500">
                <input type="checkbox" checked disabled />
                Essential Cart & Session (Required)
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={consent.analytics}
                  onChange={(e) => setConsent({ ...consent, analytics: e.target.checked })}
                  className="accent-[#FF6B1A]"
                />
                Funnel & A/B Telemetry Consent
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={consent.personalization}
                  onChange={(e) => setConsent({ ...consent, personalization: e.target.checked })}
                  className="accent-[#FF6B1A]"
                />
                Personalized Recommendations Consent
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={consent.marketing}
                  onChange={(e) => setConsent({ ...consent, marketing: e.target.checked })}
                  className="accent-[#FF6B1A]"
                />
                Cart Recovery & Marketing Consent
              </label>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
