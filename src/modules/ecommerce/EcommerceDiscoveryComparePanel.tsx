import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Heart,
  Mail,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type { EcommerceCatalogItemDto, EcommerceOverviewSnapshot } from './ecommerceTypes';

interface Props {
  snapshot: EcommerceOverviewSnapshot;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const EcommerceDiscoveryComparePanel: React.FC<Props> = ({
  snapshot,
  onRefresh,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [modality, setModality] = useState('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState<'relevance' | 'price_asc' | 'price_desc' | 'rating_desc'>('relevance');
  const [searchResults, setSearchResults] = useState<EcommerceCatalogItemDto[]>(snapshot.catalog);
  const [matchedSynonyms, setMatchedSynonyms] = useState<string[]>([]);
  const [liveFacets, setLiveFacets] = useState(snapshot.facets);

  // Compare selection
  const [compareIds, setCompareIds] = useState<string[]>(
    snapshot.catalog.slice(0, 2).map((p) => p.id)
  );
  const [comparisonData, setComparisonData] = useState<{
    products: EcommerceCatalogItemDto[];
    comparisonRows: Array<{ metric: string; values: string[] }>;
  } | null>(null);

  // Search Relevance Tuning & Synonyms
  const [synCanonical, setSynCanonical] = useState('');
  const [synTerms, setSynTerms] = useState('');
  const [titleWeight, setTitleWeight] = useState(snapshot.searchTuning.weights.titleExact);
  const [skuWeight, setSkuWeight] = useState(snapshot.searchTuning.weights.skuMatch);

  const runSearch = async (overrides?: {
    q?: string;
    category?: string;
    modality?: string;
    inStockOnly?: boolean;
    sort?: 'relevance' | 'price_asc' | 'price_desc' | 'rating_desc';
  }) => {
    const qVal = overrides?.q ?? query;
    const catVal = overrides?.category ?? category;
    const modVal = overrides?.modality ?? modality;
    const stockVal = overrides?.inStockOnly ?? inStockOnly;
    const sortVal = overrides?.sort ?? sort;

    const params = new URLSearchParams({
      q: qVal,
      category: catVal,
      modality: modVal,
      inStockOnly: String(stockVal),
      sort: sortVal,
    });
    const resp = await authorizedFetch(`/api/services/ecommerce/discovery/search?${params.toString()}`);
    if (resp.ok) {
      const data = await resp.json();
      setSearchResults(data.items || []);
      setMatchedSynonyms(data.matchedSynonyms || []);
      if (data.facets) setLiveFacets(data.facets);
    }
  };

  const handleToggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  };

  const runCompare = async () => {
    const resp = await authorizedFetch('/api/services/ecommerce/discovery/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productIds: compareIds }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      onNotify(data.error || 'Select at least 2 products to compare.');
      return;
    }
    setComparisonData({ products: data.products, comparisonRows: data.comparisonRows });
    onNotify(`Comparing ${data.products.length} products side-by-side.`);
  };

  const toggleWishlist = async (productId: string) => {
    const resp = await authorizedFetch('/api/services/ecommerce/discovery/wishlist/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId }),
    });
    if (resp.ok) {
      onNotify('Wishlist updated & persisted.');
      await onRefresh();
    }
  };

  const addToSavedCart = async (prod: EcommerceCatalogItemDto) => {
    const existing = [...snapshot.savedCartItems];
    const idx = existing.findIndex((i) => i.productId === prod.id);
    if (idx >= 0) {
      existing[idx] = { ...existing[idx], quantity: existing[idx].quantity + 1 };
    } else {
      existing.push({ productId: prod.id, title: prod.title, quantity: 1, unitPriceINR: prod.priceINR });
    }
    const resp = await authorizedFetch('/api/services/ecommerce/discovery/saved-cart', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: existing }),
    });
    if (resp.ok) {
      onNotify(`Added "${prod.title}" to persisted Saved Cart.`);
      await onRefresh();
    }
  };

  const addSynonymGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!synCanonical.trim() || !synTerms.trim()) return;
    const nextSynonyms = [
      ...snapshot.searchTuning.synonyms,
      {
        id: `syn-${Date.now()}`,
        canonicalTerm: synCanonical.trim().toLowerCase(),
        synonyms: synTerms
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
        active: true,
      },
    ];
    const resp = await authorizedFetch('/api/services/ecommerce/discovery/search-tuning', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        weights: { ...snapshot.searchTuning.weights, titleExact: titleWeight, skuMatch: skuWeight },
        synonyms: nextSynonyms,
      }),
    });
    if (resp.ok) {
      setSynCanonical('');
      setSynTerms('');
      onNotify('Search relevance weights & synonym group saved.');
      await onRefresh();
    }
  };

  const handleCartRecoveryAction = async (id: string, action: 'trigger' | 'recover') => {
    const resp = await authorizedFetch(`/api/services/ecommerce/discovery/cart-recovery/${id}/${action}`, {
      method: 'POST',
    });
    if (resp.ok) {
      onNotify(
        action === 'trigger'
          ? 'Cart recovery message dispatched with tokenized resume link.'
          : 'Abandoned cart marked as recovered.'
      );
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      {/* Faceted Product Navigation + Synonym Search & Catalog Display */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Faceted Navigation Sidebar */}
        <aside className="lg:col-span-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4 text-xs">
          <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <SlidersHorizontal className="w-4 h-4 text-[#FF6B1A]" />
              Faceted Navigation
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Live attribute & stock counts
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold text-slate-700 dark:text-slate-200">Categories</div>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                void runSearch({ category: 'all' });
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left cursor-pointer ${
                category === 'all'
                  ? 'bg-slate-900 text-white dark:bg-[#FF6B1A]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>All Categories</span>
              <span className="font-mono tabular-nums">{snapshot.catalog.length}</span>
            </button>
            {liveFacets.categories.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => {
                  setCategory(cat.key);
                  void runSearch({ category: cat.key });
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left cursor-pointer ${
                  category === cat.key
                    ? 'bg-slate-900 text-white dark:bg-[#FF6B1A]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="truncate">{cat.key}</span>
                <span className="font-mono tabular-nums">{cat.count}</span>
              </button>
            ))}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="font-semibold text-slate-700 dark:text-slate-200">Storefront Modality</div>
            {['all', 'boutique', 'catalog', 'private_allocation'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setModality(m);
                  void runSearch({ modality: m });
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left cursor-pointer ${
                  modality === m
                    ? 'bg-slate-900 text-white dark:bg-[#FF6B1A]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{m === 'all' ? 'All Modalities' : m}</span>
                <span className="font-mono tabular-nums">
                  {m === 'all'
                    ? snapshot.catalog.length
                    : liveFacets.modalities.find((x) => x.key === m)?.count || 0}
                </span>
              </button>
            ))}
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="font-semibold text-slate-700 dark:text-slate-200">Availability</div>
            <label className="flex items-center justify-between cursor-pointer text-slate-700 dark:text-slate-300">
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => {
                    setInStockOnly(e.target.checked);
                    void runSearch({ inStockOnly: e.target.checked });
                  }}
                  className="accent-[#FF6B1A]"
                />
                In Stock Only
              </span>
              <span className="font-mono tabular-nums">{liveFacets.availability.inStock}</span>
            </label>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 pt-1">
              <div>Under ₹25k: <span className="font-mono tabular-nums">{liveFacets.priceBuckets.under25k}</span></div>
              <div>₹25k–₹1L: <span className="font-mono tabular-nums">{liveFacets.priceBuckets.from25kTo100k}</span></div>
              <div>Above ₹1L: <span className="font-mono tabular-nums">{liveFacets.priceBuckets.over100k}</span></div>
            </div>
          </div>
        </aside>

        {/* Main Search + Product Grid + Comparison Trigger */}
        <div className="lg:col-span-9 space-y-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void runSearch()}
                  placeholder='Search products, SKUs, or synonyms (e.g. "watch", "software", "advisory")...'
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={sort}
                onChange={(e) => {
                  const val = e.target.value as any;
                  setSort(val);
                  void runSearch({ sort: val });
                }}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="relevance">Sort: Relevance + Merchandising</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="rating_desc">Rating: Highest</option>
              </select>
              <button
                type="button"
                onClick={() => void runSearch()}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white cursor-pointer whitespace-nowrap"
              >
                Search Catalog
              </button>
              <button
                type="button"
                disabled={compareIds.length < 2}
                onClick={() => void runCompare()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Compare ({compareIds.length})
              </button>
            </div>
            {matchedSynonyms.length > 0 && (
              <div className="text-[11px] text-teal-700 dark:text-teal-300">
                Synonym expansion applied: <span className="font-mono">{matchedSynonyms.join(', ')}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {searchResults.map((prod) => {
              const isWished = snapshot.wishlistIds.includes(prod.id);
              const isCompared = compareIds.includes(prod.id);
              return (
                <div
                  key={prod.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{prod.category} · {prod.sku}</span>
                      <span className="font-mono tabular-nums">
                        {prod.stock > 0 ? `${prod.stock} in stock` : 'Out of stock'}
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                      {prod.title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {prod.subtitle}
                    </p>
                    <div className="text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white pt-1">
                      ₹{prod.priceINR.toLocaleString('en-IN')}
                      <span className="text-[11px] font-normal text-slate-500 ml-2">
                        {prod.variants.length} variants · {prod.rating}/5
                      </span>
                    </div>
                    {prod.appliedMerchandisingRules && prod.appliedMerchandisingRules.length > 0 && (
                      <div className="text-[11px] text-[#FF6B1A] dark:text-[#FF8542]">
                        {prod.appliedMerchandisingRules.join(' · ')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => void addToSavedCart(prod)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      Save to Cart
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleWishlist(prod.id)}
                      className={`p-1.5 rounded-lg border cursor-pointer ${
                        isWished
                          ? 'border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                      aria-label={`Toggle wishlist for ${prod.title}`}
                    >
                      <Heart className="w-3.5 h-3.5" fill={isWished ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCompare(prod.id)}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                        isCompared
                          ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {isCompared ? 'Selected' : 'Compare'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Side-by-Side Product Comparison Matrix */}
          {comparisonData && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-3 overflow-x-auto">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Side-by-Side Product Comparison
                </h4>
                <button
                  type="button"
                  onClick={() => setComparisonData(null)}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-4 font-medium">Attribute</th>
                    {comparisonData.products.map((p) => (
                      <th key={p.id} className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                        {p.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {comparisonData.comparisonRows.map((row) => (
                    <tr key={row.metric}>
                      <td className="py-2 pr-4 font-medium text-slate-600 dark:text-slate-300">
                        {row.metric}
                      </td>
                      {row.values.map((val, idx) => (
                        <td key={idx} className="py-2 px-3 font-mono tabular-nums text-slate-800 dark:text-slate-100">
                          {val}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Consent-Gated Recommendations + Search Tuning & Synonyms + Cart Recovery */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-3">
          <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#FF6B1A]" />
              Recommendations (Consent-Gated)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {snapshot.recommendations.consentApplied
                ? 'Personalized using wishlist & saved cart affinities'
                : 'Personalization consent revoked — generic popular items only'}
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {snapshot.recommendations.items.map((rec) => (
              <div key={rec.productId} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-white truncate">{rec.title}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{rec.reason}</div>
                </div>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                  ₹{rec.priceINR.toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-3">
          <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Search Relevance Tuning & Synonyms
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Boost weights and synonym expansion rules
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Title Exact Boost</span>
              <input
                type="number"
                value={titleWeight}
                onChange={(e) => setTitleWeight(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">SKU Exact Boost</span>
              <input
                type="number"
                value={skuWeight}
                onChange={(e) => setSkuWeight(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <form onSubmit={(e) => void addSynonymGroup(e)} className="space-y-2 text-xs">
            <input
              placeholder="Canonical term (e.g. horology)"
              value={synCanonical}
              onChange={(e) => setSynCanonical(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <div className="flex gap-1.5">
              <input
                placeholder="Synonyms comma-separated"
                value={synTerms}
                onChange={(e) => setSynTerms(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          </form>

          <div className="space-y-1.5 text-[11px] max-h-32 overflow-y-auto">
            {snapshot.searchTuning.synonyms.map((s) => (
              <div key={s.id} className="text-slate-600 dark:text-slate-300">
                <strong className="font-mono text-slate-900 dark:text-white">{s.canonicalTerm}</strong>
                {' ↔ '}
                {s.synonyms.join(', ')}
              </div>
            ))}
          </div>
        </section>

        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-3">
          <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-[#FF6B1A]" />
              Saved Cart & Abandoned Cart Recovery
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Active saved cart: {snapshot.savedCartItems.length} item(s) · {snapshot.cartRecoveries.length} recovery sessions
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {snapshot.cartRecoveries.map((rec) => (
              <div key={rec.id} className="py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium text-slate-900 dark:text-white truncate">
                    {rec.customerName}
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    ₹{rec.cartValueINR.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {rec.status} · token <span className="font-mono">{rec.recoveryToken}</span> · emails sent:{' '}
                  <span className="font-mono tabular-nums">{rec.recoveryEmailCount}</span>
                </div>
                {rec.status !== 'recovered' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCartRecoveryAction(rec.id, 'trigger')}
                      className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      Send Recovery Link
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCartRecoveryAction(rec.id, 'recover')}
                      className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Mark Recovered
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
